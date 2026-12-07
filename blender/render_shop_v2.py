import bpy, sys
sc = bpy.context.scene
out = sys.argv[sys.argv.index("--") + 1]
sc.render.filepath = out
sc.render.image_settings.file_format = "PNG"
bpy.ops.render.render(write_still=True)
print("[render] done", out)
