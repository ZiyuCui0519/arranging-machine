"""Make the flower card images (style A1-b): one real photo per species, cut out,
cleaned, slightly desaturated (80%) and warmed. The card frame itself is drawn by the website.

    python scripts/make_cards.py

Output in data/cards/:
  <flower-id>.png      the graded flower on a transparent background
  cards.json           which photo each card uses (+ its score)
  contact_sheet.png    the chosen photo (gold) next to the runners-up, to check the picks

To use a different photo for a flower, add it to data/cards/choices.json, e.g.
  {"flower-rose": "01149"}
and run the script again.
"""
import json
import math

import cv2
import numpy as np
from PIL import Image, ImageDraw

from common import DATA, ANALYSIS, CATALOGUE, load_json, save_json, slug

CARDS = DATA / "cards"
SATURATION = 0.80                 # A1-b
WARM = np.array([1.02, 1.0, 0.95])
MAX_SIDE = 600
TARGET_WHITE = 0.93               # brightest 2% of the flower should reach this


def load_cutout(path):
    im = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if im is None or im.shape[2] < 4:
        return None
    return im


def score(im, coverage):
    """Higher is better: one whole flower, compact shape, roughly square, big enough."""
    a = (im[..., 3] > 20).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(a)
    if n <= 1:
        return -9, {}
    areas = stats[1:, cv2.CC_STAT_AREA]
    biggest = areas.max()
    single = biggest / areas.sum()                                  # 1.0 = no extra flowers / fragments
    main = (lab == 1 + int(np.argmax(areas))).astype(np.uint8)
    cnts, _ = cv2.findContours(main, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    hull = cv2.convexHull(max(cnts, key=cv2.contourArea))
    solidity = biggest / max(cv2.contourArea(hull), 1)              # ragged / leaky masks score low
    filled = main.copy()                                            # fill the outline: what's missing inside is a hole
    cv2.drawContours(filled, cnts, -1, 1, thickness=-1)
    holes = 1 - biggest / max(int(filled.sum()), 1)                 # e.g. a dark poppy centre lost to the mask
    h, w = a.shape
    squareness = 1 - min(abs(math.log(w / h)), 1)
    size = min(1, min(w, h) / 220)
    framing = 1 - min(abs(coverage - 0.45) / 0.45, 1)              # not too tight, not too small
    parts = dict(single=single, solidity=solidity, holes=holes, squareness=squareness, size=size, framing=framing)
    total = 2.2 * single + 1.6 * solidity - 6 * holes + 0.6 * squareness + 0.8 * size + 0.6 * framing
    return total, parts


def clean_and_grade(im):
    a = im[..., 3].copy()
    n, lab, stats, _ = cv2.connectedComponentsWithStats((a > 0).astype(np.uint8))
    if n > 1:                                                       # keep the main flower only
        a = np.where(lab == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]), a, 0).astype(np.uint8)
    a = cv2.erode(a, np.ones((3, 3), np.uint8))
    a = cv2.GaussianBlur(a, (5, 5), 1.4)                            # soft, clean edge
    x, y, w, h = cv2.boundingRect((a > 8).astype(np.uint8))
    rgb = cv2.cvtColor(im[..., :3], cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    # exposure: lift under-exposed photos so the brightest part of the flower reaches the same
    # level as the other cards (never darkens, at most x1.6)
    value = rgb.max(axis=2)                                         # brightness as seen (red/purple aren't "dark")
    top = np.percentile(value[a > 128], 98) if (a > 128).sum() > 50 else 1
    gain = float(np.clip(TARGET_WHITE / max(top, 1e-3), 1.0, 1.6))
    rgb = np.clip(rgb * gain, 0, 1)
    grey = (rgb @ np.array([0.299, 0.587, 0.114]))[..., None]
    rgb = np.clip((grey + (rgb - grey) * SATURATION) * WARM, 0, 1)
    out = np.dstack([(rgb * 255).astype(np.uint8), a])[y:y + h, x:x + w]
    img = Image.fromarray(out)
    img.thumbnail((MAX_SIDE, MAX_SIDE), Image.LANCZOS)
    return img


def main():
    analysis = load_json(ANALYSIS, [])
    catalogue = load_json(CATALOGUE, {"items": []})["items"]
    flowers = {i["id"]: i for i in catalogue if i["type"] == "flower"}
    choices = load_json(CARDS / "choices.json", {})
    CARDS.mkdir(parents=True, exist_ok=True)

    from common import read_meanings
    by_class = {int(r["class_id"]): "flower-" + slug(r["name"]) for r in read_meanings()}   # names may differ from Oxford's
    by_flower = {}
    for a in analysis:
        fid = by_class.get(int(a["class_id"]))
        if fid not in flowers:
            fid = next((f for f, item in flowers.items() if item["name"].lower() == a["class_name"]), None)
        if fid:
            by_flower.setdefault(fid, []).append(a)

    index, sheet_rows = {}, []
    for fid, photos in sorted(by_flower.items()):
        ranked = []
        for p in photos:
            im = load_cutout(DATA / p["cutout"])
            if im is None:
                continue
            s, parts = score(im, p["coverage"])
            ranked.append((s, p["image_id"], im, parts))
        ranked.sort(key=lambda r: -r[0])
        if not ranked:
            continue
        pick = next((r for r in ranked if r[1] == choices.get(fid)), ranked[0])
        card = clean_and_grade(pick[2])
        card.save(CARDS / f"{fid}.png")
        index[fid] = {"file": f"cards/{fid}.png", "photo": pick[1], "score": round(pick[0], 3),
                      "chosen_by": "you" if choices.get(fid) == pick[1] else "script"}
        sheet_rows.append((flowers[fid]["name"], pick, [r for r in ranked if r is not pick][:4]))
        print(f"{flowers[fid]['name']:<20} photo {pick[1]}  score {pick[0]:.2f}  ({index[fid]['chosen_by']})")

    save_json(CARDS / "cards.json", index)

    # contact sheet: chosen card + runners-up, so the picks can be checked by eye
    T = 150
    sheet = Image.new("RGB", (T * 5 + 180, len(sheet_rows) * (T + 10) + 10), (14, 12, 10))
    d = ImageDraw.Draw(sheet)
    for r, (name, pick, others) in enumerate(sheet_rows):
        y = 10 + r * (T + 10)
        d.text((10, y + T // 2 - 6), name, fill=(233, 211, 168))
        for c, item in enumerate([pick] + others):
            img = clean_and_grade(item[2])
            img.thumbnail((T - 10, T - 24))
            x = 180 + c * T
            d.rectangle((x, y, x + T - 6, y + T - 1), fill=(24, 21, 16),
                        outline=(233, 211, 168) if c == 0 else (60, 52, 40), width=2 if c == 0 else 1)
            sheet.paste(img, (x + (T - 6 - img.width) // 2, y + 4 + (T - 24 - img.height) // 2), img)
            d.text((x + 6, y + T - 16), f"{item[1]}  {item[0]:.1f}", fill=(170, 160, 140))
    sheet.save(CARDS / "contact_sheet.png")
    print(f"Wrote {len(index)} cards to {CARDS}")


if __name__ == "__main__":
    main()
