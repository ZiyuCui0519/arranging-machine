import bpy, json
from mathutils import Vector
out = {}
lw = bpy.data.collections["LiveWorks"]
for r in [o for o in lw.objects if o.type == "EMPTY" and "aid" in o]:
    ms = [c for c in r.children_recursive if c.type == "MESH"]
    zs = [(c.matrix_world @ Vector(b)).z for c in ms for b in c.bound_box]
    vis = [c for c in ms if not c.hide_render]
    zv = [(c.matrix_world @ Vector(b)).z for c in vis for b in c.bound_box]
    out[r["aid"]] = dict(loc=list(r.location), hide=r.hide_render, scale=list(r.scale), zmin=min(zs) if zs else None, zmin_vis=min(zv) if zv else None, n=len(ms))
# run one layout like the timer does on open
ns = {"__name__": "x"}
exec(bpy.data.texts["shop_live_v2.py"].as_string(), ns)
ns["layout"]()
r = [o for o in lw.objects if o.type == "EMPTY" and o.get("aid") == "arrangement-20261206-121958-762"][0]
ms = [c for c in r.children_recursive if c.type == "MESH"]
out["after_layout"] = dict(loc=list(r.location), zmin=min((c.matrix_world @ Vector(b)).z for c in ms for b in c.bound_box))
sh = []
for scr in bpy.data.screens:
    for a in scr.areas:
        if a.type == "VIEW_3D":
            sh.append((scr.name, a.spaces[0].shading.type, a.spaces[0].region_3d.view_perspective))
out["screens"] = sh
print("JSON" + json.dumps(out))
