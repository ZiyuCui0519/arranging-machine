# Open the v2 shop looking through the shop camera, rendered, without helper lines.
import bpy
for scr in bpy.data.screens:
    for area in scr.areas:
        if area.type != "VIEW_3D":
            continue
        for sp in area.spaces:
            if sp.type != "VIEW_3D":
                continue
            sp.region_3d.view_perspective = "CAMERA"
            sp.shading.type = "RENDERED"
            sp.lock_camera = False
            ov = sp.overlay
            for k, v in (("show_relationship_lines", False), ("show_extras", False), ("show_floor", False),
                         ("show_axis_x", False), ("show_axis_y", False), ("show_cursor", False), ("show_object_origins", False)):
                try:
                    setattr(ov, k, v)
                except Exception:
                    pass
            sp.camera = bpy.context.scene.camera
print("[patch] view set")
bpy.ops.wm.save_mainfile(compress=True)
