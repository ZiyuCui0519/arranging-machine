# Patch the built v2 file in place: refresh the embedded live script and re-place the bouquet.
import bpy, os
ROOT = r"C:\Users\16178\Desktop\arranging-machine"
t = bpy.data.texts["shop_live_v2.py"]
t.from_string(open(os.path.join(ROOT, "blender", "shop_live_v2.py"), encoding="utf-8").read())
ns = {"__name__": "patch"}
exec(t.as_string(), ns)
ns["layout"]()
ns["layout"]()                                   # twice: must give the same place (the timer re-runs it)
lw = bpy.data.collections["LiveWorks"]
r = [o for o in lw.objects if o.get("aid") == "arrangement-20261206-121958-762"][0]
print("[patch] bouquet at", tuple(r.location))
bpy.ops.wm.save_mainfile(compress=True)
