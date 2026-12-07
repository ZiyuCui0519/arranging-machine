// MOCK: vase shelf docked at the bottom of Arrange + the bouquet card (no pop-up picker)
const SW = {
  glass: ["rgba(225,238,238,.18)", "rgba(225,238,238,.7)"], ming: ["#e8ecef", "#3d5a8a"], crackle: ["#b9c6ae", "#6f7a62"],
  ru: ["#a9c3c6", "#7d9a9e"], jun: ["#7a6fa3", "#b0566a"], jian: ["#2b1f18", "#7a5a3a"], jilan: ["#21397a", "#c9a557"],
  bronze: ["#5f6b4c", "#8a7a4a"], white: ["#f1eee6", "#cfc8ba"], stone: ["#bdb29f", "#8d8270"],
};
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function bouquetOf(arr) {          // T: arrangement height from the table (cm), N stems, L looseness 0..1
  if (!arr || !arr.stems || !arr.stems.length) return null;
  let top = 0, spread = 0, base = arr.stems[0].base[2];
  for (const s of arr.stems) {
    top = Math.max(top, s.tip[2] + 0.03);
    spread = Math.max(spread, Math.hypot(s.tip[0] - s.base[0], s.tip[1] - s.base[1]));
  }
  const T = Math.round(top * 100), rise = Math.max(0.05, top - base);
  const L = +clamp((2 * spread / rise - 0.3) / 0.9, 0, 1).toFixed(2);
  return { T: clamp(T, 20, 140), N: arr.stems.length, L };
}
const looseWord = (L) => (L < 0.33 ? "compact" : L < 0.66 ? "natural" : "loose");

function silhouette(v, u) {               // side view from the profile [[r, y]] in metres
  const p = v.profile, H = p[p.length - 1][1], w = 110, h = 104, cx = w / 2, base = h - 6;
  let a = "", b = "";
  p.forEach(([r, y]) => { a += `L${(cx + r * u).toFixed(1)},${(base - y * u).toFixed(1)}`; });
  for (let i = p.length - 1; i >= 0; i--) { const [r, y] = p[i]; b += `L${(cx - r * u).toFixed(1)},${(base - y * u).toFixed(1)}`; }
  const [c1, c2] = SW[v.glaze] || ["#888", "#555"], id = "g" + Math.random().toString(36).slice(2, 7);
  let handles = "";
  if (v.handle) for (const sg of [1, -1]) handles += `<path d="M${v.handle.map(([x, y]) => `${(cx + sg * x * u).toFixed(1)},${(base - y * u).toFixed(1)}`).join("L")}" fill="none" stroke="${c1}" stroke-width="2.2" stroke-linecap="round"/>`;
  return `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="1"><stop offset="0" stop-color="${c2}"/><stop offset=".4" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
    <ellipse cx="${cx}" cy="${base + 1}" rx="${Math.max(10, p[0][0] * u * 1.4)}" ry="3" fill="#000" opacity=".5"/>${handles}
    <path d="M${(a + b).slice(1)}Z" fill="url(#${id})" stroke="${v.glaze === "glass" ? "rgba(230,240,240,.75)" : "rgba(255,255,255,.18)"}" stroke-width=".8"/></svg>`;
}

export function initShelf({ vases, getVaseId, choose, recommendFor, fitCheck, addVase }) {
  const root = document.querySelector("#view-arrange");
  root.insertAdjacentHTML("beforeend", `
    <aside id="bq-card" class="bq-card glass">
      <p class="bq-k">THIS BOUQUET</p><p id="bq-line" class="bq-line"></p>
      <p class="bq-k" style="margin-top:10px">VASE</p><p id="bq-vase" class="bq-line"></p>
      <div id="bq-checks" class="bq-checks"></div>
    </aside>
    <section id="shelf" class="shelf glass">
      <div class="shelf-head">
        <div class="seg shelf-tabs">
          <button data-t="for" class="on">For this bouquet <i id="for-n"></i></button><button data-t="mine">My vases <i id="mine-n"></i></button><button data-t="classic">Classic</button>
        </div>
        <a id="design-link" class="design-link" href="#">Design a vase for this bouquet →</a>
      </div>
      <div id="shelf-row" class="shelf-row"></div>
    </section>`);
  let tab = "for", bq = null, recs = [], recKey = "";

  function card(v, u) {
    const on = v.id === getVaseId();
    let badge = "";
    if (bq) {
      const f = fitCheck(v, bq.T, bq.N, bq.L);
      badge = f.ratioOk && f.mouthOk ? `<span class="fit ok">✓ fits</span>`
        : `<span class="fit bad">⚠ ${!f.mouthOk ? "mouth" : f.ratio < 1 / 3 ? "short" : "tall"}</span>`;
    }
    const pic = v.thumb && !v.fresh ? `<img src="${esc(v.thumb)}" alt="">` : silhouette(v, u);
    return `<button class="vcard2${on ? " on" : ""}" data-id="${esc(v.id)}" title="${esc(v.material || "")}">
      ${pic}<b>${esc(v.name)}</b><small>${(v.H || v.height * 100).toFixed(0)} cm · ${esc((v.glaze || "").replace("jilan", "cobalt"))}</small>${badge}${v.fresh ? '<span class="new">NEW</span>' : ""}</button>`;
  }
  function render() {
    const row = document.querySelector("#shelf-row");
    const mine = vases.filter((v) => v.mine);
    document.querySelector("#mine-n").textContent = mine.length || "";
    let list = tab === "classic" ? vases.filter((v) => v.classic) : tab === "mine" ? mine : recs;
    if (tab === "for" && bq) {                              // + every vase on the shelf that already fits
      const fits = vases.filter((v) => { const f = fitCheck(v, bq.T, bq.N, bq.L); return f.ratioOk && f.mouthOk; });
      list = recs.concat(fits);
    }
    const u = 92 / 0.36;                                    // one scale for every card, so sizes compare
    let html = list.map((v, i) => (tab === "for" && bq && i === recs.length ? `<span class="shelf-sep">fits already</span>` : "") + card(v, u)).join("");
    if (tab === "for" && bq) html = `<span class="shelf-sep">fitted from V&amp;A parts</span>` + html;
    if (tab === "for" && !bq) html = `<p class="shelf-empty">Add flowers and the shelf suggests vases that fit them.</p>`;
    if (tab === "for" && bq) html += `<a class="vcard2 design" href="${designHref()}"><span>＋</span><b>Design one</b><small>in the Vase Lab</small></a>`;
    if (tab === "mine" && !mine.length) html = `<p class="shelf-empty">No saved vases yet. <a href="${designHref()}">Design one in the Vase Lab →</a></p>`;
    row.innerHTML = html;
    row.querySelectorAll("[data-id]").forEach((b) => (b.onclick = () => {
      const v = list.find((x) => x.id === b.dataset.id);
      if (!vases.includes(v)) addVase(v);
      choose(v.id);
    }));
  }
  function designHref() {
    const p = new URLSearchParams({ from: "arrange", name: document.querySelector("#prompt").value.trim() || "this bouquet" });
    if (bq) { p.set("T", bq.T); p.set("N", bq.N); p.set("L", bq.L); }
    return "vases.html?" + p;
  }
  function renderCard(arr) {
    const v = arr && arr.vase, line = document.querySelector("#bq-line");
    line.innerHTML = bq ? `<b>${bq.T} cm</b> · ${bq.N} stems · ${looseWord(bq.L)}` : `<span class="dim">No flowers yet</span>`;
    if (v) document.querySelector("#bq-vase").innerHTML = `<b>${esc(v.name)}</b> · ${(v.H || v.height * 100).toFixed(0)} cm · mouth ${(v.M || v.mouth * 100).toFixed(1)} cm`;
    const box = document.querySelector("#bq-checks");
    if (!bq || !v) { box.innerHTML = ""; return; }
    const f = fitCheck(v, bq.T, bq.N, bq.L);
    box.innerHTML = `<p class="${f.ratioOk ? "ok" : "bad"}">${f.ratioOk ? "✓" : "⚠"} ${f.ratioOk ? `Height ratio ${f.ratio.toFixed(2)}` : `${f.ratioMsg} (${f.ratio.toFixed(2)}) · try ~${f.sugH} cm`}</p>
      <p class="${f.mouthOk ? "ok" : "bad"}">${f.mouthOk ? "✓" : "⚠"} ${f.mouthMsg}</p>`;
  }
  document.querySelectorAll(".shelf-tabs button").forEach((b) => (b.onclick = () => show(b.dataset.t)));
  function show(t) {
    tab = t;
    document.querySelectorAll(".shelf-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    render();
  }
  function update(arr) {
    bq = bouquetOf(arr);
    const key = bq ? `${Math.round(bq.T / 4)}-${bq.N}-${Math.round(bq.L * 5)}` : "";
    if (bq && key !== recKey) {
      recKey = key;
      recs = recommendFor(bq.T, bq.N, bq.L).map((v, i) => ({ ...v, id: `rec-${key}-${i}` }));
    }
    document.querySelector("#design-link").href = designHref();
    renderCard(arr);
    render();
  }
  return { update, show, tab: () => tab };
}
