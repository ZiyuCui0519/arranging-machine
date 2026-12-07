"""Turn the V&A vase photographs into a library of vase parts.

For every photograph:
  1. cut the vase out of the museum backdrop (GrabCut, seeded by the backdrop colour at the border)
  2. measure its silhouette row by row -> the body's half-width (profile) and any handles sticking out
  3. split the profile into parts: lip, neck, shoulder, belly (body), foot
  4. read the catalogue text for shape words, handles, foot, cover, material, decoration
  5. take the main glaze colours from the vase itself
Results:
    data/vam/vase_parts.json      per vase: profile, parts, features, colours, notes
    data/vam/parts_library.json   parts grouped by kind (all lips, all necks, ...), ready for the vase builder
    data/vam/sheet_*.png          overview sheets to check the cut-outs
Run:  python scripts/analyse_vases.py
"""
import json, re, sys
from pathlib import Path
import numpy as np
import cv2

ROOT = Path(__file__).resolve().parents[1]
VAM = ROOT / "data" / "vam"
N = 64                                   # samples along the height of every profile


# ---------- 1. cut-out ----------
def cutout(full):
    # GrabCut is slow on big images: segment a small copy, then scale the mask back up
    H0, W0 = full.shape[:2]
    sc = 320 / max(H0, W0)
    img = cv2.resize(full, (int(W0 * sc), int(H0 * sc)), interpolation=cv2.INTER_AREA)
    h, w = img.shape[:2]
    border = np.concatenate([img[:6].reshape(-1, 3), img[-6:].reshape(-1, 3), img[:, :6].reshape(-1, 3), img[:, -6:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    bgl = cv2.cvtColor(bg.reshape(1, 1, 3).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)[0, 0]
    dist = np.linalg.norm(lab - bgl, axis=2)
    # rough seed: clearly different from the backdrop = probably vase; GrabCut refines it
    mask = np.full((h, w), cv2.GC_PR_BGD, np.uint8)
    mask[dist > 28] = cv2.GC_PR_FGD
    m = 2
    mask[:m], mask[-m:], mask[:, :m], mask[:, -m:] = cv2.GC_BGD, cv2.GC_BGD, cv2.GC_BGD, cv2.GC_BGD
    bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
    try:
        cv2.grabCut(img, mask, None, bgd, fgd, 3, cv2.GC_INIT_WITH_MASK)
    except cv2.error:
        pass
    fg = np.where((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    fg = cv2.morphologyEx(fg, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    fg = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    fg = cv2.resize(fg, (W0, H0), interpolation=cv2.INTER_LINEAR); fg = np.where(fg > 127, 255, 0).astype(np.uint8)
    h, w = H0, W0
    n, lab_, stats, _ = cv2.connectedComponentsWithStats(fg)
    if n < 2:
        return None, "no object"
    i = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    obj = np.where(lab_ == i, 255, 0).astype(np.uint8)
    # fill holes (painted dark areas inside the vase)
    cnts, _ = cv2.findContours(obj, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    filled = np.zeros_like(obj); cv2.drawContours(filled, cnts, -1, 255, -1)
    x, y, bw, bh = cv2.boundingRect(filled)
    area = filled.sum() / 255 / (h * w)
    # drop the shadow / plinth line at the bottom: rows much wider than the rows just above
    return filled, {"area": float(area), "bbox": [int(x), int(y), int(bw), int(bh)], "touches": [int(y <= 2), int(y + bh >= h - 2), int(x <= 2), int(x + bw >= w - 2)]}


# ---------- 2. profile + handles ----------
def profile(mask):
    ys, xs = np.nonzero(mask)
    y0, y1 = ys.min(), ys.max()
    rows = range(y0, y1 + 1)
    # the vertical axis: centre of the widest part of the lower 2/3 is less affected by handles than the bbox
    centres = []
    for y in rows:
        r = np.nonzero(mask[y])[0]
        if len(r): centres.append((r.min() + r.max()) / 2)
    cx = float(np.median(centres))
    half, outer = [], []
    for y in rows:
        row = mask[y] > 0
        c = int(round(cx))
        if not row[min(max(c, 0), len(row) - 1)]:
            half.append(0.0); outer.append(0.0); continue
        l = c
        while l > 0 and row[l - 1]: l -= 1
        r = c
        while r < len(row) - 1 and row[r + 1]: r += 1
        half.append((r - l) / 2)                      # the body run that contains the axis
        nz = np.nonzero(row)[0]
        outer.append(max(cx - nz.min(), nz.max() - cx))  # including anything that sticks out (handles)
    H = float(y1 - y0 + 1)
    half = np.array(half) / H; outer = np.array(outer) / H
    # resample bottom -> top, N samples
    t = np.linspace(0, 1, len(half))
    s = np.linspace(0, 1, N)
    prof = np.interp(s, t, half[::-1]); out = np.interp(s, t, outer[::-1])
    prof = np.convolve(np.pad(prof, 2, mode="edge"), np.ones(5) / 5, mode="valid")
    handle = out - prof
    hz = np.where(handle > 0.06)[0]
    handles = None
    if len(hz) >= 4:
        a, b = hz.min(), hz.max()
        handles = {"from": float(s[a]), "to": float(s[b]), "reach": float(handle.max()),
                   # how far the handle sticks out at each height inside its range (its outline), 12 samples
                   "outline": [round(float(v), 4) for v in np.interp(np.linspace(a, b, 12), np.arange(N), np.clip(handle, 0, None))]}
    return prof, handles, H


# ---------- 3. parts ----------
def parts_of(p):
    """Split a profile (bottom->top, half-widths) into foot / belly / shoulder / neck / lip, as height ranges."""
    n = len(p)
    lo, hi = int(0.08 * n), int(0.85 * n)
    belly = lo + int(np.argmax(p[lo:hi]))                   # widest point
    rmax = p[belly]
    # neck: narrowest point above the belly (below the very top)
    top = n - 3
    neck = belly + 1 + int(np.argmin(p[belly + 1:top])) if top > belly + 2 else n - 1
    has_neck = p[neck] < 0.72 * rmax and neck < n - 2
    # foot: a waist between the base and the belly, with the base flaring out again
    waist = int(np.argmin(p[1:max(belly, 2)])) + 1 if belly > 3 else 0
    has_foot = belly > 4 and p[waist] < 0.82 * min(p[0] + 1e-6, rmax) and waist > 1
    parts = {}
    a = 0
    if has_foot:
        parts["foot"] = [0, waist / (n - 1)]; a = waist
    if has_neck:
        shoulder_end = neck
        # where the neck starts: going down from the neck, the profile widens past 1.25 x neck width
        k = neck
        while k > belly and p[k] < p[neck] * 1.25: k -= 1
        parts["belly"] = [a / (n - 1), belly / (n - 1)]
        parts["shoulder"] = [belly / (n - 1), k / (n - 1)]
        parts["neck"] = [k / (n - 1), neck / (n - 1)]
        parts["lip"] = [neck / (n - 1), 1.0]
    else:
        # no neck: the top 12 % is the lip (rim), the rest is body
        parts["belly"] = [a / (n - 1), belly / (n - 1)]
        parts["shoulder"] = [belly / (n - 1), 0.88]
        parts["lip"] = [0.88, 1.0]
    return parts, {"belly_at": belly / (n - 1), "max_r": float(rmax), "neck_r": float(p[neck]) if has_neck else None,
                   "has_neck": bool(has_neck), "has_foot": bool(has_foot), "mouth_r": float(p[-2]), "base_r": float(p[1])}


def shape_class(p, f):
    """A plain shape name from the numbers (used when the text has none)."""
    W = f["max_r"] * 2
    slender = W < 0.42
    if f["has_neck"] and f["neck_r"] < 0.35 * f["max_r"] and (1 - f["belly_at"]) > 0.45: return "bottle"
    if f["mouth_r"] > f["max_r"] * 0.95 and f["mouth_r"] > f["base_r"] * 1.4: return "trumpet"
    if abs(p[int(0.2 * N):int(0.8 * N)].std()) < 0.02 * 1 and slender: return "cylinder"
    if W > 0.8 and not f["has_neck"]: return "bowl"
    if W > 0.62: return "globular"
    if f["belly_at"] < 0.4: return "pear"
    if f["belly_at"] > 0.62: return "inverted pear"
    if f["has_neck"] and f["has_foot"]: return "baluster"
    return "ovoid"


# ---------- 4. text ----------
SHAPES = ["baluster", "inverted pear", "pear", "ovoid", "globular", "bulbous", "spherical", "cylindrical", "trumpet", "bottle",
          "urn", "amphora", "beaker", "gourd", "double gourd", "square", "rectangular", "hexagonal", "octagonal", "oviform",
          "campana", "flask", "jar", "funnel", "tapering", "bell"]
BODY_SHAPES = {"baluster", "inverted pear", "pear", "ovoid", "oviform", "globular", "bulbous", "spherical", "cylindrical", "trumpet",
               "bottle", "urn", "amphora", "beaker", "gourd", "double gourd", "campana"}
FEATURES = {
    "handles": r"\bhandles?\b|\bears?\b|\blugs?\b",
    "cover": r"\bcover\b|\blid\b",
    "foot": r"\bfoot\b|\bfooted\b|\bpedestal\b|\bstem\b|\bplinth\b|\bbase\b",
    "neck": r"\bneck\b",
    "flared": r"\bflar\w*|\bspreading\b|\beverted\b|\bwide mouth\b|\btrumpet\b",
    "fluted": r"\bflut\w*|\bribbed\b|\bgadroon\w*|\blobed\b",
    "relief": r"\bin relief\b|\bmoulded\b|\bmolded\b|\bapplied\b|\bincised\b|\bcarved\b",
    "painted": r"\bpainted\b|\benamel\w*|\bdecorated\b",
    "gilded": r"\bgilt\b|\bgilded\b|\bgold\b",
    "lustre": r"\blustre\b|\bluster\b",
    "crackle": r"\bcrackle\w*|\bcrazed\b",
}
MATERIALS = [("porcelain", r"porcelain"), ("stoneware", r"stoneware"), ("earthenware", r"earthenware|faience|majolica|maiolica|delft"),
             ("glass", r"\bglass\b"), ("metal", r"silver|bronze|copper|pewter|brass|enamelled copper"), ("wood", r"\bwood\b|lacquer")]


def read_text(it):
    t = " ".join([it.get("physical", ""), it.get("brief", ""), it.get("summary", ""), " ".join(it.get("materials", [])), " ".join(it.get("techniques", []))]).lower()
    # shape words in the order they appear; "square"/"octagonal" etc. usually describe a base, so they only count as tags
    found = sorted((m.start(), s) for s in SHAPES for m in [re.search(r"\b" + s + r"\b", t)] if m)
    shapes = [s for _, s in found]
    feats = [k for k, rx in FEATURES.items() if re.search(rx, t)]
    mat = next((m for m, rx in MATERIALS if re.search(rx, t)), None)
    return shapes, feats, mat


# ---------- 5. colours ----------
def colours(img, mask, k=3):
    px = img[mask > 0].reshape(-1, 3).astype(np.float32)
    if len(px) > 20000: px = px[np.random.default_rng(1).choice(len(px), 20000, replace=False)]
    _, labels, centres = cv2.kmeans(px, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 1.0), 3, cv2.KMEANS_PP_CENTERS)
    counts = np.bincount(labels.ravel(), minlength=k)
    order = np.argsort(-counts)
    return [("#%02x%02x%02x" % tuple(int(c) for c in centres[i][::-1]), round(float(counts[i] / counts.sum()), 2)) for i in order]


def check(info, prof, H, img_h):
    """Is this a usable single vase photographed side-on?"""
    a = info["area"]
    if a < 0.04: return "too small / not found"
    if a > 0.85: return "fills the frame (backdrop not separated)"
    if info["touches"][0] and info["touches"][1]: return "touches top and bottom edges"
    if H < 0.3 * img_h: return "too short in frame"
    if (prof < 0.01).mean() > 0.15: return "silhouette broken (axis outside the object)"
    w = prof.max() * 2
    if w > 1.6: return "much wider than tall (several objects?)"
    return None


def main():
    db = json.loads((VAM / "vam_vases.json").read_text(encoding="utf-8"))
    out, library, rejected = [], {"lip": [], "neck": [], "shoulder": [], "belly": [], "foot": [], "handles": []}, []
    sheet_items = []
    for i, it in enumerate(db["items"]):
        path = ROOT / "data" / it["image"]
        img = cv2.imread(str(path))
        if img is None:
            rejected.append((it["id"], "no image")); continue
        mask, info = cutout(img)
        if mask is None:
            rejected.append((it["id"], info)); continue
        prof, handles, H = profile(mask)
        why = check(info, prof, H, img.shape[0])
        shapes, feats, mat = read_text(it)
        rec = {"id": it["id"], "title": it.get("title", ""), "maker": it.get("maker", ""), "date": it.get("date", ""), "place": it.get("place", ""),
               "image": it["image"], "url": it["url"], "ok": why is None, "reject": why}
        sheet_items.append((it, img, mask, prof, handles, why))
        if why:
            rejected.append((it["id"], why)); out.append(rec); continue
        parts, f = parts_of(prof)
        aspect = float(prof.max() * 2)                      # width / height
        rec.update({
            "profile": [round(float(v), 4) for v in prof],  # half-width / height, bottom -> top
            "aspect": round(aspect, 3),
            "parts": {k: [round(a, 3), round(b, 3)] for k, (a, b) in parts.items()},
            "features": {**f, "handles": handles is not None or "handles" in feats},
            "handles": handles,
            "shape": next((w for w in shapes if w in BODY_SHAPES), None) or shape_class(prof, f),
            "shape_words": shapes, "text_features": feats,
            "material": mat or "ceramic",
            "colours": colours(img, mask),
            "description": it.get("physical", "") or it.get("brief", ""),
        })
        out.append(rec)
        for k, (a, b) in parts.items():
            ia, ib = int(round(a * (N - 1))), int(round(b * (N - 1)))
            if ib - ia < 2: continue
            seg = prof[ia:ib + 1]
            library[k].append({"from": it["id"], "height": round(b - a, 3), "profile": [round(float(v), 4) for v in seg], "shape": rec["shape"]})
        if handles:
            library["handles"].append({"from": it["id"], "at": [round(handles["from"], 3), round(handles["to"], 3)], "reach": round(handles["reach"], 3), "outline": handles["outline"]})
        if (i + 1) % 20 == 0: print(f"  {i + 1}/{len(db['items'])}")
    (VAM / "vase_parts.json").write_text(json.dumps({"credit": db.get("credit"), "items": out}, ensure_ascii=False, indent=1), encoding="utf-8")
    (VAM / "parts_library.json").write_text(json.dumps(library, ensure_ascii=False), encoding="utf-8")
    good = sum(1 for r in out if r["ok"])
    print(f"usable: {good} / {len(db['items'])}; parts: " + ", ".join(f"{k} {len(v)}" for k, v in library.items()))
    for rid, why in rejected: print("  skip", rid, "-", why)
    make_sheets(sheet_items, out)


COL = {"foot": (80, 160, 230), "belly": (90, 200, 120), "shoulder": (230, 200, 80), "neck": (220, 110, 200), "lip": (60, 80, 230)}


def make_sheets(items, recs, per=40, cell=200):
    byid = {r["id"]: r for r in recs}
    for s in range(0, len(items), per):
        chunk = items[s:s + per]
        cols = 8; rows = (len(chunk) + cols - 1) // cols
        sheet = np.full((rows * (cell + 26), cols * cell, 3), 245, np.uint8)
        for j, (it, img, mask, prof, handles, why) in enumerate(chunk):
            r, c = divmod(j, cols)
            x, y, w, h = cv2.boundingRect(mask)
            crop = img[y:y + h, x:x + w].copy(); mcrop = mask[y:y + h, x:x + w]
            crop[mcrop == 0] = (crop[mcrop == 0] * 0.25 + 190).astype(np.uint8)
            rec = byid.get(it["id"])
            if rec and rec.get("parts"):
                for k, (a, b) in rec["parts"].items():           # coloured bands on the left = parts
                    ya, yb = int((1 - b) * (h - 1)), int((1 - a) * (h - 1))
                    cv2.rectangle(crop, (0, ya), (max(3, w // 40), yb), COL[k], -1)
            cnts, _ = cv2.findContours(mcrop, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            cv2.drawContours(crop, cnts, -1, (40, 40, 220) if why else (30, 140, 30), max(2, w // 120))
            sc = min((cell - 10) / w, (cell - 10) / h)
            crop = cv2.resize(crop, (max(1, int(w * sc)), max(1, int(h * sc))))
            ox, oy = c * cell + (cell - crop.shape[1]) // 2, r * (cell + 26) + (cell - crop.shape[0]) // 2
            sheet[oy:oy + crop.shape[0], ox:ox + crop.shape[1]] = crop
            label = it["id"] + ("  x " + why[:18] if why else "  " + (rec.get("shape", "") if rec else ""))
            cv2.putText(sheet, label, (c * cell + 4, r * (cell + 26) + cell + 16), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (40, 40, 220) if why else (40, 40, 40), 1, cv2.LINE_AA)
        cv2.imwrite(str(VAM / f"sheet_{s // per + 1}.png"), sheet)


if __name__ == "__main__":
    main()
