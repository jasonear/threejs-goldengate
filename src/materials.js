import * as THREE from 'three';
import { cityTextures, steelPlateTexture } from './textures.js';

export function createMaterials() {
  const mat = (o) => new THREE.MeshStandardMaterial(o);
  const plate = steelPlateTexture();
  plate.repeat.set(3, 6);
  const orange = mat({ color: 0xc23e2c, map: plate, roughness: 0.62, metalness: 0.22, envMapIntensity: 0.5 });
  const orangeDark = mat({ color: 0x8e2c20, roughness: 0.66, metalness: 0.22, envMapIntensity: 0.45 });
  const orangePlain = mat({ color: 0xc4432f, roughness: 0.6, metalness: 0.24, envMapIntensity: 0.5 });
  const cable = mat({ color: 0xc13f2c, roughness: 0.52, metalness: 0.2, envMapIntensity: 0.45 });
  const rope = mat({ color: 0xc9482f, roughness: 0.6, metalness: 0.18, envMapIntensity: 0.4 });
  const steel = mat({ color: 0x2b3036, roughness: 0.48, metalness: 0.7, envMapIntensity: 0.7 });
  const concrete = mat({ color: 0xbcb7ab, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.3 });
  const concreteDark = mat({ color: 0x8f8b82, roughness: 0.94, metalness: 0.02, envMapIntensity: 0.3 });
  const asphalt = mat({ color: 0x2d3037, roughness: 0.88, metalness: 0.04, envMapIntensity: 0.3 });
  const sidewalk = mat({ color: 0xa8a297, roughness: 0.9, metalness: 0.02, envMapIntensity: 0.3 });
  const railing = mat({ color: 0xc4432f, roughness: 0.58, metalness: 0.25, envMapIntensity: 0.5 });

  // light-emitting (MeshBasic — colours are switched per mode in main.js)
  const lamp = new THREE.MeshBasicMaterial({ color: 0xb9b4aa });
  const beacon = new THREE.MeshBasicMaterial({ color: 0x5a1a14 });
  const headlight = new THREE.MeshBasicMaterial({ color: 0x8a8676 });
  const taillight = new THREE.MeshBasicMaterial({ color: 0x6a1d17 });

  // terrain uses vertex colours
  const terrain = mat({ vertexColors: true, roughness: 0.96, metalness: 0, envMapIntensity: 0.18 });
  const foliage = mat({ color: 0x34492f, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 });
  const trunk = mat({ color: 0x53422f, roughness: 0.95, metalness: 0, envMapIntensity: 0.2 });

  // distant San Francisco skyline (emissive windows)
  const cityMats = [];
  for (let i = 1; i <= 4; i++) {
    const { map, emissive } = cityTextures(i * 7 + 2);
    cityMats.push(
      mat({ map, roughness: 0.72, metalness: 0.18, envMapIntensity: 0.55, emissiveMap: emissive, emissive: new THREE.Color(0xffffff), emissiveIntensity: 0 })
    );
  }
  const cityRoof = mat({ color: 0x4a4f58, roughness: 0.85, metalness: 0.15, envMapIntensity: 0.4 });

  // ship / boat
  const hull = mat({ color: 0x7c2f25, roughness: 0.7, metalness: 0.15, envMapIntensity: 0.4 });
  const white = mat({ color: 0xe9e6df, roughness: 0.7, metalness: 0.05, envMapIntensity: 0.4 });
  const containers = [0xb33a2a, 0x2e6f8e, 0xd9a441, 0x3e7a4f, 0x8b8f95].map((c) => mat({ color: c, roughness: 0.8, metalness: 0.08, envMapIntensity: 0.35 }));

  return {
    orange, orangeDark, orangePlain, cable, rope, steel, concrete, concreteDark, asphalt, sidewalk, railing,
    lamp, beacon, headlight, taillight,
    terrain, foliage, trunk, cityMats, cityRoof, hull, white, containers,
  };
}

/** Apply time-of-day appearance to textures & basic materials. */
export function applyLightingMaterials(mats, mode) {
  const night = mode === 'night';
  const dusk = mode === 'dusk';
  mats.lamp.color.setHex(night ? 0xfff3d2 : dusk ? 0xffd9a0 : 0xa9a59c);
  mats.headlight.color.setHex(night ? 0xfff6dc : dusk ? 0xffe0b0 : 0x7c786c);
  mats.taillight.color.setHex(night ? 0xff2a1a : dusk ? 0xd93a22 : 0x5a1a14);
  for (const m of mats.cityMats) {
    m.emissiveIntensity = night ? 2.2 : dusk ? 0.55 : 0.0;
    m.color.setHex(night ? 0x8a94a6 : dusk ? 0xffd2ba : 0xc2c8cf);
  }
  mats.orange.color.setHex(night ? 0x84382c : dusk ? 0xffd0b4 : 0xffffff);
  mats.orangePlain.color.setHex(night ? 0x7a352b : dusk ? 0xffc8a8 : 0xc4432f);
  mats.orangeDark.color.setHex(night ? 0x5c2822 : dusk ? 0xe0a48a : 0x8e2c20);
  mats.railing.color.setHex(night ? 0x5a2c26 : dusk ? 0xffc8a8 : 0xc4432f);
  mats.cable.color.setHex(night ? 0x8a3e30 : dusk ? 0xffc0a0 : 0xc13f2c);
  mats.rope.color.setHex(night ? 0x763830 : dusk ? 0xf0b090 : 0xc9482f);
  mats.steel.color.setHex(night ? 0x2c3547 : dusk ? 0x6a5a52 : 0x2b3036);
  mats.concrete.color.setHex(night ? 0x3c4458 : dusk ? 0xffc9a6 : 0xbcb7ab);
  mats.concreteDark.color.setHex(night ? 0x323a4c : dusk ? 0xd9a986 : 0x8f8b82);
  mats.terrain.color.setHex(night ? 0x4a5670 : dusk ? 0xffd9bc : 0xffffff);
  mats.foliage.color.setHex(night ? 0x1c2a26 : dusk ? 0x5a5236 : 0x34492f);
  mats.asphalt.color.setHex(night ? 0x20242c : dusk ? 0x4a3f3c : 0x2d3037);
  mats.sidewalk.color.setHex(night ? 0x666c7e : dusk ? 0xffd9bc : 0xa8a297);
  mats.hull.color.setHex(night ? 0x3a2420 : dusk ? 0xd9a088 : 0xffffff);
  mats.white.color.setHex(night ? 0x6a7286 : dusk ? 0xffd8c0 : 0xffffff);
}
