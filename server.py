"""The Arranging Machine - local web server (Python standard library only).

    python server.py            then open http://localhost:8000

API
  GET  /api/catalogue            all items (flowers, photos, texts, arrangements)
  GET  /api/search?q=white       items matching a word, across all modalities
  POST /api/arrange              {"text": "...", "style": "western" | "ikebana", "vase": "celadon", "plinth": "marble"}
  GET  /api/texture/Marble012    downloads the material on first use, returns its map URLs
  POST /api/save                 {"arrangement": {...}}  arrangement edited by hand -> saved + latest.json
  POST /api/finish               {"id": "arrangement-..."}  -> becomes latest.json for Blender
  GET  /api/vases                vases saved in the Vase Lab (vases.html), newest first
  POST /api/vases                {"record": {...}, "vase": {...}, "thumb": "data:image/jpeg;base64,..."} -> saved
  POST /api/vases/delete         {"id": "lab-..."}
"""
import importlib
import io
import json
import mimetypes
import re
import threading
import urllib.request
import zipfile
import sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse, parse_qs

sys.path.insert(0, str(Path(__file__).parent / "scripts"))
from common import ROOT, DATA, ARRANGEMENTS, CATALOGUE, load_json, save_json  # noqa: E402
import arrange  # noqa: E402

WEB = ROOT / "web"
PORT = 8000
LAB_VASES = DATA / "lab_vases"          # vases designed in the Vase Lab


TEXTURES = DATA / "textures"
MAPS = {"Color": "color.jpg", "Roughness": "roughness.jpg", "NormalGL": "normal.jpg", "Metalness": "metalness.jpg"}
_texture_lock = threading.Lock()


def ensure_texture(tex_id):
    """Download an ambientCG material (1K JPG) on first use and keep its maps in data/textures/<id>/."""
    folder = TEXTURES / tex_id
    if not (folder / "color.jpg").exists():
        with _texture_lock:
            if not (folder / "color.jpg").exists():
                url = f"https://ambientcg.com/get?file={tex_id}_1K-JPG.zip"
                print(f"[texture] downloading {url}")
                req = urllib.request.Request(url, headers={
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                                  "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
                    "Accept": "application/zip,application/octet-stream,*/*",
                    "Referer": f"https://ambientcg.com/view?id={tex_id}",
                })
                data = urllib.request.urlopen(req, timeout=90).read()
                if not data.startswith(b"PK"):                  # not a zip: probably an HTML block page
                    raise RuntimeError(f"ambientCG sent a web page instead of a zip ({len(data)} bytes): "
                                       + data[:120].decode("utf-8", "replace").replace("\n", " "))
                folder.mkdir(parents=True, exist_ok=True)
                with zipfile.ZipFile(io.BytesIO(data)) as z:
                    for name in z.namelist():
                        for key, out in MAPS.items():
                            if name.endswith(f"_{key}.jpg"):
                                (folder / out).write_bytes(z.read(name))
                if not (folder / "color.jpg").exists():
                    raise RuntimeError(f"{tex_id}: no colour map in the download")
    return {k.lower(): f"/data/textures/{tex_id}/{v}" for k, v in MAPS.items() if (folder / v).exists()}


def all_items():
    items = list(load_json(CATALOGUE, {"items": []})["items"])
    for f in sorted(ARRANGEMENTS.glob("arrangement-*.json"), reverse=True):
        a = load_json(f)
        items.append({k: a[k] for k in ("id", "type", "name", "style", "created", "flowers")})
    return items


def matches(item, q):
    hay = " ".join([
        item.get("name", ""), item.get("meaning", ""), item.get("type", ""),
        " ".join(item.get("keywords", [])), " ".join(item.get("colours", [])),
        " ".join(f["name"] + " " + f["meaning"] for f in item.get("flowers", [])),
    ]).lower()
    return all(word in hay for word in q.lower().split())


class Handler(SimpleHTTPRequestHandler):
    def send_json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, path: Path):
        if not path.is_file():
            self.send_error(404)
            return
        data = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", mimetypes.guess_type(path.name)[0] or "application/octet-stream")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        url = urlparse(self.path)
        if url.path == "/api/catalogue":
            return self.send_json({"items": all_items()})
        if url.path == "/api/search":
            q = parse_qs(url.query).get("q", [""])[0].strip()
            items = all_items()
            return self.send_json({"q": q, "items": [i for i in items if not q or matches(i, q)]})
        if url.path.startswith("/api/texture/"):
            tex_id = url.path.rsplit("/", 1)[1]
            if not re.fullmatch(r"[A-Za-z0-9]+", tex_id):
                return self.send_json({"error": "Bad texture id"}, 400)
            try:
                return self.send_json({"id": tex_id, "maps": ensure_texture(tex_id)})
            except Exception as e:
                import traceback
                traceback.print_exc()
                print(f"[texture] FAILED {tex_id}: {type(e).__name__}: {e}")
                return self.send_json({"error": f"{type(e).__name__}: {e}"}, 502)
        if url.path == "/api/archive":
            # every arrangement finished on the website, newest first, for the Archive page
            out = []
            for f in sorted(ARRANGEMENTS.glob("arrangement-*.json"), reverse=True):
                a = load_json(f)
                if not a or not a.get("finished"):
                    continue
                png = ARRANGEMENTS / (a["id"] + ".png")
                a["thumb"] = f"/data/arrangements/{a['id']}.png?v={int(png.stat().st_mtime)}" if png.exists() else None
                a["in_shop"] = (ARRANGEMENTS / (a["id"] + ".glb")).exists()
                out.append(a)
            return self.send_json({"items": out})
        if url.path == "/api/vases":
            out = []
            for f in sorted(LAB_VASES.glob("lab-*.json"), reverse=True):
                v = load_json(f)
                if v:
                    jpg = LAB_VASES / (v["id"] + ".jpg")
                    v["thumb"] = f"/data/lab_vases/{v['id']}.jpg?v={int(jpg.stat().st_mtime)}" if jpg.exists() else None
                    out.append(v)
            return self.send_json({"items": out})
        if url.path.startswith("/api/arrangement/"):
            a = load_json(ARRANGEMENTS / (url.path.rsplit("/", 1)[1] + ".json"))
            return self.send_json(a) if a else self.send_json({"error": "Not found"}, 404)
        if url.path.startswith("/data/"):
            target = (DATA / url.path[len("/data/"):]).resolve()
            if DATA.resolve() in target.parents:
                return self.send_file(target)
            return self.send_error(403)
        if url.path == "/favicon.ico":
            self.send_response(204)
            self.end_headers()
            return
        name = "index.html" if url.path in ("/", "") else url.path.lstrip("/")
        target = (WEB / name).resolve()
        if WEB.resolve() in target.parents or target == WEB.resolve():
            return self.send_file(target)
        self.send_error(403)

    def do_POST(self):
        path = urlparse(self.path).path
        if path == "/api/finish":
            # make the chosen arrangement the one Blender shows
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            a = load_json(ARRANGEMENTS / (str(body.get("id", "")).replace("/", "") + ".json"))
            if not a:
                return self.send_json({"error": "Not found"}, 404)
            a["finished"] = True
            if "surface" in body:
                a["surface"] = body["surface"]
            save_json(ARRANGEMENTS / (a["id"] + ".json"), a)
            save_json(ARRANGEMENTS / "latest.json", a)
            return self.send_json({"ok": True, "id": a["id"]})
        if path == "/api/thumb":
            # a picture of a finished arrangement (PNG), shown on the Archive page
            from urllib.parse import parse_qs
            aid = (parse_qs(urlparse(self.path).query).get("id") or [""])[0].replace("/", "").replace("\\", "")
            if not aid.startswith("arrangement-"):
                return self.send_json({"error": "Bad id"}, 400)
            length = int(self.headers.get("Content-Length", 0))
            (ARRANGEMENTS / f"{aid}.png").write_bytes(self.rfile.read(length))
            return self.send_json({"ok": True})
        if path == "/api/glb":
            # the finished arrangement as a 3D model, picked up by blender/shop_live.py
            from urllib.parse import parse_qs
            aid = (parse_qs(urlparse(self.path).query).get("id") or [""])[0].replace("/", "").replace("\\", "")
            if not aid.startswith("arrangement-"):
                return self.send_json({"error": "Bad id"}, 400)
            length = int(self.headers.get("Content-Length", 0))
            (ARRANGEMENTS / f"{aid}.glb").write_bytes(self.rfile.read(length))
            return self.send_json({"ok": True, "id": aid})
        if path == "/api/vases":
            # a vase saved in the Vase Lab: its record, the vase definition used by the Arrange page, a thumbnail
            import base64
            import time
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            rec, vase = body.get("record") or {}, body.get("vase") or {}
            if not isinstance(vase.get("profile"), list) or len(vase["profile"]) < 4:
                return self.send_json({"error": "No vase to save"}, 400)
            LAB_VASES.mkdir(parents=True, exist_ok=True)
            stamp = time.strftime("%Y%m%d-%H%M%S") + f"-{int(time.time() * 1000) % 1000:03d}"
            vid = f"lab-{stamp}"
            vase.update({"id": vid, "lab": True})
            rec.update({"id": vid, "created": stamp, "vase": vase})
            thumb = str(body.get("thumb") or "")
            if thumb.startswith("data:image/jpeg;base64,"):
                (LAB_VASES / f"{vid}.jpg").write_bytes(base64.b64decode(thumb.split(",", 1)[1]))
            save_json(LAB_VASES / f"{vid}.json", rec)
            return self.send_json({"ok": True, "id": vid})
        if path == "/api/vases/delete":
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            vid = str(body.get("id", "")).replace("/", "").replace("\\", "")
            if not vid.startswith("lab-"):
                return self.send_json({"error": "Bad id"}, 400)
            for ext in (".json", ".jpg"):
                f = LAB_VASES / (vid + ext)
                if f.exists():
                    f.unlink()
            return self.send_json({"ok": True})
        if path == "/api/save":
            # an arrangement edited or made by hand in the browser
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            a = body.get("arrangement") or {}
            if not isinstance(a.get("stems"), list) or not a["stems"]:
                return self.send_json({"error": "Nothing to save"}, 400)
            import time
            stamp = time.strftime("%Y%m%d-%H%M%S") + f"-{int(time.time() * 1000) % 1000:03d}"
            a.update({"id": f"arrangement-{stamp}", "type": "arrangement", "created": stamp, "finished": True})
            save_json(ARRANGEMENTS / f"{a['id']}.json", a)
            save_json(ARRANGEMENTS / "latest.json", a)
            return self.send_json({"ok": True, "id": a["id"]})
        if path != "/api/arrange":
            return self.send_error(404)
        try:
            length = int(self.headers.get("Content-Length", 0))
            body = json.loads(self.rfile.read(length) or b"{}")
            text = (body.get("text") or "").strip()
            if not text:
                return self.send_json({"error": "Write a few words first"}, 400)
            style = "ikebana" if body.get("style") == "ikebana" else "western"
            importlib.reload(arrange)          # pick up edits to scripts/arrange.py without restarting
            return self.send_json(arrange.build(text, style, body.get("vase"), body.get("plinth"),
                                                surface=body.get("surface")))
        except Exception as e:  # keep the server alive while developing
            return self.send_json({"error": str(e)}, 500)

    def log_message(self, fmt, *args):
        if args and "/api/" in str(args[0]):          # only log API calls (args[0] can be a status code)
            super().log_message(fmt, *args)


if __name__ == "__main__":
    print(f"The Arranging Machine -> http://localhost:{PORT}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
