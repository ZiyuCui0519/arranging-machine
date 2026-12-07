"""Text -> flowers -> arrangement layout. The 'translation' from words to a 3D composition.

Used by server.py. Can also be run directly:
    python scripts/arrange.py "a farewell to a friend" --style ikebana
"""
import hashlib
import math
import random
import re
import time

from common import ARRANGEMENTS, CATALOGUE, DATA, load_json, save_json

STOP = {"a", "an", "the", "to", "for", "of", "my", "and", "with", "is", "in", "on", "i", "me", "you"}


def load_plinths():
    return {p["id"]: p for p in load_json(DATA / "plinths.json", {"plinths": []})["plinths"]}


def load_vases():
    vases = {v["id"]: v for v in load_json(DATA / "vases.json", {"vases": []})["vases"]}
    for f in sorted((DATA / "lab_vases").glob("lab-*.json")):      # vases designed in the Vase Lab
        rec = load_json(f)
        if rec and rec.get("vase"):
            vases[rec["vase"]["id"]] = rec["vase"]
    return vases


def vase_height(vase):
    return vase["profile"][-1][1]


def tokens(text):
    return [w for w in re.findall(r"[a-z]+", text.lower()) if w not in STOP]


def score(flower, words):
    s = 0.0
    kw = set(flower["keywords"])
    meaning = set(tokens(flower["meaning"]))
    for w in words:
        if w in kw:
            s += 2
        elif any(k.startswith(w[:5]) for k in kw if len(w) >= 5):
            s += 1          # loose match: 'leave' ~ 'leaving'
        if w in meaning:
            s += 1.5
        if w in flower["colours"]:
            s += 1
        if w in flower["name"].lower():
            s += 3
    return s


def pick_flowers(text, flowers, k=3):
    words = tokens(text)
    ranked = sorted(flowers, key=lambda f: -score(f, words))
    picks = [f for f in ranked if score(f, words) > 0][:k]
    rng = random.Random(int(hashlib.md5(text.encode()).hexdigest(), 16))
    pool = [f for f in flowers if f not in picks]
    while len(picks) < k and pool:          # fill up with seeded random companions
        picks.append(pool.pop(rng.randrange(len(pool))))
    return picks


def direction(tilt_deg, azimuth_deg):
    t, a = math.radians(tilt_deg), math.radians(azimuth_deg)
    return [math.sin(t) * math.cos(a), math.sin(t) * math.sin(a), math.cos(t)]


def stem(flower, base, tilt, azimuth, length, role, scale=1.0):
    d = direction(tilt, azimuth)
    tip = [base[i] + d[i] * length for i in range(3)]
    return {
        "flower": flower["id"], "name": flower["name"], "role": role,
        "params": flower["params"], "scale": scale,
        "base": [round(v, 4) for v in base], "tip": [round(v, 4) for v in tip],
        "bend": round(0.15 * math.sin(math.radians(tilt)), 4),
    }


def layout_western(picks, rng, vase):
    h = vase_height(vase)
    base = [0, 0, h - (0.02 if vase.get("shallow") or vase.get("low") else 0.06)]
    reach = 0.36                      # how far the dome rises above the stem base
    # 6 Dec: stems stand straight in the vase (they really reach the floor), so the leans are gentler,
    # the lengths vary more and the heads sit closer together
    stems = [stem(picks[0], base, 3, 0, reach, "centre", 1.15)]
    rings = [(20, 6, reach * 0.88), (36, 8, reach * 0.74)]          # tilt, count, length
    i = 0
    for tilt, count, length in rings:
        offset = rng.uniform(0, 360)
        for j in range(count):
            f = picks[(i % (len(picks) - 1)) + 1] if len(picks) > 1 else picks[0]
            az = offset + j * 360 / count + rng.uniform(-8, 8)
            stems.append(stem(f, base, tilt + rng.uniform(-5, 5), az,
                              length * rng.uniform(0.82, 1.1), "ring", rng.uniform(0.85, 1.05)))
            i += 1
    return stems


def layout_ikebana(picks, rng, vase):
    """Shin (heaven), soe (human), hikae (earth). On a kenzan in a shallow basin (moribana),
    or leaning in a tall vase (nageire)."""
    h = vase_height(vase)
    if vase.get("shallow"):
        base = [0.05, 0.03, h]
        shin = 0.62
    else:
        base = [0, 0, h - 0.05]
        shin = 0.5
    soe, hikae = shin * 0.75, shin * 0.75 * 0.75
    az = rng.uniform(0, 360)
    stems = [
        stem(picks[0], base, 15, az, shin, "shin", 1.2),
        stem(picks[1 % len(picks)], base, 45, az + 120, soe, "soe", 1.0),
        stem(picks[2 % len(picks)], base, 75, az + 230, hikae, "hikae", 0.9),
    ]
    for j in range(2):                                   # short fillers (jushi)
        stems.append(stem(picks[(j + 1) % len(picks)], base, 50 + 15 * j,
                          az + 180 + 50 * j, hikae * 0.55, "filler", 0.75))
    return stems


def green_stem(g, base, tilt, azimuth, length, role, scale=1.0, spin=0.0):
    st = stem(g, base, tilt, azimuth, length, role, scale)
    st["kind"] = "greenery"
    st["spin"] = round(spin, 3)
    return st


def layout_greenery(greens, rng, vase, style, stems):
    """Greenery goes in after the flowers: a low collar round a bouquet, one or two lines in ikebana."""
    if not greens or not stems:
        return []
    base = list(stems[0]["base"])
    out = []
    if style == "ikebana":
        az = rng.uniform(0, 360)
        out.append(green_stem(greens[0], base, 35, az + 200, 0.18, "green", 1.0, rng.uniform(0, 6.28)))
        if len(greens) > 1:
            out.append(green_stem(greens[1], base, 62, az + 300, 0.1, "green", 0.8, rng.uniform(0, 6.28)))
        return out
    count = 5                                              # a light collar (6 Dec: fewer, so leaves and greenery don't crowd)
    offset = rng.uniform(0, 360)
    for j in range(count):                                 # collar round the dome
        g = greens[j % len(greens)]
        az = offset + j * 360 / count + rng.uniform(-10, 10)
        out.append(green_stem(g, base, 62 + rng.uniform(-8, 8), az, 0.1 * rng.uniform(0.9, 1.1), "green",
                              rng.uniform(0.85, 1.05), az * 0.0174533 + 1.5708))
    return out


def build(text, style="western", vase_id=None, plinth_id=None, surface=None, save=True):
    catalogue = load_json(CATALOGUE, {"items": []})
    flowers = [i for i in catalogue["items"] if i["type"] == "flower"]
    if not flowers:
        raise ValueError("Catalogue has no flowers yet")
    picks = pick_flowers(text, flowers, k=3)
    greenery = [i for i in catalogue["items"] if i["type"] == "greenery"]
    greens = pick_flowers(text + " greenery", greenery, k=2) if greenery else []
    rng = random.Random(text + style)
    vases = load_vases()
    if vase_id not in vases:
        vase_id = "suiban" if style == "ikebana" else "glass-jar"
    vase = vases[vase_id]
    plinths = load_plinths()
    plinth = plinths.get(plinth_id) or plinths.get("gallery")
    stems = (layout_ikebana if style == "ikebana" else layout_western)(picks, rng, vase)
    stems += layout_greenery(greens, rng, vase, style, stems)

    stamp = time.strftime("%Y%m%d-%H%M%S") + f"-{int(time.time() * 1000) % 1000:03d}"
    arrangement = {
        "id": f"arrangement-{stamp}",
        "type": "arrangement",
        "name": text,
        "style": style,
        "created": stamp,
        "flowers": [{"id": f["id"], "name": f["name"], "meaning": f["meaning"],
                     "colour": f["params"]["colour"]} for f in picks],
        "greenery": [{"id": g["id"], "name": g["name"], "meaning": g["meaning"]} for g in greens],
        "vase": vase,
        "plinth": plinth,
        "surface": surface,          # ambientCG material id on the plinth, or None for the generated one
        "stems": stems,
    }
    if save:
        save_json(ARRANGEMENTS / f"{arrangement['id']}.json", arrangement)
        save_json(ARRANGEMENTS / "latest.json", arrangement)
    return arrangement


if __name__ == "__main__":
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("text")
    ap.add_argument("--style", choices=["western", "ikebana"], default="western")
    ap.add_argument("--vase", default=None)
    ap.add_argument("--plinth", default=None)
    a = ap.parse_args()
    arr = build(a.text, a.style, a.vase, a.plinth)
    print(f"{arr['id']}: {[f['name'] for f in arr['flowers']]} -> {len(arr['stems'])} stems")
