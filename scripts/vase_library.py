"""Group the V&A vase parts into a small set of distinct variants per part (k-means on their outlines),
and draw an overview: each part kind as a row of silhouettes, plus a few vases assembled from parts.
Writes data/vam/vase_elements.json (the variants the vase builder offers) and data/vam/elements_sheet.png.
Run after analyse_vases.py:  python scripts/vase_library.py
"""
import json, random
from pathlib import Path
import numpy as np
import cv2

ROOT = Path(__file__).resolve().parents[1]
VAM = ROOT / "data" / "vam"
K = {"lip": 8, "neck": 8, "shoulder": 8, "belly": 10, "foot": 6, "handles": 6}
S = 16                                                   # samples per part outline


def norm(prof):
    """Outline resampled to S points and divided by its own widest point -> shape only."""
    p = np.interp(np.linspace(0, 1, S), np.linspace(0, 1, len(prof)), prof)
    return p / max(p.max(), 1e-6)


def kmeans_pick(items, k, feat):
    X = np.array([feat(it) for it in items], np.float32)
    k = min(k, len(items))
    _, labels, centres = cv2.kmeans(X, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 1e-3), 8, cv2.KMEANS_PP_CENTERS)
    picks = []
    for c in range(k):
        idx = np.where(labels.ravel() == c)[0]
        if not len(idx): continue
        d = np.linalg.norm(X[idx] - centres[c], axis=1)
        picks.append((items[idx[np.argmin(d)]], len(idx)))       # the real part closest to the cluster centre
    return sorted(picks, key=lambda x: -x[1])


def main():
    lib = json.loads((VAM / "parts_library.json").read_text(encoding="utf-8"))
    vases = {r["id"]: r for r in json.loads((VAM / "vase_parts.json").read_text(encoding="utf-8"))["items"] if r["ok"]}
    elements = {}
    for kind, items in lib.items():
        if kind != "handles":
            items = [it for it in items if max(it["profile"]) > 0.03 and it["height"] > 0.03 and min(it["profile"]) > 0.008
                     and it["height"] / (max(it["profile"]) * 2) > 0.12
                     and (max(it["profile"]) / max(min(it["profile"]), 1e-3)) < 8]
        if not items: continue
        if kind == "handles":
            feat = lambda it: np.concatenate([np.array(it["outline"]) / max(max(it["outline"]), 1e-6), [it["at"][0] * 2, (it["at"][1] - it["at"][0]) * 2, it["reach"] * 4]])
        else:
            feat = lambda it: np.concatenate([norm(it["profile"]), [min(it["height"] / max(max(it["profile"]), 1e-3), 6) / 3]])
        picks = kmeans_pick(items, K[kind], feat)
        out = []
        for n, (it, size) in enumerate(picks):
            v = vases.get(it["from"], {})
            e = {"id": f"{kind}-{n + 1}", "kind": kind, "from": it["from"], "count": size,
                 "source": {"title": v.get("title", ""), "maker": v.get("maker", ""), "date": v.get("date", ""), "url": v.get("url", ""), "image": v.get("image", "")}}
            if kind == "handles":
                e.update({"at": it["at"], "reach": it["reach"], "outline": it["outline"]})
            else:
                p = np.array(it["profile"])
                e.update({"outline": [round(float(x), 4) for x in norm(p)],        # shape, widest point = 1
                          "aspect": round(float(it["height"] / max(p.max() * 2, 1e-3)), 3),  # height / width of this part
                          "profile": [round(float(x), 4) for x in np.interp(np.linspace(0, 1, S), np.linspace(0, 1, len(p)), p)],
                          "height": it["height"]})                                  # true size, as a share of the whole vase
            out.append(e)
        elements[kind] = out
    # materials and glaze colours seen in the collection
    mats = {}
    for v in vases.values():
        mats.setdefault(v["material"], []).append(v["colours"][0][0])
    elements["materials"] = [{"id": m, "count": len(c), "colours": sorted(set(c))[:12]} for m, c in sorted(mats.items(), key=lambda x: -len(x[1]))]
    (VAM / "vase_elements.json").write_text(json.dumps({"credit": "Parts derived from V&A collection photographs, © Victoria and Albert Museum, London", **elements}, ensure_ascii=False, indent=1), encoding="utf-8")
    print({k: len(v) for k, v in elements.items()})
    draw(elements, vases)


# ---------- drawing ----------
INK, PAPER, GOLD = (52, 44, 38), (242, 239, 233), (60, 150, 200)


def assemble(parts):
    """parts: dict kind -> element (foot optional, neck optional). Stack bottom->top with true proportions;
    each part is scaled as a whole so its bottom meets the width of the part below (belly is the anchor)."""
    order = [k for k in ("foot", "belly", "shoulder", "neck", "lip") if parts.get(k)]
    segs = {k: (np.array(parts[k]["profile"]), parts[k]["height"]) for k in order}
    scale = {"belly": 1.0}
    i = order.index("belly")
    for k_prev, k in zip(order[i:], order[i + 1:]):                     # upwards
        p_prev, _ = segs[k_prev]; p, _ = segs[k]
        scale[k] = float(np.clip(p_prev[-1] * scale[k_prev] / max(p[0], 1e-3), 0.5, 2.0))
    for k_next, k in zip(order[i::-1], order[i - 1::-1] if i > 0 else []):   # downwards (foot)
        p_next, _ = segs[k_next]; p, _ = segs[k]
        scale[k] = float(np.clip(p_next[0] * scale[k_next] / max(p[-1], 1e-3), 0.5, 2.0))
    z, r, zc = [], [], 0.0
    for k in order:
        p, h = segs[k]; s_ = scale[k]
        z += list(zc + np.linspace(0, h * s_, len(p))); r += list(p * s_); zc += h * s_
    z = np.array(z); r = np.array(r)
    return z / zc, r / zc


def silhouette(canvas, cx, base, height, z, r, fill, outline=INK):
    pts_r = [(int(cx + rr * height), int(base - zz * height)) for zz, rr in zip(z, r)]
    pts_l = [(int(cx - rr * height), int(base - zz * height)) for zz, rr in zip(z, r)][::-1]
    poly = np.array(pts_r + pts_l, np.int32)
    cv2.fillPoly(canvas, [poly], fill, cv2.LINE_AA)
    cv2.polylines(canvas, [poly], True, outline, 1, cv2.LINE_AA)


def draw(el, vases):
    kinds = ["lip", "neck", "shoulder", "belly", "foot", "handles"]
    names = {"lip": "LIP  /  mouth", "neck": "NECK", "shoulder": "SHOULDER", "belly": "BELLY  /  body", "foot": "FOOT", "handles": "HANDLES"}
    cell, rowh, left = 130, 170, 170
    W = left + cell * 10 + 20
    H = 70 + rowh * len(kinds) + 60 + 300
    img = np.full((H, W, 3), PAPER, np.uint8)
    cv2.putText(img, "Vase elements from 186 V&A vases", (20, 42), cv2.FONT_HERSHEY_DUPLEX, 0.9, INK, 1, cv2.LINE_AA)
    for row, kind in enumerate(kinds):
        y0 = 70 + row * rowh
        cv2.putText(img, names[kind], (20, y0 + rowh // 2), cv2.FONT_HERSHEY_SIMPLEX, 0.5, INK, 1, cv2.LINE_AA)
        cv2.line(img, (20, y0 + rowh - 6), (W - 20, y0 + rowh - 6), (215, 210, 200), 1)
        for i, e in enumerate(el.get(kind, [])[:10]):
            cx = left + i * cell + cell // 2
            base = y0 + rowh - 34
            if kind == "handles":
                # a small body with this handle on both sides
                body_h = 110
                zb = np.linspace(0, 1, 30); rb = 0.18 + 0.08 * np.sin(np.pi * zb)
                silhouette(img, cx, base, body_h, zb, rb, (225, 220, 212))
                a, b = e["at"]; o = np.array(e["outline"])
                zz = np.linspace(a, b, len(o))
                rr0 = 0.18 + 0.08 * np.sin(np.pi * zz)
                for sgn in (1, -1):
                    pts = [(int(cx + sgn * (r0 + oo) * body_h), int(base - z_ * body_h)) for z_, r0, oo in zip(zz, rr0, o)]
                    cv2.polylines(img, [np.array(pts, np.int32)], False, GOLD, 3, cv2.LINE_AA)
            else:
                p = np.array(e["profile"])
                row_el = el.get(kind, [])[:10]                                # one scale per row, so parts compare
                unit = min(min((rowh - 50) / max(x["height"], 1e-3), (cell - 12) / max(max(x["profile"]) * 2, 1e-3)) for x in row_el)
                z = np.linspace(0, e["height"], len(p))
                silhouette(img, cx, base, unit, z, p, (200, 214, 226) if kind == "belly" else (214, 222, 230))
            cv2.putText(img, e["id"], (cx - 26, base + 18), cv2.FONT_HERSHEY_SIMPLEX, 0.38, INK, 1, cv2.LINE_AA)
            cv2.putText(img, f"{e['count']} vases", (cx - 26, base + 31), cv2.FONT_HERSHEY_SIMPLEX, 0.32, (120, 110, 100), 1, cv2.LINE_AA)
    # a row of vases assembled from random parts
    y0 = 70 + rowh * len(kinds) + 20
    cv2.putText(img, "Combined: new vases from these parts", (20, y0 + 10), cv2.FONT_HERSHEY_SIMPLEX, 0.55, INK, 1, cv2.LINE_AA)
    rnd = random.Random(4)
    glazes = [(205, 215, 200), (170, 190, 205), (120, 150, 190), (210, 220, 228), (150, 170, 120), (90, 110, 160), (200, 200, 230), (70, 90, 130)]
    for i in range(10):
        combo = {"belly": rnd.choice(el["belly"]), "shoulder": rnd.choice(el["shoulder"]), "lip": rnd.choice(el["lip"]),
                 "neck": rnd.choice(el["neck"]) if rnd.random() < 0.7 else None,
                 "foot": rnd.choice(el["foot"]) if el.get("foot") and rnd.random() < 0.4 else None}
        z, r = assemble(combo)
        cx = left + i * cell + cell // 2 - 60
        hpx = min(230, (cell - 14) / max(r.max() * 2, 1e-3))          # fit each vase in its cell
        silhouette(img, cx, y0 + 270, hpx, z, r, glazes[i % len(glazes)])
    cv2.imwrite(str(VAM / "elements_sheet.png"), img)


if __name__ == "__main__":
    main()
