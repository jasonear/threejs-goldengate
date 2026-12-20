import { chromium } from 'playwright-core';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shots = path.join(root, 'shots');
await mkdir(shots, { recursive: true });
const fileUrl = 'file:///' + path.join(root, 'golden-gate-bridge-threejs.html').replace(/\\/g, '/');
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.stack || e.message}`));
await page.goto(fileUrl, { waitUntil: 'load' });
await page.waitForFunction(() => window.__GG_READY__ === true, null, { timeout: 120000 });
await page.waitForTimeout(1600);
console.log('stats', JSON.stringify(await page.evaluate(() => window.ggDemo.stats())));
async function snap(name, fn, wait = 1400) {
  await page.evaluate(fn);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(shots, `${name}.png`) });
  console.log('shot', name);
}
const views = process.argv.slice(2);
const target = views.length ? views : ['hero'];
for (const v of target) {
  await snap(`d-${v}`, new Function(`const d = window.ggDemo; d.setMode('day'); d.setView('${v}', true); d.closeInfo();`));
}
if (!views.length) {
  await snap('d-night', () => { const d = window.ggDemo; d.setMode('night'); d.setView('hero', true); });
  await snap('d-dusk', () => { const d = window.ggDemo; d.setMode('dusk'); d.setView('hero', true); });
}
console.log('problems', JSON.stringify(problems, null, 2));
await browser.close();
