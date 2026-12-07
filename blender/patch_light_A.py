# Lighting "A" (chosen 6 Dec): weaker ceiling fill, a little more contrast, plus a soft low light on the table pedestal.
import bpy, math
from mathutils import Vector
sc = bpy.context.scene
A = dict(fill=150, down=150, spot=700, led=14, world=0.15, exp=-0.9, look="AgX - Medium High Contrast")
for o in bpy.data.objects:
    if o.type != "LIGHT":
        continue
    n = o.name
    if n.startswith("Ceiling_Fill"):
        o.data.energy = A["fill"]
    elif n.startswith("Downlight"):
        o.data.energy = A["down"]
    elif n.startswith("Bouquet_Spot"):
        o.data.energy = A["spot"]
    elif "_ledlight" in n:
        o.data.energy = A["led"]
sc.world.node_tree.nodes["Background"].inputs["Strength"].default_value = A["world"]
sc.view_settings.exposure = A["exp"]
sc.view_settings.look = A["look"]
# soft fill on the pedestal from the entrance side, low down: lifts it to white but keeps the shading round it
ped = bpy.data.objects["Table_Pedestal"]
target = Vector((0.05, -0.35, 0.42))
old = bpy.data.objects.get("Pedestal_Fill")
if old:
    bpy.data.objects.remove(old, do_unlink=True)
ld = bpy.data.lights.new("Pedestal_Fill", "AREA")
ld.shape = "RECTANGLE"; ld.size = 0.5; ld.size_y = 0.7; ld.energy = 28; ld.color = (1.0, 0.97, 0.93)
try:
    ld.use_shadow = False
except Exception:
    pass
lo = bpy.data.objects.new("Pedestal_Fill", ld)
lo.location = (0.55, -1.45, 0.45)
lo.rotation_euler = (target - lo.location).to_track_quat("-Z", "Y").to_euler()
bpy.data.collections["Lights"].objects.link(lo)
print("[patch] lighting A + pedestal fill")
bpy.ops.wm.save_mainfile(compress=True)
