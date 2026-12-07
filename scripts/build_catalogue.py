"""Merge analysis + flower meanings into data/catalogue.json (the website's dataset).

    python scripts/build_catalogue.py

Item types:
  flower  - one per species, with 3D parameters derived from its photos
  photo   - one per analysed photograph
  text    - one per 'language of flowers' entry
"""
from collections import Counter

import numpy as np

from common import ANALYSIS, CATALOGUE, load_json, save_json, read_meanings, slug


def hex_to_rgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) for i in (0, 2, 4)]


def rgb_to_hex(rgb):
    return "#" + "".join(f"{int(round(v)):02x}" for v in rgb)


def median_colour(hexes):
    return rgb_to_hex(np.median([hex_to_rgb(h) for h in hexes], axis=0))


def flower_params(photos):
    """The translation photo -> 3D parameters used by the web preview and Blender."""
    petals = int(np.median([p["petals"] for p in photos]))
    pointiness = float(np.median([p["pointiness"] for p in photos]))
    roundness = float(np.median([p["roundness"] for p in photos]))
    layers = 1 if petals <= 10 else 2
    return {
        "petals": petals,
        "layers": layers,
        "petal_length": round(0.035 + 0.02 * pointiness, 4),       # metres
        "petal_width": round(max(0.25, 1.3 - pointiness) / max(petals, 3) * 2.4, 3),  # relative
        "pointiness": round(pointiness, 3),
        "cup": round(float(np.clip(roundness - 0.55, 0, 0.45)), 3),  # rounder outline -> more cupped
        "colour": median_colour([p["colour"] for p in photos]),
        "colour_2": median_colour([p["colour_2"] for p in photos]),
        "centre_colour": median_colour([p["centre_colour"] for p in photos]),
    }


def main():
    analysis = load_json(ANALYSIS, [])
    if not analysis:
        raise SystemExit("No analysis found. Run scripts/analyse_flowers.py first.")
    meanings = {int(r["class_id"]): r for r in read_meanings()}

    by_class = {}
    for p in analysis:
        by_class.setdefault(p["class_id"], []).append(p)

    items = []
    for cls, photos in sorted(by_class.items()):
        m = meanings.get(cls)
        if not m:
            continue
        fid = "flower-" + slug(m["name"])
        colour_names = [c for c, _ in Counter(p["colour_name"] for p in photos).most_common(2)]
        keywords = [k.strip() for k in m["keywords"].split(",") if k.strip()]
        items.append({
            "id": fid,
            "type": "flower",
            "name": m["name"],
            "meaning": m["meaning"],
            "keywords": keywords,
            "colours": colour_names,
            "params": flower_params(photos),
            "image": photos[0]["cutout"],
            "photos": ["photo-" + p["image_id"] for p in photos],
            "text": "text-" + slug(m["name"]),
        })
        items.append({
            "id": "text-" + slug(m["name"]),
            "type": "text",
            "name": m["name"],
            "meaning": m["meaning"],
            "keywords": keywords,
            "source": m["source"],
            "flower": fid,
        })
        for p in photos:
            items.append({
                "id": "photo-" + p["image_id"],
                "type": "photo",
                "name": m["name"],
                "flower": fid,
                "image": "raw/" + p["photo"],
                "cutout": p["cutout"],
                "colours": [p["colour_name"]],
                "analysis": {k: p[k] for k in
                             ("petals", "pointiness", "roundness", "colour", "colour_2",
                              "centre_colour", "coverage")},
            })

    save_json(CATALOGUE, {"items": items})
    n = Counter(i["type"] for i in items)
    print(f"Wrote {CATALOGUE}: {n['flower']} flowers, {n['photo']} photos, {n['text']} texts")


if __name__ == "__main__":
    main()
