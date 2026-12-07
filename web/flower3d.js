// Procedural 3D flowers + arrangements for the browser preview.
// Same parameters and maths as blender/flower_machine.py, so web and Blender match.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { makeTextureCanvases, fbm } from "./textures.js";
import { buildHead } from "./flowerforms.js";
import { glazeMaterial } from "./vase-materials/glaze.js";

const STEM_GREEN = new THREE.Color("#5f8f5a");
const LEAF_GREEN = new THREE.Color("#6fa065");

// One petal as a curved grid: u runs base -> tip, v across the width.
export function petalGeometry(length, halfWidth, pointiness, cup, colourBase, colourTip, nu = 10, nv = 6) {
  const pos = [], col = [], idx = [];
  const cA = new THREE.Color(colourBase), cB = new THREE.Color(colourTip), c = new THREE.Color();
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const w = halfWidth * Math.pow(Math.sin(Math.PI * Math.min(u * 1.02, 1)), 0.75) * (1 - 0.55 * pointiness * u * u);
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1;
      const x = u * length;
      const y = v * w;
      const z = cup * length * 1.4 * u * u + 0.25 * cup * Math.abs(v) * w * 2;
      pos.push(x, y, z);
      c.copy(cA).lerp(cB, Math.min(1, u * 1.4));
      col.push(c.r, c.g, c.b);
    }
  }
  const row = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * row + j, b = a + row;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- flower heads ----------
let FORMS = {};                                   // data/flower_forms.json -> forms
export function setFlowerForms(forms) { FORMS = forms || {}; }

// Petal surface: fine veins fanning out from the base, faint mottling, and a matching bump map
// so the veins catch the light. UV: u across the petal (0..1), v from base (0) to tip (1).
let petalTex = null;
function petalTextures() {
  if (petalTex) return petalTex;
  const W = 256, H = 512;
  const col = document.createElement("canvas"), bump = document.createElement("canvas");
  col.width = bump.width = W; col.height = bump.height = H;
  const g = col.getContext("2d"), b = bump.getContext("2d");
  g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H);
  b.fillStyle = "#808080"; b.fillRect(0, 0, W, H);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // mottling: soft blotches of slightly darker colour
  for (let i = 0; i < 260; i++) {
    const x = rnd() * W, y = rnd() * H, r = 6 + rnd() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${0.025 + rnd() * 0.035})`); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // veins: from the base (bottom of the canvas = v 0) fanning to the tip, some forking
  const vein = (x0, y0, x1, y1, w, a, depth) => {
    const mx = (x0 + x1) / 2 + (rnd() - 0.5) * 14, my = (y0 + y1) / 2;
    for (const [ctx, style] of [[g, `rgba(60,20,30,${a})`], [b, `rgba(40,40,40,${a * 3})`]]) {
      ctx.strokeStyle = style; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
    }
    if (depth > 0 && rnd() < 0.55) {
      const t = 0.4 + rnd() * 0.3, fx = x0 + (x1 - x0) * t, fy = y0 + (y1 - y0) * t;
      vein(fx, fy, x1 + (rnd() - 0.5) * 40, fy - (fy - y1) * (0.7 + rnd() * 0.3), w * 0.7, a * 0.8, depth - 1);
    }
  };
  for (let i = 0; i < 34; i++) {
    const f = (i + 0.5) / 34, x1 = f * W + (rnd() - 0.5) * 5;
    vein(W / 2 + (f - 0.5) * 30, H, x1, -10, i % 5 === 2 ? 1.6 : 1.0, i === 17 ? 0.13 : 0.05 + rnd() * 0.04, 2);
  }
  const map = new THREE.CanvasTexture(col); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const bumpMap = new THREE.CanvasTexture(bump); bumpMap.anisotropy = 4;
  petalTex = { map, bumpMap };
  return petalTex;
}

function toGeometry(m) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(m.pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(m.col, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(m.uv, 2));
  geo.setIndex(m.idx);
  geo.computeVertexNormals();
  return geo;
}

// Petals are thin and let light through: besides a soft velvet sheen, every petal glows a little
// with its own colour (cheap stand-in for light scattering inside the petal), so shaded petals
// look coloured and soft instead of grey, and petals seen against the light glow more.
let petalMat = null;
let PETAL_GAMMA = 1.35, BUMP = 1.5;
export function setPetalGamma(g, bump) { PETAL_GAMMA = g; if (bump != null) BUMP = bump; petalMat = null; }
const petalMaterial = () => {
  if (petalMat) return petalMat;
  const { map, bumpMap } = petalTextures();
  petalMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.6,
    map, bumpMap, bumpScale: BUMP, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color("#fff6f0"), specularIntensity: 0.3 });
  petalMat.onBeforeCompile = (shader) => {
    // deepen the colours a little so bright light doesn't wash petals out to pastel
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      diffuseColor.rgb = pow(diffuseColor.rgb, vec3(${PETAL_GAMMA.toFixed(2)}));`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * (gl_FrontFacing ? 0.04 : 0.12);`);
  };
  return petalMat;
};
const partMaterial = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide });

// A flower head facing +Z. flowerId picks the form (rose, lily, ...) from flower_forms.json.
// Optional cache (used by the flower-shop scene, which shows many copies of the same flower):
// identical heads share one geometry instead of being rebuilt.
let HEAD_CACHE = null;
export function setHeadCache(on) { HEAD_CACHE = on ? new Map() : null; }
export function flowerHead(p, scale = 1, flowerId = null) {
  if (HEAD_CACHE) {
    const key = `${flowerId}|${scale}|${JSON.stringify(p)}`;
    if (!HEAD_CACHE.has(key)) { const c = HEAD_CACHE; HEAD_CACHE = null; c.set(key, flowerHead(p, scale, flowerId)); HEAD_CACHE = c; }
    return HEAD_CACHE.get(key).clone();
  }
  const head = new THREE.Group();
  const { petals, parts } = buildHead(p, FORMS[flowerId] || {}, scale);
  head.add(new THREE.Mesh(toGeometry(petals), petalMaterial()));
  if (parts.idx.length) head.add(new THREE.Mesh(toGeometry(parts), partMaterial()));
  return head;
}

function stemCurve(s) {
  const base = new THREE.Vector3(...s.base), tip = new THREE.Vector3(...s.tip);
  // bend > 0: rises straight then leans outward; bend < 0: arches inward. |bend| = 0.5 is the strongest.
  const mid = base.clone().lerp(tip, 0.5);
  const k = Math.min(Math.abs(s.bend || 0) / 0.5, 1);
  const corner = (s.bend || 0) > 0
    ? new THREE.Vector3(base.x, base.y, tip.z)                               // straight up, then out
    : new THREE.Vector3(tip.x, tip.y, base.z + 0.25 * (tip.z - base.z));     // out first, then up
  mid.lerp(corner, k);
  return new THREE.QuadraticBezierCurve3(base, mid, tip);
}

import { stemBody, stemMaterial as roughStemMaterial, desaturate } from "./stems.js";
let STEM_VASE = null;                            // the vase the stems stand in (for the part under water)
export function setStemVase(v) { STEM_VASE = v; }

const texCache = new Map();
function canvasTexture(canvas, srgb, repeat, rotation = 0) {
  const key = canvas;
  if (!texCache.has(key)) {
    const t = new THREE.CanvasTexture(canvas);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
  }
  const t = texCache.get(key).clone();
  t.repeat.set(...repeat);
  t.center.set(0.5, 0.5);
  t.rotation = rotation;
  t.needsUpdate = true;
  return t;
}

// Material for vases and plinths: finish (glass / glossy / matte / metal) + optional procedural texture.
export function surfaceMaterial({ colour, finish = "matte", roughness = 0.8, texture, tint }, repeat = [1, 1], rotation = 0) {
  let mat;
  if (finish === "glass") {
    mat = new THREE.MeshPhysicalMaterial({ color: tint ? "#ffffff" : colour, roughness, metalness: 0,
      transmission: 1, thickness: 0.004, ior: 1.47, transparent: true, side: THREE.DoubleSide,
      specularIntensity: 1, envMapIntensity: 1.2 });
    if (tint) { mat.attenuationColor = new THREE.Color(colour); mat.attenuationDistance = 0.012; mat.thickness = 0.02; }
    return mat;
  }
  if (finish === "metal") mat = new THREE.MeshStandardMaterial({ color: colour, roughness, metalness: 1, envMapIntensity: 1.4 });
  else if (finish === "glossy") mat = new THREE.MeshPhysicalMaterial({ color: colour, roughness, clearcoat: 1,
    clearcoatRoughness: 0.06, sheen: 0, side: THREE.DoubleSide });
  else mat = new THREE.MeshStandardMaterial({ color: colour, roughness, side: THREE.DoubleSide });

  const tex = makeTextureCanvases(texture, colour, roughness);
  if (tex) {
    mat.color.set("#ffffff");                       // the colour lives in the texture
    mat.map = canvasTexture(tex.colour, true, repeat, rotation);
    mat.roughnessMap = canvasTexture(tex.roughness, false, repeat, rotation);
    mat.roughness = 1;
    mat.bumpMap = canvasTexture(tex.bump, false, repeat, rotation);
    mat.bumpScale = texture === "plaster" ? 0.15 : finish === "glossy" ? 0.4 : 0.8;
  }
  return mat;
}

// Rounded cylinder (lathe of a rectangle with rounded corners), axis Z.
function roundedCylinder(radius, height, bevel = 0.006) {
  const b = Math.min(bevel, height / 3, radius / 3), h = height / 2, pts = [new THREE.Vector2(0, -h)];
  const arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 6; i++) { const a = a0 + (a1 - a0) * i / 6; pts.push(new THREE.Vector2(cx + b * Math.cos(a), cy + b * Math.sin(a))); } };
  arc(radius - b, -h + b, -Math.PI / 2, 0);
  arc(radius - b, h - b, 0, Math.PI / 2);
  pts.push(new THREE.Vector2(0, h));
  const geo = new THREE.LatheGeometry(pts, 96);
  geo.rotateX(Math.PI / 2);
  return geo;
}

// Pebble: sphere with gentle noise so it is not perfectly round.
function pebble(radius, seed) {
  const geo = new THREE.SphereGeometry(radius, 64, 32);
  const pos = geo.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    const u = Math.atan2(n.y, n.x) / (2 * Math.PI) + 0.5, w = n.z * 0.5 + 0.5;
    v.multiplyScalar(1 + 0.07 * (fbm(u, w, 3, 4, seed) - 0.5));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// A plinth from its definition in data/plinths.json. Z-up; the top surface is at z = 0.
export function plinthMesh(def) {
  const g = new THREE.Group();
  def.parts.forEach((part, i) => {
    let geo, repeat, rotation = 0;
    if (part.type === "box") {
      const [x, y, z] = part.size;
      geo = new RoundedBoxGeometry(x, y, z, 4, Math.min(0.006, Math.min(x, y, z) / 3));
      repeat = part.repeat || [1, 1];
    } else if (part.type === "cylinder") {
      geo = roundedCylinder(part.radius, part.height);
      repeat = part.repeat || [3, 1];
      if (part.height > part.radius * 2) rotation = Math.PI / 2;      // grain runs along legs and columns
    } else {
      geo = pebble(part.radius, 100 + i);
      repeat = part.repeat || [2, 1];
    }
    const mesh = new THREE.Mesh(geo, surfaceMaterial({ ...part, roughness: part.roughness ?? 0.8 }, repeat, rotation));
    mesh.position.set(...part.position);
    if (part.scale) mesh.scale.set(...part.scale);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { part, repeat, rotation };
    g.add(mesh);
  });
  return g;
}

// Put scanned ambientCG maps on every part of a plinth. maps = { color, roughness, normalgl, metalness } URLs.
const loader = new THREE.TextureLoader();
const loaded = new Map();
function loadMap(url, srgb) {
  if (!loaded.has(url)) {
    const t = loader.load(url);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    loaded.set(url, t);
  }
  return loaded.get(url);
}
export function applySurfaceMaps(plinthGroup, maps, tint = "#ffffff") {
  plinthGroup.traverse((mesh) => {
    if (!mesh.isMesh || !mesh.userData.part) return;
    const { part, repeat, rotation } = mesh.userData;
    const place = (t) => { const c = t.clone(); c.repeat.set(...repeat); c.center.set(0.5, 0.5); c.rotation = rotation; c.needsUpdate = true; return c; };
    const metal = part.finish === "metal";
    const opts = {
      color: tint, map: place(loadMap(maps.color, true)), roughness: 1, metalness: metal ? 1 : 0,
      envMapIntensity: metal ? 1.4 : 1,
    };
    if (maps.roughness) opts.roughnessMap = place(loadMap(maps.roughness, false));
    if (maps.normalgl) { opts.normalMap = place(loadMap(maps.normalgl, false)); opts.normalScale = new THREE.Vector2(0.8, 0.8); }
    if (maps.metalness) opts.metalnessMap = place(loadMap(maps.metalness, false));
    if (part.finish === "glossy") Object.assign(opts, { clearcoat: 1, clearcoatRoughness: 0.08 });
    mesh.material = new THREE.MeshPhysicalMaterial(opts);
  });
}

const FALLBACK_VASE = { finish: "glass", colour: "#eef4f2", roughness: 0.04, water: 0.12,
  profile: [[0, 0], [0.045, 0], [0.05, 0.01], [0.068, 0.07], [0.07, 0.11], [0.058, 0.17], [0.036, 0.205], [0.032, 0.225], [0.04, 0.24]] };
const FALLBACK_BASIN = { finish: "matte", colour: "#1d1c1b", roughness: 0.4, water: 0.045, shallow: true,
  profile: [[0, 0], [0.13, 0], [0.15, 0.01], [0.16, 0.05], [0.162, 0.06]] };

// Smooth outer profile, rounded lip, and an inner wall so the vase has real thickness.
function vaseProfile(profile, wall, floor) {
  const base = profile.slice(0, 2).map(([r, h]) => new THREE.Vector2(r, h));
  const curve = new THREE.SplineCurve(profile.slice(1).map(([r, h]) => new THREE.Vector2(r, h)));
  const outer = [base[0], ...curve.getPoints(Math.max(24, profile.length * 10))]
    .map((p) => new THREE.Vector2(Math.max(0, p.x), Math.max(0, p.y)));
  const top = outer[outer.length - 1];
  const lip = [];
  for (let i = 1; i < 8; i++) {                      // half circle over the rim
    const a = Math.PI * i / 8;
    lip.push(new THREE.Vector2(top.x - wall / 2 + (wall / 2) * Math.cos(a), top.y + (wall / 2) * Math.sin(a)));
  }
  const inner = outer.slice(1).reverse()
    .filter((p) => p.y >= floor)
    .map((p) => new THREE.Vector2(Math.max(0.002, p.x - wall), p.y));
  return [...outer, ...lip, ...inner, new THREE.Vector2(0, floor)];
}

// A vase designed in the Vase Lab: profile [[r, y], ...] in metres sampled evenly in height, procedural glaze
const GLASS_RIM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  uniforms: { col: { value: new THREE.Color("#f6f1ea") } },
  vertexShader: "varying vec3 n; varying vec3 vv; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); vv = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }",
  fragmentShader: "uniform vec3 col; varying vec3 n; varying vec3 vv; void main(){ float f = pow(1.-abs(dot(normalize(n),normalize(vv))), 2.); gl_FragColor = vec4(col*(f*.7 + .06), 1.); }" });
function glassVaseMesh(v) {                              // step-1 clear glass vase
  const g = new THREE.Group(), inner = new THREE.Group(); inner.rotation.x = Math.PI / 2;
  const prof = v.profile.map(([r, y]) => new THREE.Vector2(r, y)), top = prof[prof.length - 1], H = top.y, t = 0.0032, baseT = 0.01;
  const pts = [new THREE.Vector2(0.0001, 0), ...prof];
  for (let i = 1; i <= 6; i++) { const a = Math.PI * i / 6; pts.push(new THREE.Vector2(top.x - t / 2 + Math.cos(a) * t / 2, H + Math.sin(a) * t * 0.5)); }
  for (let i = prof.length - 1; i >= 0; i--) { const p = prof[i]; if (p.y < baseT) break; pts.push(new THREE.Vector2(Math.max(0.002, p.x - t), p.y)); }
  pts.push(new THREE.Vector2(0.0001, baseT));
  const geo = new THREE.LatheGeometry(pts, 160);
  const mat = new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.22, transmission: 1, thickness: 0.007, ior: 1.5, metalness: 0,
    attenuationColor: new THREE.Color("#eef2f4"), attenuationDistance: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 1.6 });
  const body = new THREE.Mesh(geo, mat); body.castShadow = true; inner.add(body);
  const rim = new THREE.Mesh(geo, GLASS_RIM); rim.renderOrder = 3; inner.add(rim);
  g.add(inner); return g;
}
function labVaseMesh(v) {
  if (v.glassSolid) return glassVaseMesh(v);
  const g = new THREE.Group();
  const inner = new THREE.Group();                    // built Y-up, then turned Z-up (same as vaseMesh)
  inner.rotation.x = Math.PI / 2;
  const mat = glazeMaterial(THREE, v.glaze || "ming", v.bounds);
  const outer = v.profile.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.0005), y));
  const body = new THREE.Mesh(new THREE.LatheGeometry(outer, 160), mat);
  body.castShadow = true; body.receiveShadow = true; inner.add(body);
  const [rt, yt] = v.profile[v.profile.length - 1], t = Math.min(0.0045, rt * 0.25);
  const wallPts = [new THREE.Vector2(rt, yt), new THREE.Vector2(Math.max(0.001, rt - t), yt)];
  for (let i = v.profile.length - 2; i >= 0; i--) { const [r, y] = v.profile[i]; if (y < 0.009) break; wallPts.push(new THREE.Vector2(Math.max(0.001, r - t), y)); }
  wallPts.push(new THREE.Vector2(0.0001, 0.009));
  if (v.glaze !== "glass") inner.add(new THREE.Mesh(new THREE.LatheGeometry(wallPts, 96),
    new THREE.MeshStandardMaterial({ color: "#2a2622", roughness: 0.7, side: THREE.DoubleSide })));
  else { body.castShadow = false; body.renderOrder = 2; }
  if (v.handle && v.handle.length > 2) {
    const rad = Math.max(0.0035, yt * 0.016);
    for (const side of [1, -1]) {
      const curve = new THREE.CatmullRomCurve3(v.handle.map(([x, y]) => new THREE.Vector3(side * x, y, 0)));
      const h = new THREE.Mesh(new THREE.TubeGeometry(curve, 60, rad, 10, false), mat);
      h.castShadow = true; inner.add(h);
    }
  }
  g.add(inner);
  return g;
}

export function vaseMesh(v) {
  if (v && v.lab) return labVaseMesh(v);
  if (!v.profile) v = v.shape === "suiban" ? FALLBACK_BASIN : FALLBACK_VASE;   // arrangements saved before vases.json
  const g = new THREE.Group();
  const segments = v.segments || 128;
  const faceted = segments <= 12;
  const wall = v.finish === "glass" ? 0.0025 : 0.004;
  const pts = vaseProfile(v.profile, wall, v.floor ?? (v.shallow || v.low ? 0.008 : 0.012));
  const geo = new THREE.LatheGeometry(pts, segments);
  const top = Math.max(...pts.map((p) => p.y));
  if (v.rim_wave || v.ribs) {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(x, z);
      let k = 1, dy = 0;
      if (v.ribs && y > 0.01) k *= 1 + v.ribs.amount * Math.cos(v.ribs.count * a);           // fluting
      if (v.rim_wave) {                                                                        // ruffled rim
        const t = THREE.MathUtils.clamp((y - (top - 0.03)) / 0.03, 0, 1);
        k *= 1 + v.rim_wave.amount * t * Math.sin(v.rim_wave.count * a);
        dy = 0.006 * t * Math.cos(v.rim_wave.count * a);
      }
      pos.setXYZ(i, x * k, y + dy, z * k);
    }
  }
  geo.computeVertexNormals();
  const mat = surfaceMaterial(v, v.repeat || [2, 2]);
  mat.flatShading = faceted;

  const inner = new THREE.Group();                    // built Y-up, then turned Z-up
  inner.rotation.x = Math.PI / 2;
  const body = new THREE.Mesh(geo, mat);
  body.castShadow = true;
  body.receiveShadow = true;
  inner.add(body);

  if (v.handles) {                                    // two loop handles between neck and shoulder
    const hGeo = new THREE.TorusGeometry(0.03, 0.0055, 16, 40, Math.PI);
    [1, -1].forEach((side) => {
      const h = new THREE.Mesh(hGeo, mat);
      h.rotation.z = -side * Math.PI / 2;
      h.position.set(side * 0.045, 0.19, 0);
      h.castShadow = true;
      inner.add(h);
    });
  }
  if (v.water) {
    const rAt = v.profile.reduce((r, [pr, ph]) => (ph <= v.water ? pr : r), 0.05) - wall;
    const water = new THREE.Mesh(new THREE.CircleGeometry(rAt * 0.98, 64),
      new THREE.MeshPhysicalMaterial({ color: "#c9dadb", roughness: 0.02, transmission: 0.9, transparent: true,
        opacity: 0.5, ior: 1.33 }));
    water.rotation.x = -Math.PI / 2;
    water.position.y = v.water;
    inner.add(water);
  }
  g.add(inner);
  return g;
}

// Build a full arrangement. Returns { group, update(t) } where update animates growth.
const stemMaterial = new THREE.MeshStandardMaterial({ color: STEM_GREEN, roughness: 0.8 });
const leafMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.7 });
const leafGeometry = petalGeometry(0.06, 0.012, 0.6, 0.1, LEAF_GREEN, LEAF_GREEN);
const Z_AXIS = new THREE.Vector3(0, 0, 1);
const greenStemMaterial = new THREE.MeshStandardMaterial({ color: "#6b7f4f", roughness: 0.85 });

// ---------- greenery: the real cut-out photograph on one plane (flat leaves) or two crossed planes ----------
// The sprite is stored upright with the stem end at params.anchor; the plant's axis follows the stem (+Z).
const greenMats = new Map();
const greenLoader = new THREE.TextureLoader();
function greenMaterial(sprite) {
  if (greenMats.has(sprite)) return greenMats.get(sprite);
  const map = greenLoader.load("/data/" + sprite);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mat = desaturate(new THREE.MeshStandardMaterial({ map, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.85, metalness: 0,
    color: new THREE.Color(0.8, 0.8, 0.8), envMapIntensity: 0.3 }), 0.55, 1.0);   // lighter grey-green, less saturated, like the stem leaves
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.35, side: THREE.DoubleSide });
  const m = { mat, depth };
  greenMats.set(sprite, m);
  return m;
}
export function greeneryHead(p, scale = 1, spin = 0) {
  const head = new THREE.Group();
  const H = (p.length || 0.2) * scale, W = H * (p.aspect || 1);
  const [ax, ay] = p.anchor || [0.5, 0];
  const { mat, depth } = greenMaterial(p.sprite);
  const planes = p.flat ? [0] : [0, Math.PI / 2];
  for (const a of planes) {
    const g = new THREE.PlaneGeometry(W, H);
    g.translate(W * (0.5 - ax), H * (0.5 - ay), 0);     // anchor (stem end) at the origin
    g.rotateX(Math.PI / 2);                              // image up -> +Z (along the stem)
    g.rotateZ(spin + a);
    const m = new THREE.Mesh(g, mat);
    m.customDepthMaterial = depth;
    m.castShadow = true;
    head.add(m);
  }
  head.userData.greenery = true;
  return head;
}

// One stem: tube + leaf + flower head, all in the arrangement's Z-up space.
export function buildStem(s, index, colourOverrides = {}) {
  const group = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.BufferGeometry(), roughStemMaterial());
  stem.castShadow = true;
  const leaf = new THREE.Group();                     // small leaves growing from a node (stems.js)
  const green = s.kind === "greenery" || String(s.flower).startsWith("green-");
  const head = green
    ? greeneryHead(s.params, s.scale, (s.spin ?? index * 1.7))
    : flowerHead({ ...s.params, photo: !colourOverrides[s.flower], ...(colourOverrides[s.flower] || {}), open: s.open ?? 1 }, s.scale, s.flower);
  head.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.userData.stemIndex = index; } });
  head.userData.flower = s.flower;
  const box = new THREE.Box3().setFromObject(head), size = box.getSize(new THREE.Vector3());
  group.add(stem, leaf, head);
  const st = { group, stem, leaf, head, index, flower: s.flower, green, headD: Math.max(size.x, size.y, size.z) * 0.9,
    total: 0, delay: index * 0.25, grow: 1 };
  reshapeStem(st, s);
  return st;
}

// Re-run after the tip moves or the stem bends: new stem body and leaves, head moved (its geometry is reused).
export function reshapeStem(st, s) {
  const body = stemBody(s, st.index, STEM_VASE, st.headD, st.green);
  const old = st.stem.geometry;
  st.stem.geometry = body.geometry;
  old.dispose();
  st.total = st.stem.geometry.index.count;
  for (const c of [...st.leaf.children]) { st.leaf.remove(c); if (c.geometry && c.geometry.type !== "SphereGeometry") c.geometry.dispose(); }
  body.leaves.forEach((m) => st.leaf.add(m));
  st.head.quaternion.setFromUnitVectors(Z_AXIS, body.tipTangent);
  st.head.position.copy(body.tipPoint);
  st.headScale = s.scale;
  applyGrowth(st, st.grow);
}

function applyGrowth(st, k) {            // k: 0 = not grown, 1 = fully grown
  st.grow = k;
  st.stem.geometry.setDrawRange(0, Math.floor(st.total * k / 3) * 3);
  st.leaf.visible = k > 0.55;
  const h = THREE.MathUtils.clamp((k - 0.6) / 0.4, 0, 1);
  st.head.scale.setScalar(1 - Math.pow(1 - h, 3));
}

export function buildArrangement(arr, colourOverrides = {}) {
  const root = new THREE.Group();
  root.rotation.x = -Math.PI / 2;           // Z-up (Blender) -> Y-up (three)
  setStemVase(arr.vase);
  root.add(vaseMesh(arr.vase));
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  const stems = arr.stems.map((s, i) => {
    const st = buildStem(s, i, colourOverrides);
    applyGrowth(st, 0);
    root.add(st.group);
    return st;
  });

  function update(t) {          // t = seconds since the arrangement started
    for (const st of stems) {
      const k = THREE.MathUtils.clamp((t - st.delay) / 1.5, 0, 1);
      if (k !== st.grow) applyGrowth(st, k);
    }
  }
  function addStem(s, i) {      // a new flower placed by hand: appears fully grown
    const st = buildStem(s, i, colourOverrides);
    st.delay = -1e9;
    root.add(st.group);
    stems.push(st);
    return st;
  }
  function removeStem(i) {
    root.remove(stems[i].group);
    stems.splice(i, 1);
    stems.forEach((st, j) => { st.index = j; st.head.traverse((o) => { if (o.isMesh) o.userData.stemIndex = j; }); });
  }
  function replaceStem(i, s) {  // rebuild one stem (after a size or colour change)
    const st = buildStem(s, i, colourOverrides);
    st.delay = -1e9;
    root.remove(stems[i].group);
    root.add(st.group);
    stems[i] = st;
    return st;
  }
  return { group: root, update, stems, growers: stems, addStem, removeStem, replaceStem };
}

// ---------- specimen: a flower head with a short stem and one small leaf, for cards ----------
// Returned group is Y-up (three's own space), with the flower turned towards +Z (the viewer).
const FACING = { spike: 88, globe: 55, calla: 45, strelitzia: 10, fritillary: 80, protea: 40, seaholly: 45, coneflower: 40, scabiosa: 42, orchid: 20, bell: 80, tulip: 22, trumpet: 30, lily: 32, waterlily: 40, daisy: 42, simple: 40, rose: 34, peony: 34 };
export function buildSpecimen(params, flowerId) {
  const g = new THREE.Group();
  const form = (FORMS[flowerId] || {}).form || "simple";
  const size = (FORMS[flowerId] || {}).size || 1;
  const tilt = (FACING[form] ?? 35) * Math.PI / 180;
  const facing = new THREE.Vector3(0, Math.sin(tilt), Math.cos(tilt));   // towards the viewer, a little upwards

  const head = flowerHead(params, 1, flowerId);
  head.quaternion.setFromUnitVectors(Z_AXIS, facing);
  g.add(head);

  const len = 0.05 + 0.02 * size;                     // short stem, like a cut flower on a card
  const top = facing.clone().multiplyScalar(-0.004);
  const curve = new THREE.QuadraticBezierCurve3(
    top, new THREE.Vector3(0.006, -len * 0.5, -0.01), new THREE.Vector3(-0.004, -len, -0.012));
  const stem = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.0026, 8, false), stemMaterial);
  g.add(stem);
  const leaf = new THREE.Mesh(petalGeometry(0.03 + 0.01 * size, 0.007, 0.6, 0.15, LEAF_GREEN, LEAF_GREEN), leafMaterial);
  leaf.position.copy(curve.getPoint(0.7));
  leaf.rotation.set(0, 0.25, -0.55);                  // lies facing the viewer, pointing down-right
  g.add(leaf);
  return g;
}
