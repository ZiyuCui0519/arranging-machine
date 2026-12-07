# The Arranging Machine — live flower shop.
# Run inside the flower-shop .blend (Scripting > Run Script, or tick Text > Register to run on open).
# Every finished arrangement from the website is saved as data/arrangements/<id>.glb.
# The newest one stands on the centre table; the earlier ones fill the limestone ledge on the right.
import bpy, os, json, math
from mathutils import Vector, Matrix

ROOT = r"C:\Users\16178\Desktop\arranging-machine"
ARR = os.path.join(ROOT, "data", "arrangements")
COLL = "LiveWorks"
TABLE = (0.25, 0.55, 0.885)            # centre of the table top
LEDGE_X = (2.75, 3.05)                 # front (low) and back (high) step, centre lines
LEDGE_Z = (0.45, 0.80)                 # step heights
LEDGE_Y = [2.45 - 0.55 * i for i in range(8)]          # eight places per step, 55 cm apart
SLOTS = [(LEDGE_X[0], y, LEDGE_Z[0]) for y in LEDGE_Y] + [(LEDGE_X[1], y - 0.27, LEDGE_Z[1]) for y in LEDGE_Y[:7]]
# On the website the arrangement is seen from its "front" (the default camera, towards +X / -Y).
# Turn each work so that front faces the visitor: the table faces the entrance camera, the ledge faces the room.
WEB_FRONT = math.atan2(-1.35, 1.15)
FACE_TABLE = math.atan2(-3.45, 0.05)
FACE_LEDGE = math.pi
TABLE_SCALE, LEDGE_SCALE = 1.4, 1.0
POLL = 2.0


def live_coll():
    c = bpy.data.collections.get(COLL)
    if not c:
        c = bpy.data.collections.new(COLL)
        parent = bpy.data.collections.get("FlowerShop") or bpy.context.scene.collection
        parent.children.link(c)
    return c


def finished_ids():
    if not os.path.isdir(ARR):
        return []
    ids = [f[:-4] for f in os.listdir(ARR) if f.startswith("arrangement-") and f.endswith(".glb")]
    return sorted(ids)                 # ids carry a timestamp, so this is oldest -> newest


def load_text(aid):
    try:
        with open(os.path.join(ARR, aid + ".json"), encoding="utf-8") as f:
            a = json.load(f)
        return a.get("text") or a.get("name") or ""
    except Exception:
        return ""


def import_work(aid):
    """Import one .glb into an empty that we can move around as a single piece."""
    c = live_coll()
    root = bpy.data.objects.new("Work_" + aid, None)
    root.empty_display_type = "PLAIN_AXES"; root.empty_display_size = 0.05
    c.objects.link(root)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(ARR, aid + ".glb"))
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for uc in list(o.users_collection):
            uc.objects.unlink(o)
        c.objects.link(o)
        if o.parent is None:
            o.parent = root
        if o.type == "MESH":
            for m in o.data.materials:
                if m and m.node_tree:
                    for n in m.node_tree.nodes:   # petals: a little subsurface so they glow in Cycles
                        if n.type == "BSDF_PRINCIPLED" and "Subsurface Weight" in n.inputs:
                            n.inputs["Subsurface Weight"].default_value = 0.15
    # the website's arrangement sits on its plinth origin; lift so the vase base is at z=0
    bpy.context.view_layer.update()
    zs = []
    for o in new:
        if o.type == "MESH":
            vs = o.data.vertices
            for i in range(0, len(vs), max(1, len(vs) // 200)):
                zs.append((o.matrix_world @ vs[i].co).z)
    root["base_z"] = min(zs) if zs else 0.0
    root["aid"] = aid
    root["text"] = load_text(aid)
    return root


def place(root, loc, scale, face):
    # the website's model arrives lying on its back (three.js Y-up group inside a Y-up glTF): stand it up,
    # then drop it so the bottom of the vase sits exactly on the surface
    rot = Matrix.Rotation(face - WEB_FRONT, 4, "Z") @ Matrix.Rotation(-math.pi / 2, 4, "X")
    root.rotation_mode = "XYZ"
    root.rotation_euler = rot.to_euler("XYZ")
    root.scale = (scale,) * 3
    root.location = loc
    bpy.context.view_layer.update()
    zs = [(o.matrix_world @ Vector(c)).z for o in root.children_recursive if o.type == "MESH" for c in o.bound_box]
    if zs:
        root.location.z += loc[2] - min(zs)


def layout():
    c = live_coll()
    ids = finished_ids()
    for o in list(c.objects):                       # leftovers of an import that failed half-way
        if o.type == "EMPTY" and o.name.startswith("Work_") and "aid" not in o:
            for ch in list(o.children_recursive) + [o]:
                bpy.data.objects.remove(ch, do_unlink=True)
    have = {o["aid"]: o for o in c.objects if o.type == "EMPTY" and "aid" in o}
    for aid in ids:
        if aid not in have:
            have[aid] = import_work(aid)
    if not ids:
        return
    newest, older = ids[-1], list(reversed(ids[:-1]))     # older: most recent first
    place(have[newest], TABLE, TABLE_SCALE, FACE_TABLE)
    show = {newest}
    for slot, aid in zip(SLOTS, older):
        place(have[aid], slot, LEDGE_SCALE, FACE_LEDGE)
        show.add(aid)
    for aid, root in have.items():                        # anything past the ledge places is hidden
        vis = aid in show
        for o in [root] + list(root.children_recursive):
            o.hide_viewport = o.hide_render = not vis
    # the placeholder bouquet only shows while nothing has been made yet
    ph = bpy.data.collections.get("Bouquet")
    if ph:
        ph.hide_viewport = ph.hide_render = True


_seen = {"sig": None}
def tick():
    try:
        ids = finished_ids()
        sig = tuple(ids)
        if sig != _seen["sig"]:
            _seen["sig"] = sig
            layout()
            print("[shop] works:", len(ids), "newest:", ids[-1] if ids else None)
    except Exception as e:
        print("[shop] error:", e)
    return POLL


old = bpy.app.driver_namespace.get("am_shop_tick")      # running the script again replaces the old watcher
if old and bpy.app.timers.is_registered(old):
    bpy.app.timers.unregister(old)
bpy.app.driver_namespace["am_shop_tick"] = tick
bpy.app.timers.register(tick, first_interval=0.5, persistent=True)
print("[shop] watching", ARR)
