import * as THREE from 'three';

export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function canvasTex(w, h, draw, { clamp = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Soft ocean-fog bank sprite (white puffs, transparent background). */
export function fogTexture() {
  const r = rng(9);
  return canvasTex(512, 256, (ctx, w, h) => {
    for (let i = 0; i < 34; i++) {
      const x = 50 + r() * (w - 100);
      const y = h * (0.38 + r() * 0.34);
      const rad = 40 + r() * 74;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
      g.addColorStop(0, `rgba(255,255,255,${0.16 + r() * 0.2})`);
      g.addColorStop(0.55, `rgba(255,255,255,${0.05 + r() * 0.08})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
}

const CITY_PALETTE = [
  ['#6f7684', '#575d6a'],
  ['#8d8b86', '#6d6a64'],
  ['#5d6777', '#454e5e'],
  ['#9a9188', '#77706a'],
  ['#7a7f88', '#5e636c'],
];

/** High-rise facade: daytime map + night-time lit-window emissive map. */
export function cityTextures(seed = 1) {
  const r = rng(seed * 53 + 11);
  const [base, dark] = CITY_PALETTE[seed % CITY_PALETTE.length];
  const W = 128;
  const H = 256;
  const cols = 9;
  const rows = 26;
  const wins = [];
  const map = canvasTex(W, H, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, base);
    g.addColorStop(1, dark);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const cw = w / cols;
    const rh = h / rows;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = i * cw + cw * 0.18;
        const y = j * rh + rh * 0.22;
        const ww = cw * 0.64;
        const wh = rh * 0.56;
        ctx.fillStyle = r() > 0.3 ? '#2b3445' : '#3a4a63';
        ctx.fillRect(x, y, ww, wh);
        wins.push({ x, y, ww, wh, on: r() < 0.34, warm: r() });
      }
    }
  });
  const emissive = canvasTex(W, H, (ctx, w, h) => {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    for (const wd of wins) {
      if (!wd.on) continue;
      ctx.fillStyle = wd.warm > 0.45 ? '#ffd58a' : '#fff1cf';
      ctx.globalAlpha = 0.55 + r() * 0.45;
      ctx.fillRect(wd.x, wd.y, wd.ww, wd.wh);
    }
    ctx.globalAlpha = 1;
  });
  return { map, emissive };
}

/** Painted steel plate texture for the bridge towers (subtle rivet bands). */
export function steelPlateTexture(seed = 3) {
  const r = rng(seed);
  return canvasTex(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#c4432f';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) {
      ctx.fillStyle = 'rgba(60,16,10,0.22)';
      ctx.fillRect(0, y, w, 1.5);
      ctx.fillStyle = 'rgba(255,170,140,0.10)';
      ctx.fillRect(0, y + 2, w, 1.2);
      for (let x = 2; x < w; x += 8) {
        ctx.fillStyle = 'rgba(50,14,10,0.28)';
        ctx.fillRect(x + (y % 32 ? 0 : 4), y + 5, 1.6, 1.6);
      }
    }
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = r() > 0.5 ? `rgba(255,190,160,${r() * 0.07})` : `rgba(50,10,8,${r() * 0.09})`;
      ctx.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3);
    }
  }, { clamp: false });
}
