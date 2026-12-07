# The Arranging Machine — flower shop v2 (white room, round table, tall niches, fresh-flower wall).
# Builds a NEW file: arranging-machine_flower_shop_v2.blend. The old flower-shop .blend is never touched.
# Run in a background Blender:  blender --background --python blender/build_shop_v2.py
# Coordinates: metres, Z up. Back wall at y = +5.0, entrance (camera) towards -y.
# The flowers and vases on the shelves and the flower wall come from blender/shop_v2_contents.glb
# (exported from the effect-image scene, web/_mock/shop/export.html). The bouquet on the round table is live:
# blender/shop_live_v2.py puts the newest arrangement finished on the website there.
import bpy, bmesh, os, math
from mathutils import Vector

ROOT = r"C:\Users\16178\Desktop\arranging-machine"
OUT = os.path.join(ROOT, "arranging-machine_flower_shop_v2.blend")
CONTENTS = os.path.join(ROOT, "blender", "shop_v2_contents.glb")
LIVE = os.path.join(ROOT, "blender", "shop_live_v2.py")

RW, RH, YB, YF = 4.4, 3.3, 5.0, -4.2          # width, height, back wall face, front wall face
XL, XR = -RW / 2, RW / 2
DEPTH = 0.34                                  # niche depth
TABLE = Vector((0.0, -0.35, 0.86))            # centre of the table top

bpy.ops.wm.read_homefile(use_empty=True)
sc = bpy.context.scene
sc.name = "FlowerShop"
sc.unit_settings.system = "METRIC"


# ---------------------------------------------------------------- helpers
def coll(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or sc.collection).children.link(c)
    return c

C_ARCH = coll("Architecture")
C_NICHE = coll("Niches")
C_TABLE = coll("RoundTable")
C_CONT = coll("ShelfContents")
C_LIVE = coll("LiveWorks")
C_LIGHT = coll("Lights")
C_CAM = coll("Camera")


def link(o, c):
    for u in list(o.users_collection):
        u.objects.unlink(o)
    c.objects.link(o)
    return o


def box(name, x0, x1, y0, y1, z0, z1, mat, c):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector(((x0 + x1) / 2 + v.co.x * (x1 - x0), (y0 + y1) / 2 + v.co.y * (y1 - y0), (z0 + z1) / 2 + v.co.z * (z1 - z0)))
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me)
    c.objects.link(o)
    if mat:
        me.materials.append(mat)
    return o


def cut(target, cutters):
    """Boolean the niche boxes out of a wall, then apply."""
    for k in cutters:
        m = target.modifiers.new("niche", "BOOLEAN"); m.operation = "DIFFERENCE"; m.object = k; m.solver = "EXACT"
    bpy.context.view_layer.objects.active = target
    for m in list(target.modifiers):
        with bpy.context.temp_override(object=target, active_object=target):
            bpy.ops.object.modifier_apply(modifier=m.name)
    for k in cutters:
        bpy.data.objects.remove(k, do_unlink=True)


def nodes_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree
    return m, nt, nt.nodes, nt.links, nt.nodes["Principled BSDF"]


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c) + (1.0,)


# ---------------------------------------------------------------- materials
def plaster(name, base="#f6f5f2", bump=0.08):
    m, nt, N, L, b = nodes_mat(name)
    b.inputs["Base Color"].default_value = srgb(base)
    b.inputs["Roughness"].default_value = 0.92
    tc = N.new("ShaderNodeTexCoord")
    n1 = N.new("ShaderNodeTexNoise"); n1.inputs["Scale"].default_value = 3.0; n1.inputs["Detail"].default_value = 6
    n2 = N.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 90.0; n2.inputs["Detail"].default_value = 3
    L.new(tc.outputs["Object"], n1.inputs["Vector"]); L.new(tc.outputs["Object"], n2.inputs["Vector"])
    ramp = N.new("ShaderNodeValToRGB")                          # very slight cloudiness of limewash
    ramp.color_ramp.elements[0].color = srgb("#eceae5"); ramp.color_ramp.elements[1].color = srgb(base)
    ramp.color_ramp.elements[0].position = 0.35; ramp.color_ramp.elements[1].position = 0.65
    L.new(n1.outputs["Fac"], ramp.inputs["Fac"]); L.new(ramp.outputs["Color"], b.inputs["Base Color"])
    bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump; bp.inputs["Distance"].default_value = 0.002
    L.new(n2.outputs["Fac"], bp.inputs["Height"]); L.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m

M_PLASTER = plaster("AM_Plaster")
M_NICHE = plaster("AM_NicheWhite", "#f4f3f0", 0.05)
M_SHELF, *_rest = nodes_mat("AM_ShelfWhite"); M_SHELF.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = srgb("#f4f2ee")
M_SHELF.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.6
M_CEIL, *_rest = nodes_mat("AM_Ceiling"); M_CEIL.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = srgb("#f7f6f3")
M_CEIL.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.95


def travertine():
    m, nt, N, L, b = nodes_mat("AM_TravertineFloor")
    tc = N.new("ShaderNodeTexCoord")
    br = N.new("ShaderNodeTexBrick")                            # long narrow bricks in running bond
    br.offset = 0.5; br.squash = 1.0
    br.inputs["Scale"].default_value = 1.0
    br.inputs["Brick Width"].default_value = 0.42; br.inputs["Row Height"].default_value = 0.09
    br.inputs["Mortar Size"].default_value = 0.0025; br.inputs["Mortar Smooth"].default_value = 0.2
    br.inputs["Bias"].default_value = 0.0
    br.inputs["Color1"].default_value = srgb("#e0d4c3"); br.inputs["Color2"].default_value = srgb("#d3c4ae")
    br.inputs["Mortar"].default_value = srgb("#bcae99")
    L.new(tc.outputs["Object"], br.inputs["Vector"])
    vein = N.new("ShaderNodeTexWave"); vein.inputs["Scale"].default_value = 6; vein.inputs["Distortion"].default_value = 9; vein.inputs["Detail"].default_value = 4
    mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 7, 1)
    L.new(tc.outputs["Object"], mp.inputs["Vector"]); L.new(mp.outputs["Vector"], vein.inputs["Vector"])
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"; mix.blend_type = "MULTIPLY"; mix.inputs["Factor"].default_value = 0.08
    L.new(br.outputs["Color"], mix.inputs["A"]); L.new(vein.outputs["Color"], mix.inputs["B"])
    L.new(mix.outputs["Result"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.55
    bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.25; bp.invert = True
    L.new(br.outputs["Fac"], bp.inputs["Height"]); L.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m

M_FLOOR = travertine()


def gravel():
    m, nt, N, L, b = nodes_mat("AM_Gravel")
    v = N.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = 160
    n = N.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 260
    ramp = N.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = srgb("#a9abac"); ramp.color_ramp.elements[1].color = srgb("#eef0f0")
    L.new(n.outputs["Fac"], ramp.inputs["Fac"]); L.new(ramp.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.9
    bp = N.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.7
    L.new(v.outputs["Distance"], bp.inputs["Height"]); L.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m

M_GRAVEL = gravel()
M_TABLE, *_rest = nodes_mat("AM_TableWhite")
_tb = M_TABLE.node_tree.nodes["Principled BSDF"]; _tb.inputs["Base Color"].default_value = srgb("#f3f1ec"); _tb.inputs["Roughness"].default_value = 0.38
M_LED, _nt, _N, _L, _b = nodes_mat("AM_LEDStrip")
_b.inputs["Base Color"].default_value = srgb("#fff6ea"); _b.inputs["Emission Color"].default_value = srgb("#fff1df"); _b.inputs["Emission Strength"].default_value = 12
M_DOWN, _nt, _N, _L, _b = nodes_mat("AM_Downlight")
_b.inputs["Base Color"].default_value = srgb("#fffaf2"); _b.inputs["Emission Color"].default_value = srgb("#fff4e6"); _b.inputs["Emission Strength"].default_value = 25


def glass(name, rough=0.02, tint="#f4f8f7", body=0.06):
    """Thin clear glass: see-through with reflections on the edges (fresnel). Reads well in EEVEE and Cycles."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.remove(N["Principled BSDF"]); out = N["Material Output"]
    tr = N.new("ShaderNodeBsdfTransparent")
    gl = N.new("ShaderNodeBsdfGlossy"); gl.inputs["Roughness"].default_value = rough
    di = N.new("ShaderNodeBsdfDiffuse"); di.inputs["Color"].default_value = srgb(tint)
    fr = N.new("ShaderNodeLayerWeight"); fr.inputs["Blend"].default_value = 0.35
    m1 = N.new("ShaderNodeMixShader"); m1.inputs["Fac"].default_value = body          # a hint of milky body
    L.new(tr.outputs[0], m1.inputs[1]); L.new(di.outputs[0], m1.inputs[2])
    m2 = N.new("ShaderNodeMixShader")
    k = N.new("ShaderNodeMath"); k.operation = "MULTIPLY"; k.inputs[1].default_value = 0.4    # softer, lighter edges
    gl.inputs["Color"].default_value = (1, 1, 1, 1)
    L.new(fr.outputs["Fresnel"], k.inputs[0]); L.new(k.outputs[0], m2.inputs["Fac"])
    L.new(m1.outputs[0], m2.inputs[1]); L.new(gl.outputs[0], m2.inputs[2])
    L.new(m2.outputs[0], out.inputs["Surface"])
    try:
        m.surface_render_method = "BLENDED"
    except Exception:
        pass
    try:
        m.use_transparency_overlap = True
    except Exception:
        pass
    return m

M_GLASS = glass("AM_Glass_v2")
M_WATER = glass("AM_Water_v2", 0.05, "#e9f1ee", 0.12)
M_STEEL, _nt, _N, _L, _b = nodes_mat("AM_Steel_v2")
_b.inputs["Base Color"].default_value = srgb("#c4c6c5"); _b.inputs["Metallic"].default_value = 1.0; _b.inputs["Roughness"].default_value = 0.28


# ---------------------------------------------------------------- shell
floor = box("Floor", XL - 0.4, XR + 0.4, YF - 0.4, YB + 0.4, -0.05, 0.0, M_FLOOR, C_ARCH)
ceil = box("Ceiling", XL - 0.4, XR + 0.4, YF - 0.4, YB + 0.4, RH, RH + 0.05, M_CEIL, C_ARCH)
leftw = box("Wall_Left_FlowerWall", XL - 0.4, XL, YF - 0.4, YB + 0.4, 0, RH, M_PLASTER, C_ARCH)
frontw = box("Wall_Front", XL - 0.4, XR + 0.4, YF - 0.4, YF, 0, RH, M_PLASTER, C_ARCH)
backw = box("Wall_Back", XL - 0.4, XR + 0.4, YB, YB + 0.45, 0, RH, M_PLASTER, C_ARCH)
rightw = box("Wall_Right", XR, XR + 0.45, YF - 0.4, YB + 0.4, 0, RH, M_PLASTER, C_ARCH)

NZ0, NH, ROWS = 0.3, 2.6, 5
back_niches = [(XL + 0.45, XL + 1.9), (XR - 1.9, XR - 0.45)]                 # x ranges
right_niches = [(YB - (x + 1.5), YB - x) for x in (0.5, 2.35, 4.2, 6.05)]   # y ranges
cutters = [box("cut", x0, x1, YB - 0.05, YB + DEPTH, NZ0, NZ0 + NH, None, C_ARCH) for x0, x1 in back_niches]
cut(backw, cutters)
cutters = [box("cut", XR - 0.05, XR + DEPTH, y0, y1, NZ0, NZ0 + NH, None, C_ARCH) for y0, y1 in right_niches]
cut(rightw, cutters)

# niche lining (white plaster), shelves, LED strips and their lights
def niche(label, along, axis):
    """along = (a0, a1) along the wall; axis 'x' = back wall (depth +y), 'y' = right wall (depth +x)."""
    a0, a1 = along
    w = a1 - a0

    def B(name, u0, u1, d0, d1, z0, z1, mat):                   # u along wall, d into the wall (0 = face)
        if axis == "x":
            return box(name, u0, u1, YB + d0, YB + d1, z0, z1, mat, C_NICHE)
        return box(name, XR + d0, XR + d1, u0, u1, z0, z1, mat, C_NICHE)

    # thin lining planes so the inside reads as one clean plaster box
    B(label + "_back", a0, a1, DEPTH - 0.005, DEPTH, NZ0, NZ0 + NH, M_NICHE)
    step = NH / ROWS
    for s in range(ROWS):
        z0 = NZ0 + s * step
        top = NZ0 + (s + 1) * step
        if s > 0:
            B(f"{label}_shelf{s}", a0, a1, 0.0, DEPTH, z0 - 0.028, z0, M_SHELF)
        under = top - (0.028 if s + 1 < ROWS else 0.0)
        B(f"{label}_led{s}", a0 + 0.02, a1 - 0.02, 0.035, 0.047, under - 0.008, under, M_LED)
        ld = bpy.data.lights.new(f"{label}_ledlight{s}", "AREA")
        ld.shape = "RECTANGLE"; ld.size = w - 0.06; ld.size_y = 0.04; ld.energy = 14.0; ld.color = (1.0, 0.94, 0.86)
        lo = bpy.data.objects.new(ld.name, ld); C_LIGHT.objects.link(lo)
        if axis == "x":
            lo.location = ((a0 + a1) / 2, YB + 0.06, under - 0.01)
            lo.rotation_euler = (math.radians(12), 0, 0)
        else:
            lo.location = (XR + 0.06, (a0 + a1) / 2, under - 0.01)
            lo.rotation_mode = "ZYX"; lo.rotation_euler = (0, math.radians(-12), math.radians(90))
            ld.size, ld.size_y = w - 0.06, 0.04

for i, r in enumerate(back_niches):
    niche(f"BackNiche{i + 1}", r, "x")
for i, r in enumerate(right_niches):
    niche(f"RightNiche{i + 1}", r, "y")

# ---------------------------------------------------------------- round table
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=0.78, depth=0.045, location=(TABLE.x, TABLE.y, TABLE.z - 0.0225))
top = link(bpy.context.active_object, C_TABLE); top.name = "Table_Top"; top.data.materials.append(M_TABLE)
bm = bmesh.new(); bm.from_mesh(top.data)
for v in bm.verts:
    if v.co.z < 0:
        v.co.x *= 0.981; v.co.y *= 0.981                          # slightly tapered edge
bm.to_mesh(top.data); bm.free()
bv = top.modifiers.new("Bevel", "BEVEL"); bv.width = 0.006; bv.segments = 3; bv.limit_method = "ANGLE"
bpy.ops.object.shade_smooth_by_angle() if hasattr(bpy.ops.object, "shade_smooth_by_angle") else None
ped = box("Table_Pedestal", TABLE.x + 0.05 - 0.16, TABLE.x + 0.05 + 0.16, TABLE.y - 0.16, TABLE.y + 0.16, 0.0, TABLE.z - 0.045, M_NICHE, C_TABLE)
pb = ped.modifiers.new("Bevel", "BEVEL"); pb.width = 0.004; pb.segments = 2
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1.05, depth=0.012, location=(TABLE.x, TABLE.y, 0.006))
gr = link(bpy.context.active_object, C_TABLE); gr.name = "Gravel_Ring"; gr.data.materials.append(M_GRAVEL)
focus = bpy.data.objects.new("Focus_Bouquet", None); focus.location = (TABLE.x, TABLE.y, 1.15); focus.empty_display_size = 0.1
C_CAM.objects.link(focus)

# ---------------------------------------------------------------- lights
for y in (YB - 0.8, YB - 2.6, YB - 4.4, YB - 6.2):
    for x in (-1.05, 1.05):
        bpy.ops.mesh.primitive_circle_add(vertices=48, radius=0.06, fill_type="NGON", location=(x, y, RH - 0.002))
        d = link(bpy.context.active_object, C_ARCH); d.name = "Downlight_Disc"; d.data.materials.append(M_DOWN)
        ld = bpy.data.lights.new("Downlight", "SPOT"); ld.energy = 150; ld.spot_size = math.radians(110); ld.spot_blend = 0.9
        ld.color = (1.0, 0.95, 0.89); ld.shadow_soft_size = 0.05
        lo = bpy.data.objects.new("Downlight", ld); lo.location = (x, y, RH - 0.02); C_LIGHT.objects.link(lo)
ld = bpy.data.lights.new("Bouquet_Spot", "SPOT"); ld.energy = 700; ld.spot_size = math.radians(42); ld.spot_blend = 0.6
ld.color = (1.0, 0.93, 0.85); ld.shadow_soft_size = 0.08
spot = bpy.data.objects.new("Bouquet_Spot", ld); spot.location = (0.5, TABLE.y - 1.1, RH - 0.05); C_LIGHT.objects.link(spot)
tr = spot.constraints.new("TRACK_TO"); tr.target = focus
ld = bpy.data.lights.new("Ceiling_Fill", "AREA"); ld.shape = "RECTANGLE"; ld.size = RW - 0.6; ld.size_y = 7.5; ld.energy = 150
ld.color = (1.0, 0.97, 0.93)
fill = bpy.data.objects.new("Ceiling_Fill", ld); fill.location = (0, (YB + YF) / 2 + 0.4, RH - 0.06); C_LIGHT.objects.link(fill)
ld = bpy.data.lights.new("FlowerWall_Wash", "AREA"); ld.shape = "RECTANGLE"; ld.size = 0.3; ld.size_y = 6.0; ld.energy = 220
fw = bpy.data.objects.new("FlowerWall_Wash", ld); fw.location = (XL + 0.7, 1.0, RH - 0.12); fw.rotation_euler = (0, math.radians(-35), 0)
C_LIGHT.objects.link(fw)

ld = bpy.data.lights.new("Pedestal_Fill", "AREA"); ld.shape = "RECTANGLE"; ld.size = 0.5; ld.size_y = 0.7; ld.energy = 28
ld.color = (1.0, 0.97, 0.93); ld.use_shadow = False
pf = bpy.data.objects.new("Pedestal_Fill", ld); pf.location = (0.55, -1.45, 0.45)
pf.rotation_euler = (Vector((0.05, -0.35, 0.42)) - pf.location).to_track_quat("-Z", "Y").to_euler(); C_LIGHT.objects.link(pf)

world = bpy.data.worlds.new("ShopWorld"); sc.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = srgb("#ebe6df")
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.15

# ---------------------------------------------------------------- camera (depth of field on the bouquet)
cd = bpy.data.cameras.new("ShopCamera")
cd.sensor_fit = "VERTICAL"; cd.sensor_height = 24.0; cd.lens = 12.0 / math.tan(math.radians(19))
cd.dof.use_dof = True; cd.dof.focus_object = focus; cd.dof.aperture_fstop = 2.8; cd.clip_start = 0.05; cd.clip_end = 40
cam = bpy.data.objects.new("ShopCamera", cd); cam.location = (0.5, -3.4, 1.62); C_CAM.objects.link(cam)
d = Vector((-0.08, 1.0, 1.12)) - cam.location
cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
sc.camera = cam
sc.render.resolution_x, sc.render.resolution_y = 1600, 1100

# ---------------------------------------------------------------- render settings (EEVEE, ray traced)
sc.render.engine = "BLENDER_EEVEE"
ee = sc.eevee
for k, v in (("use_raytracing", True), ("use_shadows", True), ("taa_render_samples", 64), ("use_fast_gi", True), ("shadow_pool_size", "1024")):
    try:
        setattr(ee, k, v)
    except Exception:
        pass
try:
    sc.view_settings.view_transform = "AgX"; sc.view_settings.look = "AgX - Medium High Contrast"; sc.view_settings.exposure = -0.9
except Exception:
    pass
try:
    sc.cycles.samples = 256
except Exception:
    pass

def fix_alpha(m):
    """Leaves, petals and greenery sprites are cut out by the alpha of their picture: make sure it is wired."""
    nt = m.node_tree
    b = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
    if not b:
        return
    if b.inputs["Alpha"].is_linked:
        pass
    else:
        lk = next((l for l in nt.links if l.to_socket == b.inputs["Base Color"]), None)
        src = lk.from_node if lk else None
        while src is not None and src.type != "TEX_IMAGE":              # base colour may pass through a mix node
            ins = [l for l in nt.links if l.to_node == src]
            src = ins[0].from_node if ins else None
        if src is not None and src.image and src.image.alpha_mode != "NONE":
            nt.links.new(src.outputs["Alpha"], b.inputs["Alpha"])
    try:
        m.surface_render_method = "DITHERED"
    except Exception:
        pass


# ---------------------------------------------------------------- shelf contents (flowers, vases, tubes, rails)
if os.path.exists(CONTENTS):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=CONTENTS)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        link(o, C_CONT)
        if o.type != "MESH":
            continue
        for i, m in enumerate(o.data.materials):
            if not m:
                continue
            n = m.name
            if n.startswith("AM_GlassTube") or n.startswith("AM_Glass"):
                o.data.materials[i] = M_GLASS
            elif n.startswith("AM_Water"):
                o.data.materials[i] = M_WATER
            elif n.startswith("AM_Steel"):
                o.data.materials[i] = M_STEEL
            elif m.node_tree:
                fix_alpha(m)
                for nd in m.node_tree.nodes:
                    if nd.type == "BSDF_PRINCIPLED" and "Subsurface Weight" in nd.inputs:
                        nd.inputs["Subsurface Weight"].default_value = 0.12
        o.visible_shadow = True

# ---------------------------------------------------------------- live link script, saved inside the file
if os.path.exists(LIVE):
    t = bpy.data.texts.new("shop_live_v2.py")
    t.from_string(open(LIVE, encoding="utf-8").read())
    t.use_module = True                                           # runs on open (if scripts are allowed)
    ns = {"__name__": "__main__"}
    exec(compile(t.as_string(), t.name, "exec"), ns)              # place the newest bouquet now
    if "layout" in ns:
        ns["layout"]()

bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
print("[build] saved", OUT)
