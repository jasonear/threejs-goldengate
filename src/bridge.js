import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const BR = {
  TOWER_X: 640,
  ANCH_X: 985,
  CABLE_Z: 12.7,
  DECK_Y: 67.3,
  ROAD_HW: 8.2,
  DECK_HW: 9.72,
  TOWER_TOP: 227,
  SADDLE_Y: 229.5,
  LOW_Y: 80,
  ANCH_Y: 60,
  TRUSS_BOT: 58.7,
  HANGER_STEP: 15.5,
  APPROACH_END: 1368,
};

/** Height of the main / side-span cable above water at |x| = ax. */
export function cableY(ax) {
  const { TOWER_X: T, ANCH_X: A, SADDLE_Y: S, LOW_Y: L, ANCH_Y: B } = BR;
  if (ax <= T) return L + (S - L) * (ax / T) ** 2;
  if (ax <= A) return B + (S - B) * ((ax - A) / (T - A)) ** 2;
  return null;
}

class MB {
  constructor() { this.b = new Map(); }
  add(k, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (!this.b.has(k)) this.b.set(k, []);
    let gg = g.index ? g.toNonIndexed() : g.clone();
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2));
    gg.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1)));
    this.b.get(k).push(gg);
    return this;
  }
  build(mats, parent, name = 'bridge', cast = true) {
    for (const [k, list] of this.b) {
      const g = mergeGeometries(list, false);
      list.forEach((x) => x.dispose());
      const m = new THREE.Mesh(g, mats[k]);
      m.castShadow = cast && !['lamp', 'headlight', 'taillight', 'beacon'].includes(k);
      m.receiveShadow = true;
      m.name = `${name}-${k}`;
      parent.add(m);
    }
  }
}

function addTower(mb, x, sx) {
  // concrete pier & fender
  const pier = new THREE.CylinderGeometry(25.5, 28.5, 16, 30);
  pier.scale(0.56, 1, 1);
  mb.add('concreteDark', pier, x, 8, 0);
  const cap = new THREE.CylinderGeometry(24.5, 25.5, 1.6, 30);
  cap.scale(0.58, 1, 1);
  mb.add('concrete', cap, x, 16.6, 0);
  for (const s of [-1, 1]) {
    const z = s * 13.1;
    // Art-Deco stepped shaft
    const secs = [
      [15, 60, 12.6, 8.2],
      [60, 69.5, 11.8, 7.6],
      [69.5, 150, 11.0, 7.2],
      [150, 196, 10.0, 6.6],
      [196, 214, 9.0, 6.0],
      [214, 227, 8.2, 5.4],
    ];
    for (const [y0, y1, w, d] of secs) {
      const h = y1 - y0;
      const mid = (y0 + y1) / 2;
      mb.add('orange', new THREE.BoxGeometry(w, h, d), x, mid, z);
      // vertical fluting ribs on the bridge-facing faces
      for (const fx of [-1, 1]) {
        for (const t of [-0.32, 0, 0.32]) {
          mb.add('orangePlain', new THREE.BoxGeometry(0.5, h - 0.5, d * 0.15), x + fx * (w / 2 + 0.2), mid, z + t * d);
        }
      }
      // ribs on the lateral faces
      for (const fz of [-1, 1]) {
        for (const t of [-0.3, 0.3]) {
          mb.add('orangePlain', new THREE.BoxGeometry(w * 0.13, h - 0.5, 0.45), x + t * w, mid, z + fz * (d / 2 + 0.18));
        }
      }
    }
    // horizontal band courses
    for (const [yy, w, d] of [[15.2, 13.6, 9.2], [60, 12.8, 8.4], [150, 10.9, 7.4], [196, 9.9, 6.8], [214, 9.1, 6.2], [227, 8.8, 6.0]]) {
      mb.add('orangeDark', new THREE.BoxGeometry(w, 0.8, d), x, yy, z);
    }
  }
  // portal cross struts above the roadway
  for (const [yc, h, d] of [[86, 6.6, 5.2], [111, 6.2, 4.8], [136.5, 6.0, 4.4], [160.5, 5.6, 4.0], [183, 5.4, 3.8], [203.5, 5.0, 3.6], [219, 5.8, 4.4]]) {
    mb.add('orange', new THREE.BoxGeometry(d, h, 26.2), x, yc, 0);
    for (const e of [-1, 1]) {
      mb.add('orangeDark', new THREE.BoxGeometry(d + 0.7, 0.55, 24), x, yc + e * (h / 2 - 0.28), 0);
    }
    mb.add('orangePlain', new THREE.BoxGeometry(d + 0.55, h - 1.1, 1.1), x, yc, 0);
    // stepped haunches at the strut / leg junction
    for (const s of [-1, 1]) {
      mb.add('orangeDark', new THREE.BoxGeometry(d + 0.3, h * 0.55, 1.8), x, yc, s * 7.4);
    }
  }
  // crown
  mb.add('orangeDark', new THREE.BoxGeometry(9.8, 2.4, 36.4), x, 224.6, 0);
  mb.add('orangePlain', new THREE.BoxGeometry(9.0, 1.3, 26.5), x, 226.5, 0);
  // steel cable saddles + aircraft beacons on each leg
  for (const s of [-1, 1]) {
    mb.add('steel', new THREE.BoxGeometry(5.4, 2.8, 3.0), x, 228.4, s * BR.CABLE_Z);
    mb.add('steel', new THREE.BoxGeometry(6.2, 0.6, 3.8), x, 227.2, s * BR.CABLE_Z);
    mb.add('beacon', new THREE.SphereGeometry(0.62, 10, 8), x, 230.6, s * BR.CABLE_Z);
    mb.add('steel', new THREE.CylinderGeometry(0.1, 0.14, 0.9, 6), x, 230.0, s * BR.CABLE_Z);
  }
}

export function buildBridge(mats) {
  const group = new THREE.Group();
  group.name = 'golden-gate-bridge';
  const mb = new MB();
  const { TOWER_X: T, ANCH_X: A, CABLE_Z: cz, DECK_Y: dy, ROAD_HW: rhw, DECK_HW: dhw, SADDLE_Y: S, ANCH_Y: B, HANGER_STEP: step, APPROACH_END: AE, TRUSS_BOT: tb } = BR;

  // ---------- towers & anchorages
  addTower(mb, -T, -1);
  addTower(mb, T, 1);
  for (const s of [-1, 1]) {
    const ax = s * 996;
    mb.add('concrete', new THREE.BoxGeometry(30, 66, 42), ax, 33, 0);
    mb.add('concreteDark', new THREE.BoxGeometry(32, 2.4, 44), ax, 67, 0);
    mb.add('orange', new THREE.BoxGeometry(13, 13, 35), s * 989, 58.5, 0);
    mb.add('orangeDark', new THREE.BoxGeometry(14, 1.4, 36.4), s * 989, 65.6, 0);
    for (const z of [-cz, cz]) {
      mb.add('steel', new THREE.BoxGeometry(5.4, 3.2, 3.0), s * 985.5, 61.6, z);
    }
  }

  // ---------- main cables (two catenary-like tubes) + cable bands
  for (const z of [-cz, cz]) {
    const pts = [];
    for (let x = -A; x <= A; x += 8.6) pts.push(new THREE.Vector3(x, cableY(Math.abs(x)), z));
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 280, 0.52, 8, false);
    mb.add('cable', tube, 0, 0, 0);
  }
  // cable bands
  for (let x = -899; x <= 899.1; x += step) {
    const y = cableY(Math.abs(x));
    for (const z of [-cz, cz]) {
      const band = new THREE.CylinderGeometry(0.74, 0.74, 1.5, 10);
      band.rotateZ(Math.PI / 2 - 0);
      // orient along the local cable slope
      const sl = (cableY(Math.abs(x + 2)) - cableY(Math.abs(x - 2))) / 4;
      const g = new THREE.CylinderGeometry(0.74, 0.74, 1.5, 10);
      g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.PI / 2 + Math.atan(sl))), new THREE.Vector3(1, 1, 1)));
      mb.add('orangeDark', g);
    }
  }

  // ---------- suspender ropes (InstancedMesh) + outrigger floor beams
  const ropeGeo = new THREE.CylinderGeometry(0.065, 0.065, 1, 6);
  const ropePos = [];
  for (let x = -899; x <= 899.1; x += step) {
    const top = cableY(Math.abs(x)) - 0.55;
    const bot = 66.45;
    if (bot >= top) continue;
    for (const s of [-1, 1]) {
      ropePos.push([x, (top + bot) / 2, s * (cz - 0.55), top - bot]);
      ropePos.push([x, (top + bot) / 2, s * (cz + 0.55), top - bot]);
      // outrigger / floor beam
      mb.add('orange', new THREE.BoxGeometry(0.62, 1.0, 29.5), x, 65.95, 0);
      // small rope socket
      mb.add('orangeDark', new THREE.BoxGeometry(0.4, 0.5, 1.9), x, 66.3, s * cz);
    }
  }
  const ropes = new THREE.InstancedMesh(ropeGeo, mats.rope, ropePos.length);
  const dm = new THREE.Object3D();
  ropePos.forEach(([x, y, z, len], i) => {
    dm.position.set(x, y, z);
    dm.rotation.set(0, 0, 0);
    dm.scale.set(1.3, len, 1.3);
    dm.updateMatrix();
    ropes.setMatrixAt(i, dm.matrix);
  });
  ropes.instanceMatrix.needsUpdate = true;
  ropes.castShadow = true;
  ropes.name = 'suspender-ropes';
  group.add(ropes);

  // ---------- roadway, pavements, railings (full length)
  const L = AE * 2;
  mb.add('asphalt', new THREE.BoxGeometry(L, 0.6, rhw * 2), 0, dy - 0.3, 0);
  mb.add('sidewalk', new THREE.BoxGeometry(L, 0.05, 0.24), 0, dy + 0.02, 0); // centre line
  for (const s of [-1, 1]) {
    mb.add('sidewalk', new THREE.BoxGeometry(L, 0.72, 1.5), 0, dy + 0.03, s * (rhw + 0.75));
    mb.add('orangeDark', new THREE.BoxGeometry(L, 0.3, 0.2), 0, dy - 0.18, s * (dhw + 0.06));
    // railing posts, rails
    const zr = s * dhw;
    for (let x = -AE + 4; x <= AE - 4; x += 3.4) {
      mb.add('railing', new THREE.BoxGeometry(0.15, 1.35, 0.15), x, dy + 0.75, zr);
    }
    for (const [yy, th, hh] of [[dy + 1.42, 0.14, 0.18], [dy + 0.95, 0.07, 0.08], [dy + 0.55, 0.07, 0.08]]) {
      mb.add('railing', new THREE.BoxGeometry(L, th, hh), 0, yy, zr);
    }
    // lamp posts on the pavement
    for (let x = -1320; x <= 1320; x += 48) {
      mb.add('steel', new THREE.CylinderGeometry(0.09, 0.13, 5.2, 8), x, dy + 0.4 + 2.6, s * 9.25);
      mb.add('steel', new THREE.BoxGeometry(0.1, 0.1, 1.0), x, dy + 5.55, s * 8.8);
      mb.add('steel', new THREE.BoxGeometry(0.5, 0.14, 0.82), x, dy + 5.62, s * 8.42);
      mb.add('lamp', new THREE.BoxGeometry(0.4, 0.12, 0.68), x, dy + 5.51, s * 8.42);
    }
  }

  // ---------- stiffening truss under the suspended span (both sides)
  const xs = [];
  for (let x = -976.5; x <= 976.51; x += step) xs.push(x);
  const zt = cz - 2.75; // truss plane (just outside the deck edge)
  for (const s of [-1, 1]) {
    const z = s * zt;
    mb.add('orange', new THREE.BoxGeometry(1960, 0.95, 0.95), 0, 66.55, z); // top chord
    mb.add('orange', new THREE.BoxGeometry(1960, 1.0, 0.95), 0, 59.2, z); // bottom chord
    for (let i = 0; i < xs.length; i++) {
      mb.add('orange', new THREE.BoxGeometry(0.55, 7.0, 0.6), xs[i], 63.05, z);
      if (i > 0) {
        const dx = xs[i] - xs[i - 1];
        const dyT = 6.9;
        const len = Math.hypot(dx, dyT);
        const sign = i % 2 ? 1 : -1;
        mb.add('orangePlain', new THREE.BoxGeometry(0.45, len, 0.55), (xs[i] + xs[i - 1]) / 2, 63.0, z, 0, 0, sign * -Math.atan2(dx, dyT));
      }
    }
  }
  // lateral struts between the two truss planes
  for (let x = -976.5; x <= 976.51; x += step * 2) {
    mb.add('orangeDark', new THREE.BoxGeometry(0.4, 0.55, zt * 2), x, tb - 0.1, 0);
  }

  // ---------- approach viaducts + piers
  for (const s of [-1, 1]) {
    mb.add('orange', new THREE.BoxGeometry(388, 6.4, 20.6), s * 1179, 62.2, 0);
    mb.add('orangeDark', new THREE.BoxGeometry(388, 0.5, 21.4), s * 1179, 59.0, 0);
    for (const px of [1048, 1114, 1180, 1246, 1312, 1372]) {
      mb.add('concreteDark', new THREE.BoxGeometry(4.2, 58.6, 15.5), s * px, 29.3, 0);
      mb.add('concrete', new THREE.BoxGeometry(7.0, 1.8, 18.5), s * px, 58.4, 0);
    }
    // abutment on land
    mb.add('concrete', new THREE.BoxGeometry(10, 10, 26), s * 1388, 58.2, 0);
  }
  // transverse deck trusses between chairs every 15.5 m in suspended span
  for (let x = -976.5; x <= 976.51; x += step) {
    mb.add('orangePlain', new THREE.BoxGeometry(0.4, 0.5, zt * 2), x, 59.45, 0);
  }

  mb.build(mats, group, 'bridge', true);

  // ---------- shared meshes for lamps & beacons (kept separate to toggle/pulse)
  const lampGlow = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8), mats.lamp);
  // (the merged 'lamp' boxes are already bright; small glow spheres skipped for perf)

  return { group, ropes: ropes.count };
}
