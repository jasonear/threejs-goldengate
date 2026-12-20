import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { fogTexture, rng } from './textures.js';
import { createMaterials, applyLightingMaterials } from './materials.js';
import { buildBridge, BR, cableY } from './bridge.js';
import { buildEnvironment } from './env.js';

const $ = (s) => document.querySelector(s);
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ renderer
const canvas = $('#scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
const DPR = Math.min(window.devicePixelRatio || 1, 1.75);
renderer.setPixelRatio(DPR);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc7dcec, 0.00028);
const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.5, 14000);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.rotateSpeed = 0.55;
controls.zoomSpeed = 0.9;
controls.panSpeed = 0.8;
controls.screenSpacePanning = false;
controls.minDistance = 6;
controls.maxDistance = 4200;
controls.maxPolarAngle = Math.PI * 0.493;
controls.autoRotateSpeed = 0.3;
controls.target.set(-60, 78, -40);

// ------------------------------------------------------------------ sky + stars
const skyU = {
  topColor: { value: new THREE.Color(0x1e5bb5) },
  midColor: { value: new THREE.Color(0x6ea6de) },
  bottomColor: { value: new THREE.Color(0xe3edf2) },
  sunDir: { value: new THREE.Vector3(-0.45, 0.62, 0.52).normalize() },
  sunCol: { value: new THREE.Color(0xfff2de) },
  sunAmt: { value: 1.0 },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(6200, 40, 20),
  new THREE.ShaderMaterial({
    uniforms: skyU,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 topColor, midColor, bottomColor, sunDir, sunCol; uniform float sunAmt;
      void main(){
        vec3 d = normalize(vDir); float h = d.y;
        vec3 col = mix(midColor, topColor, smoothstep(0.0, 0.62, h));
        col = mix(bottomColor, col, smoothstep(-0.04, 0.16, h));
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        col += sunCol * sunAmt * (pow(sd, 900.0) * 2.4 + pow(sd, 26.0) * 0.36 + pow(sd, 3.5) * 0.1);
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
);
sky.frustumCulled = false;
sky.renderOrder = -10;
sky.name = 'sky';
scene.add(sky);

const starGeo = new THREE.BufferGeometry();
{
  const r = rng(77);
  const p = new Float32Array(1500 * 3);
  for (let i = 0; i < 1500; i++) {
    const y = 0.05 + r() * 0.95;
    const a = r() * TAU;
    const q = Math.sqrt(1 - y * y);
    p[i * 3] = Math.cos(a) * q * 6000;
    p[i * 3 + 1] = y * 6000;
    p[i * 3 + 2] = Math.sin(a) * q * 6000;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
}
const starMat = new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
const stars = new THREE.Points(starGeo, starMat);
stars.frustumCulled = false;
stars.visible = false;
stars.renderOrder = -9;
scene.add(stars);

// ------------------------------------------------------------------ lights
const hemi = new THREE.HemisphereLight(0xbfd9ff, 0x6b6552, 0.75);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff2de, 3.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -1050;
sun.shadow.camera.right = 1050;
sun.shadow.camera.top = 430;
sun.shadow.camera.bottom = -430;
sun.shadow.camera.near = 200;
sun.shadow.camera.far = 2800;
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 1.4;
sun.target.position.set(0, 70, 0);
scene.add(sun, sun.target);
function makeDir(color, pos, tgt) {
  const l = new THREE.DirectionalLight(color, 0);
  l.position.set(...pos);
  l.target.position.set(...tgt);
  scene.add(l, l.target);
  return l;
}
const flood1 = makeDir(0xffb673, [-300, 260, 820], [0, 80, 0]);
const flood2 = makeDir(0xff9a5c, [420, 130, -700], [0, 80, 0]);

// ------------------------------------------------------------------ materials & world
const mats = createMaterials();
const bridge = buildBridge(mats);
scene.add(bridge.group);
const env = buildEnvironment(mats);
scene.add(env.group);

// ------------------------------------------------------------------ traffic (instanced cars + lights)
const traffic = new THREE.Group();
traffic.name = 'traffic';
const CAR_N = 96;
const cars = [];
let carMesh, headMesh, tailMesh;
{
  const carGeo = mergeGeometries(
    [
      new THREE.BoxGeometry(4.2, 0.8, 1.8).translate(0, 0.72, 0),
      new THREE.BoxGeometry(2.25, 0.62, 1.62).translate(-0.25, 1.4, 0),
      new THREE.BoxGeometry(4.5, 0.2, 1.86).translate(0, 0.34, 0),
    ].map((g) => g.toNonIndexed()),
    false
  );
  const carMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.38, metalness: 0.5, envMapIntensity: 0.7 });
  carMesh = new THREE.InstancedMesh(carGeo, carMat, CAR_N);
  carMesh.castShadow = true;
  carMesh.receiveShadow = true;
  carMesh.name = 'cars';
  const hp = [];
  for (const z of [-0.6, 0.6]) hp.push(new THREE.SphereGeometry(0.18, 8, 6).translate(2.16, 0.78, z).toNonIndexed());
  const tp = [];
  for (const z of [-0.62, 0.62]) tp.push(new THREE.SphereGeometry(0.16, 8, 6).translate(-2.16, 0.8, z).toNonIndexed());
  headMesh = new THREE.InstancedMesh(mergeGeometries(hp, false), mats.headlight, CAR_N);
  tailMesh = new THREE.InstancedMesh(mergeGeometries(tp, false), mats.taillight, CAR_N);
  headMesh.name = 'headlights';
  tailMesh.name = 'taillights';
  traffic.add(carMesh, headMesh, tailMesh);
  const r = rng(802);
  const lanes = [-6.85, -4.1, -1.37, 1.37, 4.1, 6.85];
  const dirs = [1, 1, 1, -1, -1, -1];
  const palette = [0xe8e8e8, 0x2b2e34, 0xb8bcc2, 0x9a1f1f, 0x1f4f8a, 0xd9a520, 0x2f5a3a, 0x6d7076, 0xf2f2f0, 0x15171b, 0xc7c9cc, 0x7a2d36];
  const col = new THREE.Color();
  for (let i = 0; i < CAR_N; i++) {
    const lane = i % 6;
    cars.push({
      x: -1368 + r() * 2736,
      z: lanes[lane],
      dir: dirs[lane],
      spd: 21 + r() * 11,
      len: 4.2 + r() * 1.6,
    });
    col.setHex(palette[Math.floor(r() * palette.length)]);
    carMesh.setColorAt(i, col);
  }
  carMesh.instanceColor.needsUpdate = true;
}
scene.add(traffic);
const carDummy = new THREE.Object3D();
function updateCars(dt) {
  if (!traffic.visible) return;
  for (let i = 0; i < CAR_N; i++) {
    const c = cars[i];
    c.x += c.dir * c.spd * dt;
    if (c.x > 1368) c.x = -1368;
    if (c.x < -1368) c.x = 1368;
    carDummy.position.set(c.x, BR.DECK_Y, c.z);
    carDummy.rotation.set(0, c.dir > 0 ? 0 : Math.PI, 0);
    carDummy.updateMatrix();
    carMesh.setMatrixAt(i, carDummy.matrix);
    headMesh.setMatrixAt(i, carDummy.matrix);
    tailMesh.setMatrixAt(i, carDummy.matrix);
  }
  carMesh.instanceMatrix.needsUpdate = true;
  headMesh.instanceMatrix.needsUpdate = true;
  tailMesh.instanceMatrix.needsUpdate = true;
}
updateCars(0);

// ------------------------------------------------------------------ ocean fog sprites
const fogGroup = new THREE.Group();
fogGroup.name = 'sea-fog';
const fogMat = new THREE.SpriteMaterial({ map: fogTexture(), transparent: true, opacity: 0, depthWrite: false, fog: false });
fogMat.color.setHex(0xf2f6f8);
const fogSprites = [];
{
  const r = rng(1937);
  for (let i = 0; i < 34; i++) {
    const s = new THREE.Sprite(fogMat);
    const w = 250 + r() * 260;
    s.scale.set(w, 70 + r() * 78, 1);
    s.position.set(-860 + r() * 1720, 22 + r() * 56, (r() - 0.5) * 1400);
    s.userData = { x: s.position.x, spd: 5 + r() * 9, base: s.position.y };
    s.renderOrder = 9;
    fogSprites.push(s);
    fogGroup.add(s);
  }
}
scene.add(fogGroup);

// ------------------------------------------------------------------ picking proxies
const hitMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, transparent: true, opacity: 0 });
const hitGroup = new THREE.Group();
hitGroup.name = 'hit-proxies';
const hits = [];
function addHit(key, geo, x, y, z) {
  const m = new THREE.Mesh(geo, hitMat);
  m.position.set(x, y, z);
  m.userData.key = key;
  m.name = `hit-${key}`;
  hitGroup.add(m);
  hits.push(m);
}
addHit('tower', new THREE.BoxGeometry(22, 226, 42), -640, 113, 0);
addHit('tower', new THREE.BoxGeometry(22, 226, 42), 640, 113, 0);
addHit('cable', new THREE.BoxGeometry(1250, 62, 3.2), 0, 132, 12.7);
addHit('cable', new THREE.BoxGeometry(1250, 62, 3.2), 0, 132, -12.7);
addHit('cable', new THREE.BoxGeometry(420, 30, 34), 800, 74, 0);
addHit('cable', new THREE.BoxGeometry(420, 30, 34), -800, 74, 0);
addHit('deck', new THREE.BoxGeometry(2740, 12, 21), 0, 64, 0);
addHit('hills', new THREE.BoxGeometry(720, 170, 820), -1950, 100, 280);
addHit('city', new THREE.BoxGeometry(1000, 330, 1100), 2150, 150, 560);
{
  const g = new THREE.PlaneGeometry(9000, 9000);
  g.rotateX(-Math.PI / 2);
  addHit('strait', g, 0, 0.06, 0);
}
hitGroup.visible = false;
scene.add(hitGroup);

// ------------------------------------------------------------------ landmarks info
const INFO = {
  tower: {
    kicker: 'TORRI · 装饰艺术风格',
    title: '两座桥塔',
    it: 'North & South Towers',
    stats: [['高出水面', '227 m'], ['主跨', '1,280 m'], ['建成', '1937 年']],
    desc: '两座钢塔耸立于海峡两端，塔顶高出海面 227 米，是当时世界上最高的桥塔。塔身以装饰艺术（Art Deco）的阶梯式造型向上收分，竖向凹槽与层层内收的横带让巨大的钢构显得轻盈挺拔；塔顶的鞍座托起两根直径 0.92 米的主缆。',
  },
  cable: {
    kicker: 'CABLES · 悬索体系',
    title: '主缆与吊索',
    it: 'Main Cables & Suspenders',
    stats: [['主缆直径', '0.92 m'], ['每缆钢丝', '27,572 根'], ['吊索', '250 对']],
    desc: '两根主缆跨越 1,280 米主跨：在塔顶高约 230 米，向跨中自然垂落至桥面上方十余米。每根主缆由 27,572 根细钢丝并行编成；约 250 对垂直吊索自缆垂下，把桥面与加劲桁架的荷载传给主缆与桥塔。',
  },
  deck: {
    kicker: 'IMPALCATO · 桥面与桁架',
    title: '桥面与加劲桁架',
    it: 'Roadway & Stiffening Truss',
    stats: [['桥面高出水面', '67 m'], ['全长', '2,737 m'], ['车道', '双向六车道']],
    desc: '桥面距海面约 67 米，双向六车道，两侧设人行道与国际橙色的钢栏杆。桥面下方约 7.6 米高的钢桁架让它在大风与密集车流中保持稳定；从北岸锚碇到南岸锚碇，主桥全长 2,737 米，1937 年 5 月 27 日通车。',
  },
  strait: {
    kicker: 'STRETTO · 金门海峡',
    title: '金门海峡',
    it: 'Golden Gate Strait',
    stats: [['海峡宽度', '约 1.6 km'], ['连接', '旧金山湾 ↔ 太平洋'], ['桥下净空', '可供远洋船舶通过']],
    desc: '大桥横跨太平洋与旧金山湾之间的金门海峡。冰凉的海水、强劲的潮流与来自太平洋的浓雾在此交汇；桥面高出水面 67 米，足以让大型船舶从桥下通过。',
  },
  city: {
    kicker: 'SAN FRANCISCO · 南岸',
    title: '旧金山',
    it: 'San Francisco, California',
    stats: [['建城', '1776 年'], ['半岛', '43 座山丘'], ['桥头', 'Presidio 要塞']],
    desc: '大桥南端连接旧金山半岛北端的普雷西迪奥（Presidio）要塞，堡垒 Fort Point 正位于南塔之下的岸边。翻过山坡，金融区的高楼与泛美金字塔式的天际线在雾中若隐若现。',
  },
  hills: {
    kicker: 'MARIN · 北岸高地',
    title: '马林高地',
    it: 'Marin Headlands',
    stats: [['地貌', '海岸丘陵'], ['最高处', '约 300 m'], ['经典机位', 'Battery Spencer']],
    desc: '海峡北岸的马林高地覆盖着金棕色的草坡、柏树与海岸灌木。Battery Spencer 等观景台是眺望大桥全景与旧金山天际线的经典位置——桥塔的橙色与金门海峡的蓝在此形成最鲜明的对比。',
  },
};

// ------------------------------------------------------------------ HTML labels
const LABELS = [
  { key: 'tower', text: '北塔 · 227 m', sub: 'NORTH TOWER', pos: new THREE.Vector3(-640, 237, 0), side: 'left' },
  { key: 'tower', text: '南塔', sub: 'SOUTH TOWER', pos: new THREE.Vector3(640, 237, 0), side: 'right' },
  { key: 'cable', text: '主缆与吊索', sub: 'CABLES Ø 0.92 m · 250 PAIRS', pos: new THREE.Vector3(0, 96, 12.7), side: 'left' },
  { key: 'deck', text: '桥面 · 六车道', sub: 'ROADWAY · 67 m ABOVE WATER', pos: new THREE.Vector3(270, 72.5, 9.7), side: 'right' },
  { key: 'city', text: '旧金山天际线', sub: 'SAN FRANCISCO SKYLINE', pos: new THREE.Vector3(2010, 318, 300), side: 'left' },
  { key: 'hills', text: '马林高地', sub: 'MARIN HEADLANDS', pos: new THREE.Vector3(-1580, 165, 230), side: 'left' },
  { key: 'strait', text: '金门海峡', sub: 'GOLDEN GATE STRAIT', pos: new THREE.Vector3(-70, 5, -220), side: 'left' },
];
const labelLayer = $('#labels');
const labelEls = LABELS.map((l) => {
  const el = document.createElement('div');
  el.className = 'part-label';
  el.dataset.side = l.side;
  el.innerHTML = `<span class="label-dot"></span><div class="label-card"><b>${l.text}</b><small>${l.sub}</small></div>`;
  el.querySelector('.label-card').addEventListener('click', (e) => {
    e.stopPropagation();
    openInfo(l.key);
  });
  labelLayer.appendChild(el);
  return el;
});
let labelsOn = false;
const _v = new THREE.Vector3();
function updateLabels() {
  if (!labelsOn) return;
  const w = window.innerWidth;
  const h = window.innerHeight;
  for (let i = 0; i < LABELS.length; i++) {
    _v.copy(LABELS[i].pos).project(camera);
    const visible = _v.z > -1 && _v.z < 1 && Math.abs(_v.x) < 0.965 && Math.abs(_v.y) < 0.92;
    const el = labelEls[i];
    el.classList.toggle('off', !visible);
    el.style.setProperty('--x', `${((_v.x * 0.5 + 0.5) * w).toFixed(1)}px`);
    el.style.setProperty('--y', `${((-0.5 * _v.y + 0.5) * h).toFixed(1)}px`);
  }
}
function setLabels(on) {
  labelsOn = !!on;
  labelLayer.classList.toggle('on', labelsOn);
  $('#labelsBtn').classList.toggle('on', labelsOn);
  if (labelsOn) updateLabels();
}

// ------------------------------------------------------------------ info card
function openInfo(key) {
  const d = INFO[key];
  if (!d) return;
  $('#infoKicker').textContent = d.kicker;
  $('#infoTitle').textContent = d.title;
  $('#infoIt').textContent = d.it;
  $('#infoDesc').textContent = d.desc;
  const dl = $('#infoStats');
  dl.innerHTML = '';
  for (const [k, v] of d.stats) {
    const wrap = document.createElement('div');
    wrap.innerHTML = `<dt>${k}</dt><dd>${v}</dd>`;
    dl.appendChild(wrap);
  }
  $('#infoCard').classList.add('on');
  for (let i = 0; i < LABELS.length; i++) labelEls[i].classList.toggle('active', LABELS[i].key === key);
}
function closeInfo() {
  $('#infoCard').classList.remove('on');
  for (const el of labelEls) el.classList.remove('active');
}

// ------------------------------------------------------------------ camera views
const VIEWS = {
  hero: { pos: [-1090, 190, 360], tgt: [-60, 78, -40] },
  deck: { pos: [-780, 69.25, 8.9], tgt: [200, 74, 0], floor: true },
  top: { pos: [-830, 255, 105], tgt: [-520, 168, 0] },
  under: { pos: [780, 9, 135], tgt: [560, 115, 4] },
  sunset: { pos: [1520, 44, 470], tgt: [100, 100, 30] },
  aerial: { pos: [-560, 1040, 1340], tgt: [160, 20, 20] },
};
function resolveView(name) {
  const v = VIEWS[name];
  const a = window.innerWidth / Math.max(1, window.innerHeight);
  let k = 1;
  if (a < 0.8) k = 1.6;
  else if (a < 1.05) k = 1.28;
  else if (a < 1.42) k = 1.1;
  const p = new THREE.Vector3(...v.pos);
  const t = new THREE.Vector3(...v.tgt);
  p.sub(t).multiplyScalar(k).add(t);
  if (a < 0.8 && name !== 'deck') {
    p.y -= 12;
    t.y -= 12;
  }
  if (v.floor && p.y < 69.0) {
    const d = 69.0 - p.y;
    p.y += d;
    t.y += d;
  }
  return { p, t };
}
let camAnim = null;
let currentView = 'hero';
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function setView(name, instant = false) {
  if (!VIEWS[name]) return;
  currentView = name;
  const { p, t } = resolveView(name);
  if (instant || prefersReducedMotion) {
    camera.position.copy(p);
    controls.target.copy(t);
    camAnim = null;
    controls.update();
  } else {
    camAnim = { t: 0, dur: 1.8, p0: camera.position.clone(), t0: controls.target.clone(), p1: p, t1: t };
  }
  document.querySelectorAll('.view-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
}

// ------------------------------------------------------------------ time-of-day modes
const MODES = {
  day: {
    sky: [0x1e5bb5, 0x6ea6de, 0xe3edf2],
    sunDir: [-0.45, 0.62, 0.52], sunCol: 0xfff2de, glow: 1.0,
    sun: { color: 0xfff2de, intensity: 3.2, shadow: true },
    hemi: [0xbfd9ff, 0x6b6552, 0.75],
    exposure: 1.0, fog: 0xc7dcec, fogD: 0.00024,
    floods: [0, 0], bloom: { strength: 0, radius: 0.7, threshold: 0.85 }, stars: 0,
    water: { sunCol: 0xfff0d8, deep: 0x082c40, shallow: 0x1a5c76, sky: 0x7fabcc, spec: 1.0, night: 0 },
  },
  dusk: {
    sky: [0x1a2350, 0xb94a6a, 0xff9a52],
    sunDir: [-0.86, 0.125, 0.42], sunCol: 0xffa45c, glow: 2.6,
    sun: { color: 0xff9c58, intensity: 3.4, shadow: true },
    hemi: [0xffb98a, 0x4a3a40, 0.5],
    exposure: 1.03, fog: 0xe8a27a, fogD: 0.00032,
    floods: [0.16, 0.1], bloom: { strength: 0.22, radius: 0.7, threshold: 0.84 }, stars: 0.06,
    water: { sunCol: 0xff8a4a, deep: 0x131a30, shallow: 0x4a3048, sky: 0xc47a66, spec: 2.2, night: 0.15 },
  },
  night: {
    sky: [0x02060f, 0x0a1630, 0x1a2a44],
    sunDir: [0.3, 0.5, 0.62], sunCol: 0x8fb0e8, glow: 0.3,
    sun: { color: 0x9fb8e8, intensity: 0.55, shadow: false },
    hemi: [0x32467a, 0x141822, 0.74],
    exposure: 1.38, fog: 0x081020, fogD: 0.0003,
    floods: [5.8, 2.6], bloom: { strength: 0.8, radius: 0.78, threshold: 0.58 }, stars: 0.95,
    water: { sunCol: 0x9fb8e8, deep: 0x041019, shallow: 0x0b2433, sky: 0x122242, spec: 0.5, night: 1.0 },
  },
};
const FOG_EXTRA = 0.00135;
const FOG_COL = { day: new THREE.Color(0xe4ecef), dusk: new THREE.Color(0xf0b48c), night: new THREE.Color(0x263750) };
let mode = 'day';
let fogOn = false;
let fogAmt = 0;
let bloomPass;
let trafficOn = true;
let autoRotateOn = false;
let fogColNow = new THREE.Color();

function setMode(name) {
  const cfg = MODES[name];
  if (!cfg) return;
  mode = name;
  document.body.dataset.mode = name;
  skyU.topColor.value.setHex(cfg.sky[0]);
  skyU.midColor.value.setHex(cfg.sky[1]);
  skyU.bottomColor.value.setHex(cfg.sky[2]);
  skyU.sunDir.value.set(...cfg.sunDir).normalize();
  skyU.sunCol.value.setHex(cfg.sunCol);
  skyU.sunAmt.value = cfg.glow;
  scene.fog.color.setHex(cfg.fog);
  scene.fog.density = cfg.fogD + fogAmt * FOG_EXTRA;
  renderer.toneMappingExposure = cfg.exposure;
  sun.color.setHex(cfg.sun.color);
  sun.intensity = cfg.sun.intensity;
  sun.castShadow = cfg.sun.shadow;
  sun.position.set(cfg.sunDir[0] * 1300, cfg.sunDir[1] * 1300, cfg.sunDir[2] * 1300);
  sun.target.position.set(0, 70, 0);
  hemi.color.setHex(cfg.hemi[0]);
  hemi.groundColor.setHex(cfg.hemi[1]);
  hemi.intensity = cfg.hemi[2];
  flood1.intensity = cfg.floods[0];
  flood2.intensity = cfg.floods[1];
  if (bloomPass) {
    bloomPass.strength = cfg.bloom.strength;
    bloomPass.radius = cfg.bloom.radius;
    bloomPass.threshold = cfg.bloom.threshold;
    bloomPass.enabled = cfg.bloom.strength > 0.01;
  }
  starMat.opacity = cfg.stars;
  stars.visible = cfg.stars > 0.02;
  const w = env.waterUniforms;
  w.uSunDir.value.set(...cfg.sunDir).normalize();
  w.uSunCol.value.setHex(cfg.water.sunCol);
  w.uDeep.value.setHex(cfg.water.deep);
  w.uShallow.value.setHex(cfg.water.shallow);
  w.uSky.value.setHex(cfg.water.sky);
  w.uSpec.value = cfg.water.spec;
  w.uNight.value = cfg.water.night;
  w.uFogColor.value.setHex(cfg.fog);
  fogMat.color.setHex(mode === 'night' ? 0x7286a8 : mode === 'dusk' ? 0xffd2b0 : 0xf3f6f8);
  applyLightingMaterials(mats, name);
  renderer.shadowMap.needsUpdate = true;
  document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === name));
  const hint = $('#clockHint');
  if (hint) hint.textContent = { day: '晴昼', dusk: '暮色', night: '夜幕' }[name];
}

// ------------------------------------------------------------------ toggles
function setAutoRotate(on) {
  autoRotateOn = !!on;
  $('#rotateBtn').classList.toggle('on', autoRotateOn);
}
function setFog(on) {
  fogOn = !!on;
  $('#fogBtn').classList.toggle('on', fogOn);
}
function setTraffic(on) {
  trafficOn = !!on;
  traffic.visible = trafficOn;
  $('#trafficBtn').classList.toggle('on', trafficOn);
}
function resetAll() {
  camAnim = null;
  setAutoRotate(false);
  setLabels(false);
  setFog(false);
  setTraffic(true);
  setView('hero');
  closeInfo();
}

// ------------------------------------------------------------------ post-processing
const composer = new EffectComposer(renderer);
composer.setPixelRatio(DPR);
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0, 0.7, 0.85);
bloomPass.enabled = false;
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// ------------------------------------------------------------------ picking
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let downPos = null;
let hoverDirty = false;
let lastPointer = null;
function pick(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ndc.x = ((cx - r.left) / r.width) * 2 - 1;
  ndc.y = -((cy - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const list = raycaster.intersectObjects(hits, false);
  return list.length ? list[0].object.userData.key : null;
}
canvas.addEventListener('pointerdown', (e) => {
  downPos = { x: e.clientX, y: e.clientY };
  camAnim = null;
  canvas.classList.add('grabbing');
});
window.addEventListener('pointerup', (e) => {
  canvas.classList.remove('grabbing');
  if (!downPos) return;
  const d = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  downPos = null;
  if (d > 6 || e.target !== canvas) return;
  const k = pick(e.clientX, e.clientY);
  if (k) openInfo(k);
  else closeInfo();
});
canvas.addEventListener('pointermove', (e) => {
  lastPointer = { x: e.clientX, y: e.clientY };
  hoverDirty = true;
});
canvas.addEventListener('pointerleave', () => {
  hoverDirty = false;
  lastPointer = null;
  canvas.style.cursor = '';
});
canvas.addEventListener('wheel', () => { camAnim = null; }, { passive: true });
function updateHover() {
  hoverDirty = false;
  if (!lastPointer || downPos) return;
  canvas.style.cursor = pick(lastPointer.x, lastPointer.y) ? 'pointer' : '';
}

// ------------------------------------------------------------------ UI wiring
document.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));
document.querySelectorAll('.view-btn').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));
$('#rotateBtn').addEventListener('click', () => setAutoRotate(!autoRotateOn));
$('#fogBtn').addEventListener('click', () => setFog(!fogOn));
$('#trafficBtn').addEventListener('click', () => setTraffic(!trafficOn));
$('#labelsBtn').addEventListener('click', () => setLabels(!labelsOn));
$('#resetBtn').addEventListener('click', resetAll);
$('#infoClose').addEventListener('click', closeInfo);
window.addEventListener('keydown', (e) => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') closeInfo();
  else if (k === 'n') setMode('night');
  else if (k === 'd') setMode('day');
  else if (k === 'g') setMode('dusk');
  else if (k === 'l') setLabels(!labelsOn);
  else if (k === 'f') setFog(!fogOn);
  else if (k === 't') setTraffic(!trafficOn);
  else if (k === 'r') resetAll();
  else if (k === ' ') { e.preventDefault(); setAutoRotate(!autoRotateOn); }
  else if (k >= '1' && k <= '6') setView(['hero', 'deck', 'top', 'under', 'sunset', 'aerial'][+k - 1]);
});
function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
}
window.addEventListener('resize', onResize);

// ------------------------------------------------------------------ intro state
setMode('day');
setTraffic(true);
setFog(false);
setLabels(false);
setAutoRotate(false);
setView('hero', true);

// ------------------------------------------------------------------ animation
const clock = new THREE.Clock();
let frames = 0;
let fpsTime = 0;
let elapsed = 0;
const fpsEl = $('#fps');
const tmpCol = new THREE.Color();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  const t = elapsed;

  if (camAnim) {
    camAnim.t += dt / camAnim.dur;
    const k = easeInOut(Math.min(1, camAnim.t));
    camera.position.lerpVectors(camAnim.p0, camAnim.p1, k);
    controls.target.lerpVectors(camAnim.t0, camAnim.t1, k);
    if (camAnim.t >= 1) camAnim = null;
  }
  controls.autoRotate = autoRotateOn && !camAnim && !prefersReducedMotion;
  controls.update();

  // traffic
  updateCars(dt);

  // ship & sailboat
  env.ship.position.z = ((t * 6.2 + 900) % 2900) - 1450;
  env.ship.position.y = 0.22 * Math.sin(t * 0.8);
  env.ship.rotation.z = 0.012 * Math.sin(t * 0.7);
  env.boat.position.z = 260 - ((t * 3.4) % 1400);
  env.boat.position.y = 0.24 * Math.sin(t * 1.35);
  env.boat.rotation.z = 0.06 * Math.sin(t * 1.1);
  env.boat.rotation.y = 0.12 * Math.sin(t * 0.35);

  // water & fog
  env.waterUniforms.uTime.value = t;
  fogAmt += ((fogOn ? 1 : 0) - fogAmt) * Math.min(1, dt * 1.4);
  const cfg = MODES[mode];
  scene.fog.density = cfg.fogD + fogAmt * FOG_EXTRA;
  fogColNow.copy(tmpCol.setHex(cfg.fog)).lerp(FOG_COL[mode], fogAmt * 0.75);
  scene.fog.color.copy(fogColNow);
  env.waterUniforms.uFogD.value = scene.fog.density;
  env.waterUniforms.uFogColor.value.copy(fogColNow);
  fogMat.opacity = fogAmt * 0.52;
  fogGroup.visible = fogAmt > 0.01;
  if (fogGroup.visible) {
    for (const s of fogSprites) {
      s.position.x += s.userData.spd * dt;
      if (s.position.x > 880) s.position.x = -880;
      s.position.y = s.userData.base + 3.5 * Math.sin(t * 0.25 + s.userData.base);
    }
  }
  // beacons pulse
  const kb = mode === 'night' ? 0.38 + 0.62 * (0.5 + 0.5 * Math.sin(t * 3.4)) : mode === 'dusk' ? 0.6 + 0.3 * Math.sin(t * 3.4) : 0.2;
  mats.beacon.color.setRGB(kb, kb * 0.12, kb * 0.08);

  if (hoverDirty) updateHover();
  updateLabels();
  composer.render();

  frames++;
  fpsTime += dt;
  if (fpsTime >= 0.5) {
    if (fpsEl) fpsEl.textContent = String(Math.round(frames / fpsTime));
    frames = 0;
    fpsTime = 0;
  }
}

renderer.shadowMap.needsUpdate = true;
composer.render();
requestAnimationFrame(() => {
  animate();
  const l = $('#loading');
  if (l) l.classList.add('hidden');
  window.__GG_READY__ = true;
});

function landStats() {
  let tris = 0; let meshes = 0; let instanced = 0; let instances = 0;
  scene.traverse((o) => {
    if (o.isMesh && o.geometry) {
      meshes++;
      const g = o.geometry;
      const tri = (g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3;
      if (o.isInstancedMesh) { instanced++; instances += o.count; tris += tri * o.count; } else tris += tri;
    }
  });
  return { triangles: Math.round(tris), meshes, instanced, instances };
}

window.ggDemo = {
  scene, camera, renderer, controls, mats, composer,
  setView, setMode, setLabels, setAutoRotate, setFog, setTraffic, openInfo, closeInfo,
  getMode: () => mode,
  getView: () => currentView,
  getFog: () => ({ on: fogOn, amt: fogAmt }),
  views: VIEWS,
  info: INFO,
  stats: () => ({
    ropes: bridge.ropes,
    cars: traffic.children[0].count,
    fogSprites: fogSprites.length,
    lamps: 2,
    hits: hits.length,
    triangles: landStats().triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    drawCalls: renderer.info.render.calls,
  }),
  landStats,
};
