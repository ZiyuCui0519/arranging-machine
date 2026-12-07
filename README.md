# The Arranging Machine

A sentence becomes a flower arrangement. The website reads who the arrangement is for, picks flowers through the Victorian language of flowers, grows them as 3D plants built from photographs, arranges them as a Western bouquet or an Ikebana, and fits a vase made from parts of V&A museum vases. Every finished arrangement is sent live into a Blender flower shop.

UCL Bartlett · MArch Design for Performance and Interaction · Digital Skills (Coding) · Ziyu Cui · 2026

**Datasets (OneDrive):** [arranging-machine_datasets](https://liveuclac-my.sharepoint.com/:f:/g/personal/ucbvzcu_ucl_ac_uk/IgC70ZvwZ0sLTZ_mWmIjlT72AQGsLdaxwLNLZflQigDm57U?e=lRqAtA)

## How it works

```
text ──► meanings.csv (language of flowers) ──► arrange.py ──► arrangement JSON
                                                                    │
Oxford 102 Flowers photos ──► analyse_flowers.py ──► catalogue.json ┤
Wikimedia greenery / leaf scans ──► cut-outs (OpenCV) ──────────────┤
V&A vases (API) ──► fetch_vam.py ──► analyse_vases.py ──► parts ────┤
                                                                    ▼
                                    web (three.js): Arrange ─► Vase ─► Finish
                                                                    │  .glb
                                                                    ▼
                                    Blender: shop_live_v2.py puts it on the shop table
```

## Repository layout

| Folder | What is in it |
|---|---|
| `server.py`, `start.bat` | Local web server (Python standard library) and a double-click launcher |
| `scripts/` | Data pipeline: download and analyse the Oxford 102 photos, fetch and analyse V&A vases, build the catalogue, make the flower cards, arrange from text |
| `web/` | The website: `index.html` / `app.js` (Arrange, Datasets, Archive), `flower3d.js` + `stems.js` (3D flowers, stems and leaves), `vasegeo.js` + `vases.html` (Vase Lab), `web/_mock/` (test pages used while designing, incl. the flower-shop studies) |
| `blender/` | Blender 5.1 scripts: `build_shop_v2.py` builds the flower shop, `shop_live_v2.py` is the live link that places each finished arrangement, older `flower_machine.py` / `shop_live.py` |
| `data/` | Only the small structured files (catalogue, meanings, vase and plinth settings). Photos, cut-outs, V&A images, textures, models and arrangements are in the OneDrive folder |

## Run it

1. Python 3.10+. `pip install -r requirements.txt`
2. Download the dataset folder from OneDrive and put its `data/` contents into this repository's `data/` folder.
3. Double-click `start.bat` (or run `python server.py`) and open http://localhost:8000
4. Blender (optional): open `arranging-machine_flower_shop_v2.blend` from the OneDrive folder and allow scripts. Every time you press **Finish** on the website, the new arrangement appears on the round table.

To rebuild the data from scratch:

```bash
python scripts/download_flowers.py --per-class 12
python scripts/analyse_flowers.py
python scripts/build_catalogue.py
python scripts/fetch_vam.py
python scripts/analyse_vases.py
python scripts/make_cards.py
```

## Sources and credits

- Flower photographs: Oxford 102 Category Flower Dataset, M.-E. Nilsback and A. Zisserman, Visual Geometry Group, University of Oxford.
- Flower meanings: paraphrased from Victorian language-of-flowers dictionaries (e.g. Kate Greenaway, *Language of Flowers*, 1884).
- Greenery photographs: Wikimedia Commons; the author and licence of every photo are stored in `data/catalogue.json` and shown on the website.
- Leaf scans: Dmitry Makeev, herbarium scans, Wikimedia Commons, CC BY-SA 4.0.
- Vases: Victoria and Albert Museum Collections API (object records and images).
- Plaster textures: ambientCG.
- 3D: three.js (MIT) on the web, Blender 5.1 for the shop.
