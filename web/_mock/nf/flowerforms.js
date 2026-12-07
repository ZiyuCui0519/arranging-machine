// Procedural 3D flower heads, one recipe per flower form.
// Pure maths (no three.js) so it can be tested on its own; flower3d.js turns the arrays into meshes.
// Local frame of a head: +Z is the direction the flower faces (along the stem), petals open around it.
// Output: { petals: Mesh, parts: Mesh } where Mesh = { pos: [], col: [], uv: [], idx: [] } and colours are linear RGB.

// ---------- small helpers ----------
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const DEG = Math.PI / 180;
const GOLDEN = 137.508 * DEG;

function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
export function hexToLinear(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => srgbToLinear(parseInt(h.slice(i, i + 2), 16) / 255));
}
function rand(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296; }

function newMesh() { return { pos: [], col: [], uv: [], idx: [] }; }
function append(target, src, transform) {
  const base = target.pos.length / 3;
  const bud = transform.bud && BUD > 0 ? budShape(src, transform.bud) : null;
  for (let i = 0; i < src.pos.length; i += 3) {
    let p = transform([src.pos[i], src.pos[i + 1], src.pos[i + 2]]);
    if (bud) { const q = bud(i / 3); p = [lerp(p[0], q[0], BUD), lerp(p[1], q[1], BUD), lerp(p[2], q[2], BUD)]; }
    target.pos.push(p[0], p[1], p[2]);
  }
  target.col.push(...src.col);
  target.uv.push(...src.uv);
  for (const k of src.idx) target.idx.push(k + base);
}

// A closed bud: every petal is wrapped onto a pointed egg shape, each one a little further out
// than the one before it, so they sit like layers of a bud instead of cutting through each other.
let BUD = 0, BUD_UNIT = 0.04;                                         // 1 = fully closed bud, 0 = use the normal petal layout
function budShape(src, { spin, turn, lift, L = 0, W = 0 }) {
  if (!L) for (let i = 0; i < src.pos.length; i += 3) {
    L = Math.max(L, Math.hypot(src.pos[i], src.pos[i + 2]));
    W = Math.max(W, Math.abs(src.pos[i + 1]));
  }
  const layer = 1 + 0.35 * clamp((BUD_LIFT - lift) / BUD_LIFT, 0, 1);   // outer rings sit further out
  const R = BUD_UNIT * 0.34 * layer * (1 + 0.1 * turn);
  const span = clamp((2.6 * W) / R, 1.4, 3.0);       // how far round the bud this petal wraps
  return (k) => {
    const s = src.uv[k * 2], u = src.uv[k * 2 + 1];
    const r = R * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 0.75);
    const a = spin + (s - 0.5) * span + u * 0.35;    // a slight spiral twist up the bud
    return [r * Math.cos(a), r * Math.sin(a), u * L * 1.05];
  };
}

// rotations
const rotY = ([x, y, z], a) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
const rotZ = ([x, y, z], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
const rotX = ([x, y, z], a) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
// turn a finished head on its side (flowers that face sideways or nod)
// (applied at the end of buildHead, after shading, so the shading still knows where the centre is)
function tiltHead(head, a) { head.tilt = (head.tilt || 0) + a; return head; }
function applyTilt(head) {
  if (!head.tilt) return;
  for (const m of [head.petals, head.parts]) for (let i = 0; i < m.pos.length; i += 3) {
    const q = rotY([m.pos[i], m.pos[i + 1], m.pos[i + 2]], head.tilt);
    m.pos[i] = q[0]; m.pos[i + 1] = q[1]; m.pos[i + 2] = q[2];
  }
}
// Soft shading baked into the colours: the heart of a flower gets less light than its rim,
// which is what makes a real flower look deep instead of flat.
function bakeDepth(m, strength = 0.38) {
  let rmax = 1e-6;
  for (let i = 0; i < m.pos.length; i += 3) rmax = Math.max(rmax, Math.hypot(m.pos[i], m.pos[i + 1]));
  for (let i = 0; i < m.pos.length; i += 3) {
    const k = 1 - strength + strength * smoothstep(0, 0.8, Math.hypot(m.pos[i], m.pos[i + 1]) / rmax);
    m.col[i] *= k; m.col[i + 1] *= k; m.col[i + 2] *= k;
  }
}
// How open the flower being built is: 0 = closed bud, 1 = fully open. Set by buildHead().
let OPEN = 1;
let BUD_LIFT = 80 * Math.PI / 180;                   // in a bud the petals stand almost upright (set per form)

// Place something built along +X: tilt it up by `lift` (radians above the flat plane), push it out by r0 / up by h0, spin around Z.
let UNIT = 0.04, SPIRAL = false;                                    // petal length of the current head (set in buildHead)
const placer = (spin, lift, r0 = 0, h0 = 0, roll = 0) => {
  // In a bud the petals overlap like roof tiles: each one sits a little further out than the one
  // before it (going round the flower) and is twisted so one edge tucks inside its neighbour.
  const closed = 1 - OPEN;
  const turn = (((spin / (Math.PI * 2)) % 1) + 1) % 1;
  const nest = SPIRAL ? 0 : (0.4 + 2.6 * closed) * UNIT * (0.04 + 0.22 * turn);   // spiral (many-petal) heads are already layered
  const twist = roll + (SPIRAL ? 0 : 0.1 + closed * 0.25);            // pinwheel: each petal's leading edge rides over the next
  const l = lift + closed * (Math.max(lift, BUD_LIFT) - lift);
  const r = r0 * (0.35 + 0.65 * OPEN);
  const f = (p) => {
    let q = rotX(p, twist);
    q = rotY(q, -l);
    q = [q[0] + r, q[1], q[2] + h0];
    q = [q[0] + nest * Math.sin(l), q[1], q[2] - nest * Math.cos(l) * 0.3];   // push outward from the axis
    return rotZ(q, spin);
  };
  f.bud = { spin, turn, lift };
  return f;
};

// ---------- the petal ----------
// A petal grows along +X. width profile by `shape`; cupU bends it upward along its length,
// curl bends the tip back, cupV lifts the edges into a bowl, ruffle waves the edge.
const SHAPES = {
  round:   (u) => (u < 0.3 ? 0.45 + 0.55 * smoothstep(0, 0.3, u) : Math.sqrt(Math.max(0, 1 - Math.pow((u - 0.3) / 0.7, 2.2)))),
  oval:    (u) => Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.75),
  pointed: (u) => Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.75)) * (1 - 0.35 * u),
  narrow:  (u) => Math.pow(Math.sin(Math.PI * clamp(u, 0, 1)), 0.45) * (u > 0.85 ? 1 - (u - 0.85) * 3 : 1),
  heart:   (u) => Math.pow(Math.sin(Math.PI * clamp(u, 0, 1) * 0.92), 0.6),
};

export function petal({ L, W, shape = "oval", cupU = 0.3, cupV = 0.3, curl = 0, ruffle = 0, rfreq = 5,
  crinkle = 0, notch = 0, base, main, tip, edge, nu = 14, nv = 8, seed = 1 }) {
  curl *= 0.15 + 0.85 * OPEN;                       // tips only curl back once the flower opens
  cupU = cupU * (0.4 + 0.6 * OPEN) + (1 - OPEN) * 0.15;   // closed petals wrap gently, without folding over
  W *= 0.45 + 0.55 * OPEN;                          // closed petals are narrower, so neighbours don't cut through each other
  ruffle *= 0.3 + 0.7 * OPEN;                       // and smoother
  const m = newMesh();
  const width = SHAPES[shape] || SHAPES.oval;
  const r = rand(seed);
  const phase = r() * 6.28;
  const tone = 0.93 + 0.12 * r();                    // no two petals are exactly the same shade
  tip = tip || main;
  // spine
  const spine = [[0, 0, 0, 0]];
  let x = 0, z = 0;
  for (let i = 1; i <= nu; i++) {
    const u = i / nu;
    const a = cupU * u - curl * smoothstep(0.45, 1, u) * 1.4;
    x += Math.cos(a) * (L / nu);
    z += Math.sin(a) * (L / nu);
    spine.push([x, z, a]);
  }
  spine[0][2] = 0;
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const [sx, sz, a] = spine[i];
    for (let j = 0; j <= nv; j++) {
      const v = (j / nv) * 2 - 1;
      let w = W * width(u);
      // notch: a frayed, toothed tip (carnation)
      if (notch) w *= 1 - notch * smoothstep(0.7, 1, u) * 0.25 * (0.5 + 0.5 * Math.sin(v * 9 + phase));
      let dz = cupV * w * v * v;
      // crinkle: fine creases that make a petal look like tissue
      if (crinkle) dz += crinkle * L * 0.035 * (Math.sin(u * 23 + v * 7 + phase) * 0.6 + Math.sin(v * 17 - u * 11 + phase * 2) * 0.4) * smoothstep(0.15, 0.7, u);
      const len = notch ? L * (1 - notch * 0.12 * smoothstep(0.6, 1, Math.abs(v)) * (0.5 + 0.5 * Math.sin(v * 13 + phase))) : L;
      if (ruffle) dz += ruffle * L * 0.12 * Math.sin(rfreq * Math.PI * v + u * 9 + phase) * Math.pow(Math.abs(v), 1.6) * Math.sqrt(u);
      // offset along the petal's own normal so cupping follows the curve
      const f = len / L;                              // a notched edge is shorter here
      m.pos.push((sx - Math.sin(a) * dz) * (u > 0.6 ? lerp(1, f, (u - 0.6) / 0.4) : 1), v * w, (sz + Math.cos(a) * dz) * (u > 0.6 ? lerp(1, f, (u - 0.6) / 0.4) : 1));
      let c = mixc(base, main, smoothstep(0, 0.5, u));
      c = mixc(c, tip, smoothstep(0.65, 1, u));
      if (edge) c = mixc(c, edge, smoothstep(0.6, 1, Math.abs(v)) * smoothstep(0.3, 1, u) * 0.6);
      c = mixc(c, [1, 1, 1], 0.12 * smoothstep(0.75, 1, Math.abs(v)) + 0.08 * smoothstep(0.85, 1, u));   // thin rims let light through
      m.col.push(c[0] * tone, c[1] * tone, c[2] * tone);
      m.uv.push(v * 0.5 + 0.5, u);
    }
  }
  const row = nv + 1;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const a = i * row + j, b = a + row;
    m.idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return m;
}

// ---------- other parts ----------
function dome(radius, height, colA, colB, bumps = 0, seed = 3) {
  // a domed disc (flower centre), seen from +Z
  const m = newMesh(), nr = 10, ns = 24, r = rand(seed);
  const jitter = Array.from({ length: (nr + 1) * ns }, () => r());
  for (let i = 0; i <= nr; i++) {
    const t = i / nr;
    for (let j = 0; j < ns; j++) {
      const a = (j / ns) * Math.PI * 2;
      const rr = radius * t;
      const bump = bumps ? bumps * radius * (jitter[i * ns + j] - 0.5) * 0.15 : 0;
      const h = height * Math.cos(t * Math.PI / 2) + bump;
      m.pos.push(rr * Math.cos(a), rr * Math.sin(a), h);
      m.col.push(...mixc(colA, colB, t));
      m.uv.push(j / ns, t);
    }
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) {
    const a = i * ns + j, b = i * ns + ((j + 1) % ns), c = a + ns, d = b + ns;
    m.idx.push(a, c, b, b, c, d);
  }
  return m;
}

function rod(p0, p1, radius, col0, col1, sides = 5) {
  // a thin tapered prism from p0 to p1 (stamen filament, pistil)
  const m = newMesh();
  const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const len = Math.hypot(...d) || 1;
  const n = d.map((x) => x / len);
  const ref = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  let a = [n[1] * ref[2] - n[2] * ref[1], n[2] * ref[0] - n[0] * ref[2], n[0] * ref[1] - n[1] * ref[0]];
  const al = Math.hypot(...a); a = a.map((x) => x / al);
  const b = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]];
  for (let e = 0; e < 2; e++) {
    const p = e ? p1 : p0, r = e ? radius * 0.6 : radius;
    for (let s = 0; s < sides; s++) {
      const t = (s / sides) * Math.PI * 2;
      m.pos.push(p[0] + r * (Math.cos(t) * a[0] + Math.sin(t) * b[0]), p[1] + r * (Math.cos(t) * a[1] + Math.sin(t) * b[1]), p[2] + r * (Math.cos(t) * a[2] + Math.sin(t) * b[2]));
      m.col.push(...(e ? col1 : col0));
      m.uv.push(s / sides, e);
    }
  }
  for (let s = 0; s < sides; s++) {
    const s2 = (s + 1) % sides;
    m.idx.push(s, s2, sides + s, s2, sides + s2, sides + s);
  }
  return m;
}

function blob(c, radius, col, stretch = 1) {
  // small ellipsoid (anther, bud)
  const m = newMesh(), nr = 5, ns = 8;
  for (let i = 0; i <= nr; i++) {
    const th = (i / nr) * Math.PI;
    for (let j = 0; j < ns; j++) {
      const ph = (j / ns) * Math.PI * 2;
      m.pos.push(c[0] + radius * Math.sin(th) * Math.cos(ph), c[1] + radius * Math.sin(th) * Math.sin(ph), c[2] + radius * stretch * Math.cos(th));
      m.col.push(...col);
      m.uv.push(j / ns, i / nr);
    }
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) {
    const a = i * ns + j, b = i * ns + ((j + 1) % ns);
    m.idx.push(a, a + ns, b, b, a + ns, b + ns);
  }
  return m;
}

function tube(rStart, rEnd, length, flare, colA, colB, ruffle = 0, ns = 32, nr = 8) {
  // a trumpet / bell along +Z: radius goes rStart -> rEnd, flaring at the mouth
  const m = newMesh();
  for (let i = 0; i <= nr; i++) {
    const t = i / nr;
    for (let j = 0; j <= ns; j++) {
      const a = (j / ns) * Math.PI * 2;
      let r = lerp(rStart, lerp(rStart, rEnd, 0.3 + 0.7 * OPEN), t) + flare * OPEN * Math.pow(t, 3);
      if (ruffle) r *= 1 + ruffle * 0.12 * Math.sin(a * 6) * Math.pow(t, 4);
      m.pos.push(r * Math.cos(a), r * Math.sin(a), length * t);
      m.col.push(...mixc(colA, colB, smoothstep(0, 1, t)));
      m.uv.push(j / ns, t);
    }
  }
  for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) {
    const a = i * (ns + 1) + j, b = a + ns + 1;
    m.idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return m;
}

function stamenRing(parts, n, radius, height, len, filament, anther, spread = 0.5, seed = 9) {
  const r = rand(seed);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.3;
    const rr = radius * (0.6 + 0.4 * r());
    const p0 = [rr * Math.cos(a), rr * Math.sin(a), height];
    const out = spread * len;
    const p1 = [p0[0] + out * Math.cos(a), p0[1] + out * Math.sin(a), height + len * (0.8 + 0.3 * r())];
    append(parts, rod(p0, p1, len * 0.025, filament, filament, 4), (p) => p);
    append(parts, blob(p1, len * 0.07, anther, 0.7), (p) => p);
  }
}

// ---------- forms ----------
// p: { colour, colour_2, centre_colour, petals, pointiness }, opt: options from flower_forms.json
const sat = (c) => Math.max(...c) - Math.min(...c);
// colours measured from photographs come out greyish (shadows, background); lift their saturation
function vivid(c, k) {
  const g = (c[0] + c[1] + c[2]) / 3;
  return c.map((x) => clamp(g + (x - g) * k, 0, 1));
}
function colours(p) {
  let main = hexToLinear(p.colour), light = hexToLinear(p.colour_2 || p.colour);
  if (p.photo && p.trueColour) { main = hexToLinear(p.trueColour[0]); light = hexToLinear(p.trueColour[1]); }
  else if (p.photo) { main = vivid(main, 1.45); light = vivid(light, 1.45); }
  const base = mixc(light, [1, 1, 1], 0.35);           // petals are paler at the base
  return { main, light, base, centre: hexToLinear(p.centre_colour || "#c9a227") };
}
const YELLOW = hexToLinear("#e8c547"), GREENISH = hexToLinear("#b9c878"), DARK = hexToLinear("#3a2a1f");

const FORMS = {
  rose(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const n = o.loose ? 22 : 30, R = 0.042 * S;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);                                   // 0 = innermost
      const L = R * (0.38 + 0.7 * t);
      const pet = petal({ L, W: L * (0.75 + 0.2 * t), shape: "round", cupU: 1.1 - 0.7 * t, cupV: 0.55, curl: t > 0.65 ? 0.7 * (t - 0.65) / 0.35 : 0,
        ruffle: 0.25, base: mixc(c.base, c.main, 0.4 + 0.4 * (1 - t)), main: c.main, tip: mixc(c.main, c.light, 0.25), seed: i + 1 });
      const lift = (o.loose ? 70 : 82) * DEG - (o.loose ? 55 : 62) * DEG * Math.pow(t, 1.1);
      append(petals, pet, placer(i * GOLDEN, lift, 0.002 + 0.01 * t, -0.004 * t));
    }
    return { petals, parts };
  },

  // lush: a full, many-petalled head (garden rose / peony / carnation). Every petal is laid on its
  // own shell around the centre - inner petals steeper and further in - so petals wrap round each
  // other the way real ones do instead of cutting through each other.
  lush(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const n = o.count || 100, R = 0.05 * S, closed = 1 - OPEN;
    const deep = mixc(c.main, DARK, 0.12), pale = mixc(c.main, [1, 1, 1], 0.4);
    const width = SHAPES[o.shape || "round"];
    const nu = 24, nv = 16;                                  // fine mesh: smooth petal edges
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);                                   // 0 = innermost
      const rnd = rand(900 + i), phase = rnd() * 6.28;
      const L = R * (0.3 + 0.8 * Math.pow(t, o.grow || 0.6)) * (0.92 + 0.16 * rnd());
      const W = L * lerp(o.wIn || 0.55, o.wOut || 0.6, t);
      let lift = lerp(o.liftIn || 85, o.liftOut || 30, Math.pow(t, o.liftPow || 0.8)) * DEG;
      lift += closed * (Math.max(lift, BUD_LIFT) - lift);
      const bendIn = lerp(o.cupIn ?? 0.9, o.cupOut ?? 0.2, t) * (0.5 + 0.5 * OPEN);   // how much it curls toward the centre
      const curl = (t > 0.75 ? (o.curl || 0) * (t - 0.75) / 0.25 : 0) * OPEN;          // outer tips roll back
      const r0 = R * (0.02 + 0.2 * Math.sqrt(t)) * (0.4 + 0.6 * OPEN), z0 = -R * (o.drop ?? 0.2) * t;
      const spin = i * GOLDEN;
      // the petal's centre line in the (radius, height) plane
      const line = [[r0, z0, lift]];
      for (let a = 1; a <= nu; a++) {
        const u = a / nu, phi = lift + bendIn * u - curl * smoothstep(0.5, 1, u) * 2;
        const [r, z] = line[a - 1];
        line.push([r + Math.cos(phi) * L / nu, z + Math.sin(phi) * L / nu, phi]);
      }
      const m = newMesh();
      for (let a = 0; a <= nu; a++) {
        const u = a / nu, [r, z, phi] = line[a];
        let w = W * width(u);
        if (o.notch) w *= 1 - o.notch * smoothstep(0.7, 1, u) * 0.25 * (0.5 + 0.5 * Math.sin(phase + u * 30));
        const half = Math.min(w / Math.max(r, R * 0.05), 1.3);   // half the petal's width, as an angle round the centre
        for (let b = 0; b <= nv; b++) {
          const v = (b / nv) * 2 - 1;
          // small lift of the edges plus soft ruffles, both along the shell's normal
          let d = (o.cupV ?? 0.15) * w * v * v;
          d += (o.ruffle || 0.4) * L * 0.05 * Math.sin((o.rfreq || 6) * Math.PI * v + u * 8 + phase) * Math.pow(Math.abs(v), 1.5) * u;
          if (o.crinkle) d += o.crinkle * L * 0.025 * Math.sin(u * 21 + v * 9 + phase) * smoothstep(0.2, 0.8, u);
          const rr = r - Math.sin(phi) * d, zz = z + Math.cos(phi) * d;
          const ang = spin + v * half;
          m.pos.push(rr * Math.cos(ang), rr * Math.sin(ang), zz);
          let col = mixc(mixc(deep, c.base, 0.3), mixc(c.main, deep, 0.35 * (1 - t)), smoothstep(0, 0.5, u));
          col = mixc(col, mixc(c.main, pale, 0.3 + 0.4 * t), smoothstep(0.6, 1, u));
          if (o.edge) col = mixc(col, pale, smoothstep(0.6, 1, Math.abs(v)) * smoothstep(0.4, 1, u) * 0.5);
          col = mixc(col, [1, 1, 1], 0.1 * smoothstep(0.75, 1, Math.abs(v)));
          const tone = 0.92 + 0.14 * ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
          m.col.push(col[0] * tone, col[1] * tone, col[2] * tone);
          m.uv.push(v * 0.5 + 0.5, u);
        }
      }
      for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
        const k = a * (nv + 1) + b, k2 = k + nv + 1;
        m.idx.push(k, k2, k + 1, k2, k2 + 1, k + 1);
      }
      const same = (q) => q;
      same.bud = { spin, turn: (((spin / (Math.PI * 2)) % 1) + 1) % 1, lift, L: L * 0.65, W };   // bud a little shorter than the petals
      append(petals, m, same);
    }
    if (o.stamens) stamenRing(parts, 20, 0.006 * S, 0.004, 0.01 * S, YELLOW, YELLOW, 0.3);
    return { petals, parts };
  },

  // ---- forms with their own character (one per kind of flower) ----

  // love-in-the-mist: a flat star of pointed sepals inside a ruff of thread-like bracts,
  // green ovary with curling horns in the middle
  nigella(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.042 * S, r = rand(31);
    for (let i = 0; i < 5; i++) {
      const pet = petal({ L: R, W: R * 0.5, shape: "pointed", cupU: 0.05, cupV: 0.12, curl: 0.05,
        base: mixc(c.main, [1, 1, 1], 0.25), main: c.main, tip: mixc(c.main, GREENISH, 0.2), seed: 600 + i });
      append(petals, pet, placer((i / 5) * Math.PI * 2, 8 * DEG, 0.002));
    }
    for (let i = 0; i < 36; i++) {                           // the "mist"
      const pet = petal({ L: R * (0.8 + 0.3 * r()), W: R * 0.014, shape: "narrow", cupU: (r() - 0.5) * 0.8, curl: 0.4 * r(),
        base: GREENISH, main: mixc(GREENISH, c.main, 0.3), tip: GREENISH, nu: 10, nv: 2, seed: 650 + i });
      append(petals, pet, placer(r() * Math.PI * 2, (2 + r() * 14) * DEG, R * 0.25, -0.001 - 0.002 * r()));
    }
    append(parts, blob([0, 0, 0.007 * S], 0.004 * S, GREENISH, 1.5), (q) => q);
    for (let i = 0; i < 5; i++) {                            // horns
      const a = (i / 5) * Math.PI * 2 + 0.3;
      append(parts, rod([0, 0, 0.011 * S], [Math.cos(a) * 0.007 * S, Math.sin(a) * 0.007 * S, 0.02 * S], 0.0006 * S, GREENISH, mixc(GREENISH, DARK, 0.3), 4), (q) => q);
    }
    stamenRing(parts, 28, 0.004 * S, 0.002, 0.01 * S, mixc(c.main, GREENISH, 0.5), mixc(c.main, DARK, 0.5), 0.9);
    return { petals, parts };
  },

  // evening primrose: four broad heart-shaped petals in a shallow saucer, pale yellow heart
  primrose(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.042 * S, heart = mixc(YELLOW, [1, 1, 1], 0.35);
    for (let i = 0; i < 4; i++) {
      const pet = petal({ L: R, W: R * 0.62, shape: "heart", cupU: 0.45, cupV: 0.25, ruffle: 0.12, rfreq: 3,
        base: heart, main: mixc(c.main, [1, 1, 1], 0.15), tip: c.main, nu: 16, nv: 12, seed: 700 + i });
      append(petals, pet, placer((i / 4) * Math.PI * 2 + 0.4, 20 * DEG, 0.002, -0.0005 * (i % 2)));
    }
    stamenRing(parts, 8, 0.002, 0.002, 0.014 * S, heart, YELLOW, 0.5);
    for (let i = 0; i < 4; i++) {                            // cross-shaped stigma
      const a = (i / 4) * Math.PI * 2;
      append(parts, rod([0, 0, 0.016 * S], [Math.cos(a) * 0.004 * S, Math.sin(a) * 0.004 * S, 0.017 * S], 0.0005 * S, heart, heart, 4), (q) => q);
    }
    append(parts, rod([0, 0, 0], [0, 0, 0.016 * S], 0.0006 * S, heart, heart, 4), (q) => q);
    return { petals, parts };
  },

  // corn poppy: four big crumpled petals with a dark blotch, green seed pod with a dark crown
  poppy(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.048 * S;
    for (let i = 0; i < 4; i++) {
      const inner = i % 2;
      const pet = petal({ L: R * (inner ? 0.92 : 1), W: R * 0.72, shape: "round", cupU: inner ? 0.55 : 0.4, cupV: 0.35, ruffle: 0.45, rfreq: 3,
        crinkle: 0.35, base: mixc(DARK, c.main, 0.15), main: c.main, tip: c.main, nu: 18, nv: 14, seed: 720 + i });
      append(petals, pet, placer((i / 4) * Math.PI * 2 + (inner ? 0.4 : 0), (inner ? 28 : 16) * DEG, 0.003, inner ? 0.001 : 0));
    }
    append(parts, blob([0, 0, 0.007 * S], 0.0055 * S, GREENISH, 1.1), (q) => q);
    append(parts, dome(0.006 * S, 0.0015 * S, DARK, mixc(DARK, c.main, 0.3), 0, 14), (q) => [q[0], q[1], q[2] + 0.012 * S]);
    stamenRing(parts, 40, 0.006 * S, 0.003, 0.009 * S, DARK, DARK, 0.6);
    return { petals, parts };
  },

  // sweet pea: a round upright banner, two wings and a small keel, the whole flower nodding sideways
  pea(p, o, S) {
    // the face lies in the XY plane (seen from +Z), then the whole flower is turned to look sideways
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.04 * S, pale = mixc(c.main, [1, 1, 1], 0.35);
    // banner: one big wavy round petal standing behind, its edges folding back
    append(petals, petal({ L: R * 1.05, W: R * 0.95, shape: "round", cupU: -0.15, cupV: -0.12, ruffle: 0.6, rfreq: 3,
      base: pale, main: c.main, tip: mixc(c.main, c.light, 0.25), nu: 18, nv: 16, seed: 740 }), placer(180 * DEG, 12 * DEG, 0.0, -0.002));
    // wings: two smaller round petals cupped forward, below the banner
    for (const sgn of [-1, 1]) append(petals, petal({ L: R * 0.7, W: R * 0.42, shape: "round", cupU: 0.35, cupV: 0.45, ruffle: 0.3, rfreq: 3,
      base: pale, main: mixc(c.main, c.light, 0.35), tip: c.main, nu: 14, nv: 10, seed: 741 + sgn }),
      placer(sgn * 38 * DEG, 30 * DEG, 0.002, 0.001));
    // keel: a small folded boat in the middle
    append(petals, petal({ L: R * 0.45, W: R * 0.16, shape: "oval", cupU: 0.7, cupV: 1.6, base: pale, main: pale,
      tip: mixc(pale, c.main, 0.3), seed: 744 }), placer(0, 40 * DEG, 0.001, 0.003));
    append(parts, blob([0, 0, -0.002 * S], 0.003 * S, GREENISH, 1.2), (q) => q);   // calyx
    return tiltHead({ petals, parts }, 60 * DEG);
  },

  // sweet william: a domed cluster of small fringed five-petalled florets with dark eyes
  cluster(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.04 * S, nF = o.florets || 15, eye = mixc(c.main, DARK, 0.45);
    for (let f = 0; f < nF; f++) {
      const d = R * 0.85 * Math.sqrt((f + 0.5) / nF), a = f * GOLDEN;
      const cx = d * Math.cos(a), cy = d * Math.sin(a), cz = R * 0.35 * (1 - Math.pow(d / (R * 0.9), 2));
      const tilt = 0.9 * d / R;
      for (let i = 0; i < 5; i++) {
        const pet = petal({ L: R * 0.3, W: R * 0.17, shape: "round", notch: o.notch ?? 1, cupU: 0, cupV: 0.1, base: eye, main: c.main,
          tip: mixc(c.main, c.light, 0.3), nu: 8, nv: 6, seed: 760 + f * 5 + i });
        const pl = placer((i / 5) * Math.PI * 2 + f, 6 * DEG, 0.001);
        const fn = (q) => { q = rotY(pl(q), tilt); q = rotZ(q, a); return [q[0] + cx, q[1] + cy, q[2] + cz]; };
        fn.bud = pl.bud;
        append(petals, pet, fn);
      }
    }
    return { petals, parts };
  },

  // wild pansy: five overlapping petals in a flat face turned sideways - two at the top, two at
  // the sides and a broad lower lip with a yellow eye and dark lines
  pansy(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.032 * S;
    const [top, low] = sat(c.light) > sat(c.main) ? [c.light, c.main] : [c.main, c.light];   // the stronger colour goes on the top petals
    const cream = mixc([1, 1, 0.92], low, 0.2), eye = mixc(YELLOW, [1, 0.8, 0.3], 0.2), lines = mixc(top, DARK, 0.65);
    // [angle, length, width, base, main, tip, height] - back petals first, the lower lip in front
    const set = [[162, 0.95, 0.5, mixc(top, DARK, 0.2), top, top, -0.0016], [198, 0.95, 0.5, mixc(top, DARK, 0.2), top, top, -0.0012],
      [75, 0.78, 0.4, lines, cream, mixc(cream, top, 0.25), -0.0006], [-75, 0.78, 0.4, lines, cream, mixc(cream, top, 0.25), -0.0006],
      [0, 0.85, 0.6, lines, mixc(eye, cream, 0.25), cream, 0]];
    set.forEach(([deg, l, w, base, main, tip, h], i) => {
      append(petals, petal({ L: R * l, W: R * w, shape: "round", cupU: 0.12, cupV: 0.12, ruffle: 0.15, rfreq: 3, base, main, tip,
        nu: 14, nv: 12, seed: 800 + i }), placer(deg * DEG, 5 * DEG, 0.0012, h));
    });
    append(parts, blob([0, 0, 0.0015 * S], 0.0016 * S, mixc(GREENISH, [1, 1, 1], 0.4), 0.8), (q) => q);
    return tiltHead({ petals, parts }, 65 * DEG);
  },

  // japanese anemone: a flat saucer of rounded petals round a green knob ringed with yellow stamens
  anemone(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.042 * S, n = o.petals || 6;
    for (let i = 0; i < n; i++) {
      const pet = petal({ L: R, W: R * 0.48, shape: "round", cupU: 0.2, cupV: 0.2, ruffle: 0.1,
        base: mixc(c.main, [1, 1, 1], 0.2), main: c.main, tip: mixc(c.main, c.light, 0.3), nu: 14, nv: 10, seed: 820 + i });
      append(petals, pet, placer((i / n) * Math.PI * 2, 10 * DEG, 0.003, -0.0005 * (i % 2)));
    }
    append(parts, dome(0.0055 * S, 0.005 * S, mixc(GREENISH, YELLOW, 0.3), GREENISH, 1, 15), (q) => q);
    stamenRing(parts, 54, 0.0065 * S, 0.001, 0.006 * S, YELLOW, YELLOW, 0.8);
    return { petals, parts };
  },

  // bearded iris: three upright standards folding inward, three falls hanging down with a beard
  iris(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.055 * S, fallCol = mixc(c.main, c.light, 0.4);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      append(petals, petal({ L: R * 0.85, W: R * 0.38, shape: "oval", cupU: 1.3, cupV: 0.5, ruffle: 0.35, rfreq: 4,
        base: mixc(c.main, YELLOW, 0.2), main: c.main, tip: c.main, nu: 16, nv: 12, seed: 840 + i }), placer(a, 72 * DEG, 0.003));
      append(petals, petal({ L: R, W: R * 0.4, shape: "oval", cupU: 0.2, cupV: 0.3, curl: 1.4, ruffle: 0.35, rfreq: 4,
        base: mixc(fallCol, DARK, 0.3), main: fallCol, tip: fallCol, nu: 18, nv: 12, seed: 850 + i }), placer(a + Math.PI / 3, 35 * DEG, 0.004, -0.002));
      const b = a + Math.PI / 3;                              // beard: a fuzzy yellow line on each fall
      for (let k = 0; k < 6; k++) append(parts, blob([Math.cos(b) * (0.006 + k * 0.003) * S, Math.sin(b) * (0.006 + k * 0.003) * S, (0.008 - k * 0.0006) * S], 0.0012 * S, YELLOW, 0.7), (q) => q);
    }
    return { petals, parts };
  },

  // columbine: five spreading pointed sepals, five tubular petals forming a cup, long spurs behind
  columbine(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.042 * S, cup = mixc(c.light, [1, 1, 1], 0.3);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      append(petals, petal({ L: R * 0.9, W: R * 0.34, shape: "pointed", cupU: -0.1, cupV: 0.2, base: c.main, main: c.main,
        tip: c.main, seed: 860 + i }), placer(a + Math.PI / 5, 12 * DEG, 0.003));
      append(petals, petal({ L: R * 0.42, W: R * 0.2, shape: "round", cupU: 0.2, cupV: 0.8, base: cup, main: cup,
        tip: mixc(cup, c.main, 0.2), seed: 870 + i }), placer(a, 68 * DEG, 0.004, 0.001));
      append(parts, rod([Math.cos(a) * 0.005 * S, Math.sin(a) * 0.005 * S, 0], [Math.cos(a) * 0.02 * S, Math.sin(a) * 0.02 * S, -0.012 * S],
        0.0022 * S, c.main, mixc(c.main, DARK, 0.2), 6), (q) => q);                                     // spur
    }
    stamenRing(parts, 24, 0.002 * S, 0.003, 0.014 * S, YELLOW, YELLOW, 0.15);
    return { petals, parts };
  },

  // cyclamen: a nodding flower whose five twisted petals sweep straight up
  cyclamen(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.045 * S;
    for (let i = 0; i < 5; i++) {
      append(petals, petal({ L: R, W: R * 0.24, shape: "oval", cupU: -0.7, cupV: 0.3, base: mixc(c.main, DARK, 0.4),
        main: c.main, tip: mixc(c.main, [1, 1, 1], 0.15), nu: 16, nv: 8, seed: 880 + i }), placer((i / 5) * Math.PI * 2, -48 * DEG, 0.004, 0, 0.6));
    }
    append(parts, blob([0, 0, -0.001 * S], 0.0045 * S, mixc(c.main, DARK, 0.3), 0.8), (q) => q);
    return tiltHead({ petals, parts }, 165 * DEG);
  },

  peony(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const n = 56, R = 0.055 * S, rf = o.ruffle || 1;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const L = R * (0.3 + 0.75 * Math.pow(t, 0.8));
      const pet = petal({ L, W: L * (0.8 + 0.3 * t), shape: "round", cupU: 0.9 - 0.6 * t, cupV: 0.5, curl: 0.15 * t,
        ruffle: rf * (1.2 - 0.6 * t), rfreq: 7, base: c.base, main: c.main, tip: mixc(c.main, c.light, 0.45), seed: 40 + i });
      const lift = 84 * DEG - 68 * DEG * Math.pow(t, 0.9);
      append(petals, pet, placer(i * GOLDEN, lift, 0.002 + 0.012 * t, -0.006 * t, (i % 3 - 1) * 0.15));
    }
    stamenRing(parts, 14, 0.006 * S, 0.004, 0.008 * S, YELLOW, YELLOW, 0.3);
    return { petals, parts };
  },

  tulip(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const n = o.petals || 6, R = 0.05 * S;
    for (let i = 0; i < n; i++) {
      const inner = i % 2;
      const open = n > 6;
      const pet = petal({ L: R * (inner ? 0.95 : 1), W: R * (open ? 0.42 : 0.5), shape: "oval", cupU: open ? 0.4 : 0.55, cupV: open ? 0.5 : 0.75, curl: open ? 0.3 : 0.05,
        base: mixc(c.base, GREENISH, 0.25), main: c.main, tip: mixc(c.main, c.light, 0.2), seed: 70 + i });
      append(petals, pet, placer((i / n) * Math.PI * 2 + (inner ? 0.2 : 0), (open ? (inner ? 62 : 48) : (inner ? 70 : 62)) * DEG, 0.004, 0));
    }
    stamenRing(parts, 6, 0.005 * S, 0.002, 0.016 * S, GREENISH, DARK, 0.15);
    append(parts, rod([0, 0, 0], [0, 0, 0.02 * S], 0.0025 * S, GREENISH, GREENISH, 6), (q) => q);
    return { petals, parts };
  },

  lily(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const n = o.petals || 6, R = 0.065 * S;
    for (let i = 0; i < n; i++) {
      const inner = i % 2;
      const pet = petal({ L: R * (inner ? 0.95 : 1), W: R * (o.wide ? 0.42 : 0.32), shape: o.wide ? "oval" : "pointed",
        cupU: o.swept ? 1.2 : 0.35, cupV: -0.35, curl: o.swept ? 1.6 : 0.9, edge: o.spots ? DARK : null,
        base: mixc(c.base, GREENISH, 0.3), main: c.main, tip: c.main, seed: 90 + i });
      append(petals, pet, placer((i / n) * Math.PI * 2, (o.swept ? 70 : 40) * DEG, 0.003, 0));
    }
    if (!o.swept) {
      stamenRing(parts, 6, 0.003, 0.002, 0.038 * S, hexToLinear("#d8d0a0"), hexToLinear("#8a3b12"), 0.55);
      append(parts, rod([0, 0, 0], [0, 0, 0.042 * S], 0.0015, GREENISH, GREENISH, 5), (q) => q);
    }
    return { petals, parts };
  },

  daisy(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const rays = o.rays || clamp(p.petals * 2, 16, 34), R = 0.04 * S, disc = (o.disc || 0.3) * R;
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0; i < rays; i++) {
        const pet = petal({ L: R * (layer ? 0.92 : 1), W: R * (o.fluffy ? 0.05 : 0.11), shape: "narrow", cupU: -0.15, cupV: 0.25, curl: 0.1,
          base: mixc(c.main, c.light, 0.2), main: c.main, tip: c.main, nu: 10, nv: 4, seed: 200 + i + layer * 50 });
        append(petals, pet, placer(((i + layer * 0.5) / rays) * Math.PI * 2, (8 + layer * 10) * DEG, disc * 0.85, 0.001 * layer));
      }
    }
    const centre = c.centre;
    append(parts, dome(disc, disc * 0.45, mixc(centre, DARK, 0.4), centre, 1, 11), (q) => q);
    return { petals, parts };
  },

  simple(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const n = o.petals || clamp(p.petals, 4, 8), R = 0.04 * S;
    const W = R * clamp(4.2 / n, 0.5, 1.05);
    for (let i = 0; i < n; i++) {
      const pet = petal({ L: R, W, shape: o.shape || "round", cupU: o.flat ? 0.1 : 0.45, cupV: o.flat ? 0.1 : 0.35, curl: 0.05,
        ruffle: (o.ruffle || 0.4) * 0.6, rfreq: 4, base: mixc(c.base, c.centre, 0.15), main: c.main, tip: mixc(c.main, c.light, 0.2), seed: 300 + i });
      append(petals, pet, placer((i / n) * Math.PI * 2, (o.flat ? 10 : 24) * DEG, 0.002, -0.001 * (i % 2)));
    }
    append(parts, dome(0.008 * S, 0.004 * S, c.centre, mixc(c.centre, DARK, 0.3), 1, 12), (q) => q);
    stamenRing(parts, 18, 0.007 * S, 0.002, 0.009 * S, mixc(c.centre, YELLOW, 0.5), YELLOW, 0.4);
    return { petals, parts };
  },

  trumpet(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const n = o.petals || 6, R = 0.04 * S;
    if (o.funnel) {
      append(petals, tube(0.004 * S, 0.03 * S, 0.04 * S, 0.012 * S, mixc(c.base, [1, 1, 0.8], 0.5), c.main, 1.2), (q) => q);
    } else {
      for (let i = 0; i < n; i++) {
        const pet = petal({ L: R, W: R * 0.42, shape: "pointed", cupU: 0.1, cupV: 0.2, curl: 0,
          base: c.light, main: c.light, tip: c.light, seed: 400 + i });
        append(petals, pet, placer((i / n) * Math.PI * 2, 12 * DEG, 0.002, 0));
      }
      const corona = mixc(c.main, c.centre, 0.5);
      append(petals, tube(0.008 * S, 0.012 * S, 0.024 * S, 0.006 * S, mixc(corona, GREENISH, 0.2), corona, 1.5), (q) => q);
    }
    if (o.stamens) stamenRing(parts, 7, 0.003, 0.002, 0.045 * S, c.main, mixc(c.main, DARK, 0.5), 0.45);   // long curved azalea stamens
    else stamenRing(parts, 5, 0.002, 0.002, 0.02 * S, mixc(c.light, [1, 1, 1], 0.3), YELLOW, 0.1);
    return { petals, parts };
  },

  waterlily(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const R = 0.05 * S, layers = o.lotus ? [[6, 24, 1], [6, 48, 0.92], [5, 70, 0.78]] : [[8, 12, 1], [8, 38, 0.9], [7, 62, 0.75]];
    layers.forEach(([n, lift, k], li) => {
      for (let i = 0; i < n; i++) {
        const pet = petal({ L: R * k, W: R * k * (o.lotus ? 0.4 : 0.36), shape: "pointed", cupU: o.lotus ? 0.45 : 0.35, cupV: o.lotus ? 0.85 : 0.55, curl: 0,
          base: mixc(c.base, [1, 1, 1], o.lotus ? 0.6 : 0.3), main: o.lotus ? mixc([1, 1, 1], c.main, 0.55 + 0.15 * li) : mixc(c.light, c.main, 0.6 + 0.2 * li), tip: o.lotus ? vivid(c.main, 1.4) : c.main, seed: 500 + li * 20 + i });
        append(petals, pet, placer(((i + li * 0.5) / n) * Math.PI * 2, lift * DEG, 0.004 + 0.002 * li, 0.002 * li));
      }
    });
    if (o.lotus) {                                            // flat-topped seed pod
      append(parts, tube(0.004 * S, 0.011 * S, 0.012 * S, 0, GREENISH, mixc(GREENISH, YELLOW, 0.3)), (q) => q);
      append(parts, dome(0.011 * S, 0.001 * S, mixc(GREENISH, YELLOW, 0.4), GREENISH, 1, 16), (q) => [q[0], q[1], q[2] + 0.012 * S]);
      stamenRing(parts, 40, 0.012 * S, 0.003, 0.008 * S, YELLOW, YELLOW, 0.5);
    } else {
      stamenRing(parts, 26, 0.008 * S, 0.004, 0.012 * S, YELLOW, YELLOW, 0.25);
      append(parts, dome(0.008 * S, 0.003 * S, GREENISH, YELLOW, 0, 13), (q) => [q[0], q[1], q[2] + 0.006 * S]);
    }
    return { petals, parts };
  },

  bell(p, o, S) {
    // foxglove-like spike: bells hanging off one side of a short axis that continues the stem
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const bells = 7;
    for (let i = 0; i < bells; i++) {
      const t = i / (bells - 1);
      const k = (1 - 0.45 * t) * S;
      const bell = tube(0.006 * k, 0.012 * k, 0.034 * k, 0.006 * k, mixc(c.main, c.base, 0.3), c.light, 0.6, 20, 6);
      const z = 0.012 + t * 0.085 * S;
      append(petals, bell, (q) => {
        let r = rotY(q, 105 * DEG);                     // point outward and slightly down
        r = rotZ(r, i * 1.9);
        return [r[0], r[1], r[2] + z];
      });
    }
    append(parts, rod([0, 0, 0], [0, 0, 0.11 * S], 0.0018, GREENISH, GREENISH, 5), (q) => q);
    append(parts, blob([0, 0, 0.112 * S], 0.004 * S, mixc(c.main, GREENISH, 0.5), 1.6), (q) => q);
    return { petals, parts };
  },
  // ---------- added Dec 2026: 24 more species ----------
  // a ray flower whose petals hang down round a tall spiky cone (purple coneflower)
  coneflower(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const rays = o.rays || 15, R = 0.045 * S, disc = 0.3 * R;
    for (let i = 0; i < rays; i++) {
      append(petals, petal({ L: R, W: R * 0.17, shape: "oval", cupU: -0.25, cupV: 0.35, curl: 0.1, notch: 0.5,
        base: mixc(c.main, DARK, 0.15), main: c.main, tip: mixc(c.main, c.light, 0.4), nu: 12, nv: 6, seed: 1000 + i }),
        placer((i / rays) * Math.PI * 2, -(o.droop ?? 30) * DEG, disc * 0.8));
    }
    const cone = hexToLinear(o.cone || "#b4561c");
    append(parts, dome(disc, disc * 1.1, mixc(cone, DARK, 0.35), cone, 3, 21), (q) => q);
    return { petals, parts };
  },

  // a spike of many small florets up a short axis that continues the stem
  // o.floret: urn (grape hyacinth) | lip (snapdragon) | open (gladiolus) | hood (monkshood)
  spike(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const n = o.florets || 12, len = (o.length || 0.1) * S, kind = o.floret || "open", R = 0.04 * S;
    for (let i = 0; i < n; i++) {
      const t = i / Math.max(1, n - 1), k = (1 - 0.5 * t) * (o.fs || 1);
      const z = 0.006 * S + t * len;
      const spin = o.oneSide ? (i % 2 ? 0.5 : -0.5) + (i % 2 ? 0 : Math.PI * 0.08) : i * GOLDEN;
      const out = (o.radius || 0.006) * S * (1 - 0.4 * t);
      const put = (m, outward = 60) => append(petals, m, (q) => {          // floret built facing +Z, turned outward round the axis
        let r = rotY(q, outward * DEG); r = [r[0] + out, r[1], r[2]]; r = rotZ(r, spin); return [r[0], r[1], r[2] + z];
      });
      if (kind === "urn") {
        const b = blob([0, 0, 0], 0.0042 * S * k, mixc(c.main, DARK, 0.1 * (1 - t)), 1.35);
        append(petals, b, (q) => { let r = [q[0] + out * 0.9, q[1], q[2]]; r = rotZ(r, spin); return [r[0], r[1], r[2] + z]; });
        append(parts, blob([out * 0.9 + 0.0042 * S * k * 0.0, 0, -0.0055 * S * k], 0.0013 * S * k, hexToLinear("#eef0ff"), 0.6),
          (q) => { const r = rotZ(q, spin); return [r[0], r[1], r[2] + z]; });
      } else if (kind === "lip") {
        put(petal({ L: R * 0.42 * k, W: R * 0.3 * k, shape: "round", cupU: 0.4, cupV: 1.1, base: c.base, main: c.main, tip: c.light, nu: 10, nv: 8, seed: 1100 + i }), 0);
        put(petal({ L: R * 0.4 * k, W: R * 0.32 * k, shape: "round", cupU: 0.6, cupV: 1.2, base: mixc(c.main, YELLOW, 0.4), main: c.main, tip: c.main, nu: 10, nv: 8, seed: 1150 + i }), 100);
      } else if (kind === "hood") {
        const hood = blob([0, 0, 0], 0.006 * S * k, c.main, 1.6);
        append(petals, hood, (q) => { let r = [q[0] + out + 0.003 * S, q[1], q[2] + 0.004 * S * k]; r = rotZ(r, spin); return [r[0], r[1], r[2] + z]; });
        for (const s of [-1, 1]) put(petal({ L: R * 0.3 * k, W: R * 0.18 * k, shape: "round", cupU: 0.2, cupV: 0.8, base: c.main, main: c.main, tip: c.light, nu: 8, nv: 6, seed: 1200 + i + s }), 70 + 25 * s);
      } else {                                                    // open funnel of six petals
        for (let j = 0; j < 6; j++) {
          const pet = petal({ L: R * 0.62 * k, W: R * 0.3 * k, shape: "oval", cupU: 0.25, cupV: 0.45, curl: 0.15, ruffle: 0.25,
            base: mixc(c.base, YELLOW, 0.25), main: c.main, tip: mixc(c.main, c.light, 0.3), nu: 10, nv: 8, seed: 1250 + i * 6 + j });
          const pl = placer((j / 6) * Math.PI * 2, 32 * DEG, 0.002 * S);
          append(petals, pet, (q) => { let r = pl(q); r = rotY(r, 65 * DEG); r = [r[0] + out, r[1], r[2]]; r = rotZ(r, spin); return [r[0], r[1], r[2] + z]; });
        }
      }
    }
    append(parts, rod([0, 0, 0], [0, 0, len + 0.014 * S], 0.0016 * S, GREENISH, GREENISH, 5), (q) => q);
    for (let b = 0; b < 3; b++) append(parts, blob([0, 0, len + (0.008 + b * 0.005) * S], 0.0022 * S * (1 - b * 0.25), mixc(c.main, GREENISH, 0.55), 1.5), (q) => q);
    return { petals, parts };
  },

  // calla: one creamy spathe wrapped into a funnel round a yellow spadix
  calla(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh(), L = 0.065 * S;
    const nr = 18, ns = 40;
    for (let i = 0; i <= nr; i++) {
      const t = i / nr;
      for (let j = 0; j <= ns; j++) {
        const a = (j / ns) * Math.PI * 2, back = 0.5 + 0.5 * Math.cos(a);            // a = 0: the back, which rises into the pointed tip
        const r = (0.003 + 0.022 * Math.pow(t, 1.15)) * S * (1 + 0.25 * t * (1 - back));
        const z = L * t * (0.55 + 0.45 * Math.pow(back, 2.2));
        const lean = 0.012 * S * Math.pow(t, 2) * Math.pow(back, 3);                 // the tip folds back a little
        m3(r * Math.cos(a) + lean, r * Math.sin(a), z);
        petals.col.push(...mixc(mixc(c.main, GREENISH, 0.5), mixc(c.main, c.light, 0.3 * back), smoothstep(0, 0.45, t)));
        petals.uv.push(j / ns, t);
      }
    }
    function m3(x, y, z) { petals.pos.push(x, y, z); }
    for (let i = 0; i < nr; i++) for (let j = 0; j < ns; j++) {
      const a = i * (ns + 1) + j, b = a + ns + 1;
      petals.idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    append(parts, rod([0, 0, 0.004 * S], [0.002 * S, 0, 0.042 * S], 0.003 * S, YELLOW, mixc(YELLOW, [1, 0.8, 0.3], 0.4), 8), (q) => q);
    return tiltHead({ petals, parts }, 25 * DEG);
  },

  // fritillary: one nodding chequered bell of six petals
  fritillary(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh(), R = 0.04 * S;
    for (let i = 0; i < 6; i++) {
      const pet = petal({ L: R, W: R * 0.36, shape: "oval", cupU: 0.15, cupV: 0.55, curl: 0.15, base: mixc(c.main, GREENISH, 0.3),
        main: i % 2 ? c.main : mixc(c.main, c.light, 0.45), tip: c.main, edge: mixc(c.main, DARK, 0.4), nu: 14, nv: 8, seed: 1320 + i });
      for (let k = 0; k < pet.col.length; k += 3) {                        // chequer pattern
        const u = pet.uv[(k / 3) * 2 + 1], v = pet.uv[(k / 3) * 2];
        if ((Math.floor(u * 9) + Math.floor(v * 4)) % 2) { pet.col[k] *= 1.6; pet.col[k + 1] *= 1.5; pet.col[k + 2] *= 1.5; }
      }
      append(petals, pet, placer((i / 6) * Math.PI * 2, 72 * DEG, 0.003));
    }
    stamenRing(parts, 6, 0.002, 0.002, 0.02 * S, GREENISH, YELLOW, 0.1);
    return tiltHead({ petals, parts }, 165 * DEG);
  },

  // moth orchid: a flat face - pointed dorsal and lateral sepals, two broad petals, a small lip and column
  orchid(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh(), R = 0.045 * S;
    const lipC = hexToLinear(o.lip || "#c0306a");
    [[90, 0.85, 0.32, "oval"], [215, 0.85, 0.3, "oval"], [325, 0.85, 0.3, "oval"]].forEach(([d, l, w, sh], i) =>
      append(petals, petal({ L: R * l, W: R * w, shape: sh, cupU: 0.05, cupV: 0.25, base: c.base, main: c.main, tip: c.main, nu: 12, nv: 8, seed: 1340 + i }),
        placer(d * DEG, 4 * DEG, 0.002, -0.001)));
    [[18], [162]].forEach(([d], i) =>
      append(petals, petal({ L: R * 0.95, W: R * 0.62, shape: "round", cupU: 0.05, cupV: 0.15, base: mixc(c.base, lipC, 0.15), main: c.main, tip: c.light, nu: 14, nv: 12, seed: 1350 + i }),
        placer(d * DEG, 6 * DEG, 0.002)));
    append(petals, petal({ L: R * 0.48, W: R * 0.3, shape: "heart", cupU: 0.5, cupV: 1.0, base: mixc(lipC, YELLOW, 0.5), main: lipC, tip: mixc(lipC, [1, 1, 1], 0.3), nu: 10, nv: 8, seed: 1360 }),
      placer(270 * DEG, 18 * DEG, 0.002, 0.003));
    append(parts, blob([0, 0.002 * S, 0.006 * S], 0.004 * S, mixc(c.light, YELLOW, 0.2), 1.3), (q) => q);
    return tiltHead({ petals, parts }, 70 * DEG);
  },

  // bird of paradise: a long green-purple beak lying sideways, orange sepals standing up, a blue tongue
  strelitzia(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const beakA = hexToLinear("#3f6b3a"), beakB = hexToLinear("#6a3a5c"), blue = hexToLinear("#2d4fb0");
    append(parts, rod([-0.022 * S, 0, -0.002 * S], [0.06 * S, 0, 0.004 * S], 0.0045 * S, beakA, beakB, 10), (q) => q);
    append(parts, blob([-0.022 * S, 0, -0.002 * S], 0.0042 * S, beakA, 1.0), (q) => q);
    [[-22, 1.0], [-6, 1.15], [12, 0.95]].forEach(([fan, l], i) => {
      const pet = petal({ L: 0.055 * S * l, W: 0.009 * S, shape: "pointed", cupU: -0.2, cupV: 0.5, base: mixc(c.main, YELLOW, 0.3), main: c.main, tip: c.light, nu: 14, nv: 6, seed: 1380 + i });
      append(petals, pet, (q) => { let r = rotY(q, -(72 - i * 6) * DEG); r = rotX(r, fan * DEG); r = rotZ(r, Math.PI); return [r[0] + 0.012 * S, r[1], r[2] + 0.008 * S]; });
    });
    const tongue = petal({ L: 0.05 * S, W: 0.006 * S, shape: "narrow", cupU: -0.1, cupV: 0.8, base: blue, main: blue, tip: mixc(blue, [1, 1, 1], 0.2), nu: 12, nv: 4, seed: 1390 });
    append(petals, tongue, (q) => { let r = rotY(q, -38 * DEG); r = rotZ(r, Math.PI); return [r[0] + 0.012 * S, r[1], r[2] + 0.009 * S]; });
    return { petals, parts };
  },

  // king protea: a deep cup of pointed pink bracts round a silky domed centre
  protea(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh(), R = 0.055 * S;
    [[11, 1.05, 52, 0.36], [12, 0.95, 64, 0.32], [14, 0.8, 76, 0.28]].forEach(([n, l, lift, w], ring) => {
      for (let i = 0; i < n; i++) append(petals, petal({ L: R * l, W: R * w, shape: "pointed", cupU: 0.35, cupV: 0.7, curl: 0.05,
        base: mixc(c.base, [1, 1, 1], 0.3), main: mixc(c.main, c.light, ring * 0.25), tip: mixc(c.main, DARK, 0.1), nu: 12, nv: 8, seed: 1400 + ring * 20 + i }),
        placer(((i + ring * 0.5) / n) * Math.PI * 2, lift * DEG, 0.012 * S - ring * 0.002 * S, ring * 0.002 * S));
    });
    const silk = mixc(c.light, [1, 1, 1], 0.55);
    append(parts, dome(0.017 * S, 0.016 * S, mixc(silk, c.main, 0.25), silk, 2, 23), (q) => q);
    stamenRing(parts, 70, 0.015 * S, 0.004 * S, 0.006 * S, silk, mixc(silk, c.main, 0.3), 0.25);
    return { petals, parts };
  },

  // globe thistle: a ball of tiny steel-blue spikes
  globe(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh();
    const r0 = 0.017 * S, cz = 0.017 * S, n = 170;
    append(parts, blob([0, 0, cz], r0 * 0.78, mixc(c.main, DARK, 0.3), 1), (q) => q);
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + 0.5) / n * 2, rr = Math.sqrt(1 - y * y), a = i * GOLDEN;
      const d = [Math.cos(a) * rr, Math.sin(a) * rr, y];
      if (d[2] < -0.75) continue;
      const p0 = d.map((v, k) => v * r0 * 0.75 + (k === 2 ? cz : 0)), p1 = d.map((v, k) => v * r0 * 1.08 + (k === 2 ? cz : 0));
      append(petals, rod(p0, p1, 0.0011 * S, mixc(c.main, DARK, 0.2), mixc(c.main, c.light, 0.5), 4), (q) => q);
      append(petals, blob(p1, 0.0014 * S, c.light, 1), (q) => q);
    }
    return { petals, parts };
  },

  // sea holly: a blue thimble-like cone on a ruff of spiny silver-blue bracts
  seaholly(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh(), R = 0.04 * S;
    for (let i = 0; i < 10; i++) append(petals, petal({ L: R, W: R * 0.17, shape: "pointed", cupU: 0.15, cupV: 0.2, ruffle: 1.6, rfreq: 11,
      base: mixc(c.main, DARK, 0.15), main: mixc(c.main, c.light, 0.4), tip: c.light, nu: 16, nv: 6, seed: 1440 + i }), placer((i / 10) * Math.PI * 2, 14 * DEG, 0.004 * S));
    append(parts, blob([0, 0, 0.011 * S], 0.0065 * S, c.main, 1.65), (q) => q);
    for (let i = 0; i < 60; i++) {                                          // bumpy surface of the cone
      const t = i / 60, a = i * GOLDEN, zz = 0.011 * S + (t * 2 - 1) * 0.0095 * S, rr = 0.0065 * S * Math.sqrt(Math.max(0, 1 - Math.pow((zz - 0.011 * S) / (0.0107 * S), 2)));
      append(parts, blob([Math.cos(a) * rr, Math.sin(a) * rr, zz], 0.0011 * S, mixc(c.main, c.light, 0.3), 1), (q) => q);
    }
    return { petals, parts };
  },

  // pincushion flower: a frilly outer ring, a domed cushion stuck with pale "pins"
  scabiosa(p, o, S) {
    const c = colours(p), petals = newMesh(), parts = newMesh(), R = 0.035 * S;
    for (let i = 0; i < 12; i++) append(petals, petal({ L: R, W: R * 0.55, shape: "round", cupU: 0.1, cupV: 0.25, ruffle: 0.9, rfreq: 5, notch: 0.4,
      base: c.base, main: c.main, tip: c.light, nu: 14, nv: 10, seed: 1460 + i }), placer((i / 12) * Math.PI * 2, 10 * DEG, 0.008 * S));
    for (let i = 0; i < 14; i++) append(petals, petal({ L: R * 0.45, W: R * 0.3, shape: "round", cupU: 0.3, cupV: 0.6, ruffle: 0.5,
      base: c.base, main: c.main, tip: c.main, nu: 8, nv: 6, seed: 1480 + i }), placer(i * GOLDEN, 32 * DEG, 0.004 * S, 0.002 * S));
    append(parts, dome(0.009 * S, 0.007 * S, mixc(c.main, GREENISH, 0.3), c.main, 2, 25), (q) => q);
    stamenRing(parts, 46, 0.008 * S, 0.004 * S, 0.006 * S, mixc(c.light, [1, 1, 1], 0.5), hexToLinear("#f4f1ea"), 0.35);
    return { petals, parts };
  },

};

export const FORM_NAMES = Object.keys(FORMS);

// Build a head. params from the catalogue (+ colour override), opt from flower_forms.json.
export function buildHead(params, opt = {}, scale = 1) {
  const form = FORMS[opt.form] ? opt.form : "simple";
  OPEN = clamp(params.open ?? 1, 0, 1);
  BUD_LIFT = (form === "daisy" ? 55 : 80) * Math.PI / 180;      // ray flowers only half close
  const size = (opt.size || 1) * scale * (0.72 + 0.28 * OPEN);
  UNIT = 0.04 * size;
  SPIRAL = form === "rose" || form === "peony" || form === "lush";
  BUD_UNIT = 0.04 * (opt.size || 1) * scale;          // bud size follows the full flower size
  BUD = form === "daisy" ? 0 : 1 - smoothstep(0, 0.4, OPEN);   // below 40% the petals close into a bud
  if (opt.colours && params.photo) params = { ...params, trueColour: opt.colours };   // hand-picked colours beat the photo estimate
  const head = FORMS[form](params, opt, size);
  if (opt.nod) tiltHead(head, opt.nod * DEG);
  if (!["daisy", "bell", "spike", "globe", "strelitzia", "calla"].includes(form)) {                    // buds are taller than they are wide
    const k = 1 + (form === "rose" || form === "peony" ? 0.6 : 0.3) * (1 - OPEN);
    for (const m of [head.petals, head.parts]) for (let i = 2; i < m.pos.length; i += 3) m.pos[i] *= k;
  }
  if (OPEN < 0.35) {                                             // hide stamens / centre inside a closed bud
    const k = OPEN / 0.35;
    for (let i = 0; i < head.parts.pos.length; i++) head.parts.pos[i] *= 0.2 + 0.8 * k;
  }
  if (!["bell", "spike", "globe", "strelitzia"].includes(form)) bakeDepth(head.petals, form === "lush" || form === "rose" || form === "peony" ? 0.45 : 0.3);
  applyTilt(head);
  OPEN = 1; BUD = 0;
  return head;
}
