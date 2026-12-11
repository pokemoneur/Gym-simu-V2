bl_info = {
    "name": "Pokemon Gym Arena Studio (Web-Game & Art Edition)",
    "author": "AI 3D Architect",
    "version": (2, 0, 0),
    "blender": (3, 0, 0),
    "location": "View3D > Sidebar (N-Panel) > Gym Arena",
    "description": "High-quality stylized Pokemon Gym Arena with doorway framing, baked crisp textures, live customization, and 1-click Web-Game GLB export",
    "category": "Add Mesh",
}

import bpy
import bmesh
import math
import os
import tempfile
from mathutils import Vector, Euler

# -------------------------------------------------------------------------
# 1. HIGH-RES PROCEDURAL ART TEXTURE GENERATOR (Conserves exact 2D art look)
# -------------------------------------------------------------------------
def create_packed_image(name, width, height, draw_fn):
    if name in bpy.data.images:
        bpy.data.images.remove(bpy.data.images[name])
    img = bpy.data.images.new(name=name, width=width, height=height, alpha=True)
    pixels = [0.0] * (width * height * 4)
    draw_fn(pixels, width, height)
    img.pixels.foreach_set(pixels)
    img.pack()
    return img

def set_px(pixels, w, x, y, r, g, b, a=1.0):
    if 0 <= x < w:
        idx = (y * w + x) * 4
        if 0 <= idx <= len(pixels) - 4:
            pixels[idx] = r
            pixels[idx + 1] = g
            pixels[idx + 2] = b
            pixels[idx + 3] = a

def fill_rect(pixels, w, h, x0, y0, x1, y1, col):
    x0, x1 = max(0, int(x0)), min(w, int(x1))
    y0, y1 = max(0, int(y0)), min(h, int(y1))
    r, g, b, a = col
    for y in range(y0, y1):
        row_start = y * w * 4
        for x in range(x0, x1):
            idx = row_start + x * 4
            pixels[idx] = r
            pixels[idx + 1] = g
            pixels[idx + 2] = b
            pixels[idx + 3] = a

def draw_floor_tile_tex(pixels, w, h):
    # Glossy lilac-grey architectural tile with bevel highlight and dark grout
    fill_rect(pixels, w, h, 0, 0, w, h, (0.28, 0.30, 0.36, 1.0))
    fill_rect(pixels, w, h, 4, 4, w - 4, h - 4, (0.86, 0.87, 0.93, 1.0))
    fill_rect(pixels, w, h, 8, 8, w - 8, h - 8, (0.76, 0.78, 0.85, 1.0))

def draw_battle_court_tex(pixels, w, h):
    # Vivid crimson court with subtle sheen gradient
    for y in range(h):
        shade = 0.04 * math.sin(math.pi * y / h)
        fill_rect(pixels, w, h, 0, y, w, y + 1, (0.86 + shade, 0.11, 0.12, 1.0))

    pad_x, pad_y = int(w * 0.06), int(h * 0.075)
    lw = max(8, int(w * 0.012))
    white = (0.98, 0.98, 0.99, 1.0)
    dark = (0.20, 0.21, 0.25, 1.0)
    red = (0.88, 0.13, 0.14, 1.0)

    # Outer white court border
    fill_rect(pixels, w, h, pad_x, pad_y, w - pad_x, pad_y + lw, white)
    fill_rect(pixels, w, h, pad_x, h - pad_y - lw, w - pad_x, h - pad_y, white)
    fill_rect(pixels, w, h, pad_x, pad_y, pad_x + lw, h - pad_y, white)
    fill_rect(pixels, w, h, w - pad_x - lw, pad_y, w - pad_x, h - pad_y, white)

    # Center dividing line
    cx, cy = w // 2, h // 2
    fill_rect(pixels, w, h, cx - lw // 2, pad_y, cx + lw // 2, h - pad_y, white)

    # Left & Right semicircles + Center Pokeball emblem
    arc_r = int(h * 0.195)
    r_out = int(h * 0.165)
    r_mid = int(h * 0.142)
    r_btn_out = int(h * 0.052)
    r_btn_in = int(h * 0.032)

    for y in range(pad_y, h - pad_y):
        dy = y - cy
        dy2 = dy * dy
        for x in range(pad_x, w - pad_x):
            # Left semicircle
            dx_l = x - pad_x
            dl = math.hypot(dx_l, dy)
            if arc_r - lw <= dl <= arc_r:
                set_px(pixels, w, x, y, *white)
            # Right semicircle
            dx_r = x - (w - pad_x)
            dr = math.hypot(dx_r, dy)
            if arc_r - lw <= dr <= arc_r:
                set_px(pixels, w, x, y, *white)
            # Center Pokeball emblem
            dc = math.sqrt((x - cx) ** 2 + dy2)
            if dc <= r_out:
                if dc <= r_btn_in:
                    set_px(pixels, w, x, y, *white)
                elif dc <= r_btn_out:
                    set_px(pixels, w, x, y, *dark)
                elif abs(dy) <= int(lw * 0.65):
                    set_px(pixels, w, x, y, *white)
                elif dc > r_mid:
                    set_px(pixels, w, x, y, *white)
                else:
                    # Top half red, bottom half white (in Blender UV Y=0 is bottom)
                    if dy > 0:
                        set_px(pixels, w, x, y, *red)
                    else:
                        set_px(pixels, w, x, y, *white)

def draw_banner_tex(pixels, w, h):
    # Crimson banner with gold filigree border and stylized Pokeball crest
    for x in range(w):
        shade = 0.05 * math.sin(math.pi * x / w)
        fill_rect(pixels, w, h, x, 0, x + 1, h, (0.84 + shade, 0.10, 0.11, 1.0))

    gold = (0.96, 0.77, 0.25, 1.0)
    crest_light = (0.98, 0.82, 0.82, 1.0)
    crest_mid = (0.94, 0.58, 0.58, 1.0)
    crest_dark = (0.28, 0.14, 0.15, 1.0)

    m = int(w * 0.05)
    t = max(3, int(w * 0.014))
    fill_rect(pixels, w, h, m, m, w - m, m + t, gold)
    fill_rect(pixels, w, h, m, h - m - t, w - m, h - m, gold)
    fill_rect(pixels, w, h, m, m, m + t, h - m, gold)
    fill_rect(pixels, w, h, w - m - t, m, w - m, h - m, gold)

    # Bottom ornamental corner squares
    sq = int(w * 0.11)
    for sx in [m, w - m - sq]:
        fill_rect(pixels, w, h, sx, m, sx + sq, m + t, gold)
        fill_rect(pixels, w, h, sx, m + sq - t, sx + sq, m + sq, gold)
        fill_rect(pixels, w, h, sx, m, sx + t, m + sq, gold)
        fill_rect(pixels, w, h, sx + sq - t, m, sx + sq, m + sq, gold)

    # Pokeball emblem
    cx, cy = w // 2, int(h * 0.50)
    r_out = int(w * 0.155)
    r_in = r_out - t
    for y in range(cy - r_out - 2, cy + r_out + 2):
        for x in range(cx - r_out - 2, cx + r_out + 2):
            d = math.hypot(x - cx, y - cy)
            if d <= r_out:
                if d <= int(r_out * 0.24):
                    set_px(pixels, w, x, y, *crest_light)
                elif d <= int(r_out * 0.34) or abs(y - cy) <= t // 2 + 1 or d > r_in:
                    set_px(pixels, w, x, y, *crest_dark)
                elif y > cy:
                    set_px(pixels, w, x, y, *crest_mid)
                else:
                    set_px(pixels, w, x, y, *crest_light)

def draw_screen_tex(pixels, w, h):
    fill_rect(pixels, w, h, 0, 0, w, h, (0.92, 0.13, 0.14, 1.0))
    cx, cy = w // 2, h // 2
    r_out = int(h * 0.31)
    r_mid = int(h * 0.27)
    r_btn_o = int(h * 0.095)
    r_btn_i = int(h * 0.062)
    dark = (0.18, 0.19, 0.22, 1.0)
    red = (0.94, 0.16, 0.17, 1.0)
    white = (0.98, 0.98, 0.99, 1.0)

    for y in range(cy - r_out - 2, cy + r_out + 2):
        for x in range(cx - r_out - 2, cx + r_out + 2):
            d = math.hypot(x - cx, y - cy)
            if d <= r_out:
                if d <= r_btn_i:
                    set_px(pixels, w, x, y, *white)
                elif d <= r_btn_o or abs(y - cy) <= int(h * 0.018) or d > r_mid:
                    set_px(pixels, w, x, y, *dark)
                elif y > cy:
                    set_px(pixels, w, x, y, *red)
                else:
                    set_px(pixels, w, x, y, *white)

# -------------------------------------------------------------------------
# 2. CLEAN UV-MAPPED & BEVELED MESH HELPERS (Low-poly game ready + smooth)
# -------------------------------------------------------------------------
def get_or_create_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col

def link_obj(obj, col):
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)

def add_uv_box(name, loc, size, mat, col, uv_scale=(1.0, 1.0), bevel_width=0.008):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    link_obj(obj, col)

    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)

    # Generate box-projected UVs before beveling so textures map cleanly 0..uv_scale
    uv_layer = bm.loops.layers.uv.new("UVMap")
    sx, sy, sz = size
    us, vs = uv_scale
    for face in bm.faces:
        n = face.normal
        for loop in face.loops:
            co = loop.vert.co
            if abs(n.z) > 0.5:
                u = (co.x / sx + 0.5) * us
                v = (co.y / sy + 0.5) * vs
            elif abs(n.y) > 0.5:
                u = (co.x / sx + 0.5) * us
                v = (co.z / sz + 0.5) * vs
            else:
                u = (co.y / sy + 0.5) * us
                v = (co.z / sz + 0.5) * vs
            loop[uv_layer].uv = (u, v)

    if bevel_width > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel_width, segments=2, profile=0.5, affect='EDGES')

    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    return obj

def add_planter_pot(name, loc, mat, col):
    mesh = bpy.data.meshes.new(name)
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    link_obj(obj, col)

    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=8, radius1=0.26, radius2=0.36, depth=0.66)
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=0.012, segments=2, profile=0.5, affect='EDGES')
    bm.to_mesh(mesh)
    bm.free()

    for poly in mesh.polygons:
        poly.use_smooth = True
    obj.data.materials.append(mat)
    return obj

def make_textured_material(name, img=None, base_color=(1,1,1), metallic=0.1, roughness=0.35, emission_strength=0.0, emission_color=(1,1,1), use_img_as_emission=False):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    nodes.clear()

    out = nodes.new("ShaderNodeOutputMaterial")
    out.location = (400, 0)
    bsdf = nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.location = (0, 0)
    bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    if img is not None:
        tex = nodes.new("ShaderNodeTexImage")
        tex.location = (-350, 0)
        tex.image = img
        links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
        if use_img_as_emission and "Emission Color" in bsdf.inputs:
            links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])

    if emission_strength > 0:
        if "Emission Color" in bsdf.inputs:
            if not use_img_as_emission:
                bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
            bsdf.inputs["Emission Strength"].default_value = emission_strength
        elif "Emission" in bsdf.inputs:
            bsdf.inputs["Emission"].default_value = (*emission_color, 1.0)

    return mat

# -------------------------------------------------------------------------
# 3. LIVE CUSTOMIZATION PROPERTIES & THEME PRESETS
# -------------------------------------------------------------------------
ARENA_THEMES = {
    'CRIMSON': ((0.86, 0.11, 0.12), (0.96, 0.77, 0.25), (1.0, 0.82, 0.48)),
    'COBALT':  ((0.12, 0.36, 0.88), (0.85, 0.90, 0.96), (0.65, 0.88, 1.0)),
    'EMERALD': ((0.11, 0.68, 0.32), (0.95, 0.80, 0.30), (0.82, 1.0, 0.72)),
    'ROYAL':   ((0.46, 0.16, 0.82), (0.96, 0.77, 0.25), (0.92, 0.74, 1.0)),
}

def update_arena_customization(self, context):
    props = context.scene.gym_arena_props
    primary_col, trim_col, led_col = ARENA_THEMES[props.arena_theme]

    # Update trim and warm/cool LED materials
    m_trim = bpy.data.materials.get("Mat_Trim_Red")
    if m_trim and m_trim.use_nodes:
        bsdf = m_trim.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (*primary_col, 1.0)

    m_gold = bpy.data.materials.get("Mat_Trim_Gold")
    if m_gold and m_gold.use_nodes:
        bsdf = m_gold.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (*trim_col, 1.0)

    m_led = bpy.data.materials.get("Mat_Warm_LED")
    if m_led and m_led.use_nodes:
        bsdf = m_led.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = (*led_col, 1.0)
                bsdf.inputs["Emission Strength"].default_value = 6.5 * props.light_intensity

    # Floor gloss & reflection intensity
    m_floor = bpy.data.materials.get("Mat_Floor_Glossy")
    if m_floor and m_floor.use_nodes:
        bsdf = m_floor.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Roughness"].default_value = max(0.03, 0.42 - 0.35 * props.floor_gloss)
            if "Coat Weight" in bsdf.inputs:
                bsdf.inputs["Coat Weight"].default_value = props.floor_gloss

    # Battle Court scale
    court = bpy.data.objects.get("Battle_Court_Mesh")
    if court:
        court.scale = (props.court_scale, props.court_scale, 1.0)

    # Plant visibility & density
    for obj in bpy.data.objects:
        if obj.name.startswith("Foliage_Cluster_"):
            s = props.plant_scale
            obj.scale = (s, s, s)
            obj.hide_viewport = (s <= 0.05)
            obj.hide_render = (s <= 0.05)

    # Doorway frame visibility (toggle open for isometric/free-roam camera vs doorway view)
    col_door = bpy.data.collections.get("Entrance_Doorway")
    if col_door:
        col_door.hide_viewport = not props.show_doorway_wall
        col_door.hide_render = not props.show_doorway_wall

    # Area lights
    for obj in bpy.data.objects:
        if obj.type == 'LIGHT':
            obj.data.energy = 1600.0 * props.light_intensity

class GymArenaProps(bpy.types.PropertyGroup):
    arena_theme: bpy.props.EnumProperty(
        name="Gym Theme",
        description="Switch gym type color palette",
        items=[
            ('CRIMSON', "Crimson Fire (Original)", "Classic red & warm gold arena"),
            ('COBALT', "Cobalt Water", "Deep blue & silver chrome arena"),
            ('EMERALD', "Emerald Grass", "Vibrant green & gold arena"),
            ('ROYAL', "Royal Psychic", "Amethyst purple & gold arena"),
        ],
        default='CRIMSON', update=update_arena_customization
    )
    court_scale: bpy.props.FloatProperty(
        name="Battle Court Scale", default=1.0, min=0.65, max=1.25, update=update_arena_customization
    )
    floor_gloss: bpy.props.FloatProperty(
        name="Floor Glossiness", default=0.95, min=0.0, max=1.0, update=update_arena_customization
    )
    light_intensity: bpy.props.FloatProperty(
        name="Warm Glow Intensity", default=1.0, min=0.0, max=2.5, update=update_arena_customization
    )
    plant_scale: bpy.props.FloatProperty(
        name="Plant Lushness", default=1.0, min=0.0, max=1.5, update=update_arena_customization
    )
    show_doorway_wall: bpy.props.BoolProperty(
        name="Show Entrance Doorway", default=True, update=update_arena_customization
    )

# -------------------------------------------------------------------------
# 4. MAIN ARENA BUILDER (Doorway Camera + Game-Ready Architecture)
# -------------------------------------------------------------------------
def build_pokemon_arena():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 128
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080

    # Generate high-res packed art textures
    img_floor = create_packed_image("Tex_Floor_Tile", 512, 512, draw_floor_tile_tex)
    img_court = create_packed_image("Tex_Battle_Court", 1024, 640, draw_battle_court_tex)
    img_banner = create_packed_image("Tex_Wall_Banner", 256, 512, draw_banner_tex)
    img_screen = create_packed_image("Tex_Main_Screen", 512, 256, draw_screen_tex)

    # Materials
    m_floor = make_textured_material("Mat_Floor_Glossy", img=img_floor, metallic=0.12, roughness=0.08)
    m_court = make_textured_material("Mat_Battle_Court", img=img_court, metallic=0.05, roughness=0.14)
    m_banner = make_textured_material("Mat_Wall_Banner", img=img_banner, metallic=0.10, roughness=0.35)
    m_screen = make_textured_material("Mat_Main_Screen", img=img_screen, metallic=0.05, roughness=0.18, emission_strength=1.4, use_img_as_emission=True)
    m_satin = make_textured_material("Mat_Wall_Satin", base_color=(0.86, 0.85, 0.89), metallic=0.05, roughness=0.32)
    m_slate = make_textured_material("Mat_Column_Slate", base_color=(0.24, 0.25, 0.29), metallic=0.60, roughness=0.30)
    m_red = make_textured_material("Mat_Trim_Red", base_color=(0.86, 0.11, 0.12), metallic=0.08, roughness=0.25)
    m_gold = make_textured_material("Mat_Trim_Gold", base_color=(0.96, 0.77, 0.25), metallic=0.85, roughness=0.22)
    m_led = make_textured_material("Mat_Warm_LED", base_color=(1.0, 0.90, 0.68), metallic=0.0, roughness=0.15, emission_strength=6.5, emission_color=(1.0, 0.82, 0.48))
    m_pot = make_textured_material("Mat_Planter_White", base_color=(0.94, 0.95, 0.97), metallic=0.05, roughness=0.25)
    m_leaf = make_textured_material("Mat_Plant_Leaf", base_color=(0.20, 0.65, 0.18), metallic=0.0, roughness=0.42)

    # Collections
    root_col = get_or_create_collection("Pokemon_Gym_Arena")
    c_floor = get_or_create_collection("Floor_And_Court", root_col)
    c_door = get_or_create_collection("Entrance_Doorway", root_col)
    c_walls = get_or_create_collection("Arena_Walls_Ceiling", root_col)
    c_decor = get_or_create_collection("Screen_And_Banners", root_col)
    c_lights = get_or_create_collection("Lighting_Fixtures", root_col)
    c_props = get_or_create_collection("Benches_And_Plants", root_col)

    # Blender Z-up coordinates: X width = 16m, Y depth = 14m (-7 back wall to +7 entrance doorway), Z height = 4.4m
    W, D, H = 16.0, 14.0, 4.4

    # 1. Floor & Central Battle Court
    add_uv_box("Arena_Floor_Grid", (0, 0, -0.05), (W, D, 0.10), m_floor, c_floor, uv_scale=(16.0, 14.0), bevel_width=0.0)
    add_uv_box("Battle_Court_Mesh", (0, -0.4, 0.008), (7.6, 4.8, 0.016), m_court, c_floor, uv_scale=(1.0, 1.0), bevel_width=0.003)

    # 2. Entrance Doorway & Red Carpet Runner (at Y = +7.0)
    add_uv_box("Door_Wall_Left", (-5.15, D/2, H/2), (5.7, 0.35, H), m_slate, c_door)
    add_uv_box("Door_Wall_Right", (5.15, D/2, H/2), (5.7, 0.35, H), m_slate, c_door)
    add_uv_box("Door_Lintel_Top", (0, D/2, 4.0), (4.6, 0.35, 0.8), m_slate, c_door)
    add_uv_box("Door_Jamb_Left", (-2.22, D/2 - 0.05, 1.8), (0.18, 0.45, 3.6), m_slate, c_door)
    add_uv_box("Door_Jamb_Right", (2.22, D/2 - 0.05, 1.8), (0.18, 0.45, 3.6), m_slate, c_door)
    add_uv_box("Door_Threshold_Sill", (0, D/2 - 0.25, 0.015), (4.6, 0.70, 0.03), m_slate, c_door)

    cy = D/2 - 1.55
    add_uv_box("Entrance_Carpet_Red", (0, cy, 0.012), (2.28, 2.3, 0.024), m_red, c_door, bevel_width=0.004)
    add_uv_box("Carpet_Curb_Left", (-1.32, cy, 0.018), (0.36, 2.3, 0.036), m_slate, c_door)
    add_uv_box("Carpet_Curb_Right", (1.32, cy, 0.018), (0.36, 2.3, 0.036), m_slate, c_door)
    add_uv_box("Carpet_Gold_L", (-1.04, cy, 0.026), (0.04, 2.22, 0.005), m_gold, c_door, bevel_width=0.001)
    add_uv_box("Carpet_Gold_R", (1.04, cy, 0.026), (0.04, 2.22, 0.005), m_gold, c_door, bevel_width=0.001)
    add_uv_box("Carpet_Gold_Front", (0, cy - 1.11, 0.026), (2.12, 0.04, 0.005), m_gold, c_door, bevel_width=0.001)

    # 3. Perimeter Walls, Columns & Ceiling Grid
    add_uv_box("Wall_Back", (0, -D/2, H/2), (W, 0.2, H), m_satin, c_walls, bevel_width=0.0)
    add_uv_box("Wall_Left", (-W/2, 0, H/2), (0.2, D, H), m_satin, c_walls, bevel_width=0.0)
    add_uv_box("Wall_Right", (W/2, 0, H/2), (0.2, D, H), m_satin, c_walls, bevel_width=0.0)
    add_uv_box("Ceiling_Slab", (0, 0, H), (W, D, 0.2), m_satin, c_walls, bevel_width=0.0)

    # Red accent bands & dark slate trims
    add_uv_box("Band_Back_Low", (0, -D/2 + 0.12, 0.58), (W, 0.06, 0.34), m_red, c_walls)
    add_uv_box("Band_Back_High", (0, -D/2 + 0.12, 3.55), (W, 0.06, 0.28), m_red, c_walls)
    add_uv_box("Band_Left_Low", (-W/2 + 0.12, 0, 0.58), (0.06, D, 0.34), m_red, c_walls)
    add_uv_box("Band_Left_High", (-W/2 + 0.12, 0, 3.55), (0.06, D, 0.28), m_red, c_walls)
    add_uv_box("Band_Right_Low", (W/2 - 0.12, 0, 0.58), (0.06, D, 0.34), m_red, c_walls)
    add_uv_box("Band_Right_High", (W/2 - 0.12, 0, 3.55), (0.06, D, 0.28), m_red, c_walls)

    add_uv_box("Baseboard_Back", (0, -D/2 + 0.13, 0.20), (W, 0.08, 0.40), m_slate, c_walls)
    add_uv_box("Soffit_Back", (0, -D/2 + 0.16, 4.05), (W, 0.16, 0.70), m_slate, c_walls)
    add_uv_box("Baseboard_Left", (-W/2 + 0.13, 0, 0.20), (0.08, D, 0.40), m_slate, c_walls)
    add_uv_box("Soffit_Left", (-W/2 + 0.16, 0, 4.05), (0.16, D, 0.70), m_slate, c_walls)
    add_uv_box("Baseboard_Right", (W/2 - 0.13, 0, 0.20), (0.08, D, 0.40), m_slate, c_walls)
    add_uv_box("Soffit_Right", (W/2 - 0.16, 0, 4.05), (0.16, D, 0.70), m_slate, c_walls)

    # Ceiling red grid stripes
    add_uv_box("Ceil_Red_L", (-4.2, 0, H - 0.11), (1.3, D, 0.03), m_red, c_walls, bevel_width=0.002)
    add_uv_box("Ceil_Red_R", (4.2, 0, H - 0.11), (1.3, D, 0.03), m_red, c_walls, bevel_width=0.002)
    add_uv_box("Ceil_Red_Back", (0, -3.5, H - 0.11), (W, 1.1, 0.03), m_red, c_walls, bevel_width=0.002)
    add_uv_box("Ceil_Red_Front", (0, 1.5, H - 0.11), (W, 1.1, 0.03), m_red, c_walls, bevel_width=0.002)

    # Columns
    for cx in [-7.6, -4.4, -2.75, 2.75, 4.4, 7.6]:
        add_uv_box(f"Col_Back_{cx}", (cx, -D/2 + 0.20, 2.1), (0.34, 0.24, 3.8), m_slate, c_walls)
        add_uv_box(f"Col_Back_Cap_{cx}", (cx, -D/2 + 0.22, 3.72), (0.42, 0.28, 0.24), m_slate, c_walls)
    for cy in [-6.5, -3.6, 0.2, 3.8]:
        add_uv_box(f"Col_Left_{cy}", (-W/2 + 0.20, cy, 2.1), (0.24, 0.34, 3.8), m_slate, c_walls)
        add_uv_box(f"Col_Right_{cy}", (W/2 - 0.20, cy, 2.1), (0.24, 0.34, 3.8), m_slate, c_walls)

    # 4. Main Screen & Textured Wall Banners
    add_uv_box("Main_Screen_Bezel", (0, -D/2 + 0.16, 2.42), (4.1, 0.14, 1.75), m_slate, c_decor, bevel_width=0.015)
    add_uv_box("Main_Screen_Display", (0, -D/2 + 0.22, 2.42), (3.84, 0.04, 1.50), m_screen, c_decor, bevel_width=0.004)

    for bx in [-3.58, 3.58]:
        add_uv_box(f"Banner_Back_{bx}", (bx, -D/2 + 0.16, 2.10), (1.15, 0.04, 2.55), m_banner, c_decor, bevel_width=0.004)
    for by in [-5.05, 2.0]:
        add_uv_box(f"Banner_Left_{by}", (-W/2 + 0.16, by, 2.10), (0.04, 1.15, 2.55), m_banner, c_decor, bevel_width=0.004)
        add_uv_box(f"Banner_Right_{by}", (W/2 - 0.16, by, 2.10), (0.04, 1.15, 2.55), m_banner, c_decor, bevel_width=0.004)

    # 5. Wall Sconces & Recessed Ceiling Lights
    for sx in [-2.35, 2.35]:
        add_uv_box(f"Sconce_Tall_Frame_{sx}", (sx, -D/2 + 0.15, 2.35), (0.36, 0.06, 1.42), m_gold, c_lights)
        add_uv_box(f"Sconce_Tall_Glow_{sx}", (sx, -D/2 + 0.18, 2.35), (0.24, 0.05, 1.28), m_led, c_lights)
    for sx in [-5.8, 5.8]:
        add_uv_box(f"Sconce_Back_Frame_{sx}", (sx, -D/2 + 0.15, 2.35), (0.56, 0.06, 0.88), m_gold, c_lights)
        add_uv_box(f"Sconce_Back_Glow_{sx}", (sx, -D/2 + 0.18, 2.35), (0.42, 0.05, 0.74), m_led, c_lights)
    for sy in [-1.7, 4.9]:
        add_uv_box(f"Sconce_Left_Frame_{sy}", (-W/2 + 0.15, sy, 2.35), (0.06, 0.56, 0.88), m_gold, c_lights)
        add_uv_box(f"Sconce_Left_Glow_{sy}", (-W/2 + 0.18, sy, 2.35), (0.05, 0.42, 0.74), m_led, c_lights)
        add_uv_box(f"Sconce_Right_Frame_{sy}", (W/2 - 0.15, sy, 2.35), (0.06, 0.56, 0.88), m_gold, c_lights)
        add_uv_box(f"Sconce_Right_Glow_{sy}", (W/2 - 0.18, sy, 2.35), (0.05, 0.42, 0.74), m_led, c_lights)

    for cx in [-5.8, -2.0, 2.0, 5.8]:
        for cy in [-4.8, -1.0, 3.0]:
            add_uv_box(f"Ceil_Light_Frame_{cx}_{cy}", (cx, cy, H - 0.13), (0.86, 0.68, 0.05), m_gold, c_lights)
            add_uv_box(f"Ceil_Light_Glow_{cx}_{cy}", (cx, cy, H - 0.15), (0.74, 0.56, 0.05), m_led, c_lights)

    # 6. Benches, Floor Light-Boxes & Potted Plants
    for bx in [-5.8, 5.8]:
        add_uv_box(f"Bench_Back_{bx}", (bx, -D/2 + 0.46, 0.44), (1.85, 0.54, 0.10), m_slate, c_props, bevel_width=0.015)
        add_uv_box(f"Bench_Back_LegL_{bx}", (bx - 0.80, -D/2 + 0.46, 0.22), (0.10, 0.48, 0.44), m_slate, c_props)
        add_uv_box(f"Bench_Back_LegR_{bx}", (bx + 0.80, -D/2 + 0.46, 0.22), (0.10, 0.48, 0.44), m_slate, c_props)
    for sy in [-1.7, 3.8]:
        for side_x in [-W/2 + 0.46, W/2 - 0.46]:
            add_uv_box(f"Bench_Side_{side_x:.1f}_{sy}", (side_x, sy, 0.44), (0.54, 1.85, 0.10), m_slate, c_props, bevel_width=0.015)
            add_uv_box(f"Bench_Side_LegF_{side_x:.1f}_{sy}", (side_x, sy - 0.80, 0.22), (0.48, 0.10, 0.44), m_slate, c_props)
            add_uv_box(f"Bench_Side_LegB_{side_x:.1f}_{sy}", (side_x, sy + 0.80, 0.22), (0.48, 0.10, 0.44), m_slate, c_props)

    for side_x in [-W/2 + 0.46, W/2 - 0.46]:
        add_uv_box(f"Floor_LightBox_{side_x:.1f}", (side_x, 5.15, 0.22), (0.56, 0.72, 0.44), m_slate, c_props)
        add_uv_box(f"Floor_LightBox_Top_{side_x:.1f}", (side_x, 5.15, 0.45), (0.44, 0.60, 0.03), m_led, c_props)

    for idx, (px, py) in enumerate([(-7.15, -6.15), (7.15, -6.15), (-7.25, 5.85), (7.25, 5.85)]):
        add_planter_pot(f"Planter_Pot_{idx+1}", (px, py, 0.33), m_pot, c_props)
        f_root = bpy.data.objects.new(f"Foliage_Cluster_{idx+1}", None)
        f_root.location = (px, py, 0.66)
        link_obj(f_root, c_props)
        for k in range(14):
            ang = k * (2 * math.pi / 14.0)
            lx = math.cos(ang) * 0.24
            ly = math.sin(ang) * 0.24
            lz = 0.12 + (k % 3) * 0.15
            leaf = add_uv_box(f"Leaf_{idx+1}_{k}", (lx, ly, lz), (0.44, 0.15, 0.025), m_leaf, c_props, bevel_width=0.004)
            leaf.rotation_euler = Euler((0.0, -0.35, ang), 'XYZ')
            leaf.parent = f_root

    # 7. Entrance Doorway Camera & Warm Key Lighting (Matches reference view!)
    bpy.ops.object.camera_add(location=(0.0, 6.95, 1.82))
    cam = bpy.context.active_object
    cam.name = "Doorway_Camera"
    cam.data.lens = 24.0
    direction = (Vector((0.0, -2.0, 1.55)) - cam.location).normalized()
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam

    bpy.ops.object.light_add(type='AREA', location=(0.0, 0.0, 4.1))
    key_light = bpy.context.active_object
    key_light.name = "Arena_Warm_Ceiling_Fill"
    key_light.data.energy = 1600.0
    key_light.data.color = (1.0, 0.90, 0.76)
    key_light.data.shape = 'RECTANGLE'
    key_light.data.size = 11.0
    key_light.data.size_y = 9.0

# -------------------------------------------------------------------------
# 5. OPERATORS & SIDEBAR UI PANEL (Rebuild + 1-Click Web Game GLB Export)
# -------------------------------------------------------------------------
class GYM_OT_RebuildArena(bpy.types.Operator):
    bl_idname = "gym.rebuild_arena_v2"
    bl_label = "Build / Reset Arena"
    bl_description = "Build the high-quality Pokemon Gym Arena with packed art textures"

    def execute(self, context):
        build_pokemon_arena()
        update_arena_customization(self, context)
        return {'FINISHED'}

class GYM_OT_ExportWebGLB(bpy.types.Operator):
    bl_idname = "gym.export_web_glb"
    bl_label = "Export Web-Game .GLB"
    bl_description = "Export current customized arena as a browser-ready .glb file (Three.js / Babylon.js / PlayCanvas)"
    filepath: bpy.props.StringProperty(subtype="FILE_PATH", default="Pokemon_Gym_Arena_WebGame.glb")

    def invoke(self, context, event):
        context.window_manager.fileselect_add(self)
        return {'RUNNING_MODAL'}

    def execute(self, context):
        out_path = self.filepath if self.filepath.lower().endswith(".glb") else self.filepath + ".glb"
        bpy.ops.export_scene.gltf(
            filepath=out_path,
            export_format='GLB',
            use_selection=False,
            export_cameras=True,
            export_lights=True,
            export_apply=True
        )
        self.report({'INFO'}, f"Exported browser-game GLB: {out_path}")
        return {'FINISHED'}

class GYM_PT_ArenaStudioPanel(bpy.types.Panel):
    bl_label = "Gym Arena Studio"
    bl_idname = "GYM_PT_arena_studio_v2"
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Gym Arena'

    def draw(self, context):
        layout = self.layout
        props = context.scene.gym_arena_props
        layout.operator("gym.rebuild_arena_v2", icon='MOD_BUILD')
        layout.separator()
        layout.prop(props, "arena_theme")
        layout.prop(props, "court_scale")
        layout.prop(props, "floor_gloss")
        layout.prop(props, "light_intensity")
        layout.prop(props, "plant_scale")
        layout.prop(props, "show_doorway_wall")
        layout.separator()
        layout.operator("gym.export_web_glb", icon='EXPORT')

classes = (GymArenaProps, GYM_OT_RebuildArena, GYM_OT_ExportWebGLB, GYM_PT_ArenaStudioPanel)

def register():
    for cls in classes:
        bpy.utils.register_class(cls)
    bpy.types.Scene.gym_arena_props = bpy.props.PointerProperty(type=GymArenaProps)

def unregister():
    del bpy.types.Scene.gym_arena_props
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)

if __name__ == "__main__":
    register()
    build_pokemon_arena()
