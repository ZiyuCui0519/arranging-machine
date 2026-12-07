# Render three lighting variants of the v2 shop (the file itself is not saved).
import bpy, os
ROOT = r"C:\Users\16178\Desktop\arranging-machine"
sc = bpy.context.scene
looks = [i.identifier for i in sc.view_settings.bl_rna.properties["look"].enum_items_static] if False else None

def set_look(word):
    for name in ("AgX - " + word, word, "AgX - " + word.replace(" ", "")):
        try:
            sc.view_settings.look = name; return name
        except Exception as e:
            err = str(e)
    print("[looks]", err[:400])
    return None

V = {
    "A": dict(fill=150, down=150, spot=700,  led=14, world=0.15, exp=-0.9, look="Medium High Contrast"),
    "B": dict(fill=40,  down=170, spot=1000, led=18, world=0.08, exp=-1.3, look="Medium High Contrast"),
    "C": dict(fill=0,   down=180, spot=1400, led=24, world=0.04, exp=-1.7, look="High Contrast"),
}
bg = sc.world.node_tree.nodes["Background"]
for k, v in V.items():
    for o in bpy.data.objects:
        if o.type != "LIGHT":
            continue
        n = o.name
        if n.startswith("Ceiling_Fill"):
            o.data.energy = v["fill"]
        elif n.startswith("Downlight"):
            o.data.energy = v["down"]
        elif n.startswith("Bouquet_Spot"):
            o.data.energy = v["spot"]
        elif "_ledlight" in n:
            o.data.energy = v["led"]
    bg.inputs["Strength"].default_value = v["world"]
    sc.view_settings.exposure = v["exp"]
    got = set_look(v["look"])
    sc.render.filepath = os.path.join(ROOT, "blender", "renders", f"shop_v2_light_{k}.png")
    bpy.ops.render.render(write_still=True)
    print("[variant]", k, got)
