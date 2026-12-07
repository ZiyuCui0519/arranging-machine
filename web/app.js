import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { LEAF_OF, LEAF_CREDIT } from "./stems.js";
import { buildArrangement, flowerHead, plinthMesh, vaseMesh, applySurfaceMaps, setFlowerForms, reshapeStem, buildSpecimen } from "./flower3d.js";
import { CLASSICS, recommendFor, fitCheck, suggestFor } from "./vasegeo.js";
import { initShelf } from "./shelf.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
let catalogue = [];
let vases = [];
let plinths = [];
let vaseId = "clear-jar";             // default vase is the clear glass jar
let plinthId = "gallery";
let surfaces = {};                 // data/surfaces.json: candidate scanned materials per plinth
const surfaceByPlinth = {};        // the material chosen for each plinth this session (null = generated)
let petalPalette = [];             // data/flower_forms.json palette
const colourOverrides = {};        // flower id -> { colour, colour_2 } chosen by the user
let selectedFlower = null;
let style = "western";
let filterType = "all";

// ---------- navigation ----------
$$(".tab[data-view]").forEach((b) => (b.onclick = () => showView(b.dataset.view)));
function showView(name) {
  $$(".tab[data-view]").forEach((t) => t.classList.toggle("active", t.dataset.view === name));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
  if (name === "arrange") resize();
  if (name === "datasets") search();
  if (name === "archive") renderArchive();
}

// ---------- 3D stage ----------
const stage = $("#stage");
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;                        // soft white light, 4500K, faint halo (chosen 5 Dec, 23:26)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;               // soft-edged shadows
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// background: near-black with a faint, soft warm halo behind the flowers (gaussian falloff, dithered; ~70% strength)
function haloTexture(w, h) {
  const W = Math.max(64, Math.round(w / 3)), H = Math.max(64, Math.round(h / 3)), c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), cx = W * 0.52, cy = H * 0.34, R = H * 0.46, I = 0.7;
  g.fillStyle = "#050506"; g.fillRect(0, 0, W, H);
  const gr = g.createRadialGradient(cx, cy, 0, cx, cy, R);
  for (let k = 0; k <= 24; k++) { const x = k / 24, a = Math.exp(-x * x * 4.2) * (1 - x) ** 0.5 * I;
    gr.addColorStop(x, `rgb(${Math.round(5 + 34 * a)},${Math.round(5 + 25 * a)},${Math.round(6 + 15 * a)})`); }
  g.save(); g.translate(cx, cy); g.scale(1, 1.25); g.translate(-cx, -cy); g.fillStyle = gr; g.fillRect(-W, -H, 3 * W, 3 * H); g.restore();
  const id = g.getImageData(0, 0, W, H); for (let i = 0; i < id.data.length; i += 4) { const n = (Math.random() - 0.5) * 2; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
  g.putImageData(id, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const pmrem = new THREE.PMREMGenerator(renderer);
// neutral studio environment: a big soft box overhead and tall soft strips all round (bright edges on glass)
{
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d");
  g.fillStyle = "#121214"; g.fillRect(0, 0, 1024, 512);
  const blob = (x, y, rx, ry, col, a) => { const R = Math.max(rx, ry), gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
    g.save(); g.globalAlpha = a; g.translate(x, y); g.scale(rx / R, ry / R); g.translate(-x, -y); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.restore(); };
  blob(512, 40, 700, 140, "#fffaf4", 1); for (let i = 0; i < 6; i++) blob(85 + i * 171, 250, 30, 160, "#f6f3ef", 0.85);
  const et = new THREE.CanvasTexture(c); et.colorSpace = THREE.SRGBColorSpace;
  scene.environment = pmrem.fromEquirectangular(et).texture;
}

const camera = new THREE.PerspectiveCamera(30, 1, 0.01, 20);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 0.4;
controls.maxDistance = 3;
function resetView() {
  camera.position.set(1.15, 0.55, 1.35);
  controls.target.set(0, 0.16, 0);
  controls.update();
}
resetView();

// soft 4500K key from front-left above + cool-neutral sky light (reference image lighting, slightly warmed)
scene.add(new THREE.HemisphereLight("#f8f2ed", "#3d3b3b", 1.1));
const key = new THREE.DirectionalLight("#fff2e4", 1.6);
key.position.set(-0.25, 1.6, 0.95);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.radius = 14; key.shadow.blurSamples = 25;
key.shadow.bias = -0.0006;
Object.assign(key.shadow.camera, { left: -0.6, right: 0.6, top: 0.6, bottom: -0.6, near: 0.1, far: 5 });
scene.add(key);
const fill = new THREE.DirectionalLight("#e7e7e8", 0.2);
fill.position.set(0.8, 0.3, -0.2);
scene.add(fill);

const world = new THREE.Group();          // Z-up world like Blender
world.rotation.x = -Math.PI / 2;
scene.add(world);
let plinthObj = null;
function showPlinth(def) {               // always the white gallery cube, no surface choice
  if (plinthObj) return;
  plinthObj = plinthMesh(plinths.find((x) => x.id === "gallery") || def);
  world.add(plinthObj);
}

// ---------- surface: material balls for the current plinth ----------
const THUMB = (id) => `https://acg-media.struffelproductions.com/file/ambientCG-Web/media/thumbnail/128-JPG-242424/${id}.jpg`;
function renderSurfaceBar() {
  const cfg = surfaces[plinthId];
  const ids = cfg ? cfg.candidates : [];
  const current = surfaceByPlinth[plinthId] || null;
  const def = plinths.find((x) => x.id === plinthId);
  const base = def ? def.parts[0].colour : "#888";
  $("#surface-balls").innerHTML =
    `<button class="ball ${current ? "" : "on"}" data-id="" title="Generated" style="background-color:${base}"></button>` +
    ids.map((id) => `<button class="ball ${current === id ? "on" : ""}" data-id="${id}" title="${id}"
        style="background-image:url('${THUMB(id)}')"></button>`).join("");
  $("#surface-name").textContent = current || "Generated";
  $("#surface-bar").style.display = ids.length ? "" : "none";
  $$("#surface-balls .ball").forEach((b) => (b.onclick = () => applySurface(b.dataset.id || null, b)));
}

async function applySurface(id, ball) {
  surfaceByPlinth[plinthId] = id;
  $$("#surface-balls .ball").forEach((b) => b.classList.toggle("on", (b.dataset.id || null) === id));
  if (!id) {                                     // back to the generated material
    const def = plinths.find((x) => x.id === plinthId);
    if (plinthObj) world.remove(plinthObj);
    plinthObj = plinthMesh(def);
    world.add(plinthObj);
    $("#surface-name").textContent = "Generated";
    return;
  }
  if (ball) ball.classList.add("loading");
  $("#surface-name").textContent = `Loading ${id}…`;
  try {
    const res = await fetch("/api/texture/" + id);
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    if (surfaceByPlinth[plinthId] !== id) return;   // user clicked another ball meanwhile
    applySurfaceMaps(plinthObj, data.maps, (surfaces[plinthId] || {}).tint || "#ffffff");
    $("#surface-name").textContent = id;
  } catch (e) {
    $("#surface-name").textContent = "Couldn't load";
    $("#status").textContent = `Texture ${id} failed:\n${e.message}`;
    console.error(e);
  } finally {
    if (ball) ball.classList.remove("loading");
  }
}

let current = null, started = 0;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  if (scene.background) scene.background.dispose();
  scene.background = haloTexture(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();
renderer.setAnimationLoop(() => {
  if (current) current.update((performance.now() - started) / 1000);
  placeRing();
  controls.update();
  renderer.render(scene, camera);
});

// ---------- flower cards: 3D specimen renders (dark card, flower + short stem) ----------
const SPEC_W = 360, SPEC_H = 270;
let specRenderer = null, specScene = null;
const specCache = new Map();
let cardIndex = {};                // data/cards/cards.json: real-photo cards made by scripts/make_cards.py
function cardImage(flowerId) {     // the A1-b photo card, or the 3D render if no photo card exists
  return cardIndex[flowerId] ? `/data/${cardIndex[flowerId].file}?v=${cardIndex[flowerId].photo}` : specimenImage(flowerId);
}
function specimenImage(flowerId) {
  const item = catalogue.find((i) => i.id === flowerId);
  if (!item) return "";
  const params = { ...item.params, ...(colourOverrides[flowerId] || {}) };
  const key = `${flowerId}|${params.colour}`;
  if (specCache.has(key)) return specCache.get(key);
  if (!specRenderer) {
    specRenderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    specRenderer.setPixelRatio(1);
    specRenderer.setSize(SPEC_W, SPEC_H, false);
    specRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    specScene = new THREE.Scene();
    specScene.background = new THREE.Color("#17140f");                 // warm near-black, like the reference cards
    specScene.environment = new THREE.PMREMGenerator(specRenderer).fromScene(new RoomEnvironment(), 0.04).texture;
    specScene.environmentIntensity = 0.6;
    specScene.add(new THREE.HemisphereLight("#fff6ea", "#1a1612", 0.6));
    const k = new THREE.DirectionalLight("#fff1dc", 2.2); k.position.set(-0.6, 1.2, 1.4); specScene.add(k);
    const r = new THREE.DirectionalLight("#e8eeff", 0.6); r.position.set(1, 0.4, -1); specScene.add(r);
  }
  const obj = buildSpecimen(params, flowerId);
  specScene.add(obj);
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(26, SPEC_W / SPEC_H, 0.001, 5);
  const span = Math.max(size.y * 1.18, size.x * 1.18 * SPEC_H / SPEC_W);
  cam.position.set(centre.x, centre.y + span * 0.08, centre.z + span / (2 * Math.tan(13 * Math.PI / 180)) + size.z / 2);
  cam.lookAt(centre);
  specRenderer.render(specScene, cam);
  const url = specRenderer.domElement.toDataURL("image/jpeg", 0.9);
  specScene.remove(obj);
  obj.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
  specCache.set(key, url);
  return url;
}

// ---------- arrangement display ----------
const history = [];
let pointer = -1;

function showArrangement(arr, { record = true, instant = false } = {}) {
  if (current) world.remove(current.group);
  current = buildArrangement(arr, colourOverrides);
  current.group.rotation.x = 0;          // already inside the Z-up world
  world.add(current.group);
  started = instant ? performance.now() - 1e6 : performance.now();
  deselectStem();

  if (record) {
    history.splice(pointer + 1);
    history.push(arr);
    pointer = history.length - 1;
  }
  $("#undo").disabled = pointer <= 0;
  $("#redo").disabled = pointer >= history.length - 1;
  $("#prompt").value = arr.name;
  if (arr.vase && arr.vase.id) { vaseId = arr.vase.id; $("#vase-name").textContent = arr.vase.name; }
  const pl = arr.plinth || plinths.find((x) => x.id === "gallery");
  if (pl) {
    plinthId = pl.id;
    if (arr.surface !== undefined) surfaceByPlinth[pl.id] = arr.surface;
    $("#plinth-name").textContent = pl.name;
    showPlinth(pl);
  }

  if (shelf) shelf.update(arr);
  $("#next-step").disabled = !arr.stems.length;
  try { sessionStorage.setItem("amArr", JSON.stringify({ arr, style, vaseId, step, bouquet: step === 2 ? bouquet : arr })); } catch {}
  renderPalette(arr);
  if (arr.flowers.length) selectFlower(arr.flowers[0].id);
  else { selectedFlower = null; renderPetalColours(); $("#ref-img").removeAttribute("src"); $("#reference").classList.add("empty"); $("#ref-name").textContent = ""; $("#ref-meaning").textContent = "Add a flower to begin"; }
  updateStatus(arr);
}

function rebuildInPlace() {                    // recolour without replaying the growth animation
  const arr = history[pointer];
  if (!arr || !current) return;
  world.remove(current.group);
  current = buildArrangement(arr, colourOverrides);
  current.group.rotation.x = 0;
  world.add(current.group);
  started = performance.now() - 1e6;
}

function renderPetalColours() {
  const box = $("#petal-colours");
  const arr = history[pointer];
  const f = arr && arr.flowers.find((x) => x.id === selectedFlower);
  if (!f) { box.innerHTML = ""; return; }
  const current = colourOverrides[f.id];
  const options = [{ name: "From photo", colour: f.colour, original: true }, ...petalPalette];
  const chosen = options.find((o) => (o.original ? !current : current && current.colour === o.colour)) || options[0];
  box.innerHTML = `<p class="panel-sub">PETAL COLOUR</p><div class="pc-grid">` + options.map((o, i) =>
    `<button class="pc ${o === chosen ? "on" : ""}" data-i="${i}" title="${o.name}"><span class="sw" style="background:${o.colour}"></span></button>`
  ).join("") + `</div><p class="pc-name">${chosen.name}</p>`;
  box.querySelectorAll(".pc").forEach((b) => (b.onclick = () => {
    const o = options[+b.dataset.i];
    if (o.original) delete colourOverrides[f.id];
    else colourOverrides[f.id] = { colour: o.colour, colour_2: o.colour_2 };
    rebuildInPlace();
    renderPalette(history[pointer], { keepSelection: true });
  }));
}

function renderPalette(arr, { keepSelection = false } = {}) {
  $("#chosen").innerHTML = arr.flowers.map((f) => {
    const item = catalogue.find((i) => i.id === f.id);
    const img = item ? `url('/data/${item.image}')` : "none";
    return `<button class="swatch-btn" data-id="${f.id}">
      <img class="spec" src="${cardImage(f.id)}" alt="">
      <span class="nm">${f.name}</span><br><span class="mn">${f.meaning}</span></button>`;
  }).join("");
  const greens = arr.greenery || greeneryListFor(arr);
  $("#chosen-green").innerHTML = greens.map((g) => `<button class="swatch-btn" data-id="${g.id}">
      <img class="spec" src="${cardImage(g.id)}" alt="">
      <span class="nm">${g.name}</span><br><span class="mn">${g.meaning}</span></button>`).join("");
  $$("#chosen .swatch-btn, #chosen-green .swatch-btn").forEach((b) => (b.onclick = () => selectFlower(b.dataset.id)));
  if (keepSelection && selectedFlower) selectFlower(selectedFlower);
}

function selectFlower(id) {
  selectedFlower = id;
  $$("#chosen .swatch-btn, #chosen-green .swatch-btn").forEach((b) => b.classList.toggle("active", b.dataset.id === id));
  renderPetalColours();
  const item = catalogue.find((i) => i.id === id);
  if (!item) return;
  $("#reference").classList.remove("empty");
  $("#ref-img").src = cardImage(id);
  $("#ref-name").textContent = item.name;
  $("#ref-meaning").textContent = item.meaning;
  $("#ref-label").innerHTML = item.type === "greenery" ? creditHTML(item, "Greenery") : "Photograph · Oxford 102 Flowers";
  if (current) {                          // gently lift the selected flowers
    for (const g of current.growers) g.head.userData.highlight = g.flower === id;
  }
}

// ---------- prompt + controls ----------
function setStyle(next) {
  style = next;
  $$(".style-btn").forEach((x) => x.classList.toggle("active", x.dataset.style === next));
  if ($("#prompt").value.trim()) arrangeNow();
}
$$(".style-btn").forEach((b) => (b.onclick = () => setStyle(b.dataset.style)));
$("#prompt").oninput = () => ($("#arrange-error").textContent = "");
$("#arrange-form").onsubmit = (e) => { e.preventDefault(); arrangeNow(); };
$("#reset-view").onclick = resetView;
$("#undo").onclick = () => { if (pointer > 0) showArrangement(history[--pointer], { record: false, instant: true }); };
$("#redo").onclick = () => { if (pointer < history.length - 1) showArrangement(history[++pointer], { record: false, instant: true }); };
$("#finish").onclick = async () => {
  const arr = history[pointer];
  if (!arr || !arr.stems.length) { $("#status").textContent = "Add some flowers first"; return; }
  const baked = structuredClone(arr);                    // colours chosen by hand go into the saved file
  baked.stems.forEach((st) => Object.assign(st.params, colourOverrides[st.flower] || {}));
  baked.flowers.forEach((f) => { if (colourOverrides[f.id]) f.colour = colourOverrides[f.id].colour; });
  baked.surface = surfaceByPlinth[plinthId] || null;
  if (!baked.text) baked.text = $("#prompt").value.trim();
  const res = await fetch("/api/save", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ arrangement: baked }) });
  const saved = await res.json();
  if (!res.ok) { $("#status").textContent = saved.error || "Couldn't save"; return; }
  arr.id = saved.id;
  deselectStem();
  // the 3D model itself goes to the flower shop in Blender (same flowers, colours, bloom and bend as here)
  try {
    const glb = await new GLTFExporter().parseAsync(current.group, { binary: true, onlyVisible: true });
    await fetch("/api/glb?id=" + encodeURIComponent(saved.id), { method: "POST", headers: { "Content-Type": "model/gltf-binary" }, body: glb });
  } catch (e) { console.warn("glb export failed", e); }
  renderer.render(scene, camera);
  const shot = renderer.domElement.toDataURL("image/png");
  fetch("/api/thumb?id=" + encodeURIComponent(saved.id), { method: "POST", headers: { "Content-Type": "image/png" },
    body: await (await fetch(shot)).blob() }).catch(() => {});
  const a = document.createElement("a");
  a.href = shot;
  a.download = saved.id + ".png";
  a.click();
  $("#status").textContent = `Finished · image saved · sent to Blender\n${saved.id}`;
};

async function arrangeNow() {
  const text = $("#prompt").value.trim();
  if (!text) { $("#arrange-error").textContent = "Write a few words first"; return; }
  const res = await fetch("/api/arrange", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, style, vase: serverVaseFor(currentVase()), plinth: plinthId, surface: null }),
  });
  const data = await res.json();
  if (!res.ok) { $("#arrange-error").textContent = data.error || "Something went wrong"; return; }
  showArrangement(onVase(data, currentVase()));
}

// ---------- picker (vases and plinths) ----------
const PW = 170, PH = 200;
const PICKERS = {
  vase: { sub: "BEGIN WITH A VESSEL", title: "Choose a vase",
          hint: "The vase sets where the stems stand and how high the arrangement rises" },
  plinth: { sub: "SET THE STAGE", title: "Choose a plinth",
            hint: "Each plinth is shown with your current vase on top" },
  flower: { sub: "FROM THE LANGUAGE OF FLOWERS", title: "Add a flower",
            hint: "The flower appears in the vase — drag its head to place it" },
  greenery: { sub: "LEAVES · FERNS · GRASSES", title: "Add greenery",
              hint: "The greenery appears in the vase — drag it to place it. Photographs from Wikimedia Commons" },
};
let pickerKind = "vase";
let previews = [];
let previewRenderer = null;            // one WebGL renderer shared by all cards (browsers limit WebGL canvases)
let previewScene = null;

function previewSetup() {
  if (previewRenderer) return;
  previewRenderer = new THREE.WebGLRenderer({ antialias: true });
  previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  previewRenderer.setSize(PW, PH, false);
  previewRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  previewScene = new THREE.Scene();
  previewScene.background = new THREE.Color("#121417");
  // a WebGL texture belongs to one renderer, so the preview needs its own reflection environment
  previewScene.environment = new THREE.PMREMGenerator(previewRenderer).fromScene(new RoomEnvironment(), 0.04).texture;
  previewScene.add(new THREE.HemisphereLight("#ffffff", "#222222", 0.7));
  const l = new THREE.DirectionalLight("#fff4e6", 2); l.position.set(1, 2, 1.5); previewScene.add(l);
}

function fitCamera(object) {
  const box = new THREE.Box3().setFromObject(object);
  const size = box.getSize(new THREE.Vector3()), centre = box.getCenter(new THREE.Vector3());
  const span = Math.max(size.y, Math.max(size.x, size.z) * PH / PW);
  const c = new THREE.PerspectiveCamera(28, PW / PH, 0.01, 10);
  const dist = span / (2 * Math.tan((28 * Math.PI) / 360)) * 1.25 + Math.max(size.x, size.z) / 2;
  c.position.set(centre.x, centre.y + span * 0.25, centre.z + dist);
  c.lookAt(centre);
  return c;
}

function buildPicker(kind) {
  pickerKind = kind;
  const cfg = PICKERS[kind];
  $("#picker-sub").textContent = cfg.sub;
  $("#picker-title").textContent = cfg.title;
  $("#picker-hint").textContent = cfg.hint;
  const items = kind === "vase" ? vases : kind === "plinth" ? plinths : catalogue.filter((i) => i.type === kind);
  $("#vase-cards").classList.toggle("flower-cards", kind === "flower" || kind === "greenery");
  if (kind === "flower" || kind === "greenery") {
    $("#vase-cards").innerHTML = items.map((v) => `
      <button class="vase-card flower-card" data-id="${v.id}">
        <img src="${cardImage(v.id)}" alt=""><div class="vn">${v.name}</div><div class="vm">${v.meaning}</div>
      </button>`).join("");
    previews.forEach((p) => previewScene && previewScene.remove(p.spin));
    previews = [];
    $$(".vase-card").forEach((el) => (el.onclick = () => { closePicker(); (kind === "greenery" ? addGreenery : addFlower)(el.dataset.id); }));
    return;
  }
  $("#vase-cards").innerHTML = items.map((v) => `
    <button class="vase-card" data-id="${v.id}">
      <canvas></canvas><div class="vn">${v.name}</div><div class="vm">${v.material || v.meaning}</div>
    </button>`).join("");
  previewSetup();
  previews.forEach((p) => previewScene.remove(p.spin));
  previews = [];
  const dpr = Math.min(window.devicePixelRatio, 2);
  const currentVase = vases.find((x) => x.id === vaseId) || vases[0];
  $$(".vase-card").forEach((cardEl, i) => {
    const item = items[i];
    const canvas = cardEl.querySelector("canvas");
    canvas.width = PW * dpr; canvas.height = PH * dpr;
    const holder = new THREE.Group();
    holder.rotation.x = -Math.PI / 2;                          // Z-up -> Y-up
    if (kind === "vase") holder.add(vaseMesh(item));
    else if (kind === "plinth") { holder.add(plinthMesh(item)); holder.add(vaseMesh(currentVase)); }
    else { holder.add(flowerHead({ ...item.params, photo: !colourOverrides[item.id], ...(colourOverrides[item.id] || {}) }, 1.3, item.id)); holder.rotation.x = -Math.PI / 2 + 1.0; }
    const spin = new THREE.Group();
    spin.add(holder);
    previewScene.add(spin);
    const cam = fitCamera(spin);
    spin.visible = false;
    previews.push({ c: cam, spin, el: cardEl, ctx: canvas.getContext("2d") });
    cardEl.onclick = () => (kind === "vase" ? chooseVase(item.id) : kind === "plinth" ? choosePlinth(item.id) : (closePicker(), addFlower(item.id)));
  });
}

function animatePreviews() {
  if ($("#vase-picker").classList.contains("hidden")) return;
  for (const p of previews) {
    p.spin.rotation.y += p.el.matches(":hover") ? 0.02 : 0.005;
    p.spin.visible = true;
    previewRenderer.render(previewScene, p.c);
    p.spin.visible = false;
    p.ctx.drawImage(previewRenderer.domElement, 0, 0, p.ctx.canvas.width, p.ctx.canvas.height);
  }
  requestAnimationFrame(animatePreviews);
}

function openPicker(kind) {
  buildPicker(kind);
  const current = kind === "vase" ? vaseId : kind === "plinth" ? plinthId : null;
  $$(".vase-card").forEach((c) => c.classList.toggle("active", c.dataset.id === current));
  $("#picker-close").style.display = kind === "vase" && !vaseId ? "none" : "";   // first visit: must pick a vase
  $("#vase-picker").classList.remove("hidden");
  requestAnimationFrame(animatePreviews);
}
function closePicker() { $("#vase-picker").classList.add("hidden"); }

function chooseVase(id) {                     // the flowers stay; they move onto the new vase
  vaseId = id;
  const v = currentVase();
  $("#vase-name").textContent = v.name;
  closePicker();
  if (v.shallow && style !== "ikebana") { setStyle("ikebana"); return; }   // a basin only makes sense for ikebana
  const arr = step === 2 && bouquet ? bouquet : history[pointer];
  if (arr && arr.stems.length) showArrangement(onVase(arr, v), { instant: true });
  else showArrangement(blankArrangement(), { instant: true });
}
// ---------- two steps — ① Flowers in the glass jar, ② Vase ----------
let step = 1, bouquet = null, chosenVase = null;
function setStep(n) {
  step = n;
  document.body.classList.toggle("step1", n === 1);
  document.body.classList.toggle("step2", n === 2);
  $$(".steps [data-s]").forEach((b) => b.classList.toggle("on", +b.dataset.s === n));
  deselectStem();
  if (n === 2) {
    bouquet = structuredClone(history[pointer]);       // the arrangement in the glass jar
    vaseId = chosenVase && vases.some((x) => x.id === chosenVase) ? chosenVase : "clear-jar";
    showArrangement(onVase(bouquet, currentVase()), { instant: true });
    shelf.show(vaseId === "clear-jar" ? "for" : shelf.tab());
  } else {
    if (vaseId !== "clear-jar") chosenVase = vaseId;
    vaseId = "clear-jar";
    const base = bouquet || history[pointer];
    if (base) showArrangement(onVase(base, currentVase()), { instant: true });
  }
  sessionStorage.setItem("amStep", String(n));
}
$("#next-step").onclick = () => { if (history[pointer] && history[pointer].stems.length) setStep(2); };
$("#back-step").onclick = () => setStep(1);
$$(".steps [data-s]").forEach((b) => (b.onclick = () => { if (+b.dataset.s === 1) setStep(1); else $("#next-step").click(); }));
// ---------- vases the server doesn't know ----------
function currentVase() { return vases.find((x) => x.id === vaseId) || vases[0]; }
function serverVaseFor(v) {                   // a vase from data/vases.json to arrange around on the server
  if (serverVases.some((s) => s.id === v.id)) return v.id;
  const pick = serverVases.find((s) => !!s.shallow === !!v.shallow) || serverVases[0];
  return pick.id;
}
function onVase(arr, v) {                     // same bouquet, every stem gathered into this vase's mouth
  const next = structuredClone(arr);
  next.vase = v;
  if (!next.stems.length) return next;
  const [rm, h] = v.profile[v.profile.length - 1];             // mouth radius, height (m)
  const room = v.shallow ? rm * 0.7 : Math.max(0.004, rm * 0.6);
  const cx = next.stems.reduce((a, s) => a + s.base[0], 0) / next.stems.length;
  const cy = next.stems.reduce((a, s) => a + s.base[1], 0) / next.stems.length;
  const maxR = Math.max(1e-4, ...next.stems.map((s) => Math.hypot(s.base[0] - cx, s.base[1] - cy)));
  const k = Math.min(1, room / maxR);
  let slope = 0;                                // how far a stem leans per metre of rise
  next.stems.forEach((s) => { const d = s.tip.map((t, i) => t - s.base[i]); slope = Math.max(slope, Math.hypot(d[0], d[1]) / Math.max(0.02, d[2])); });
  const sink = v.shallow ? 0 : Math.min(0.03, Math.max(0.004, (rm - room * 0.9) / Math.max(slope, 0.2)));  // deep enough to look inserted, never through the wall
  next.stems.forEach((s) => {
    const d = s.tip.map((t, i) => t - s.base[i]);
    const nb = [(s.base[0] - cx) * k, (s.base[1] - cy) * k, h - sink];
    s.base = nb.map((x) => +x.toFixed(4));
    s.tip = nb.map((x, i) => +(x + d[i]).toFixed(4));
  });
  return next;
}
let serverVases = [];
let shelf = null;

function choosePlinth(id) {
  plinthId = id;
  const pl = plinths.find((x) => x.id === id);
  $("#plinth-name").textContent = pl.name;
  showPlinth(pl);
  closePicker();
  arrangeNow();                       // same words + style = same layout, now recorded with this plinth
}

$("#change-vase").onclick = () => openPicker("vase");
$("#change-plinth").onclick = () => openPicker("plinth");
$("#picker-close").onclick = closePicker;

// ---------- arranging by hand ----------
function updateStatus(arr) {
  const how = arr.style === "ikebana" ? "shin · soe · hikae" : "dome bouquet";
  $("#status").textContent = arr.hand
    ? `Arranged by hand · ${arr.stems.length} stems`
    : `arrange.py → ${how}, ${arr.stems.length} stems\n${arr.id || ""}`;
}

function flowerListFor(arr) {                 // the species used, in order of first appearance
  const seen = new Map();
  for (const st of arr.stems) {
    if (isGreen(st) || seen.has(st.flower)) continue;
    const item = catalogue.find((i) => i.id === st.flower);
    seen.set(st.flower, { id: st.flower, name: st.name, meaning: item ? item.meaning : "", colour: st.params.colour });
  }
  return [...seen.values()];
}

function isGreen(st) { return st.kind === "greenery" || String(st.flower).startsWith("green-"); }
function greeneryListFor(arr) {               // the greenery used, in order of first appearance
  const seen = new Map();
  for (const st of arr.stems) {
    if (!isGreen(st) || seen.has(st.flower)) continue;
    const item = catalogue.find((i) => i.id === st.flower);
    seen.set(st.flower, { id: st.flower, name: st.name, meaning: item ? item.meaning : "" });
  }
  return [...seen.values()];
}
function creditHTML(item, lead = "Photograph") {   // author and licence of a greenery photograph
  const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
  const c = item.credit;
  if (!c) return lead;
  if (!c.url) return `${lead} · ${esc(c.title)}`;
  return `${lead} · <a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.author)}</a>, ${esc(c.licence)} · Wikimedia Commons`;
}

function blankArrangement() {
  const vase = vases.find((v) => v.id === vaseId) || vases[0];
  return { id: null, type: "arrangement", name: $("#prompt").value.trim() || "Arranged by hand", style, created: "",
    hand: true, flowers: [], greenery: [], vase, plinth: plinths.find((p) => p.id === plinthId), stems: [] };
}

function stemBase(arr) {                       // same rule as scripts/arrange.py
  if (arr.stems.length) return [...arr.stems[0].base];
  const h = arr.vase.profile[arr.vase.profile.length - 1][1];
  if (arr.vase.shallow) return [0.05, 0.03, h];
  return [0, 0, h - 0.02];                      // from the mouth
}

function tipFrom(base, tiltDeg, azDeg, length) {
  const t = tiltDeg * Math.PI / 180, a = azDeg * Math.PI / 180;
  return [base[0] + length * Math.sin(t) * Math.cos(a), base[1] + length * Math.sin(t) * Math.sin(a), base[2] + length * Math.cos(t)];
}

function commit(next, { rebuild = false } = {}) {   // a new step in the undo history
  next.hand = true;
  next.flowers = flowerListFor(next);
  next.greenery = greeneryListFor(next);
  history.splice(pointer + 1);
  history.push(next);
  pointer = history.length - 1;
  $("#undo").disabled = pointer <= 0;
  $("#redo").disabled = true;
  if (rebuild) showArrangement(next, { record: false, instant: true });
  else { renderPalette(next, { keepSelection: true }); updateStatus(next); }
  $("#next-step").disabled = !next.stems.length;                // flowers added by hand also unlock step 2
  if (shelf) shelf.update(next);
  try { sessionStorage.setItem("amArr", JSON.stringify({ arr: next, style, vaseId, step, bouquet: step === 2 ? bouquet : next })); } catch {}
}

function addFlower(id) {
  const item = catalogue.find((i) => i.id === id);
  if (!item) return;
  if (!current || pointer < 0) showArrangement(blankArrangement(), { instant: true });
  const next = structuredClone(history[pointer]);
  const base = stemBase(next);
  const az = Math.random() * 360, tilt = 12 + Math.random() * 35, len = 0.3 + Math.random() * 0.12;
  const tip = tipFrom(base, tilt, az, len);
  next.stems.push({ flower: id, name: item.name, role: "hand", params: structuredClone(item.params), scale: 1,
    base, tip, bend: +(0.15 * Math.sin(tilt * Math.PI / 180)).toFixed(4) });
  const i = next.stems.length - 1;
  current.addStem(next.stems[i], i);
  commit(next);
  selectFlower(id);
  selectStem(i);
}

function addGreenery(id) {
  const item = catalogue.find((i) => i.id === id);
  if (!item) return;
  if (!current || pointer < 0) showArrangement(blankArrangement(), { instant: true });
  const next = structuredClone(history[pointer]);
  const base = stemBase(next);
  const az = Math.random() * 360, tilt = 35 + Math.random() * 30, len = 0.1 + Math.random() * 0.06;
  const tip = tipFrom(base, tilt, az, len);
  next.stems.push({ flower: id, name: item.name, role: "hand", kind: "greenery", params: structuredClone(item.params), scale: 1,
    spin: +(az * Math.PI / 180 + Math.PI / 2).toFixed(3), base, tip, bend: +(0.15 * Math.sin(tilt * Math.PI / 180)).toFixed(4) });
  const i = next.stems.length - 1;
  current.addStem(next.stems[i], i);
  commit(next);
  selectFlower(id);
  selectStem(i);
}

$("#add-flower").onclick = () => openPicker("flower");
$("#add-greenery").onclick = () => openPicker("greenery");
$("#clear-all").onclick = () => showArrangement(blankArrangement(), { instant: true });

// selection + dragging
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let selectedStem = null, drag = null, downAt = null;

function pointerToNdc(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
}
function stemUnderPointer(e) {
  if (!current || step === 2) return null;     // the bouquet is fixed while choosing a vase
  pointerToNdc(e);
  raycaster.setFromCamera(ndc, camera);
  const heads = current.stems.map((st) => st.head);
  const hit = raycaster.intersectObjects(heads, true)[0];
  return hit ? hit.object.userData.stemIndex : null;
}
const BEND_MAX = 0.5;                 // stem bend at the right end of the slider
function selectStem(i) {
  selectedStem = i;
  $("#select-ring").classList.add("on");
  const st = history[pointer].stems[i];
  if (st) selectFlower(st.flower);
  showStemPanel();
}
function deselectStem() {
  selectedStem = null;
  $("#select-ring").classList.remove("on");
  $("#stem-panel").classList.remove("on");
}
function showStemPanel() {
  const st = selectedStem !== null && history[pointer] ? history[pointer].stems[selectedStem] : null;
  if (!st) { $("#stem-panel").classList.remove("on"); return; }
  $("#stem-name").textContent = st.name;
  $("#bloom").closest("label").style.display = isGreen(st) ? "none" : "";   // greenery has no bud
  $("#bloom").value = Math.round((st.open ?? 1) * 100);
  $("#bend").value = Math.round(THREE.MathUtils.clamp(st.bend / BEND_MAX, -1, 1) * 100);
  $("#stem-panel").classList.add("on");
}

// sliders: live preview while dragging, one undo step when released
let sliderDraft = null;
function sliderStem() {
  if (selectedStem === null) return null;
  if (!sliderDraft) sliderDraft = structuredClone(history[pointer]);
  return sliderDraft.stems[selectedStem];
}
$("#bloom").addEventListener("input", (e) => {
  const s = sliderStem(); if (!s) return;
  s.open = +(e.target.value / 100).toFixed(2);
  current.replaceStem(selectedStem, s);
});
$("#bend").addEventListener("input", (e) => {
  const s = sliderStem(); if (!s) return;
  s.bend = +((e.target.value / 100) * BEND_MAX).toFixed(4);
  s.bendManual = true;                                    // dragging the head keeps this bend
  reshapeStem(current.stems[selectedStem], s);
});
for (const id of ["#bloom", "#bend"]) $(id).addEventListener("change", () => {
  if (sliderDraft) { commit(sliderDraft); sliderDraft = null; }
});

renderer.domElement.addEventListener("pointerdown", (e) => {   // capture: runs before OrbitControls
  downAt = [e.clientX, e.clientY];
  const i = stemUnderPointer(e);
  if (i === null || i === undefined) return;
  selectStem(i);
  const headWorld = current.stems[i].head.getWorldPosition(new THREE.Vector3());
  const normal = camera.getWorldDirection(new THREE.Vector3());
  drag = { i, draft: structuredClone(history[pointer]), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(normal, headWorld), moved: false };
  controls.enabled = false;
  stage.classList.add("dragging");
  $("#ring-label").textContent = "MOVE";
  renderer.domElement.setPointerCapture(e.pointerId);
}, { capture: true });

renderer.domElement.addEventListener("pointermove", (e) => {
  if (!drag) {
    stage.classList.toggle("over-flower", stemUnderPointer(e) != null);
    return;
  }
  pointerToNdc(e);
  raycaster.setFromCamera(ndc, camera);
  const hit = new THREE.Vector3();
  if (!raycaster.ray.intersectPlane(drag.plane, hit)) return;
  const local = world.worldToLocal(hit.clone());          // arrangement space (Z-up, metres)
  const s = drag.draft.stems[drag.i];
  const base = new THREE.Vector3(...s.base);
  const v = local.clone().sub(base);
  if (v.z < -0.03) v.z = -0.03;                          // flowers can droop a little, not dive under the vase
  const len = THREE.MathUtils.clamp(v.length(), 0.08, 0.85);
  v.setLength(len);
  s.tip = [+(base.x + v.x).toFixed(4), +(base.y + v.y).toFixed(4), +(base.z + v.z).toFixed(4)];
  if (!s.bendManual) {                                    // automatic bend unless set with the slider
    const tilt = Math.acos(THREE.MathUtils.clamp(v.z / len, -1, 1));
    s.bend = +(0.2 * Math.sin(tilt)).toFixed(4);           // leaning stems curve outward a little
  }
  reshapeStem(current.stems[drag.i], s);
  drag.moved = true;
});

renderer.domElement.addEventListener("pointerup", (e) => {
  if (drag) {
    if (drag.moved) commit(drag.draft);
    drag = null;
    controls.enabled = true;
    stage.classList.remove("dragging");
    return;
  }
  const still = downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 4;
  if (still) deselectStem();                             // a click on empty space
});

function removeSelected() {
  if (selectedStem === null) return;
  const next = structuredClone(history[pointer]);
  next.stems.splice(selectedStem, 1);
  current.removeStem(selectedStem);
  deselectStem();
  commit(next);
  if (!next.stems.length) showArrangement(next, { record: false, instant: true });
}
function resizeSelected(k) {
  if (selectedStem === null) return;
  const next = structuredClone(history[pointer]);
  const s = next.stems[selectedStem];
  s.scale = +THREE.MathUtils.clamp(s.scale * k, 0.4, 2.2).toFixed(3);
  current.replaceStem(selectedStem, s);
  commit(next);
}
$("#stem-remove").onclick = removeSelected;
$("#stem-bigger").onclick = () => resizeSelected(1.15);
$("#stem-smaller").onclick = () => resizeSelected(1 / 1.15);
window.addEventListener("keydown", (e) => {
  if (e.target.tagName === "INPUT") return;
  if (e.key === "Delete" || e.key === "Backspace") removeSelected();
  if (e.key === "Escape") deselectStem();
});

// keep the ring on the selected flower
function placeRing() {
  if (selectedStem === null || !current || !current.stems[selectedStem]) return;
  const p = current.stems[selectedStem].head.getWorldPosition(new THREE.Vector3()).project(camera);
  const r = renderer.domElement.getBoundingClientRect();
  const ring = $("#select-ring");
  ring.style.left = `${r.left + (p.x * 0.5 + 0.5) * r.width}px`;
  ring.style.top = `${r.top + (-p.y * 0.5 + 0.5) * r.height}px`;
}

// ---------- datasets + search ----------
$$(".chip").forEach((c) => (c.onclick = () => {
  $$(".chip").forEach((x) => x.classList.toggle("active", x === c));
  filterType = c.dataset.type;
  search();
}));
let timer;
$("#search").oninput = () => { clearTimeout(timer); timer = setTimeout(search, 200); };

async function search() {
  const q = $("#search").value.trim();
  const { items } = await (await fetch("/api/search?q=" + encodeURIComponent(q))).json();
  const shown = items.filter((i) => filterType === "all" || i.type === filterType);
  const types = new Set(shown.map((i) => i.type));
  $("#count").textContent = `${shown.length} results across ${types.size} modalities${q ? ` for “${q}”` : ""}`;
  $("#results").innerHTML = shown.map(card).join("") || `<p class="hint">No matches. Try rose, white or farewell.</p>`;
  $$("#results .card").forEach((el) => (el.onclick = () => {
    $$("#results .card").forEach((x) => x.classList.toggle("selected", x === el));
    detail(items.find((i) => i.id === el.dataset.id));
  }));
}

const LABEL = { flower: "Flower · 3D", greenery: "Greenery", photo: "Photograph", text: "Text", arrangement: "Arrangement" };
function card(i) {
  let thumb;
  if (i.type === "text") thumb = `<div class="quote">“${i.meaning}”</div>`;
  else if (i.type === "arrangement") thumb = `<div class="quote">${i.flowers.map((f) => `<span class="dot-inline" style="background:${f.colour}"></span>`).join("")}<br>${i.style}</div>`;
  else thumb = `<img loading="lazy" src="/data/${i.image}" alt="">`;
  return `<div class="card" data-id="${i.id}"><div class="thumb">${thumb}</div>
    <div class="title">${i.name}</div><span class="badge">${LABEL[i.type]}</span></div>`;
}

// small 3D viewer for a single flower
let mini = null;
function miniFlower(container, params, flowerId) {
  if (!mini) {
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    const s = new THREE.Scene();
    s.add(new THREE.HemisphereLight("#fff", "#444", 2));
    const d = new THREE.DirectionalLight("#fff", 1.5); d.position.set(1, 1, 2); s.add(d);
    const c = new THREE.PerspectiveCamera(35, 1, 0.001, 5);
    c.position.set(0, -0.12, 0.14);
    const ctl = new OrbitControls(c, r.domElement);
    mini = { r, s, c, ctl, obj: null };
    r.setAnimationLoop(() => { if (mini.obj) mini.obj.rotation.z += 0.004; ctl.update(); r.render(s, c); });
  }
  container.appendChild(mini.r.domElement);
  const w = container.clientWidth;
  mini.r.setSize(w, 220);
  mini.c.aspect = w / 220; mini.c.updateProjectionMatrix();
  if (mini.obj) mini.s.remove(mini.obj);
  mini.obj = flowerHead(params, 1, flowerId);
  mini.s.add(mini.obj);
}

function dots(colours) {
  return colours.map((c) => `<span class="dot-inline" style="background:${c}"></span>`).join("");
}

function leafCredit(flowerId) {               // the leaf photograph used on this flower's stem
  const kind = LEAF_OF[flowerId.replace("flower-", "")] || "lance", c = LEAF_CREDIT[kind];
  if (!c) return "";
  return `<p class="hint">Leaves on the stem</p>
    <div class="leaf-credit"><img src="/data/leaves/${kind}.png" alt="">
    <p class="credit-line">Herbarium scan of ${c.plant} · <a href="${c.url}" target="_blank" rel="noopener">${c.author}</a>, ${c.licence} · Wikimedia Commons</p></div>`;
}

function detail(i) {
  const d = $("#detail");
  if (i.type === "flower") {
    const p = i.params;
    d.innerHTML = `<h2>${i.name}</h2><p class="ref-meaning">${i.meaning}</p>
      <p class="hint">Generated 3D flower (drag to rotate)</p><div id="mini"></div>
      <table>
        <tr><td>Petals</td><td>${p.petals} × ${p.layers} layer${p.layers > 1 ? "s" : ""}</td></tr>
        <tr><td>Pointiness</td><td>${p.pointiness}</td></tr>
        <tr><td>Cup</td><td>${p.cup}</td></tr>
        <tr><td>Colours</td><td>${dots([p.colour, p.colour_2, p.centre_colour])}</td></tr>
        <tr><td>Keywords</td><td>${i.keywords.join(", ")}</td></tr>
      </table>
      ${leafCredit(i.id)}
      <p class="hint">Source photographs</p>
      <div class="thumbs">${i.photos.map((pid) => { const ph = catalogue.find((x) => x.id === pid); return ph ? `<img src="/data/${ph.image}" title="${pid}">` : ""; }).join("")}</div>`;
    miniFlower($("#mini"), p, i.id);
  } else if (i.type === "greenery") {
    d.innerHTML = `<h2>${i.name}</h2><p class="ref-meaning">${i.meaning}</p>
      <img src="/data/${i.image}" alt="" style="background:#18150f;border-radius:9px;padding:10px">
      <p class="credit-line">${creditHTML(i, "Photograph")}</p>
      <table>
        <tr><td>Colours</td><td>${i.colours.join(", ")}</td></tr>
        <tr><td>Keywords</td><td>${i.keywords.join(", ")}</td></tr>
        <tr><td>In 3D</td><td>the cut-out photograph on ${i.params.flat ? "one plane" : "two crossed planes"}, ${Math.round(i.params.length * 100)} cm</td></tr>
      </table>`;
  } else if (i.type === "photo") {
    const a = i.analysis;
    d.innerHTML = `<h2>${i.name}</h2><p class="hint">${i.id}</p>
      <img src="/data/${i.image}" alt=""><p class="hint">Segmented flower</p>
      <img src="/data/${i.cutout}" alt="">
      <table><tr><td>Petals counted</td><td>${a.petals}</td></tr>
      <tr><td>Pointiness</td><td>${a.pointiness}</td></tr><tr><td>Roundness</td><td>${a.roundness}</td></tr>
      <tr><td>Colours</td><td>${dots([a.colour, a.colour_2, a.centre_colour])}</td></tr></table>
      <p><button class="link" data-go="${i.flower}">See the 3D flower →</button></p>`;
  } else if (i.type === "text") {
    d.innerHTML = `<h2>${i.name}</h2><blockquote>“${i.meaning}”</blockquote>
      <p class="hint">${i.source}</p><p class="hint">Keywords: ${i.keywords.join(", ")}</p>
      <p><button class="link" data-go="${i.flower}">See the 3D flower →</button></p>`;
  } else {
    d.innerHTML = `<h2>${i.name}</h2><p class="hint">${i.style} · ${i.created}</p>
      ${i.flowers.map((f) => `<p>${dots([f.colour])}${f.name} — <i>${f.meaning}</i></p>`).join("")}
      ${(i.greenery || []).map((g) => `<p>${dots(["#6f8f5c"])}${g.name} — <i>${g.meaning}</i></p>`).join("")}
      <p><button class="link" id="open-arr">Open in Arrange →</button></p>`;
    $("#open-arr").onclick = async () => {
      const a = await (await fetch("/api/arrangement/" + i.id)).json();
      showView("arrange");
      showArrangement(a);
    };
  }
  d.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => detail(catalogue.find((x) => x.id === b.dataset.go))));
}

// ---------- start ----------
(async () => {
  catalogue = (await (await fetch("/api/catalogue")).json()).items;
  try { cardIndex = await (await fetch("/data/cards/cards.json")).json(); } catch { cardIndex = {}; }
  const ff = await (await fetch("/data/flower_forms.json")).json();
  setFlowerForms(ff.forms);
  petalPalette = ff.palette;
  if (!catalogue.some((i) => i.type === "flower")) {
    $("#arrange-error").textContent = "No flowers yet. Run the data scripts first (see README).";
    return;
  }
  serverVases = (await (await fetch("/data/vases.json")).json()).vases;
  vases = CLASSICS.slice();                       // the 12 new classics replace the old ones
  let mine = [];
  try {                                           // vases designed in the Vase Lab (vases.html)
    const lab = (await (await fetch("/api/vases")).json()).items || [];
    mine = lab.map((r) => ({ ...r.vase, name: r.vase.name || r.name, H: r.H, M: r.M, thumb: r.thumb, mine: true }));
  } catch { /* server without /api/vases */ }
  const q = new URLSearchParams(location.search);
  const back = q.get("vase");                     // coming back from the Vase Lab with a saved vase
  if (back) mine.forEach((m) => { if (m.id === back) m.fresh = true; });
  try {                                           // Vase Lab without the server: the vase is kept in this browser
    const v = JSON.parse(localStorage.getItem("amLabVase"));
    if (v && !mine.some((m) => m.id === v.id)) mine.unshift({ ...v, mine: true, fresh: back === v.id });
  } catch {}
  vases = vases.concat(mine);
  plinths = (await (await fetch("/data/plinths.json")).json()).plinths;
  surfaces = (await (await fetch("/data/surfaces.json")).json()).plinths;
  const first = plinths.find((x) => x.id === plinthId);
  $("#plinth-name").textContent = first.name;
  showPlinth(first);
  shelf = initShelf({ vases, getVaseId: () => vaseId, choose: chooseVase, recommendFor, fitCheck, suggestFor,
    addVase: (v) => { vases.push(v); }, style: () => style });
  // no pop-up. Open straight to arranging — restore the bouquet if we went to the Vase Lab and back
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem("amArr")); } catch {}
  setStep(1);
  if (saved && saved.arr) {
    if (saved.style) { style = saved.style; $$(".style-btn").forEach((x) => x.classList.toggle("active", x.dataset.style === style)); }
    const st = saved.bouquet || saved.arr;
    vaseId = "clear-jar";
    showArrangement(onVase(st, currentVase()), { instant: true });
    if (!!q.get("vase") && vases.find((x) => x.fresh)) chosenVase = vases.find((x) => x.fresh).id;
    else if (saved.step === 2) chosenVase = saved.vaseId;
    if (!!q.get("vase") || saved.step === 2) { setStep(2); if (!!q.get("vase")) shelf.show("mine"); }
    window.history.replaceState(null, "", location.pathname);
  } else {
    showArrangement(blankArrangement(), { instant: true });
  }
})();


// ---------- archive: every finished arrangement, with the flowers it used ----------
let thumbRig = null;
function thumbRenderer() {                        // one small offscreen renderer for pictures that are missing
  if (thumbRig) return thumbRig;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(520, 600); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
  const sc = new THREE.Scene(); sc.background = new THREE.Color("#0e0f11");
  sc.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; sc.environmentIntensity = 0.8;
  sc.add(new THREE.HemisphereLight("#f4efe6", "#1c1b1a", 0.5));
  const k = new THREE.DirectionalLight("#fff1dc", 2.2); k.position.set(1.3, 1.8, 0.7); sc.add(k);
  const cam = new THREE.PerspectiveCamera(30, 520 / 600, 0.01, 20);
  thumbRig = { r, sc, cam };
  return thumbRig;
}
async function makeThumb(arr) {
  const { r, sc, cam } = thumbRenderer();
  const own = {};                                  // the colours this arrangement was made with
  for (const st of arr.stems) if (st.params?.colour) own[st.flower] = { colour: st.params.colour, colour_2: st.params.colour_2 };
  const built = buildArrangement(arr, own);
  built.update(1e4);                               // fully grown
  sc.add(built.group);
  const box = new THREE.Box3().setFromObject(built.group), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  const dist = Math.max(size.y, size.x * 1.1) / (2 * Math.tan(THREE.MathUtils.degToRad(15))) * 1.15;
  cam.position.set(c.x + dist * 0.62, c.y + dist * 0.18, c.z + dist * 0.76); cam.lookAt(c);   // same side as the arrange view
  r.render(sc, cam);
  const url = r.domElement.toDataURL("image/png");
  sc.remove(built.group);
  built.group.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
  fetch("/api/thumb?id=" + encodeURIComponent(arr.id), { method: "POST", headers: { "Content-Type": "image/png" },
    body: await (await fetch(url)).blob() }).catch(() => {});
  return url;
}
const prettyDate = (stamp) => {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(stamp || "");
  if (!m) return "";
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) + " · " + m[4] + ":" + m[5];
};
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
async function renderArchive() {
  const { items } = await (await fetch("/api/archive")).json();
  const list = $("#arc-list");
  if (!items.length) {
    $("#arc-stats").innerHTML = ""; $("#arc-top").innerHTML = "";
    list.innerHTML = `<p class="arc-empty">Nothing yet — arrange some flowers and press Finished.</p>`;
    return;
  }
  // overall numbers and the flowers used most
  const totals = {};
  let stems = 0;
  for (const a of items) for (const st of a.stems) { stems++; totals[st.flower] = (totals[st.flower] || 0) + 1; }
  const species = Object.keys(totals).length;
  $("#arc-stats").innerHTML = [[items.length, "arrangements"], [stems, "stems"], [species, "kinds of flower & greenery"]]
    .map(([n, l]) => `<div class="arc-stat"><b>${n}</b><span>${l}</span></div>`).join("");
  const top = Object.entries(totals).sort((a, b) => b[1] - a[1]).slice(0, 8), max = top[0][1];
  $("#arc-top").innerHTML = top.map(([id, n]) => {
    const it = catalogue.find((x) => x.id === id);
    return `<div class="arc-bar"><span>${esc(it ? it.name : id)}</span><i style="width:${(n / max) * 100}%"></i><em>${n}</em></div>`;
  }).join("");
  // one entry per arrangement
  list.innerHTML = items.map((a, idx) => {
    const counts = {};
    for (const st of a.stems) {
      const c = counts[st.flower] || (counts[st.flower] = { n: 0, colour: st.params?.colour, name: st.name });
      c.n++;
    }
    const rows = Object.entries(counts).sort((x, y) => y[1].n - x[1].n).map(([id, c]) => {
      const it = catalogue.find((x) => x.id === id) || {};
      return `<tr><td style="width:44px"><img class="ph" src="${cardImage(id)}" alt=""></td>
        <td><span class="fn">${esc(it.name || c.name)}</span></td>
        <td><span class="fm">${esc(it.meaning || "")}</span></td>
        <td style="width:20px"><span class="sw" style="background:${esc(c.colour || "#888")}"></span></td>
        <td class="fc">× ${c.n}</td></tr>`;
    }).join("");
    const where = !a.in_shop ? "" : idx === 0 ? `<span class="arc-badge">On the table</span>` : `<span class="arc-badge ledge">On the ledge</span>`;
    const title = a.text && a.text !== "Arranged by hand" ? `“${esc(a.text)}”` : "Arranged by hand";
    const vase = a.vase?.name || a.vase?.id || "", plinth = a.plinth?.name || "";
    return `<article class="arc-item">
      <img class="arc-img" data-id="${a.id}" ${a.thumb ? `src="${a.thumb}"` : ""} alt="">
      <div>
        <div class="arc-meta">No. ${items.length - idx} · ${prettyDate(a.created)} · ${a.style === "ikebana" ? "Ikebana" : "Bouquet"}</div>
        <div class="arc-name">${title}${where}</div>
        <div class="arc-sub">${a.stems.length} stems · ${Object.keys(counts).length} kinds${vase ? " · " + esc(vase) : ""}${plinth ? " on " + esc(plinth) : ""}</div>
        <table class="arc-flowers">${rows}</table>
      </div>
    </article>`;
  }).join("");
  // pictures that were never saved are drawn now (once) and kept on the server
  for (const a of items) if (!a.thumb) {
    const img = list.querySelector(`img[data-id="${a.id}"]`);
    try { img.src = await makeThumb(a); } catch (e) { console.warn("thumb", e); }
  }
}

// ---------- to the Vase Lab with the real bouquet (GLB in IndexedDB, read by vases.html) ----------
function idb(mode, fn) {
  return new Promise((res, rej) => { const r = indexedDB.open("am", 1); r.onupgradeneeded = () => r.result.createObjectStore("kv");
    r.onsuccess = () => { const t = r.result.transaction("kv", mode), q = fn(t.objectStore("kv")); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); };
    r.onerror = () => rej(r.error); });
}
async function exportBouquetForLab() {
  const base = step === 2 && bouquet ? bouquet : history[pointer];
  if (!base || !base.stems.length) { await idb("readwrite", (st) => st.delete("labBouquet")); return; }
  const glass = vases.find((v) => v.id === "clear-jar") || currentVase();
  const arr = onVase(base, glass);
  const built = buildArrangement(arr, colourOverrides);
  built.update(1e6);
  built.group.remove(built.group.children[0]);                  // the vase stays here; the Lab draws its own
  const glb = await new GLTFExporter().parseAsync(built.group, { binary: true, onlyVisible: true });
  await idb("readwrite", (st) => st.put({ glb, baseZ: arr.stems[0].base[2], name: $("#prompt").value.trim(), t: Date.now() }, "labBouquet"));
}
document.addEventListener("click", async (e) => {
  const a = e.target.closest('a[href^="vases.html?from=arrange"]');
  if (!a) return;
  e.preventDefault();
  const label = a.querySelector("b") || a; const old = label.textContent;
  label.textContent = "Taking the bouquet…";
  try { await exportBouquetForLab(); } catch (err) { console.warn("bouquet export failed", err); }
  label.textContent = old;
  location.href = a.href;
});
