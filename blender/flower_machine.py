"""The Arranging Machine - Blender side.

Builds 3D flowers and the arrangement from data/arrangements/latest.json
(written by the website every time you press Arrange).

How to run (Blender 4.x):
  1. Scripting workspace -> Open -> blender/flower_machine.py
  2. If Blender can't find the project folder, set PROJECT_ROOT below.
  3. Run Script. It builds the latest arrangement and keeps WATCHING the file:
     press Arrange on the website and Blender rebuilds by itself.

Or from a terminal:
  blender --python blender/flower_machine.py
  blender --python blender/flower_machine.py -- path/to/arrangement.json
"""
import json
import math
import os
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

PROJECT_ROOT = ""          # e.g. r"C:\Users\you\arranging-machine" if auto-detect fails
WATCH = True               # rebuild automatically when latest.json changes
COLLECTION = "Arrangement"


# ---------- locating files ----------
def project_root():
    if PROJECT_ROOT:
        return Path(PROJECT_ROOT)
    candidates = []
    try:
        candidates.append(Path(__file__).resolve().parents[1])
    except (NameError, IndexError):
        pass
    for text in bpy.data.texts:                     # script opened in the Text Editor
        if text.filepath:
            candidates.append(Path(bpy.path.abspath(text.filepath)).resolve().parents[1])
    if bpy.data.filepath:
        candidates.append(Path(bpy.data.filepath).resolve().parent)
    for c in candidates:
        if (c / "data" / "arrangements").exists():
            return c
    raise FileNotFoundError("Project folder not found - set PROJECT_ROOT at the top of the script")


def arrangement_path():
    if "--" in sys.argv:
        extra = sys.argv[sys.argv.index("--") + 1:]
        if extra:
            return Path(extra[0])
    return project_root() / "data" / "arrangements" / "latest.json"


# ---------- helpers ----------
def hex_rgba(h):
    h = h.lstrip("#")
    srgb = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb]
    return (*lin, 1.0)


_materials = {}


def material(name, colour, roughness=0.6, sss=0.0):
    key = (name, colour)
    if key in _materials:
        return _materials[key]
    m = bpy.data.materials.new(f"{name}_{colour}")
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    rgba = hex_rgba(colour)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    if sss and "Subsurface Weight" in bsdf.inputs:          # Blender 4.x name
        bsdf.inputs["Subsurface Weight"].default_value = sss
    m.diffuse_color = rgba                                    # colour in Solid view
    _materials[key] = m
    return m


def clear_collection():
    coll = bpy.data.collections.get(COLLECTION)
    if coll is None:
        coll = bpy.data.collections.new(COLLECTION)
        bpy.context.scene.collection.children.link(coll)
    for obj in list(coll.objects):
        data = obj.data
        bpy.data.objects.remove(obj, do_unlink=True)
        if data is not None and data.users == 0:
            if isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
            elif isinstance(data, bpy.types.Curve):
                bpy.data.curves.remove(data)
    return coll


def link(obj, coll):
    coll.objects.link(obj)
    return obj


# ---------- geometry ----------
def petal_points(length, half_width, pointiness, cup, nu=10, nv=6):
    """Same maths as web/flower3d.js petalGeometry()."""
    verts, faces = [], []
    for i in range(nu + 1):
        u = i / nu
        w = half_width * math.sin(math.pi * min(u * 1.02, 1)) ** 0.75 * (1 - 0.55 * pointiness * u * u)
        for j in range(nv + 1):
            v = j / nv * 2 - 1
            verts.append((u * length, v * w,
                          cup * length * 1.4 * u * u + 0.25 * cup * abs(v) * w * 2))
    row = nv + 1
    for i in range(nu):
        for j in range(nv):
            a = i * row + j
            faces.append((a, a + row, a + row + 1, a + 1))
    return verts, faces


def rotate_y(p, a):
    x, y, z = p
    return (x * math.cos(a) + z * math.sin(a), y, -x * math.sin(a) + z * math.cos(a))


def rotate_z(p, a):
    x, y, z = p
    return (x * math.cos(a) - y * math.sin(a), x * math.sin(a) + y * math.cos(a), z)


def flower_head(name, params, scale, coll):
    """All petals of one flower in a single mesh, facing +Z in local space."""
    L = params["petal_length"] * scale
    verts, faces = [], []
    for layer in range(params["layers"]):
        shrink = 1 - layer * 0.28
        pv, pf = petal_points(L * shrink, 0.5 * params["petal_width"] * L * 1.6 * shrink,
                              params["pointiness"], params["cup"] + layer * 0.15)
        lift = -(0.12 + params["cup"] * 0.6 + layer * 0.25)
        n = params["petals"]
        for k in range(n):
            spin = (k + layer * 0.5) / n * 2 * math.pi
            offset = len(verts)
            for p in pv:
                q = rotate_z(rotate_y(p, lift), spin)
                verts.append((q[0], q[1], q[2] + layer * 0.002))
            faces += [tuple(i + offset for i in f) for f in pf]

    mesh = bpy.data.meshes.new(name + "_petals")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = True
    head = link(bpy.data.objects.new(name, mesh), coll)
    head.data.materials.append(material("petal", params["colour"], 0.55, 0.15))

    # flower centre (bmesh instead of bpy.ops, so it also works from the watch timer)
    cmesh = bpy.data.meshes.new(name + "_centre")
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=L * 0.2)
    bm.to_mesh(cmesh)
    bm.free()
    for poly in cmesh.polygons:
        poly.use_smooth = True
    centre = link(bpy.data.objects.new(name + "_centre", cmesh), coll)
    centre.scale.z = 0.6
    centre.data.materials.append(material("centre", params["centre_colour"], 0.9))
    centre.parent = head
    return head


def quad_bezier(a, b, c, t):
    return a * (1 - t) ** 2 + b * 2 * (1 - t) * t + c * t * t


def stem_points(stem):
    base, tip = Vector(stem["base"]), Vector(stem["tip"])
    # same rule as the website: bend > 0 rises then leans outward, bend < 0 arches inward
    mid = base.lerp(tip, 0.5)
    bend = stem.get("bend", 0)
    k = min(abs(bend) / 0.5, 1)
    if bend > 0:
        corner = Vector((base.x, base.y, tip.z))
    else:
        corner = Vector((tip.x, tip.y, base.z + 0.25 * (tip.z - base.z)))
    mid = mid.lerp(corner, k)
    return base, mid, tip


def build_stem(name, stem, coll, index=0):
    base, mid, tip = stem_points(stem)
    curve = bpy.data.curves.new(name + "_stem", "CURVE")
    curve.dimensions = "3D"
    curve.bevel_depth = 0.0028
    curve.bevel_resolution = 2
    spline = curve.splines.new("POLY")
    pts = [quad_bezier(base, mid, tip, i / 20) for i in range(21)]
    spline.points.add(len(pts) - 1)
    for p, co in zip(spline.points, pts):
        p.co = (co.x, co.y, co.z, 1)
    obj = link(bpy.data.objects.new(name + "_stem", curve), coll)
    obj.data.materials.append(material("stem", "#5f8f5a", 0.8))

    # one leaf at 35% of the stem
    lv, lf = petal_points(0.06, 0.012, 0.6, 0.1)
    leaf_mesh = bpy.data.meshes.new(name + "_leaf")
    leaf_mesh.from_pydata(lv, [], lf)
    leaf = link(bpy.data.objects.new(name + "_leaf", leaf_mesh), coll)
    leaf.location = quad_bezier(base, mid, tip, 0.35)
    side = 0.8 if index % 2 else -0.8
    leaf.rotation_euler = (0, -0.6, math.atan2(tip.y - base.y, tip.x - base.x) + side)
    leaf.data.materials.append(material("leaf", "#6fa065", 0.7))

    tangent = (tip - mid).normalized()          # bezier tangent at the tip
    return tip, tangent


FALLBACK_PROFILES = {
    "vase": [[0, 0], [0.045, 0], [0.05, 0.01], [0.068, 0.07], [0.07, 0.11], [0.058, 0.17],
             [0.036, 0.205], [0.032, 0.225], [0.04, 0.24]],
    "suiban": [[0, 0], [0.13, 0], [0.15, 0.01], [0.16, 0.05], [0.162, 0.06]],
}


def vase_material(vase):
    """Glass / glossy glaze / matte stoneware, matching the website."""
    finish = vase.get("finish", "glass" if vase.get("shape") != "suiban" else "matte")
    colour = vase.get("colour", "#eef4f2" if finish == "glass" else "#1d1c1b")
    m = material("vase_" + finish, colour, vase.get("roughness", 0.3))
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if finish == "glass":
        for name in ("Transmission Weight", "Transmission"):        # Blender 4.x / 3.x
            if name in bsdf.inputs:
                bsdf.inputs[name].default_value = 1.0
        bsdf.inputs["IOR"].default_value = 1.45
    elif finish == "glossy":
        for name in ("Coat Weight", "Clearcoat"):
            if name in bsdf.inputs:
                bsdf.inputs[name].default_value = 1.0
    return m


def build_vase(vase, coll):
    """Revolve the vase profile (radius, height) around Z, with optional ribs / ruffled rim / facets."""
    profile = vase.get("profile") or FALLBACK_PROFILES.get(vase.get("shape", "vase"), FALLBACK_PROFILES["vase"])
    segments = vase.get("segments", 96)
    top = profile[-1][1]
    wave, ribs = vase.get("rim_wave"), vase.get("ribs")
    verts, faces = [], []
    for r, h in profile:
        for k in range(segments):
            a = 2 * math.pi * k / segments
            rr, hh = r, h
            if ribs and h > 0.01:
                rr *= 1 + ribs["amount"] * math.cos(ribs["count"] * a)
            if wave:
                t = min(max((h - (top - 0.03)) / 0.03, 0), 1)
                rr *= 1 + wave["amount"] * t * math.sin(wave["count"] * a)
                hh = h + 0.006 * t * math.cos(wave["count"] * a)
            verts.append((rr * math.cos(a), rr * math.sin(a), hh))
    for i in range(len(profile) - 1):
        for k in range(segments):
            a, b = i * segments + k, i * segments + (k + 1) % segments
            faces.append((a, b, b + segments, a + segments))
    mesh = bpy.data.meshes.new("Vase")
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    for poly in mesh.polygons:
        poly.use_smooth = segments > 12          # faceted vases keep flat faces
    obj = link(bpy.data.objects.new("Vase", mesh), coll)
    solid = obj.modifiers.new("Thickness", "SOLIDIFY")
    solid.thickness = 0.003
    obj.data.materials.append(vase_material(vase))
    return obj


DEFAULT_PLINTH = {"parts": [{"type": "box", "size": [0.36, 0.36, 0.36], "position": [0, 0, -0.18],
                              "colour": "#e9e6e1", "finish": "matte", "roughness": 0.85}]}


def surface_material(part):
    m = material("plinth_" + part.get("finish", "matte"), part["colour"], part.get("roughness", 0.8))
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if part.get("finish") == "metal":
        bsdf.inputs["Metallic"].default_value = 1.0
    elif part.get("finish") == "glossy":
        for name in ("Coat Weight", "Clearcoat"):
            if name in bsdf.inputs:
                bsdf.inputs[name].default_value = 0.8
    return m


def build_plinth(plinth, coll):
    """Plinth from data/plinths.json parts: box / cylinder / sphere. Top surface at z = 0."""
    for i, part in enumerate((plinth or DEFAULT_PLINTH)["parts"]):
        mesh = bpy.data.meshes.new(f"Plinth_{i}")
        bm = bmesh.new()
        scale = (1, 1, 1)
        if part["type"] == "box":
            bmesh.ops.create_cube(bm, size=1)
            scale = part["size"]
        elif part["type"] == "cylinder":
            bmesh.ops.create_cone(bm, cap_ends=True, segments=64, radius1=part["radius"],
                                  radius2=part["radius"], depth=part["height"])
        else:
            bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=24, radius=part["radius"])
            scale = part.get("scale", (1, 1, 1))
        bm.to_mesh(mesh)
        bm.free()
        if part["type"] != "box":
            for poly in mesh.polygons:
                poly.use_smooth = True
        obj = link(bpy.data.objects.new(f"Plinth_{i}", mesh), coll)
        obj.location = part["position"]
        obj.scale = scale
        obj.data.materials.append(surface_material(part))


def ensure_camera_and_light(height):
    scene = bpy.context.scene
    if not any(o.type == "CAMERA" for o in scene.objects):
        cam = bpy.data.objects.new("Camera", bpy.data.cameras.new("Camera"))
        scene.collection.objects.link(cam)
        scene.camera = cam
    cam = scene.camera
    cam.location = (1.1, -1.1, height * 0.9 + 0.25)
    direction = Vector((0, 0, height * 0.5)) - cam.location
    cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    if not any(o.type == "LIGHT" for o in scene.objects):
        sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
        sun.data.energy = 3
        sun.rotation_euler = (math.radians(45), 0, math.radians(35))
        scene.collection.objects.link(sun)


# ---------- main ----------
def build(path):
    arr = json.loads(Path(path).read_text(encoding="utf-8"))
    _materials.clear()
    coll = clear_collection()
    build_plinth(arr.get("plinth"), coll)
    build_vase(arr["vase"], coll)
    for i, stem in enumerate(arr["stems"]):
        name = f"{i:02d}_{stem['role']}_{stem['name'].replace(' ', '_')}"
        tip, tangent = build_stem(name, stem, coll, i)
        head = flower_head(name + "_flower", stem["params"], stem["scale"], coll)
        head.location = tip
        head.rotation_mode = "QUATERNION"
        head.rotation_quaternion = tangent.to_track_quat("Z", "Y")
    top = max(s["tip"][2] for s in arr["stems"])
    ensure_camera_and_light(top)
    print(f"[Arranging Machine] built '{arr['name']}' ({arr['style']}, {len(arr['stems'])} stems)")
    return arr


_last_mtime = {"t": 0}


def watch():
    try:
        p = arrangement_path()
        t = os.path.getmtime(p)
        if t != _last_mtime["t"]:
            _last_mtime["t"] = t
            build(p)
    except Exception as e:  # keep the timer alive
        print("[Arranging Machine]", e)
    return 1.0              # check again in 1 second


if __name__ == "__main__":
    path = arrangement_path()
    build(path)
    _last_mtime["t"] = os.path.getmtime(path)
    if WATCH and not bpy.app.background:
        if bpy.app.timers.is_registered(watch):
            bpy.app.timers.unregister(watch)
        bpy.app.timers.register(watch, first_interval=1.0, persistent=True)
        print("[Arranging Machine] watching", path)
