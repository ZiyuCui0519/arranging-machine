// Mock-up only: realistic stems (thin, tapered, curved, olive) + photo leaves + new layout.
import * as THREE from "three";
import { flowerHead, greeneryHead, vaseMesh } from "../../flower3d.js";

const LEAF_OF = { rose: "compound", dahlia: "compound", marigold: "divided", carnation: "narrow", camellia: "oval", "pink-primrose": "oval",
  "canterbury-bells": "lance", "sweet-pea": "oval", "tiger-lily": "narrow", "moon-orchid": "oval", "bird-of-paradise": "oval",
  monkshood: "divided", "globe-thistle": "lobed", snapdragon: "lance", "king-protea": "oval", "purple-coneflower": "lance",
  "peruvian-lily": "lance", "calla-lily": "heart", "pincushion-flower": "divided", fritillary: "narrow", "grape-hyacinth": "narrow",
  "corn-poppy": "divided", "sweet-william": "narrow", "love-in-the-mist": "divided", "sea-holly": "lobed", "lenten-rose": "lobed",
  gerbera: "lobed", daffodil: "narrow", gladiolus: "narrow", wallflower: "lance", buttercup: "lobed", "oxeye-daisy": "lance",
  "common-dandelion": "lobed", "wild-pansy": "oval", sunflower: "heart", "japanese-anemone": "lobed", "spring-crocus": "narrow",
  "bearded-iris": "narrow", azalea: "oval", "water-lily": "heart", "morning-glory": "heart", lotus: "heart", clematis: "lance",
  columbine: "divided", magnolia: "oval", cyclamen: "heart", amaryllis: "narrow", foxglove: "lance" };
const LEAF_SIZE = { rose: 0.085, narrow: 0.13, lance: 0.075, oval: 0.06, heart: 0.07, lobed: 0.06, divided: 0.065 };
// stem tints (top, base) by flower
const TINT = { rose: ["#909a78", "#bcc0a2"], tulip: ["#96a08b", "#c2c5b0"], daisy: ["#939c7a", "#bfc2a4"] };
const tintFor = (id) => id.includes("rose") || id.includes("dahlia") || id.includes("camellia") ? TINT.rose
  : /iris|daffodil|crocus|gladiolus|amaryllis|calla|lily|hyacinth|fritillary/.test(id) ? TINT.tulip : TINT.daisy;

let META = null;
const leafMats = {};
const loader = new THREE.TextureLoader();
export async function loadLeaves(base) {
  META = await (await fetch(base + "meta.json")).json();
  await Promise.all(Object.keys(META).map(async (k) => {
    const map = await loader.loadAsync(base + k + ".png");
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    leafMats[k] = {
      mat: new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6, color: new THREE.Color(0.78, 0.8, 0.72), emissiveMap: map, emissive: new THREE.Color(0.08, 0.08, 0.08) }),
      depth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4, side: THREE.DoubleSide }),
    };
  }));
}

// ---------- stem looks (mock-up: S1 fibrous matte, S2 waxy bloom, S3 rough with marks) ----------
function canvasTex(w, h, draw, srgb) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function rnd(seed) { let a = seed; return () => { a = (a * 16807) % 2147483647; return a / 2147483647; }; }
function ridges(g, w, h, r, n, dark, light) {          // fibres running along the stem
  for (let i = 0; i < n; i++) { const x = r() * w, ww = 0.5 + r() * 1.6;
    g.fillStyle = r() < 0.55 ? `rgba(${dark},${0.05 + r() * 0.14})` : `rgba(${light},${0.04 + r() * 0.1})`;
    g.fillRect(x, 0, ww, h); g.fillRect(x - w, 0, ww, h); }
}
function speckles(g, w, h, r, n, col, size) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${col},${0.08 + r() * 0.25})`;
    const x = r() * w, y = r() * h, s = size * (0.4 + r()); g.beginPath(); g.ellipse(x, y, s * 0.5, s * (1 + r() * 2), 0, 0, 7); g.fill(); }
}
const LOOKS = {
  S0: () => { const r = rnd(3); return { map: canvasTex(64, 256, (g, w, h) => { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 70, "40,50,20", "255,255,230"); }, true), roughness: 0.55 }; },
  S1: () => { const r = rnd(5);                              // fibrous, matte
    const map = canvasTex(128, 512, (g, w, h) => { g.fillStyle = "#eef0e4"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 160, "35,45,18", "250,250,225"); speckles(g, w, h, r, 120, "60,70,30", 3); }, true);
    const bump = canvasTex(128, 512, (g, w, h) => { g.fillStyle = "#808080"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 220, "0,0,0", "255,255,255"); });
    return { map, bumpMap: bump, bumpScale: 6, roughness: 0.92 }; },
  S2: () => { const r = rnd(9);                              // waxy with a pale bloom
    const map = canvasTex(128, 512, (g, w, h) => { g.fillStyle = "#f2f3ea"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 90, "40,50,25", "255,255,245"); speckles(g, w, h, r, 260, "235,240,235", 4); }, true);
    const bump = canvasTex(128, 512, (g, w, h) => { g.fillStyle = "#808080"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 120, "0,0,0", "255,255,255"); speckles(g, w, h, r, 200, "255,255,255", 1.2); });
    return { map, bumpMap: bump, bumpScale: 4, roughness: 0.72, sheen: true }; },
  S3: () => { const r = rnd(13);                             // rough, with small marks and darker scars
    const map = canvasTex(128, 512, (g, w, h) => { g.fillStyle = "#f2f1e6"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 170, "60,65,40", "250,248,232");
      speckles(g, w, h, r, 180, "70,55,25", 3.5); speckles(g, w, h, r, 40, "90,60,30", 8); }, true);
    const bump = canvasTex(128, 512, (g, w, h) => { g.fillStyle = "#808080"; g.fillRect(0, 0, w, h); ridges(g, w, h, r, 260, "0,0,0", "255,255,255"); speckles(g, w, h, r, 250, "0,0,0", 1.5); });
    return { map, bumpMap: bump, bumpScale: 9, roughness: 0.97 }; },
};
// lower the saturation of a material's texture (mock-up)
export function desaturate(mat, keep = 0.6, lift = 1.0) {
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>",
      `#include <map_fragment>
       { float g = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
         diffuseColor.rgb = mix(vec3(g), diffuseColor.rgb, ${keep.toFixed(2)}) * ${lift.toFixed(2)}; }`);
  };
  mat.customProgramCacheKey = () => "desat" + keep + "_" + lift;
  mat.needsUpdate = true;
  return mat;
}
let stemMat = new THREE.MeshStandardMaterial({ vertexColors: true, ...LOOKS.S0() });
let LEAF_LEVEL = 0.78;
export function setLook({ stem = "S0", leaf = 0.78 } = {}) {
  const o = LOOKS[stem]();
  stemMat = o.sheen
    ? new THREE.MeshPhysicalMaterial({ vertexColors: true, map: o.map, bumpMap: o.bumpMap, bumpScale: o.bumpScale, roughness: o.roughness, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color("#d9e0d0") })
    : new THREE.MeshStandardMaterial({ vertexColors: true, map: o.map, bumpMap: o.bumpMap || null, bumpScale: o.bumpScale || 1, roughness: o.roughness });
  LEAF_LEVEL = leaf;
  for (const k in leafMats) {                                 // matte leaves: no shiny highlight, brightness = leaf level
    const old = leafMats[k].mat;
    leafMats[k].mat = desaturate(new THREE.MeshLambertMaterial({ map: old.map, alphaTest: 0.4, side: THREE.DoubleSide,
      color: new THREE.Color(leaf * 0.94, leaf, leaf * 0.88) }), 0.5, 1.12);
  }
}

// tapered tube along a curve, with a small swelling under the head; colour from base to top
function taperedTube(curve, r0, r1, cTop, cBase, seg = 64, radial = 8, swell = true) {
  const pos = [], col = [], uv = [], idx = [];
  const frames = curve.computeFrenetFrames(seg, false);
  const top = new THREE.Color(cTop), bot = new THREE.Color(cBase), c = new THREE.Color();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, p = curve.getPointAt(t);
    let r = r0 + (r1 - r0) * t;
    if (swell && t > 0.94) r *= 1 + 0.9 * Math.sin(((t - 0.94) / 0.06) * Math.PI * 0.5);
    c.copy(bot).lerp(top, Math.pow(t, 0.6));
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      pos.push(p.x + r * (cs * N.x + sn * B.x), p.y + r * (cs * N.y + sn * B.y), p.z + r * (cs * N.z + sn * B.z));
      const shade = 0.92 + 0.08 * cs;
      col.push(c.r * shade, c.g * shade, c.b * shade); uv.push(j / radial, t * 6);
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// a leaf: the photo on a plane curved along its length and folded along the midrib
function leafMesh(kind, size, rng) {
  const m = META[kind], H = size, W = H * m.aspect;
  const g = new THREE.PlaneGeometry(W, H, 6, 10);
  const p = g.attributes.position;
  const curl = 0.18 + rng() * 0.2, fold = 0.25 + rng() * 0.2;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i);
    x += W * (0.5 - m.anchor[0]); y += H * (0.5 - m.anchor[1]);
    const v = Math.max(0, y) / H;                         // 0 at stem end -> 1 at tip
    const z = -curl * H * v * v + fold * Math.abs(x);      // droop towards the tip, V-fold along the midrib
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals();
  // leaf plane: y along the leaf, z out of plane -> we want leaf axis along +Z (outward), its face up
  g.rotateX(Math.PI / 2);
  const mesh = new THREE.Mesh(g, leafMats[kind].mat);
  mesh.customDepthMaterial = leafMats[kind].depth;
  mesh.castShadow = true;
  return mesh;
}

function mulberry(seed) { return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// the stem's path: optional part under water (from inside the vase), then a soft natural curve to the head
function stemPath(s, opt, rng, vase) {
  const base = new THREE.Vector3(...s.base), tip = new THREE.Vector3(...s.tip);
  const d = tip.clone().sub(base), L = d.length(), dir = d.clone().normalize();
  const side = new THREE.Vector3(-dir.y, dir.x, 0).normalize();
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  const sag = Math.hypot(dir.x, dir.y);                      // leaning stems droop a little under the head's weight
  const wob = (rng() - 0.5) * 0.06 * L;
  const p1 = base.clone().addScaledVector(dir, L * 0.33).addScaledVector(side, wob);
  const p2 = base.clone().addScaledVector(dir, L * 0.66).addScaledVector(side, -wob * 0.6);
  p2.z += 0.05 * L * sag; p1.z += 0.03 * L * sag;            // arches up, then the head tips over
  const pts = [base, p1, p2, tip];
  if (opt.under) {                                           // continues straight down inside the vase, crossing the others
    const floor = 0.012, h = base.z;
    const down = dir.clone(); down.z = Math.max(down.z, 0.35); down.normalize();
    const t = (h - floor) / down.z;
    const under = base.clone().addScaledVector(down, -t);
    const r = vase.profile[0][0] * 0.75, rr = Math.hypot(under.x, under.y);
    if (rr > r) { under.x *= r / rr; under.y *= r / rr; }
    pts.unshift(under, base.clone().lerp(under, 0.5));
  }
  return new THREE.CatmullRomCurve3(pts, false, "centripetal");
}

export function buildReal(arr, opt) {
  const root = new THREE.Group();
  const vm = vaseMesh(arr.vase); vm.traverse((o) => { if (o.isMesh) o.castShadow = true; }); root.add(vm);
  arr.stems.forEach((s, i) => {
    const rng = mulberry(i * 7919 + 13);
    const green = s.kind === "greenery";
    const curve = stemPath(s, opt, rng, arr.vase);
    const id = s.flower.replace("flower-", "");
    const [cTop, cBase] = green ? ["#55603a", "#8f9668"] : tintFor(id);
    const r0 = green ? 0.0016 : 0.0021, r1 = green ? 0.0011 : 0.0014;
    const tube = new THREE.Mesh(taperedTube(curve, r0, r1, cTop, cBase, 72, 8, !green), stemMat);
    tube.castShadow = true; root.add(tube);
    // head
    const head = green ? greeneryHead(s.params, s.scale, s.spin ?? i * 1.7)
      : flowerHead({ ...s.params, photo: true, open: s.open ?? 1 }, s.scale, s.flower);
    head.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    head.position.copy(curve.getPointAt(1));
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), curve.getTangentAt(1).normalize());
    root.add(head);
    // leaves
    if (opt.leaves && !green) {
      const kind = LEAF_OF[id] || "lance", size = LEAF_SIZE[kind] * (0.85 + rng() * 0.3);
      const strap = kind === "narrow";
      const n = strap ? 2 : 1 + Math.floor(rng() * 2.6);
      const t0 = opt.under ? 0.52 : 0.25, t1 = opt.under ? 0.8 : 0.62;                    // above the water line
      let az = rng() * Math.PI * 2;
      for (let k = 0; k < n; k++) {
        const t = strap ? t0 + 0.05 * k : t0 + (t1 - t0) * ((k + 0.5) / n) + (rng() - 0.5) * 0.06;
        const at = curve.getPointAt(t), tan = curve.getTangentAt(t).normalize();
        const leaf = leafMesh(kind, strap ? size * (1.4 + 0.3 * k) : size, rng);
        // orient: leaf axis (+Z of the mesh) leaves the stem at ~40° from the stem direction
        const perp = new THREE.Vector3(Math.cos(az), Math.sin(az), 0);
        perp.addScaledVector(tan, -perp.dot(tan)).normalize();
        const ang = (strap ? 12 : 38 + rng() * 15) * Math.PI / 180;
        const axis = tan.clone().multiplyScalar(Math.cos(ang)).addScaledVector(perp, Math.sin(ang)).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
        // roll so the leaf face looks up/out rather than edge-on
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q), want = tan.clone().addScaledVector(axis, -tan.dot(axis)).normalize().negate();   // the tip droops away from the stem
        const roll = Math.atan2(up.clone().cross(want).dot(axis), up.dot(want));
        q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, roll));
        leaf.quaternion.copy(q); leaf.position.copy(at);
        root.add(leaf);
        az += 2.4;                                           // golden-angle alternation
      }
    }
  });
  return root;
}

// layout C: stems spread across the mouth and cross in the neck, lengths varied, heads brought closer
export function relayout(arr, rng) {
  const v = arr.vase, [rm, h] = v.profile[v.profile.length - 1];
  const next = structuredClone(arr);
  for (const s of next.stems) {
    const d = s.tip.map((t, i) => t - s.base[i]);
    const hor = Math.hypot(d[0], d[1]) || 1e-6, ux = d[0] / hor, uy = d[1] / hor;
    const k = (s.kind === "greenery" ? 0.95 : 0.78) * (0.85 + rng() * 0.3);
    const off = rm * (0.25 + rng() * 0.4);
    const b = [-ux * off * 0.6 + (rng() - 0.5) * rm * 0.3, -uy * off * 0.6 + (rng() - 0.5) * rm * 0.3, h - 0.004];
    s.base = b.map((x) => +x.toFixed(4));
    s.tip = b.map((x, i) => +(x + d[i] * k).toFixed(4));
  }
  return next;
}

// a short piece of stem for close-up material swatches
export function stemSample(id = "flower-sweet-pea") {
  const pts = [new THREE.Vector3(-0.035, 0, 0), new THREE.Vector3(-0.01, 0.002, 0.004), new THREE.Vector3(0.015, -0.001, 0.008), new THREE.Vector3(0.035, 0, 0.012)];
  const [cTop, cBase] = tintFor(id.replace("flower-", ""));
  const m = new THREE.Mesh(taperedTube(new THREE.CatmullRomCurve3(pts), 0.0024, 0.0018, cTop, cBase, 80, 24, false), stemMat);
  m.castShadow = true; return m;
}

// =====================================================================================
// v2: stems in segments — nodes that swell and darken, a small change of direction at
// each node, uneven thickness, leaves on short petioles from the nodes, smaller leaves.
// =====================================================================================
function tubeFromSamples(P, radius, colour, radial = 10) {   // P: Vector3[], radius(i), colour(i) -> THREE.Color
  const n = P.length, T = [], N = [], B = [];
  for (let i = 0; i < n; i++) T.push(P[Math.min(i + 1, n - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize());
  let nrm = new THREE.Vector3(0, 0, 1).cross(T[0]); if (nrm.lengthSq() < 1e-6) nrm.set(1, 0, 0); nrm.normalize();
  for (let i = 0; i < n; i++) {                               // parallel transport: no twisting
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

function perpOf(v) { const p = Math.abs(v.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0); return p.cross(v).normalize(); }

function vaseRadiusAt(vase, z) {                    // outer radius of the profile at height z
  const p = vase.profile;
  for (let i = 1; i < p.length; i++) if (z <= p[i][1]) { const t = (z - p[i - 1][1]) / Math.max(1e-6, p[i][1] - p[i - 1][1]); return p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t; }
  return p[p.length - 1][0];
}
// the stem's skeleton: a straight line through the mouth down to the floor of the vase (no bend at the mouth),
// then 2–4 nodes above the mouth with a small turn at each
function segmentedPath(s, opt, rng, vase) {
  const base = new THREE.Vector3(...s.base), tip = new THREE.Vector3(...s.tip);
  const L = base.distanceTo(tip), dir = tip.clone().sub(base).normalize();
  let d1 = dir.clone().applyAxisAngle(perpOf(dir), (rng() - 0.5) * 0.1).normalize();
  const d0 = d1.clone();
  let bottom = null;
  if (opt.under) {
    // a leaning stem rests against the rim on the side it leans to, and its foot slides to the far side of the floor
    const rmTop = vaseRadiusAt(vase, base.z), hz = Math.hypot(dir.x, dir.y);
    const u = hz > 1e-3 ? new THREE.Vector3(dir.x / hz, dir.y / hz, 0) : new THREE.Vector3(Math.cos(rng() * 6.28), Math.sin(rng() * 6.28), 0);
    const side = new THREE.Vector3(-u.y, u.x, 0), j = (rng() - 0.5) * 0.5 * rmTop, lean = Math.min(1, hz * 2.2);
    base.x = u.x * 0.66 * rmTop * lean + side.x * j; base.y = u.y * 0.66 * rmTop * lean + side.y * j;
    const floor = 0.014;
    const fits = () => {
      bottom = base.clone().addScaledVector(d1, -(base.z - floor) / Math.max(0.05, d1.z));
      for (let q = 0; q <= 12; q++) { const p = bottom.clone().lerp(base, q / 12);
        if (Math.hypot(p.x, p.y) > vaseRadiusAt(vase, p.z) * 0.78) return false; }
      return true;
    };
    let guard = 0;
    while (!fits() && guard++ < 40) {                       // too steep a lean for this vase: stand the stem up a little
      d1.z += 0.08; d1.normalize();
      if (guard > 25) { base.x *= 0.9; base.y *= 0.9; }      // and, if needed, move it towards the middle of the mouth
    }
  }
  // if the vase made the stem stand up, the whole stem turns with it: the head moves, the stem stays straight
  if (opt.under) { const q = new THREE.Quaternion().setFromUnitVectors(d0, d1); tip.copy(base.clone().add(tip.clone().sub(new THREE.Vector3(...s.base)).applyQuaternion(q))); }
  const nNodes = 2 + Math.floor(rng() * 2.99);
  const w = []; for (let k = 0; k <= nNodes; k++) w.push((1.35 - k / (nNodes + 1) * 0.7) * (0.8 + rng() * 0.4));
  const sw = w.reduce((x, y) => x + y, 0);
  const pts = [base.clone()], nodes = [];
  let d = d1.clone(), p = base.clone(), sign = rng() < 0.5 ? 1 : -1;
  for (let k = 0; k <= nNodes; k++) {
    const segL = L * w[k] / sw;
    const bow = perpOf(d).multiplyScalar((rng() - 0.5) * 0.04 * segL);
    for (let q = 1; q <= 8; q++) { const t = q / 8; pts.push(p.clone().addScaledVector(d, segL * t).addScaledVector(bow, Math.sin(Math.PI * t))); }
    p = pts[pts.length - 1].clone();
    if (k < nNodes) {
      nodes.push({ i: pts.length - 1 });
      const turn = (8 + rng() * 8) * Math.PI / 180 * sign; sign = -sign;
      const axis = perpOf(d).applyAxisAngle(d, rng() * Math.PI * 2);
      d = d.clone().applyAxisAngle(axis, turn).normalize();
    }
  }
  // bring the end onto the head, keeping the start direction (weight grows as t²): no bend at the mouth
  const err = tip.clone().sub(pts[pts.length - 1]);
  pts.forEach((q, i) => { const t = i / (pts.length - 1); q.addScaledVector(err, t * t); });
  let under = [];
  if (bottom) for (let q = 0; q < 12; q++) under.push(bottom.clone().lerp(base, q / 12));
  const all = under.concat(pts);
  nodes.forEach((nd) => (nd.i += under.length));
  return { P: all, nodes, waterline: under.length, L };
}

const NODE_BROWN = new THREE.Color("#7a6e52"), STIP = new THREE.MeshStandardMaterial({ color: "#7d8662", roughness: 0.95 });
let greenDimmed = false;
function dimGreenery(level) {                    // the greenery photographs, darkened to match the leaves
  greenDimmed = level;
}

function headSize(head) { const b = new THREE.Box3().setFromObject(head), v = b.getSize(new THREE.Vector3()); return Math.max(v.x, v.y, v.z); }

// a rose-type compound leaf: a curved rachis with a terminal leaflet and 1–2 pairs of side leaflets.
// local frame: +Z out along the leaf, +Y = down (the side the leaflets droop to)
function compoundLeaf(size, rng) {
  const g = new THREE.Group();
  const R = size * 1.3, droop = 0.22 + rng() * 0.12, N = 10;
  const at = (s) => new THREE.Vector3(0, droop * R * s * s, R * s);
  const rp = []; for (let q = 0; q <= N; q++) rp.push(at(q / N));
  const rt = tubeFromSamples(rp, (q) => 0.0009 * (1 - 0.45 * q / N), () => new THREE.Color("#5a6a3c"), 6);
  const rm = new THREE.Mesh(rt.geometry, stemMat); rm.castShadow = true; g.add(rm);
  const pairs = rng() < 0.55 ? [0.62, 0.3] : [0.55];
  const put = (s, yaw, sz) => {
    const holder = new THREE.Group(); holder.position.copy(at(s));
    holder.rotation.x = -Math.atan2(2 * droop * s, 1);          // follow the rachis as it bends down
    const leaf = leafMesh("leaflet", sz, rng); leaf.rotation.y = yaw; leaf.rotation.z = (rng() - 0.5) * 1.1;          // each leaflet turned a little differently
    holder.add(leaf); g.add(holder);
  };
  put(1, (rng() - 0.5) * 0.15, size * 1.05);
  pairs.forEach((s, k) => { const sz = size * (0.92 - 0.14 * k) * (0.9 + rng() * 0.15), yaw = (52 + rng() * 14) * Math.PI / 180;
    put(s, yaw, sz); put(s + 0.02, -yaw - (rng() - 0.5) * 0.2, sz * (0.9 + rng() * 0.15)); });
  return g;
}

function addLeafAt(root, P, i, T, kind, headD, rng, stemR, petioleSide, angK = 1, faceTo = null) {
  const tan = T[i].clone();
  const perp = petioleSide.clone().addScaledVector(tan, -petioleSide.dot(tan)).normalize();
  const strap = kind === "narrow", compound = kind === "compound";
  // petiole: a short thin stalk leaving the node at ~50°
  const pang = (strap ? 14 : 22 + rng() * 13) * angK * Math.PI / 180;          // close to the stem, pointing up
  const pdir = tan.clone().multiplyScalar(Math.cos(pang)).addScaledVector(perp, Math.sin(pang)).normalize();
  const pl = strap ? 0.003 : 0.004 + rng() * 0.004;                     // a short petiole
  const pp = [], N = 6; for (let q = 0; q <= N; q++) { const t = q / N; pp.push(P[i].clone().addScaledVector(pdir, pl * t).add(new THREE.Vector3(0, 0, -0.002 * t * t))); }
  const pt = tubeFromSamples(pp, (q) => stemR * (0.62 - 0.25 * q / N), () => new THREE.Color("#7b8663"), 6);
  const pm = new THREE.Mesh(pt.geometry, stemMat); pm.castShadow = true; root.add(pm);
  // a tiny bud / stipule in the axil
  const bud = new THREE.Mesh(new THREE.SphereGeometry(stemR * 0.9, 8, 6), STIP);
  bud.scale.set(1, 1, 1.8); bud.position.copy(P[i]).addScaledVector(perp, stemR * 0.9); bud.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), pdir); root.add(bud);
  // the leaf: 1/3–1/2 of the flower's diameter (strap leaves longer and narrower)
  let size = THREE.MathUtils.clamp(headD * (0.36 + rng() * 0.09), 0.014, 0.042);   // ~60% of the last version
  if (compound) size = THREE.MathUtils.clamp(headD * (0.36 + rng() * 0.06), 0.016, 0.04);
  if (strap) size = THREE.MathUtils.clamp(headD * 0.9, 0.035, 0.07);
  const leaf = leafMesh(compound ? "leaflet" : kind, size, rng);         // single small leaves (rose: one leaflet each)
  if (strap) leaf.scale.x = 0.7;
  const lang = (strap ? 4 : rng() * 8) * Math.PI / 180;     // the blade turns a little further out than the petiole
  const axis = pdir.clone().multiplyScalar(Math.cos(lang)).addScaledVector(perp, Math.sin(lang)).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
  const want = faceTo ? faceTo.clone().negate().addScaledVector(axis, faceTo.dot(axis)).normalize()   // blade facing a chosen side
    : tan.clone().addScaledVector(axis, -tan.dot(axis)).normalize().negate();
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, Math.atan2(up.clone().cross(want).dot(axis), up.dot(want))));
  // tilt the blade about its own axis so it is never seen edge-on (between lying flat and standing up)
  q.premultiply(new THREE.Quaternion().setFromAxisAngle(axis, (rng() < 0.5 ? 1 : -1) * (8 + rng() * 14) * Math.PI / 180));
  leaf.quaternion.copy(q); leaf.position.copy(pp[pp.length - 1]);
  root.add(leaf);
}

export function buildReal2(arr, opt = {}) {
  const root = new THREE.Group();
  if (opt.vase !== false) { const vm = vaseMesh(arr.vase); vm.traverse((o) => { if (o.isMesh) o.castShadow = true; }); root.add(vm); }
  arr.stems.forEach((s, si) => {
    const rng = mulberry(si * 7919 + 101);
    const green = s.kind === "greenery";
    const id = s.flower.replace("flower-", "");
    const head = green ? greeneryHead(s.params, s.scale, s.spin ?? si * 1.7)
      : flowerHead({ ...s.params, photo: true, open: s.open ?? 1 }, s.scale, s.flower);
    head.traverse((o) => { if (o.isMesh) { o.castShadow = true; if (green && greenDimmed !== false && o.material) {
      if (!o.userData.dim) { o.material = desaturate(o.material.clone(), 0.55, 1.0); o.material.color.setScalar(greenDimmed); o.material.envMapIntensity = 0.3; o.userData.dim = 1; } } } });
    const headD = green ? 0.04 : headSize(head) * 0.9;
    const { P, nodes, waterline } = segmentedPath(s, opt, rng, arr.vase);
    // radius: tapering, each internode a little different, swelling at nodes and under the head
    const r0 = green ? 0.0016 : 0.0022, r1 = green ? 0.0011 : 0.0013;
    const nI = P.length, nodeIdx = nodes.map((n) => n.i);
    const segMul = []; { let m = 1; for (let i = 0; i < nI; i++) { if (nodeIdx.includes(i)) m = 0.86 + rng() * 0.28; segMul.push(m); } }
    // arc length
    const sl = [0]; for (let i = 1; i < nI; i++) sl.push(sl[i - 1] + P[i].distanceTo(P[i - 1]));
    const total = sl[nI - 1];
    const nodeS = nodeIdx.map((i) => sl[i]);
    const [cTop, cBase] = green ? ["#7a8264", "#aab093"] : tintFor(id);
    const cT = new THREE.Color(cTop), cB = new THREE.Color(cBase);
    const radius = (i) => {
      const t = sl[i] / total; let r = (r0 + (r1 - r0) * t) * segMul[i];
      for (const ns of nodeS) { const d = (sl[i] - ns) / 0.0035; r *= 1 + 0.6 * Math.exp(-d * d); }
      if (!green && t > 0.95) r *= 1 + 0.9 * Math.sin(((t - 0.95) / 0.05) * Math.PI * 0.5);
      return r;
    };
    const colour = (i) => {
      const t = sl[i] / total; const c = cB.clone().lerp(cT, Math.pow(t, 0.6));
      for (const ns of nodeS) { const d = (sl[i] - ns) / 0.004; c.lerp(NODE_BROWN, 0.65 * Math.exp(-d * d)); }
      return c;
    };
    // denser samples near nodes so the swelling is smooth
    const tube = tubeFromSamples(P, radius, colour, 10);
    const tm = new THREE.Mesh(tube.geometry, stemMat); tm.castShadow = true; root.add(tm);
    head.position.copy(P[nI - 1]);
    head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tube.T[nI - 1].clone().normalize());
    root.add(head);
    if (opt.leaves && !green) {
      const kind = LEAF_OF[id] || "lance";
      const above = nodes.filter((nd) => nd.i > waterline + 2);
      if (above.length) {
        const top = sl[nI - 1], wl = sl[waterline] || 0, frac = (nd) => (sl[nd.i] - wl) / (top - wl);
        // the node nearest a third of the way up (above the mouth) carries the cluster
        const main = above.reduce((b, nd) => Math.abs(frac(nd) - 0.33) < Math.abs(frac(b) - 0.33) ? nd : b, above[0]);
        // a small fan of 3 leaves from (almost) the same point, all to one side of the stem, like the sketch
        const T0 = tube.T[main.i];
        let face = new THREE.Vector3(0, -1, 0); face.addScaledVector(T0, -face.dot(T0)).normalize();
        if (opt.randomSide) face.applyAxisAngle(T0, rng() * 6.28);
        const fanSide = face.clone().cross(T0).normalize();          // the fan opens sideways, its leaves facing out
        // left, middle, right: the side leaves splay ~35° from the stem, the middle one stays close to it
        const fan = [[fanSide.clone().negate(), 1.25], [face.clone().addScaledVector(fanSide, 0.25).normalize(), 0.35], [fanSide.clone(), 1.15]];
        fan.forEach(([sd, k2], k) => {
          const j = Math.min(nI - 2, main.i + (k === 1 ? 1 : 0));
          addLeafAt(root, P, j, tube.T, kind, headD, rng, radius(main.i) / 1.6, sd, k2, face);
        });
        let side = (rng() < 0.5 ? fanSide.clone() : fanSide.clone().negate()).addScaledVector(face, 0.4).normalize();
        const next = above.find((nd) => frac(nd) > frac(main) + 0.12 && frac(nd) < 0.7);
        if (next && rng() < 0.5) addLeafAt(root, P, next.i, tube.T, kind, headD, rng, radius(next.i) / 1.6, side, 1, face);
      }
    }
  });
  return root;
}
export { dimGreenery };
