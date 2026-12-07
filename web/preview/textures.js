// Procedural material textures drawn on <canvas>: no image files needed.
// Each generator returns three canvases: colour, roughness (grey) and bump (grey).
// Used by flower3d.js; kept free of three.js so it can be tested on its own.

// ---------- noise ----------
function hash(x, y, seed) {
  let h = (x * 374761393 + y * 668265263 + seed * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function smooth(t) { return t * t * (3 - 2 * t); }
// tileable value noise: period p in grid cells
function vnoise(x, y, p, seed) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = smooth(x - xi), yf = smooth(y - yi);
  const w = (a) => ((a % p) + p) % p;
  const a = hash(w(xi), w(yi), seed), b = hash(w(xi + 1), w(yi), seed);
  const c = hash(w(xi), w(yi + 1), seed), d = hash(w(xi + 1), w(yi + 1), seed);
  return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
}
// fractal noise in 0..1, tileable over the unit square
export function fbm(u, v, base = 4, octaves = 5, seed = 1) {
  let sum = 0, amp = 0.5, norm = 0, f = base;
  for (let o = 0; o < octaves; o++) {
    sum += amp * vnoise(u * f, v * f, f, seed + o * 17);
    norm += amp; amp *= 0.5; f *= 2;
  }
  return sum / norm;
}

function hexRgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}
const clamp = (x, a = 0, b = 255) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;

// Fill three canvases pixel by pixel. fn(u, v) -> { c: [r,g,b] | shade, r: 0..1, b: 0..1 }
function paint(size, fn) {
  const make = () => { const cv = document.createElement("canvas"); cv.width = cv.height = size; return cv; };
  const cc = make(), rc = make(), bc = make();
  const ci = cc.getContext("2d").createImageData(size, size);
  const ri = rc.getContext("2d").createImageData(size, size);
  const bi = bc.getContext("2d").createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      const s = fn(x / size, y / size);
      ci.data[o] = clamp(s.c[0]); ci.data[o + 1] = clamp(s.c[1]); ci.data[o + 2] = clamp(s.c[2]); ci.data[o + 3] = 255;
      const r = clamp(s.r * 255), b = clamp(s.b * 255);
      ri.data[o] = ri.data[o + 1] = ri.data[o + 2] = r; ri.data[o + 3] = 255;
      bi.data[o] = bi.data[o + 1] = bi.data[o + 2] = b; bi.data[o + 3] = 255;
    }
  }
  cc.getContext("2d").putImageData(ci, 0, 0);
  rc.getContext("2d").putImageData(ri, 0, 0);
  bc.getContext("2d").putImageData(bi, 0, 0);
  return { colour: cc, roughness: rc, bump: bc };
}

const shade = (rgb, k) => rgb.map((c) => c * k);

// Cellular (Voronoi) distance to cell edge, tileable. Used for crackle glaze.
function crackle(u, v, cells, seed) {
  const x = u * cells, y = v * cells, xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j;
    const wx = ((cx % cells) + cells) % cells, wy = ((cy % cells) + cells) % cells;
    const px = cx + hash(wx, wy, seed), py = cy + hash(wx, wy, seed + 7);
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return f2 - f1;          // ~0 on an edge
}

// ---------- generators ----------
const GENERATORS = {
  plaster(rgb, r) {            // painted / plaster: almost flat, faint mottling
    return (u, v) => {
      const n = fbm(u, v, 8, 5, 3);
      return { c: shade(rgb, 0.97 + 0.05 * n), r: r + 0.05 * (n - 0.5), b: 0.5 + 0.25 * fbm(u, v, 64, 2, 9) };
    };
  },
  marble(rgb, r) {              // soft clouding + thin ridged veins
    const vein = [118, 118, 122];
    return (u, v) => {
      const cloud = fbm(u, v, 3, 5, 2);
      const ridge = 1 - Math.abs(2 * fbm(u + 0.3 * cloud, v, 2, 7, 5) - 1);
      const ridge2 = 1 - Math.abs(2 * fbm(u, v + 0.2 * cloud, 4, 6, 6) - 1);
      const t = Math.pow(ridge, 26) * 0.85 + Math.pow(ridge2, 40) * 0.4;
      const base = shade(rgb, 0.95 + 0.07 * cloud);
      return { c: base.map((c, i) => mix(c, vein[i], Math.min(1, t))), r: r + 0.12 * t, b: 0.5 - 0.12 * t };
    };
  },
  wood(rgb, r) {                // long straight grain lines, each a slightly different tone
    const dark = shade(rgb, 0.68), light = shade(rgb, 1.08);
    return (u, v) => {
      const pos = v * 26 + fbm(u, v, 1, 3, 11) * 1.4 + fbm(u, v, 3, 2, 12) * 0.25;
      const line = Math.floor(pos), f = pos - line;
      const tone = hash(line, 0, 13);
      const edge = Math.pow(Math.abs(Math.sin(f * Math.PI)), 0.6);         // dark late-wood at line edges
      const fibre = fbm(u * 0.03, v, 512, 2, 21);
      const t = Math.min(1, Math.max(0, (1 - edge) * 0.7 + (fibre - 0.5) * 0.35));
      const base = rgb.map((c, i) => mix(c, light[i], tone * 0.5));
      return { c: base.map((c, i) => mix(c, dark[i], t)), r: r + 0.1 * t, b: 0.5 - 0.25 * t };
    };
  },
  concrete(rgb, r) {
    return (u, v) => {
      const blot = fbm(u, v, 4, 6, 31);
      const pore = hash(Math.floor(u * 700), Math.floor(v * 700), 5) > 0.985 ? 1 : 0;
      const k = 0.86 + 0.24 * blot - 0.35 * pore;
      return { c: shade(rgb, k), r: Math.min(1, r + 0.05 * (blot - 0.5)), b: 0.5 + 0.3 * (blot - 0.5) - 0.45 * pore };
    };
  },
  travertine(rgb, r) {
    const deep = shade(rgb, 0.78);
    return (u, v) => {
      const band = fbm(u * 0.15, v, 6, 5, 41);
      const pore = fbm(u * 0.25, v, 48, 3, 13) > 0.72 ? 1 : 0;
      const t = Math.min(1, 0.45 * band + 0.35 * pore);
      return { c: rgb.map((c, i) => mix(c, deep[i], t)), r: r + 0.1 * pore, b: 0.55 - 0.5 * pore };
    };
  },
  stone(rgb, r) {
    return (u, v) => {
      const m = fbm(u, v, 3, 6, 51);
      const sp = hash(Math.floor(u * 400), Math.floor(v * 400), 2);
      const fleck = sp > 0.97 ? 1.25 : sp < 0.03 ? 0.75 : 1;
      return { c: shade(rgb, (0.82 + 0.3 * m) * fleck), r, b: 0.5 + 0.35 * (fbm(u, v, 24, 3, 7) - 0.5) };
    };
  },
  speckle(rgb, r) {             // stoneware / clay: iron specks and slight unevenness
    return (u, v) => {
      const m = fbm(u, v, 5, 5, 61);
      const sp = hash(Math.floor(u * 520), Math.floor(v * 520), 3) > 0.988;
      const c = sp ? shade(rgb, 0.45) : shade(rgb, 0.92 + 0.12 * m);
      return { c, r: r + 0.06 * (m - 0.5), b: sp ? 0.35 : 0.5 + 0.2 * (m - 0.5) };
    };
  },
  glaze(rgb, r) {               // glossy glaze: colour pools and thins, tiny pinholes
    return (u, v) => {
      const pool = fbm(u, v * 0.6, 3, 5, 71);
      const pin = hash(Math.floor(u * 900), Math.floor(v * 900), 4) > 0.996;
      return { c: shade(rgb, 0.85 + 0.25 * pool), r: r + (pin ? 0.3 : 0) + 0.04 * (pool - 0.5), b: pin ? 0.4 : 0.5 };
    };
  },
  crackle(rgb, r) {             // celadon crackle: fine dark lines in the glaze
    return (u, v) => {
      const e = Math.min(crackle(u, v, 9, 81), crackle(u, v, 23, 82) * 1.6);
      const line = e < 0.022 ? 1 - e / 0.022 : 0;
      const tone = 0.93 + 0.1 * fbm(u, v, 4, 4, 83);
      return { c: shade(rgb, tone * (1 - 0.16 * line)), r: r + 0.05 * line, b: 0.5 - 0.12 * line };
    };
  },
  brushed(rgb, r) {             // polished / brushed steel
    return (u, v) => {
      const streak = fbm(u * 0.02, v, 256, 3, 91);
      return { c: shade(rgb, 0.96 + 0.06 * streak), r: Math.max(0.02, r + 0.08 * (streak - 0.5)), b: 0.5 };
    };
  },
};

const cache = new Map();
// Returns { colour, roughness, bump } canvases, or null for untextured materials.
export function makeTextureCanvases(kind, colourHex, roughness = 0.7, size = 512) {
  if (!kind || !GENERATORS[kind]) return null;
  const key = `${kind}|${colourHex}|${roughness}|${size}`;
  if (!cache.has(key)) cache.set(key, paint(size, GENERATORS[kind](hexRgb(colourHex), roughness)));
  return cache.get(key);
}
export const TEXTURE_KINDS = Object.keys(GENERATORS);
