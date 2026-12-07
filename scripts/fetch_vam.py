"""Fetch vases from the V&A collections (api.vam.ac.uk, v2) — a new dataset for the vase builder.

For each vase: the photograph (800 px), and the catalogue record (physical description, materials,
techniques, place, date, maker, dimensions). Results:
    data/vam/vam_vases.json        one record per vase
    data/vam/images/<id>.jpg       photographs
Images and data: © Victoria and Albert Museum, London — used here for non-commercial study.

Run:  python scripts/fetch_vam.py            (default 200 vases)
      python scripts/fetch_vam.py 300        (or any number)
Safe to run again: anything already downloaded is skipped.
"""
import json, sys, time, random, urllib.request, urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "vam"
IMG = OUT / "images"
API = "https://api.vam.ac.uk/v2"
HEADERS = {"User-Agent": "ArrangingMachine/1.0 (UCL Bartlett student project; non-commercial)"}
WANT = int(sys.argv[1]) if len(sys.argv) > 1 else 200
PER_MAKER = 3            # keep the set varied: at most this many vases from one maker / factory


def get(url, binary=False, tries=3):
    for k in range(tries):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            return data if binary else json.loads(data.decode("utf-8"))
        except Exception as e:
            if k == tries - 1:
                print("   ! failed:", url, "-", e)
                return None
            time.sleep(2 * (k + 1))


def search_page(page, size=100):
    q = urllib.parse.urlencode({"q_object_type": "vase", "images_exist": 1, "page_size": size, "page": page})
    return get(f"{API}/objects/search?{q}")


def text_of(x):
    if isinstance(x, dict):
        return x.get("text") or (x.get("name") or {}).get("text", "") if isinstance(x.get("name"), dict) else (x.get("text") or "")
    return str(x or "")


def detail(system_number):
    d = get(f"{API}/object/{system_number}")
    if not d or "record" not in d:
        return None
    r = d["record"]
    dims = {}
    for m in r.get("dimensions", []) or []:
        try:
            dims[m.get("dimension", "").lower()] = {"value": float(m.get("value")), "unit": m.get("unit", "")}
        except (TypeError, ValueError):
            pass
    return {
        "physical": r.get("physicalDescription", ""),
        "brief": r.get("briefDescription", ""),
        "summary": r.get("summaryDescription", ""),
        "materials": [text_of(m) for m in r.get("materials", []) or []],
        "techniques": [text_of(t) for t in r.get("techniques", []) or []],
        "styles": [text_of(s) for s in r.get("styles", []) or []],
        "place": ", ".join(text_of(p.get("place")) for p in r.get("placesOfOrigin", []) or [] if p.get("place")),
        "date": ", ".join(text_of(p.get("date")) for p in r.get("productionDates", []) or [] if p.get("date")),
        "dimensions": dims,
        "accession": r.get("accessionNumber", ""),
    }


def main():
    IMG.mkdir(parents=True, exist_ok=True)
    db_path = OUT / "vam_vases.json"
    db = json.loads(db_path.read_text(encoding="utf-8")) if db_path.exists() else {"source": "V&A Collections API v2", "credit": "© Victoria and Albert Museum, London", "items": []}
    have = {it["id"] for it in db["items"]}
    makers = {}
    for it in db["items"]:
        makers[it.get("maker", "")] = makers.get(it.get("maker", ""), 0) + 1

    first = search_page(1, 1)
    if not first:
        print("Could not reach the V&A API. Check the internet connection and try again.")
        return
    total = first["info"]["record_count"]
    pages = max(1, total // 100)
    print(f"V&A has {total} vases with photographs. Collecting {WANT} varied ones...")

    random.seed(7)
    order = random.sample(range(1, pages + 1), pages)        # spread across the whole collection
    for page in order:
        if len(db["items"]) >= WANT:
            break
        res = search_page(page)
        if not res:
            continue
        for rec in res.get("records", []):
            if len(db["items"]) >= WANT:
                break
            sid = rec["systemNumber"]
            maker = (rec.get("_primaryMaker") or {}).get("name", "") or "unknown"
            if sid in have or makers.get(maker, 0) >= PER_MAKER or not rec.get("_primaryImageId"):
                continue
            img_path = IMG / f"{sid}.jpg"
            if not img_path.exists():
                base = rec["_images"]["_iiif_image_base_url"]
                data = get(base + "full/!800,800/0/default.jpg", binary=True)
                if not data:
                    continue
                img_path.write_bytes(data)
            info = detail(sid) or {}
            item = {
                "id": sid, "type": "vam_vase",
                "title": rec.get("_primaryTitle", "") or info.get("brief", "")[:80],
                "maker": maker, "date": rec.get("_primaryDate", "") or info.get("date", ""),
                "place": rec.get("_primaryPlace", "") or info.get("place", ""),
                "image": f"vam/images/{sid}.jpg",
                "url": f"https://collections.vam.ac.uk/item/{sid}/",
                **info,
            }
            db["items"].append(item); have.add(sid); makers[maker] = makers.get(maker, 0) + 1
            print(f"  [{len(db['items']):3d}/{WANT}] {sid}  {maker[:30]:30s}  {item['date'][:20]}")
            if len(db["items"]) % 10 == 0:
                db_path.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
            time.sleep(0.25)                                   # be gentle with the museum's server
    db_path.write_text(json.dumps(db, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\nDone: {len(db['items'])} vases in {db_path}")


if __name__ == "__main__":
    main()
