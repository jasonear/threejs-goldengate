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
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
const problems = [];
const results = [];
const check = (name, ok, detail = '') => results.push({ name, ok: !!ok, detail });
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
await page.goto(fileUrl, { waitUntil: 'load' });
await page.waitForFunction(() => window.__GG_READY__ === true, null, { timeout: 120000 });
await page.waitForTimeout(1400);

const base = await page.evaluate(() => {
  const d = window.ggDemo;
  return {
    stats: d.stats(),
    resources: performance.getEntriesByType('resource').length,
    labels: document.querySelectorAll('.part-label').length,
    hits: d.scene.getObjectByName('hit-proxies').children.length,
  };
});
check('offline single file (0 external requests)', base.resources === 0, `resources=${base.resources}`);
check('468 suspender ropes', base.stats.ropes === 468, String(base.stats.ropes));
check('96 cars on 6 lanes', base.stats.cars === 96, String(base.stats.cars));
check('34 fog sprites', base.stats.fogSprites === 34, String(base.stats.fogSprites));
check('7 landmark labels', base.labels === 7, String(base.labels));
check('10 raycast hit proxies', base.hits === 10, String(base.hits));

// QA screenshots
async function snap(name, fn, wait = 1500) {
  await page.evaluate(fn);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(shots, `qa-${name}.png`) });
  console.log('shot', name);
}
await snap('day', () => { const d = window.ggDemo; d.setMode('day'); d.setFog(false); d.setLabels(false); d.setView('hero', true); });
await snap('dusk', () => { const d = window.ggDemo; d.setMode('dusk'); d.setView('hero', true); });
await snap('night', () => { const d = window.ggDemo; d.setMode('night'); d.setView('hero', true); });
await snap('fog', () => { const d = window.ggDemo; d.setMode('day'); d.setFog(true); d.setView('hero', true); }, 2600);
await snap('labels', () => { const d = window.ggDemo; d.setFog(false); d.setMode('day'); d.setView('hero', true); d.setLabels(true); }, 1300);
const lab = await page.evaluate(() => [...document.querySelectorAll('.part-label:not(.off)')].map((el) => {
  const r = el.querySelector('.label-card').getBoundingClientRect();
  return { text: el.querySelector('b').textContent, inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.right < document.querySelector('.panel').getBoundingClientRect().left };
}));
check('labels visible in hero, inside viewport, clear of panel', lab.length >= 4 && lab.every((l) => l.inView), JSON.stringify(lab.map((l) => l.text + ':' + l.inView)));

// modes & views
const modes = await page.evaluate(() => {
  const d = window.ggDemo;
  const o = {};
  for (const m of ['day', 'dusk', 'night']) {
    d.setMode(m);
    o[m] = { body: document.body.dataset.mode, win: d.mats.cityMats[0].emissiveIntensity, lamp: '#' + d.mats.lamp.color.getHexString() };
  }
  d.setMode('day');
  return o;
});
check('time-of-day modes day/dusk/night', modes.day.body === 'day' && modes.dusk.body === 'dusk' && modes.night.body === 'night' && modes.dusk.win > 0.3 && modes.night.win > 1.5, JSON.stringify(modes));
const views = await page.evaluate(() => {
  const d = window.ggDemo;
  const o = {};
  for (const b of [...document.querySelectorAll('.view-btn')]) {
    b.click();
    o[b.dataset.view] = b.classList.contains('active');
  }
  return o;
});
check('6 view presets all selectable', Object.keys(views).length === 6 && Object.values(views).every(Boolean), JSON.stringify(views));

// fog toggle
await page.evaluate(() => { const d = window.ggDemo; d.setView('hero', true); d.closeInfo(); d.setLabels(false); d.setFog(false); });
await page.waitForTimeout(400);
await page.evaluate(() => document.getElementById('fogBtn').click());
await page.waitForTimeout(2000);
const fog = await page.evaluate(() => window.ggDemo.getFog());
await page.screenshot({ path: path.join(shots, 'qa-fog.png') });
check('sea-fog toggle ramps in and thickens fog', fog.on && fog.amt > 0.9, JSON.stringify(fog));
await page.evaluate(() => document.getElementById('fogBtn').click());
await page.waitForTimeout(1800);
check('sea-fog toggle ramps out', await page.evaluate(() => window.ggDemo.getFog().amt < 0.1), JSON.stringify(await page.evaluate(() => window.ggDemo.getFog())));

// info + picking (tower, deck, strait)
async function pickAt(x, y, z) {
  const p = await page.evaluate(([x, y, z]) => {
    const d = window.ggDemo;
    d.closeInfo();
    d.setLabels(false);
    d.setMode('day');
    d.setView('hero', true);
    d.camera.updateMatrixWorld();
    const V = d.camera.position.constructor;
    const v = new V(x, y, z).project(d.camera);
    return { x: (v.x * 0.5 + 0.5) * innerWidth, y: (-v.y * 0.5 + 0.5) * innerHeight };
  }, [x, y, z]);
  await page.waitForTimeout(250);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(450);
  return await page.evaluate(() => ({ on: document.getElementById('infoCard').classList.contains('on'), title: document.getElementById('infoTitle').textContent, kicker: document.getElementById('infoKicker').textContent, stats: document.getElementById('infoStats').children.length }));
}
const t1 = await pickAt(-640, 150, 0);
check('click north tower → 两座桥塔 card', t1.on && t1.title === '两座桥塔' && t1.stats === 3, JSON.stringify(t1));
const t2 = await pickAt(0, 140, 0.6);
check('click main cables → 主缆与吊索 card', t2.on && t2.title === '主缆与吊索', JSON.stringify(t2));
const t3 = await pickAt(-300, 66, 0);
check('click deck → 桥面与加劲桁架 card', t3.on && t3.title === '桥面与加劲桁架', JSON.stringify(t3));
await page.mouse.click(1180, 845);
await page.waitForTimeout(450);
const t4 = await page.evaluate(() => ({ on: document.getElementById('infoCard').classList.contains('on'), title: document.getElementById('infoTitle').textContent, kicker: document.getElementById('infoKicker').textContent, stats: document.getElementById('infoStats').children.length }));
check('click strait water → 金门海峡 card', t4.on && t4.title === '金门海峡', JSON.stringify(t4));
await page.screenshot({ path: path.join(shots, 'qa-info.png') });
await page.mouse.click(30, 130);
await page.waitForTimeout(350);
check('clicking empty sky closes card', await page.evaluate(() => !document.getElementById('infoCard').classList.contains('on')));

// toggles + keyboard
const tg = await page.evaluate(() => {
  const d = window.ggDemo;
  const $ = (id) => document.getElementById(id);
  $('trafficBtn').click();
  const off = d.scene.getObjectByName('traffic').visible === false;
  $('trafficBtn').click();
  $('rotateBtn').click();
  const rot = $('rotateBtn').classList.contains('on');
  $('labelsBtn').click();
  const labels = $('labels').classList.contains('on');
  $('resetBtn').click();
  return { off, rot, labels, reset: d.getView() === 'hero' && !$('rotateBtn').classList.contains('on') && !$('labels').classList.contains('on') };
});
check('toggles: traffic / auto-rotate / labels / reset', tg.off && tg.rot && tg.labels && tg.reset, JSON.stringify(tg));
await page.keyboard.press('n');
const kn = await page.evaluate(() => window.ggDemo.getMode());
await page.keyboard.press('d');
const kd = await page.evaluate(() => window.ggDemo.getMode());
await page.keyboard.press('2');
await page.waitForTimeout(200);
const kv = await page.evaluate(() => window.ggDemo.getView());
check('keyboard: N night, D day, 2 deck view', kn === 'night' && kd === 'day' && kv === 'deck', JSON.stringify({ kn, kd, kv }));

// mobile
await page.setViewportSize({ width: 430, height: 900 });
await page.waitForTimeout(600);
const mob = await page.evaluate(() => {
  const p = document.querySelector('.panel').getBoundingClientRect();
  const h = document.querySelector('.hero').getBoundingClientRect();
  const s = document.querySelector('.status').getBoundingClientRect();
  return { panel: p.left >= 0 && p.right <= innerWidth && p.bottom <= innerHeight, hero: h.left >= 0 && h.right <= innerWidth, status: s.bottom <= innerHeight };
});
check('mobile 430×900 layout fits', mob.panel && mob.hero && mob.status, JSON.stringify(mob));

const fps = await page.evaluate(() => new Promise((resolve) => {
  const d = window.ggDemo;
  d.setView('hero', true);
  let f = 0;
  const t0 = performance.now();
  const tick = () => { f++; const dt = performance.now() - t0; if (dt > 2400) resolve(Math.round((f * 1000) / dt)); else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}));
check('no console errors or warnings', problems.length === 0, problems.slice(0, 3).join(' | '));

const ok = results.every((r) => r.ok);
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  → ${r.detail}` : ''}`);
console.log(JSON.stringify({ ok, fps, stats: base.stats, problems }));
if (!ok) process.exitCode = 1;
await browser.close();
