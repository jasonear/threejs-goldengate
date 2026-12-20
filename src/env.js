import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { rng } from './textures.js';

function noise(x, z) {
  return Math.sin(x * 0.011 + z * 0.017) * 0.5 + Math.sin(x * 0.027 - z * 0.009 + 1.7) * 0.3 + Math.sin(z * 0.041 + x * 0.013 + 0.4) * 0.2;
}
function corridor(z, a, b) {
  const t = Math.min(1, Math.max(0, (Math.abs(z) - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
/** Terrain height (metres) at world (x, z).  West = Marin Headlands, east = San Francisco. */
export function terrainH(x, z) {
  let h = 0;
  if (x < -880) {
    const t = Math.min(1, (-x - 880) / 950);
    const s = t * t * (3 - 2 * t);
    const ridge = 112 + 52 * Math.sin(z * 0.0042 + 1.2) + 36 * Math.sin(z * 0.0091 + 0.3) + 24 * Math.sin(z * 0.019 + x * 0.002);
    h = s * (ridge * (0.7 + 0.3 * corridor(z, 55, 270)) + 16 * noise(x, z));
  } else if (x > 960) {
    const t = Math.min(1, (x - 960) / 1100);
    const s = t * t * (3 - 2 * t);
    const ridge = 46 + 24 * Math.sin(z * 0.0045 + 0.5) + 14 * Math.sin(z * 0.011);
    h = s * (ridge * (0.55 + 0.45 * corridor(z, 70, 320)) + 11 * noise(x, z));
  }
  return Math.max(0, h);
}

export function buildEnvironment(mats) {
  const group = new THREE.Group();
  group.name = 'environment';
  const rand = rng(1937);

  // ============================================================ terrain
  {
    const seg = 190;
    const geo = new THREE.PlaneGeometry(6400, 6400, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const dry = new THREE.Color(0x8f7a45);
    const brush = new THREE.Color(0x4e5c37);
    const dark = new THREE.Color(0x2f4029);
    const rock = new THREE.Color(0x6f6559);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainH(x, z);
      pos.setY(i, h > 0.35 ? h : -2.2);
      const n1 = noise(x * 1.9 + 40, z * 1.9 - 13);
      const n2 = noise(x * 4.3, z * 4.3);
      const n = Math.max(0, Math.min(1, 0.5 + n1 * 0.55 + n2 * 0.25));
      c.copy(dry).lerp(brush, Math.min(1, Math.max(0, n * 1.4 - 0.15)));
      if (n > 0.72) c.lerp(dark, (n - 0.72) * 2.6);
      if (h < 14) c.lerp(rock, (14 - h) / 14 * 0.85);
      // San Francisco side slightly cooler & greener
      if (x > 960) c.lerp(brush, 0.25);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mats.terrain);
    m.name = 'terrain';
    m.receiveShadow = true;
    group.add(m);
  }

  // ============================================================ water (custom shader)
  const waterUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.45, 0.62, 0.52).normalize() },
    uSunCol: { value: new THREE.Color(0xffe8c8) },
    uDeep: { value: new THREE.Color(0x0c3a4e) },
    uShallow: { value: new THREE.Color(0x2f7f96) },
    uSky: { value: new THREE.Color(0x9ec7df) },
    uSpec: { value: 1.2 },
    uFogColor: { value: new THREE.Color(0xc7dcec) },
    uFogD: { value: 0.00028 },
    uNight: { value: 0.0 },
  };
  const waterMat = new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      varying vec3 vW;
      uniform float uTime, uSpec, uFogD, uNight;
      uniform vec3 uSunDir, uSunCol, uDeep, uShallow, uSky, uFogColor;
      void main(){
        vec2 p = vW.xz; float t = uTime;
        // layered swell + chop
        float a1 = p.x*0.06 + t*0.9, a2 = p.y*0.075 - t*1.15, a3 = (p.x - p.y)*0.031 + t*0.6, a4 = p.x*0.17 + p.y*0.11 + t*2.2;
        vec2 g = vec2(0.5*0.06*cos(a1) + 0.55*0.031*cos(a3) + 0.16*0.17*cos(a4), 0.45*0.075*cos(a2) - 0.55*0.031*cos(a3) + 0.16*0.11*cos(a4));
        vec3 n = normalize(vec3(-g.x*4.5, 1.0, -g.y*4.5));
        vec3 V = normalize(cameraPosition - vW);
        vec3 L = normalize(uSunDir);
        float fres = pow(1.0 - max(dot(n, V), 0.0), 4.0);
        vec3 base = mix(uDeep, uShallow, 0.32 + 0.26*sin(p.x*0.008 + p.y*0.011 + 1.0));
        vec3 col = mix(base, uSky, clamp(0.08 + 0.5*fres, 0.0, 1.0));
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(n, H), 0.0), 240.0) * 3.4 + pow(max(dot(n, H), 0.0), 30.0) * 0.12;
        col += uSunCol * spec * uSpec;
        // night city / bridge glints
        if(uNight > 0.01){
          float band = 0.5 + 0.5*sin(p.y*0.02 + sin(p.x*0.004)*3.0 + t*0.25);
          float rip = pow(max(0.0, sin(p.x*0.06 + p.y*0.03 + t*0.9)), 6.0);
          col += vec3(1.0, 0.62, 0.34) * (0.022 + 0.05*band*rip) * uNight;
        }
        float d = length(cameraPosition - vW);
        float f = 1.0 - exp(-d*d*uFogD*uFogD);
        col = mix(col, uFogColor, clamp(f, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.12;
  water.name = 'water';
  group.add(water);

  // ============================================================ trees on the hills
  {
    const trunk = new THREE.CylinderGeometry(0.22, 0.38, 3.2, 6).translate(0, 1.6, 0);
    const c1 = new THREE.ConeGeometry(2.3, 8.0, 7).translate(0, 6.2, 0);
    const c2 = new THREE.ConeGeometry(1.75, 5.2, 7).translate(0, 10.0, 0);
    const c3 = new THREE.SphereGeometry(2.2, 7, 6).scale(1, 0.7, 1).translate(0, 4.4, 0);
    const fol = mergeGeometries([c1.toNonIndexed(), c2.toNonIndexed(), c3.toNonIndexed()], false);
    const N = 520;
    const inst = new THREE.InstancedMesh(fol, mats.foliage, N);
    const trunks = new THREE.InstancedMesh(trunk, mats.trunk, N);
    const dummy = new THREE.Object3D();
    let n = 0;
    let guard = 0;
    while (n < N && guard++ < 8000) {
      const side = rand() < 0.56 ? -1 : 1;
      let x, z;
      if (side < 0) { x = -900 - rand() * 1350; z = (rand() - 0.5) * 1900; }
      else { x = 1000 + rand() * 1500; z = (rand() - 0.5) * 1900; if (x > 1700 && z > 40 && z < 1150) continue; }
      const h = terrainH(x, z);
      if (h < 4) continue;
      // clustering: skip some by noise
      if (noise(x * 3.1, z * 3.1) < -0.15) continue;
      const s = 0.7 + rand() * 1.15;
      dummy.position.set(x, h - 0.4, z);
      dummy.rotation.set(0, rand() * 6.28, 0);
      dummy.scale.set(s, s * (0.9 + rand() * 0.35), s);
      dummy.updateMatrix();
      inst.setMatrixAt(n, dummy.matrix);
      trunks.setMatrixAt(n, dummy.matrix);
      n++;
    }
    inst.count = n;
    trunks.count = n;
    inst.instanceMatrix.needsUpdate = true;
    trunks.instanceMatrix.needsUpdate = true;
    inst.name = 'trees';
    trunks.name = 'tree-trunks';
    group.add(inst, trunks);
  }

  // ============================================================ San Francisco skyline
  {
    const r = rng(415);
    const city = new THREE.Group();
    city.name = 'sf-skyline';
    const matFor = (i) => mats.cityMats[i % mats.cityMats.length];
    const addB = (x, z, w, h, d, i, ry = 0) => {
      const base = terrainH(x, z) - 1.5;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [matFor(i), matFor(i), mats.cityRoof, matFor(i), matFor(i), matFor(i)]);
      m.position.set(x, base + h / 2, z);
      m.rotation.y = ry;
      m.name = 'sf-building';
      city.add(m);
    };
    // downtown cluster (south-east of the bridge, seen behind the south tower from Marin)
    const towers = [
      [1850, 250, 46, 205, 46], [1950, 420, 42, 262, 42], [2050, 300, 46, 288, 46], [2150, 480, 44, 228, 44], [2240, 330, 44, 172, 44],
      [2000, 610, 40, 172, 40], [2320, 560, 48, 192, 48], [2430, 400, 42, 152, 42], [1890, 560, 40, 142, 40], [2510, 650, 46, 142, 46],
      [2350, 760, 44, 150, 44], [1800, 420, 38, 130, 38], [2100, 760, 44, 160, 44], [2600, 520, 46, 136, 46],
    ];
    towers.forEach(([x, z, w, h, d], i) => addB(x, z, w, h, d, i));
    // low-rise fabric filling the city
    for (let i = 0; i < 48; i++) {
      const x = 1700 + r() * 960;
      const z = 110 + r() * 1000;
      let skip = false;
      for (const t of towers) if (Math.abs(x - t[0]) < 52 && Math.abs(z - t[1]) < 52) skip = true;
      if (skip) continue;
      const h = 26 + r() * 66;
      addB(x, z, 26 + r() * 26, h, 26 + r() * 26, Math.floor(r() * 4));
    }
    // Transamerica-like pyramid
    {
      const x = 2030, z = 210, base = terrainH(x, z) - 1.5;
      const b = new THREE.Mesh(new THREE.BoxGeometry(34, 175, 34), matFor(2));
      b.position.set(x, base + 85, z);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(24, 76, 4), mats.cityRoof);
      cone.position.set(x, base + 170 + 38, z);
      cone.rotation.y = Math.PI / 4;
      city.add(b, cone);
    }
    // rounded tower (Salesforce-like)
    {
      const x = 2190, z = 470, base = terrainH(x, z) - 1.5;
      const t = new THREE.Mesh(new THREE.CylinderGeometry(17, 23, 286, 14), matFor(1));
      t.position.set(x, base + 134, z);
      city.add(t);
    }
    group.add(city);
  }

  // ============================================================ container ship & sailboat
  const ship = new THREE.Group();
  ship.name = 'container-ship';
  {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(19, 9, 98), mats.hull);
    hull.position.y = 3.0;
    ship.add(hull);
    const bow = new THREE.Mesh(new THREE.CylinderGeometry(9.5, 1.5, 16, 10, 1), mats.hull);
    bow.scale.set(1, 0.95, 1); bow.rotation.x = Math.PI / 2; bow.position.set(0, 3.0, 56);
    ship.add(bow);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(18, 0.6, 92), mats.steel);
    deck.position.y = 7.6;
    ship.add(deck);
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 3; col++) {
        for (let hi = 0; hi < 2; hi++) {
          if ((row === 4 || row === 5) && hi === 1) continue;
          const c = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.7, 9.6), mats.containers[(row + col * 2 + hi * 3) % mats.containers.length]);
          c.position.set(-5.9 + col * 5.9, 9.3 + hi * 2.8, -30 + row * 10.4);
          ship.add(c);
        }
      }
    }
    const house = new THREE.Mesh(new THREE.BoxGeometry(15, 13, 11), mats.white);
    house.position.set(0, 14.5, -39);
    ship.add(house);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(17, 2.2, 6), mats.white);
    bridge.position.set(0, 19.6, -36);
    ship.add(bridge);
    const funnel = new THREE.Mesh(new THREE.BoxGeometry(4.6, 6, 4.6), mats.orangeDark);
    funnel.position.set(0, 22, -42);
    ship.add(funnel);
    ship.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    ship.position.set(150, 0, 300);
    group.add(ship);
  }
  const boat = new THREE.Group();
  boat.name = 'sailboat';
  {
    const sailMat = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: 0.8, side: THREE.DoubleSide, envMapIntensity: 0.3 });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.1, 10), mats.white);
    hull.position.y = 0.6;
    boat.add(hull);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 12, 6), mats.steel);
    mast.position.set(0, 6.6, 0.4);
    boat.add(mast);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.0, 0.6, 0, 12.0, 0.6, 0, 2.2, 5.2, 0, 2.0, 0.4, 0, 11.4, -4.6, 0, 2.1, -4.9], 3));
    sg.computeVertexNormals();
    boat.add(new THREE.Mesh(sg, sailMat));
    boat.position.set(-170, 0, 120);
    group.add(boat);
  }

  return { group, water, waterUniforms, ship, boat };
}
