import { chromium } from 'playwright-core';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'preview');
await mkdir(out, { recursive: true });
const fileUrl = 'file:///' + path.join(root, 'golden-gate-bridge-threejs.html').replace(/\\/g, '/');
const browser = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--hide-scrollbars'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
await page.goto(fileUrl, { waitUntil: 'load' });
await page.waitForFunction(() => window.__GG_READY__ === true, null, { timeout: 120000 });
await page.waitForTimeout(1400);

async function snap(name, fn, wait = 1600) {
  await page.evaluate(fn);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(out, `${name}.png`) });
  console.log('preview', name);
}

await snap('day', () => { const d = window.ggDemo; d.setMode('day'); d.setFog(false); d.setLabels(false); d.setView('hero', true); });
await snap('dusk', () => { const d = window.ggDemo; d.setMode('dusk'); d.setView('hero', true); });
await snap('night', () => { const d = window.ggDemo; d.setMode('night'); d.setView('hero', true); });
await snap('deck', () => { const d = window.ggDemo; d.setMode('day'); d.setView('deck', true); });
await snap('under', () => { const d = window.ggDemo; d.setMode('day'); d.setView('under', true); });
await snap('sunset', () => { const d = window.ggDemo; d.setMode('dusk'); d.setView('sunset', true); });
await snap('aerial', () => { const d = window.ggDemo; d.setMode('day'); d.setView('aerial', true); });
await snap('top', () => { const d = window.ggDemo; d.setMode('night'); d.setView('top', true); });
await snap('fog', () => { const d = window.ggDemo; d.setMode('day'); d.setFog(true); d.setView('hero', true); }, 2600);
await snap('fog-night', () => { const d = window.ggDemo; d.setMode('night'); d.setView('hero', true); }, 1500);
await snap('labels', () => { const d = window.ggDemo; d.setFog(false); d.setMode('day'); d.setView('hero', true); d.setLabels(true); }, 1300);
await snap('info', () => { const d = window.ggDemo; d.setLabels(false); d.openInfo('cable'); }, 900);
console.log('problems', JSON.stringify(problems));
await browser.close();

const b2 = await chromium.launch({
  executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  headless: true,
  args: ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-dev-shm-usage', '--hide-scrollbars'],
});
const m = await b2.newPage({ viewport: { width: 430, height: 900 } });
await m.goto(fileUrl, { waitUntil: 'load' });
await m.waitForFunction(() => window.__GG_READY__ === true, null, { timeout: 120000 });
await m.waitForTimeout(1600);
await m.screenshot({ path: path.join(out, 'mobile.png') });
console.log('preview mobile');
await b2.close();
