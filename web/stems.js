// Realistic stems (6 Dec 2026): thin, rough, light grey-green stems made of internodes, with nodes that
// swell and darken and turn the stem a little; the stem runs straight through the vase mouth down to the
// floor; 3–4 small leaves (real leaf photographs) grow close to the stem from a node in its lower half.
// Everything here is in the arrangement's Z-up space.
import * as THREE from "three";

// ---------- leaf photographs (Dmitry Makeev, herbarium scans, Wikimedia Commons, CC BY-SA 4.0) ----------
const LEAF_META = {
  leaflet: { aspect: 0.5448, anchor: [0.4472, 0.0861] }, narrow: { aspect: 0.247, anchor: [0.6442, 0.0024] },
  lance: { aspect: 0.4404, anchor: [0.5112, 0.0022] }, oval: { aspect: 0.6128, anchor: [0.5714, 0.0022] },
  heart: { aspect: 0.655, anchor: [0.4649, 0.0022] }, lobed: { aspect: 1.0795, anchor: [0.49, 0.2] },
  divided: { aspect: 1.1404, anchor: [0.47, 0.45] },
};
// where each leaf photograph comes from (shown in Datasets)
const commons = (t) => ({ title: t, author: "Dmitry Makeev", licence: "CC BY-SA 4.0", url: "https://commons.wikimedia.org/wiki/File:" + t.replace(/ /g, "_") });
export const LEAF_CREDIT = {
  leaflet: { plant: "Rosa (rose) leaflet", ...commons("2020 year. Herbarium. Rosa. img-009.jpg") },
  narrow: { plant: "Salix alba (white willow)", ...commons("2020 year. Herbarium. Salix alba. img-019.jpg") },
  lance: { plant: "Salix caprea (goat willow)", ...commons("2020. Herbarium. Salix caprea. img-038.jpg") },
  oval: { plant: "Salix caprea (goat willow)", ...commons("2020. Herbarium. Salix caprea. img-028.jpg") },
  heart: { plant: "Helianthus annuus (sunflower)", ...commons("2020 year. Herbarium. Helianthus annuus. img-003.jpg") },
  lobed: { plant: "Ranunculus acris (meadow buttercup)", ...commons("2020 year. Herbarium. Ranunculus acris. img-011.jpg") },
  divided: { plant: "Ranunculus acris (meadow buttercup)", ...commons("2020 year. Herbarium. Ranunculus acris. img-004.jpg") },
};
export const LEAF_OF = { rose: "leaflet", dahlia: "leaflet", marigold: "divided", carnation: "narrow", camellia: "oval", "pink-primrose": "oval",
  "canterbury-bells": "lance", "sweet-pea": "oval", "tiger-lily": "narrow", "moon-orchid": "oval", "bird-of-paradise": "oval",
  monkshood: "divided", "globe-thistle": "lobed", snapdragon: "lance", "king-protea": "oval", "purple-coneflower": "lance",
  "peruvian-lily": "lance", "calla-lily": "heart", "pincushion-flower": "divided", fritillary: "narrow", "grape-hyacinth": "narrow",
  "corn-poppy": "divided", "sweet-william": "narrow", "love-in-the-mist": "divided", "sea-holly": "lobed", "lenten-rose": "lobed",
  gerbera: "lobed", daffodil: "narrow", gladiolus: "narrow", wallflower: "lance", buttercup: "lobed", "oxeye-daisy": "lance",
  "common-dandelion": "lobed", "wild-pansy": "oval", sunflower: "heart", "japanese-anemone": "lobed", "spring-crocus": "narrow",
  "bearded-iris": "narrow", azalea: "oval", "water-lily": "heart", "morning-glory": "heart", lotus: "heart", clematis: "lance",
  columbine: "divided", magnolia: "oval", cyclamen: "heart", amaryllis: "narrow", foxglove: "lance" };

// lower the saturation (and lift) a material's texture colour
export function desaturate(mat, keep = 0.55, lift = 1.0) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>",
      `#include <map_fragment>
       { float g = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
         diffuseColor.rgb = mix(vec3(g), diffuseColor.rgb, ${keep.toFixed(2)}) * ${lift.toFixed(2)}; }`);
  };
  mat.customProgramCacheKey = () => "desat" + keep + "_" + lift;
  return mat;
}

const leafMats = {};
const texLoader = new THREE.TextureLoader();
function leafMaterial(kind) {
  if (leafMats[kind]) return leafMats[kind];
  const map = texLoader.load(`/data/leaves/${kind}.png`);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const mat = desaturate(new THREE.MeshLambertMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, color: new THREE.Color(0.85, 0.9, 0.79) }), 0.5, 1.12);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4, side: THREE.DoubleSide });
  return (leafMats[kind] = { mat, depth });
}

// ---------- stem surface: rough fibres and small marks (look "S3") ----------
function rnd(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }
function canvasTex(w, h, draw, srgb) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function ridges(g, w, h, r, n, dark, light) {
  for (let i = 0; i < n; i++) { const x = r() * w, ww = 0.5 + r() * 1.6;
    g.fillStyle = r() < 0.55 ? `rgba(${dark},${0.05 + r() * 0.14})` : `rgba(${light},${0.04 + r() * 0.1})`;
    g.fillRect(x, 0, ww, h); g.fillRect(x - w, 0, ww, h); }
}
function speckles(g, w, h, r, n, col, size) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${col},${0.08 + r() * 0.25})`;
    const x = r() * w, y = r() * h, s = size * (0.4 + r()); g.beginPath(); g.ellipse(x, y, s * 0.5, s * (1 + r() * 2), 0, 0, 7); g.fill(); }
}
let stemMat = null;
export function stemMaterial() {
  if (stemMat) return stemMat;
  const r = rnd(13);
  const map = canvasTex(128, 512, (g, w, h) => { g.fillStyle = "#f2f1e6"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 170, "60,65,40", "250,248,232");
    speckles(g, w, h, r, 180, "70,55,25", 3.5); speckles(g, w, h, r, 40, "90,60,30", 8); }, true);
  const bumpMap = canvasTex(128, 512, (g, w, h) => { g.fillStyle = "#808080"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 260, "0,0,0", "255,255,255"); speckles(g, w, h, r, 250, "0,0,0", 1.5); });
  return (stemMat = new THREE.MeshStandardMaterial({ vertexColors: true, map, bumpMap, bumpScale: 9, roughness: 0.97 }));
}
const STIP = new THREE.MeshStandardMaterial({ color: "#7d8662", roughness: 0.95 });
const NODE_BROWN = new THREE.Color("#7a6e52");
const TINT = { rose: ["#909a78", "#bcc0a2"], bulb: ["#96a08b", "#c2c5b0"], other: ["#939c7a", "#bfc2a4"], green: ["#7a8264", "#aab093"] };
const tintFor = (id, green) => green ? TINT.green : /rose|dahlia|camellia/.test(id) ? TINT.rose
  : /iris|daffodil|crocus|gladiolus|amaryllis|calla|lily|hyacinth|fritillary/.test(id) ? TINT.bulb : TINT.other;

// ---------- helpers ----------
export function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(str) { let h = 2166136261; for (const c of String(str)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
function perpOf(v) { const p = Math.abs(v.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0); return p.cross(v).normalize(); }
function vaseRadiusAt(vase, z) {
  const p = vase.profile;
  for (let i = 1; i < p.length; i++) if (z <= p[i][1]) { const t = (z - p[i - 1][1]) / Math.max(1e-6, p[i][1] - p[i - 1][1]); return p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t; }
  return p[p.length - 1][0];
}

function tubeFromSamples(P, radius, colour, radial = 10) {
  const n = P.length, T = [], N = [], B = [];
  for (let i = 0; i < n; i++) T.push(P[Math.min(i + 1, n - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize());
  let nrm = new THREE.Vector3(0, 0, 1).cross(T[0]); if (nrm.lengthSq() < 1e-6) nrm.set(1, 0, 0); nrm.normalize();
  for (let i = 0; i < n; i++) {
    if (i) { const ax = T[i - 1].clone().cross(T[i]); const s = ax.length();
      if (s > 1e-8) nrm.applyAxisAngle(ax.normalize(), Math.asin(Math.min(1, s))); }
    nrm.addScaledVector(T[i], -nrm.dot(T[i])).normalize();
    N.push(nrm.clone()); B.push(T[i].clone().cross(nrm).normalize());
  }
  const pos = [], col = [], uv = [], idx = [];
  let len = 0;
  for (let i = 0; i < n; i++) {
    if (i) len += P[i].distanceTo(P[i - 1]);
    const r = radius(i), c = colour(i);
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      pos.push(P[i].x + r * (cs * N[i].x + sn * B[i].x), P[i].y + r * (cs * N[i].y + sn * B[i].y), P[i].z + r * (cs * N[i].z + sn * B[i].z));
      const sh = 0.9 + 0.1 * cs; col.push(c.r * sh, c.g * sh, c.b * sh); uv.push(j / radial, len * 28);
    }
  }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return { geometry: g, T };
}

// ---------- the skeleton ----------
// Under water: a straight line from the floor of the vase up through the mouth (no bend at the mouth).
// Above: the first internode continues that line; the other nodes turn the stem a little towards the head.
// s.bend (the Bend slider) adds an even arch on top, which leaves the mouth untouched.
function skeleton(s, vase, rng) {
  const base = new THREE.Vector3(...s.base), tip = new THREE.Vector3(...s.tip);
  const L = Math.max(0.01, base.distanceTo(tip)), dir = tip.clone().sub(base).normalize();
  const deep = vase && vase.profile && !vase.shallow && vase.profile[vase.profile.length - 1][1] > 0.06;
  let d1 = dir.clone(), bottom = null;
  if (deep) {
    // a leaning stem rests against the rim on the side it leans to; its foot slides to the far side of the floor
    const rmTop = vaseRadiusAt(vase, base.z), hz = Math.hypot(dir.x, dir.y);
    const u = hz > 1e-3 ? new THREE.Vector3(dir.x / hz, dir.y / hz, 0) : new THREE.Vector3(1, 0, 0);
    const side = new THREE.Vector3(-u.y, u.x, 0), j = (rng() - 0.5) * 0.4 * rmTop, lean = Math.min(1, hz * 2.2);
    base.x = u.x * 0.66 * rmTop * lean + side.x * j + s.base[0] * 0.25; base.y = u.y * 0.66 * rmTop * lean + side.y * j + s.base[1] * 0.25;
    const floor = (vase.profile[0][1] || 0) + 0.014;
    const fits = () => {
      bottom = base.clone().addScaledVector(d1, -(base.z - floor) / Math.max(0.05, d1.z));
      for (let q = 0; q <= 12; q++) { const p = bottom.clone().lerp(base, q / 12);
        if (Math.hypot(p.x, p.y) > vaseRadiusAt(vase, p.z) * 0.78) return false; }
      return true;
    };
    let guard = 0;
    while (!fits() && guard++ < 40) { d1.z += 0.08; d1.normalize(); if (guard > 25) { base.x *= 0.9; base.y *= 0.9; } }
  }
  const nNodes = 2 + Math.floor(rng() * 2.99);
  const w = []; for (let k = 0; k <= nNodes; k++) w.push((1.35 - k / (nNodes + 1) * 0.7) * (0.8 + rng() * 0.4));
  const sw = w.reduce((a, b) => a + b, 0);
  // first internode: straight on from the mouth
  const seg0 = Math.min(L * w[0] / sw, base.distanceTo(tip) * 0.6);
  const pts = [base.clone()], nodes = [];
  for (let q = 1; q <= 8; q++) pts.push(base.clone().addScaledVector(d1, seg0 * q / 8));
  const n1 = pts[pts.length - 1].clone();
  nodes.push({ i: pts.length - 1 });
  // the rest: towards the head, with a small turn at every node
  const rest = tip.clone().sub(n1), RL = rest.length();
  let d = rest.clone().normalize(), p = n1.clone(), sign = rng() < 0.5 ? 1 : -1;
  const restW = w.slice(1), rsw = restW.reduce((a, b) => a + b, 0), from = pts.length - 1;
  restW.forEach((wk, k) => {
    const segL = RL * wk / rsw;
    if (k > 0) { const turn = (8 + rng() * 8) * Math.PI / 180 * sign; sign = -sign;
      d = d.clone().applyAxisAngle(perpOf(d).applyAxisAngle(d, rng() * 6.28), turn).normalize(); }
    const bow = perpOf(d).multiplyScalar((rng() - 0.5) * 0.04 * segL);
    for (let q = 1; q <= 8; q++) { const t = q / 8; pts.push(p.clone().addScaledVector(d, segL * t).addScaledVector(bow, Math.sin(Math.PI * t))); }
    p = pts[pts.length - 1].clone();
    if (k < restW.length - 1) nodes.push({ i: pts.length - 1 });
  });
  const err = tip.clone().sub(pts[pts.length - 1]), cnt = pts.length - 1 - from;
  for (let i = from + 1; i < pts.length; i++) pts[i].addScaledVector(err, (i - from) / cnt);
  // the Bend slider: an arch that grows from nothing at the mouth (bend > 0: up then out; < 0: out then up)
  const bend = s.bend || 0;
  if (Math.abs(bend) > 1e-3) {
    const k = Math.min(Math.abs(bend) / 0.5, 1);
    const corner = bend > 0 ? new THREE.Vector3(base.x, base.y, tip.z) : new THREE.Vector3(tip.x, tip.y, base.z + 0.25 * (tip.z - base.z));
    const mid = base.clone().lerp(tip, 0.5).lerp(corner, k), straightMid = base.clone().lerp(tip, 0.5);
    const off = mid.sub(straightMid);
    const total = pts.length - 1;
    pts.forEach((q, i) => { const t = i / total; q.addScaledVector(off, 4 * t * t * (1 - t) * 0.7); });   // a gentle arch
  }
  let under = [];
  if (bottom) for (let q = 0; q < 12; q++) under.push(bottom.clone().lerp(base, q / 12));
  nodes.forEach((nd) => (nd.i += under.length));
  return { P: under.concat(pts), nodes, waterline: under.length };
}

// ---------- leaves ----------
function leafMesh(kind, size, rng) {
  const m = LEAF_META[kind], H = size, W = H * m.aspect;
  const g = new THREE.PlaneGeometry(W, H, 6, 10);
  const p = g.attributes.position;
  const curl = 0.18 + rng() * 0.2, fold = 0.25 + rng() * 0.2;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i);
    x += W * (0.5 - m.anchor[0]); y += H * (0.5 - m.anchor[1]);
    const v = Math.max(0, y) / H;
    p.setXYZ(i, x, y, -curl * H * v * v + fold * Math.abs(x));      // droop towards the tip, V-fold along the midrib
  }
  g.computeVertexNormals();
  g.rotateX(Math.PI / 2);                                           // leaf axis -> +Z
  const { mat, depth } = leafMaterial(kind);
  const mesh = new THREE.Mesh(g, mat);
  mesh.customDepthMaterial = depth; mesh.castShadow = true;
  return mesh;
}

function addLeafAt(out, P, i, T, kind, headD, rng, stemR, petioleSide, angK, faceTo) {
  const tan = T[i].clone();
  const perp = petioleSide.clone().addScaledVector(tan, -petioleSide.dot(tan)).normalize();
  const strap = kind === "narrow";
  const pang = (strap ? 14 : 22 + rng() * 13) * angK * Math.PI / 180;          // close to the stem, pointing up
  const pdir = tan.clone().multiplyScalar(Math.cos(pang)).addScaledVector(perp, Math.sin(pang)).normalize();
  const pl = strap ? 0.003 : 0.004 + rng() * 0.004;                          // a short petiole
  const pp = []; for (let q = 0; q <= 6; q++) { const t = q / 6; pp.push(P[i].clone().addScaledVector(pdir, pl * t).add(new THREE.Vector3(0, 0, -0.002 * t * t))); }
  const pt = tubeFromSamples(pp, (q) => stemR * (0.62 - 0.25 * q / 6), () => new THREE.Color("#7b8663"), 6);
  const pm = new THREE.Mesh(pt.geometry, stemMaterial()); pm.castShadow = true; out.push(pm);
  const bud = new THREE.Mesh(new THREE.SphereGeometry(stemR * 0.9, 8, 6), STIP);
  bud.scale.set(1, 1, 1.8); bud.position.copy(P[i]).addScaledVector(perp, stemR * 0.9); bud.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pdir); out.push(bud);
  let size = THREE.MathUtils.clamp(headD * (0.36 + rng() * 0.09), 0.014, 0.042);
  if (kind === "leaflet") size = THREE.MathUtils.clamp(headD * (0.36 + rng() * 0.06), 0.016, 0.04);
  if (strap) size = THREE.MathUtils.clamp(headD * 0.9, 0.035, 0.07);
  const leaf = leafMesh(kind, size, rng);
  if (strap) leaf.scale.x = 0.7;
  const lang = (strap ? 4 : rng() * 8) * Math.PI / 180;
  const axis = pdir.clone().multiplyScalar(Math.cos(lang)).addScaledVector(perp, Math.sin(lang)).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const want = faceTo.clone().negate().addScaledVector(axis, faceTo.dot(axis)).normalize();     // the blade faces out
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, Math.atan2(up.clone().cross(want).dot(axis), up.dot(want))));
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, (rng() < 0.5 ? 1 : -1) * (8 + rng() * 14) * Math.PI / 180));
  leaf.quaternion.copy(q); leaf.position.copy(pp[pp.length - 1]);
  out.push(leaf);
}

// ---------- one stem body (tube + leaves). headD: the head's size in metres ----------
export function stemBody(s, index, vase, headD, green) {
  const rng = mulberry(hash(s.flower) + index * 7919);
  const id = String(s.flower).replace("flower-", "");
  const { P, nodes, waterline } = skeleton(s, vase, rng);
  const nI = P.length, nodeIdx = nodes.map((n) => n.i);
  const r0 = green ? 0.0016 : 0.0022, r1 = green ? 0.0011 : 0.0013;
  const segMul = []; { let m = 1; for (let i = 0; i < nI; i++) { if (nodeIdx.includes(i)) m = 0.86 + rng() * 0.28; segMul.push(m); } }
  const sl = [0]; for (let i = 1; i < nI; i++) sl.push(sl[i - 1] + P[i].distanceTo(P[i - 1]));
  const total = sl[nI - 1], nodeS = nodeIdx.map((i) => sl[i]);
  const [cTop, cBase] = tintFor(id, green), cT = new THREE.Color(cTop), cB = new THREE.Color(cBase);
  const radius = (i) => {
    const t = sl[i] / total; let r = (r0 + (r1 - r0) * t) * segMul[i];
    for (const ns of nodeS) { const d = (sl[i] - ns) / 0.0035; r *= 1 + 0.6 * Math.exp(-d * d); }
    if (!green && t > 0.95) r *= 1 + 0.9 * Math.sin(((t - 0.95) / 0.05) * Math.PI * 0.5);
    return r;
  };
  const colour = (i) => {
    const c = cB.clone().lerp(cT, Math.pow(sl[i] / total, 0.6));
    for (const ns of nodeS) { const d = (sl[i] - ns) / 0.004; c.lerp(NODE_BROWN, 0.65 * Math.exp(-d * d)); }
    return c;
  };
  const tube = tubeFromSamples(P, radius, colour, 10);
  const leaves = [];
  const above = nodes.filter((nd) => nd.i > waterline + 2);
  if (!green && above.length) {
    const kind = LEAF_OF[id] || "lance";
    const top = sl[nI - 1], wl = sl[waterline] || 0, frac = (nd) => (sl[nd.i] - wl) / Math.max(1e-6, top - wl);
    const main = above.reduce((b, nd) => Math.abs(frac(nd) - 0.33) < Math.abs(frac(b) - 0.33) ? nd : b, above[0]);
    const T0 = tube.T[main.i];
    const face = perpOf(T0).applyAxisAngle(T0, rng() * 6.28);
    const fanSide = face.clone().cross(T0).normalize();
    // a small fan of three leaves from (almost) the same point: left, middle (close to the stem), right
    const fan = [[fanSide.clone().negate(), 1.25], [face.clone().addScaledVector(fanSide, 0.25).normalize(), 0.35], [fanSide.clone(), 1.15]];
    fan.forEach(([sd, k2], k) => addLeafAt(leaves, P, Math.min(nI - 2, main.i + (k === 1 ? 1 : 0)), tube.T, kind, headD, rng, radius(main.i) / 1.6, sd, k2, face));
    const next = above.find((nd) => frac(nd) > frac(main) + 0.12 && frac(nd) < 0.7);
    if (next && rng() < 0.5) {
      const side = (rng() < 0.5 ? fanSide.clone() : fanSide.clone().negate()).addScaledVector(face, 0.4).normalize();
      addLeafAt(leaves, P, next.i, tube.T, kind, headD, rng, radius(next.i) / 1.6, side, 1, face);
    }
  }
  return { geometry: tube.geometry, tipPoint: P[nI - 1].clone(), tipTangent: tube.T[nI - 1].clone().normalize(), leaves };
}
