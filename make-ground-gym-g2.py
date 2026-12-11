import bpy
import math
import os
import re
from mathutils import Vector

OUT = os.path.dirname(os.path.abspath(__file__))

def clear_scene():
    if not bpy.app.background:
        raise RuntimeError('Run make-ground-gym-g2.py in Blender background mode so it cannot reset an open user scene.')
    bpy.ops.wm.read_factory_settings(use_empty=True)

def decorate_metadata(obj, name, collection):
    feature = {'Battle_Mat': 'battlefield', 'Wall_Banners': 'banner', 'Benches': 'furniture', 'Potted_Plants': 'plant'}.get(collection.name, 'architecture')
    obj['feature'] = feature
    if feature == 'furniture':
        obj['variant'] = 'seat' if name.startswith('Bench_Side_') else 'bench'
    patterns = {
        'furniture': r'Bench_(?:Cushion|Frame|Leg)_(-?\d+(?:\.\d+)?)',
        'seat': r'Bench_Side_(?:Top|Base)_(-?\d+(?:\.\d+)?)',
        'plant': r'(?:Planter|Leaf)_(-?\d+(?:\.\d+)?)',
        'banner': r'Banner_(?:Bar|Cloth|Stripe|Emblem)_(-?\d+(?:\.\d+)?)'
    }
    pattern = patterns.get('seat' if name.startswith('Bench_Side_') else feature)
    match = re.match(pattern, name) if pattern else None
    if match:
        number = match.group(1).replace('-', 'm').replace('.', '_')
        obj['editGroup'] = ('seat' if feature == 'furniture' and name.startswith('Bench_Side_') else feature) + '-' + number

def get_or_create_collection(name, parent=None):
    if name in bpy.data.collections:
        return bpy.data.collections[name]
    col = bpy.data.collections.new(name)
    if parent is None:
        bpy.context.scene.collection.children.link(col)
    else:
        parent.children.link(col)
    return col

def make_material(name, base_color, metallic=0.1, roughness=0.5, emission_color=None, emission_strength=0.0):
    if name in bpy.data.materials:
        return bpy.data.materials[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base_color, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = roughness
        if emission_color and emission_strength > 0:
            # Compatible with Blender 3.x and 4.x
            if "Emission Color" in bsdf.inputs:
                bsdf.inputs["Emission Color"].default_value = (*emission_color, 1.0)
                bsdf.inputs["Emission Strength"].default_value = emission_strength
            elif "Emission" in bsdf.inputs:
                bsdf.inputs["Emission"].default_value = (*emission_color, 1.0)
                if "Emission Strength" in bsdf.inputs:
                    bsdf.inputs["Emission Strength"].default_value = emission_strength
    return mat

def add_box(name, loc, size, mat, col):
    # Note: Input coordinates are in Blender Z-up (x, y_depth, z_height)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    decorate_metadata(obj, name, col)
    return obj

def add_cylinder(name, loc, radius, depth, mat, col, rot_euler=(0, 0, 0), vertices=36):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=loc, rotation=rot_euler)
    obj = bpy.context.active_object
    obj.name = name
    obj.data.materials.append(mat)
    for c in list(obj.users_collection):
        c.objects.unlink(obj)
    col.objects.link(obj)
    decorate_metadata(obj, name, col)
    return obj

def build_gym_room():
    clear_scene()
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'

    # Pure white world background (#FFFFFF)
    world = bpy.data.worlds.new("White_World")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (1.0, 1.0, 1.0, 1.0)
        bg.inputs[1].default_value = 1.0

    # Collections matching the outliner hierarchy
    col_base = get_or_create_collection("Room_Base")
    col_mat = get_or_create_collection("Battle_Mat")
    col_banners = get_or_create_collection("Wall_Banners")
    col_cols = get_or_create_collection("Columns")
    col_benches = get_or_create_collection("Benches")
    col_plants = get_or_create_collection("Potted_Plants")

    # Materials
    m_floor = make_material("GymFloor", (0.86, 0.88, 0.90), metallic=0.05, roughness=0.35)
    m_grout = make_material("Floor_Grout", (0.55, 0.58, 0.62), metallic=0.0, roughness=0.7)
    m_white = make_material("WallFinish", (0.91, 0.92, 0.94), metallic=0.0, roughness=0.55)
    m_dark = make_material("Wall_Dark_Trim", (0.16, 0.18, 0.21), metallic=0.25, roughness=0.45)
    m_shell = make_material("Cutaway_Concrete", (0.80, 0.81, 0.83), metallic=0.0, roughness=0.75)
    m_red = make_material("Gym_Red", (0.88, 0.19, 0.17), metallic=0.05, roughness=0.4)
    m_court = make_material("CourtSurface", (0.88, 0.19, 0.17), metallic=0.05, roughness=0.34)
    m_border = make_material("Battlefield Border", (0.24, 0.27, 0.32), metallic=0.42, roughness=0.3)
    m_lines = make_material("Battlefield Markings", (0.97, 0.98, 0.99), metallic=0.05, roughness=0.3)
    m_medallion = make_material("Battlefield Medallion Dark", (0.24, 0.27, 0.32), metallic=0.55, roughness=0.25)
    m_medallion_red = make_material("Battlefield Medallion Red", (0.88, 0.19, 0.17), metallic=0.18, roughness=0.22)
    m_medallion_white = make_material("Battlefield Medallion White", (0.97, 0.98, 0.99), metallic=0.12, roughness=0.24)
    m_banner = make_material("Banner Red Cloth", (0.88, 0.19, 0.17), metallic=0.05, roughness=0.5)
    m_stripe = make_material("Banner_Red_Stripe", (0.76, 0.13, 0.12), metallic=0.05, roughness=0.5)
    m_silver = make_material("Brushed_Silver", (0.64, 0.67, 0.72), metallic=0.75, roughness=0.28)
    m_steel = make_material("Dark_Steel_Frame", (0.24, 0.27, 0.32), metallic=0.65, roughness=0.35)
    m_led = make_material("Cool White Luminous Glass", (1.0, 1.0, 1.0), metallic=0.0, roughness=0.2, emission_color=(1.0, 1.0, 1.0), emission_strength=4.5)
    m_screen = make_material("Screen_Red_Glow", (0.94, 0.25, 0.22), metallic=0.05, roughness=0.25, emission_color=(0.95, 0.22, 0.20), emission_strength=1.4)
    m_emblem_w = make_material("Emblem_White", (0.97, 0.98, 0.99), metallic=0.05, roughness=0.3, emission_color=(1.0, 1.0, 1.0), emission_strength=0.6)
    m_cushion = make_material("Bench_Cushion_Dark", (0.20, 0.22, 0.25), metallic=0.05, roughness=0.65)
    m_planter = make_material("Planter_Box", (0.78, 0.80, 0.82), metallic=0.1, roughness=0.5)
    m_leaf = make_material("Plant_Leaf_Green", (0.20, 0.56, 0.22), metallic=0.0, roughness=0.55)

    # Room dimensions (Blender Z-up: X width, Y depth [-5 back to +5 front], Z height)
    W, D, H, TH = 14.0, 10.0, 4.2, 0.35

    # 1. Room Base & Floor Grid
    add_box("Floor_Subbase", (0, 0, -0.18), (W + 2*TH, D + 2*TH, 0.32), m_grout, col_base)
    for ix in range(14):
        for iy in range(10):
            tx = -W/2 + (ix + 0.5)
            ty = -D/2 + (iy + 0.5)
            add_box(f"Tile_{ix}_{iy}", (tx, ty, -0.02), (0.985, 0.985, 0.04), m_floor, col_base)

    # Cutaway Outer Walls
    add_box("Shell_Back", (0, -D/2 - TH/2, H/2 - 0.17), (W + 2*TH, TH, H + 0.34), m_shell, col_base)
    add_box("Shell_Left", (-W/2 - TH/2, 0, H/2 - 0.17), (TH, D, H + 0.34), m_shell, col_base)
    add_box("Shell_Right_Back", (W/2 + TH/2, -D/2 + 1.4, H/2 - 0.17), (TH, 2.8, H + 0.34), m_shell, col_base)
    add_box("Shell_Right_Low", (W/2 + TH/2, 1.4, 0.55 - 0.17), (TH, D - 2.8, 1.1 + 0.34), m_shell, col_base)
    add_box("Shell_Front_Curb", (0, D/2 + TH/2, 0.08), (W + 2*TH, TH, 0.52), m_shell, col_base)

    # Interior Wall Panels & Red Bands
    add_box("Wall_Back_White", (0, -D/2 + 0.03, 2.15), (W, 0.06, 2.7), m_white, col_base)
    add_box("Wall_Left_White", (-W/2 + 0.03, 0, 2.15), (0.06, D, 2.7), m_white, col_base)
    add_box("Wall_Right_White", (W/2 - 0.03, -D/2 + 1.35, 2.15), (0.06, 2.7, 2.7), m_white, col_base)

    add_box("Trim_Back_Base", (0, -D/2 + 0.04, 0.20), (W, 0.08, 0.40), m_dark, col_base)
    add_box("Trim_Back_Top", (0, -D/2 + 0.06, 3.85), (W, 0.12, 0.70), m_dark, col_base)
    add_box("Trim_Left_Base", (-W/2 + 0.04, 0, 0.20), (0.08, D, 0.40), m_dark, col_base)
    add_box("Trim_Left_Top", (-W/2 + 0.06, 0, 3.85), (0.12, D, 0.70), m_dark, col_base)
    add_box("Trim_Right_Base", (W/2 - 0.04, 0, 0.20), (0.08, D, 0.40), m_dark, col_base)
    add_box("Trim_Right_Top", (W/2 - 0.06, -D/2 + 1.35, 3.85), (0.12, 2.7, 0.70), m_dark, col_base)

    add_box("Band_Back_Low", (0, -D/2 + 0.05, 0.58), (W, 0.10, 0.36), m_red, col_base)
    add_box("Band_Back_High", (0, -D/2 + 0.05, 3.36), (W, 0.10, 0.28), m_red, col_base)
    add_box("Band_Left_Low", (-W/2 + 0.05, 0, 0.58), (0.10, D, 0.36), m_red, col_base)
    add_box("Band_Left_High", (-W/2 + 0.05, 0, 3.36), (0.10, D, 0.28), m_red, col_base)
    add_box("Band_Right_Low", (W/2 - 0.05, 0, 0.58), (0.10, D, 0.36), m_red, col_base)
    add_box("Band_Right_High", (W/2 - 0.05, -D/2 + 1.35, 3.36), (0.10, 2.7, 0.28), m_red, col_base)

    # Roof Soffits & Ceiling LEDs
    add_box("Soffit_Back", (0, -D/2 + 0.35, H - 0.08), (W, 0.70, 0.16), m_dark, col_base)
    add_box("Soffit_Left", (-W/2 + 0.35, 0, H - 0.08), (0.70, D, 0.16), m_dark, col_base)
    for bx in [-5.6, -3.5, -1.4, 1.4, 3.5, 5.6]:
        add_box(f"Beam_Back_{bx}", (bx, -D/2 + 0.42, H - 0.04), (0.24, 0.84, 0.22), m_dark, col_base)
    for bx in [-4.55, -2.45, 0.0, 2.45, 4.55]:
        add_box(f"LED_Back_{bx}", (bx, -D/2 + 0.35, H - 0.17), (1.5, 0.32, 0.03), m_led, col_base)
    for by in [-3.6, -1.2, 1.2, 3.6]:
        add_box(f"Beam_Left_{by}", (-W/2 + 0.42, by, H - 0.04), (0.84, 0.24, 0.22), m_dark, col_base)
    for by in [-2.4, 0.0, 2.4]:
        add_box(f"LED_Left_{by}", (-W/2 + 0.35, by, H - 0.17), (0.32, 1.6, 0.03), m_led, col_base)

    # 2. Battle Mat
    my, mw, md = 0.75, 6.2, 4.0
    add_box("Mat_Surface", (0, my, 0.02), (mw, md, 0.04), m_court, col_mat)
    add_box("Mat_Frame_N", (0, my - md/2 - 0.08, 0.025), (mw + 0.24, 0.10, 0.05), m_border, col_mat)
    add_box("Mat_Frame_S", (0, my + md/2 + 0.08, 0.025), (mw + 0.24, 0.10, 0.05), m_border, col_mat)
    add_box("Mat_Frame_W", (-mw/2 - 0.08, my, 0.025), (0.10, md + 0.06, 0.05), m_border, col_mat)
    add_box("Mat_Frame_E", (mw/2 + 0.08, my, 0.025), (0.10, md + 0.06, 0.05), m_border, col_mat)

    iw, id_ = mw - 0.38, md - 0.38
    add_box("Mat_Line_N", (0, my - id_/2, 0.043), (iw + 0.055, 0.055, 0.008), m_lines, col_mat)
    add_box("Mat_Line_S", (0, my + id_/2, 0.043), (iw + 0.055, 0.055, 0.008), m_lines, col_mat)
    add_box("Mat_Line_W", (-iw/2, my, 0.043), (0.055, id_, 0.008), m_lines, col_mat)
    add_box("Mat_Line_E", (iw/2, my, 0.043), (0.055, id_, 0.008), m_lines, col_mat)
    add_box("Mat_Center_N", (0, my - (id_/4 + 0.34), 0.043), (0.055, id_/2 - 0.68, 0.008), m_lines, col_mat)
    add_box("Mat_Center_S", (0, my + (id_/4 + 0.34), 0.043), (0.055, id_/2 - 0.68, 0.008), m_lines, col_mat)
    add_cylinder("Mat_Medallion_Outer", (0, my, 0.065), 0.54, 0.05, m_medallion, col_mat, vertices=48)
    add_cylinder("Mat_Medallion_Red", (0, my, 0.068), 0.44, 0.052, m_medallion_red, col_mat, vertices=48)
    add_cylinder("Mat_Medallion_Button", (0, my, 0.072), 0.14, 0.056, m_medallion_white, col_mat, vertices=32)

    # 3. Columns & Sconces
    for cx in [-5.8, -4.1, -2.4, 2.4, 4.1, 5.8]:
        add_box(f"Col_Back_L_{cx}", (cx - 0.07, -D/2 + 0.14, 1.92), (0.11, 0.22, 3.55), m_silver, col_cols)
        add_box(f"Col_Back_R_{cx}", (cx + 0.07, -D/2 + 0.14, 1.92), (0.11, 0.22, 3.55), m_silver, col_cols)
        add_box(f"Col_Back_Core_{cx}", (cx, -D/2 + 0.11, 1.92), (0.06, 0.16, 3.55), m_steel, col_cols)
    for sx in [-2.12, 2.12]:
        add_box(f"Sconce_Back_{sx}", (sx, -D/2 + 0.11, 2.15), (0.11, 0.05, 0.84), m_led, col_cols)

    for cy in [-3.6, -1.2, 1.2, 3.6]:
        add_box(f"Col_Left_F_{cy}", (-W/2 + 0.14, cy - 0.07, 1.92), (0.22, 0.11, 3.55), m_silver, col_cols)
        add_box(f"Col_Left_B_{cy}", (-W/2 + 0.14, cy + 0.07, 1.92), (0.22, 0.11, 3.55), m_silver, col_cols)
        add_box(f"Col_Left_Core_{cy}", (-W/2 + 0.11, cy, 1.92), (0.16, 0.06, 3.55), m_steel, col_cols)
    for ly in [-2.4, 0.0, 2.4]:
        add_box(f"Sconce_Left_Frame_{ly}", (-W/2 + 0.08, ly, 1.75), (0.08, 0.22, 0.72), m_steel, col_cols)
        add_box(f"Sconce_Left_LED_{ly}", (-W/2 + 0.11, ly, 1.75), (0.05, 0.12, 0.60), m_led, col_cols)

    # 4. Banners & Main Screen
    for bx in [-4.95, -3.25, 3.25, 4.95]:
        by = -D/2 + 0.11
        add_box(f"Banner_Bar_{bx}", (bx, by, 3.12), (0.96, 0.08, 0.06), m_steel, col_banners)
        add_box(f"Banner_Cloth_{bx}", (bx, by, 2.22), (0.84, 0.03, 1.72), m_banner, col_banners)
        for off in [-0.26, 0.0, 0.26]:
            add_box(f"Banner_Stripe_{bx}_{off}", (bx + off, by + 0.005, 2.22), (0.11, 0.032, 1.72), m_stripe, col_banners)
        add_cylinder(f"Banner_Emblem_{bx}", (bx, by + 0.025, 2.30), 0.18, 0.015, m_emblem_w, col_banners, rot_euler=(math.radians(90), 0, 0))

    add_box("Screen_Bezel", (0, -D/2 + 0.14, 2.68), (3.73, 0.12, 1.60), m_steel, col_banners)
    add_box("Screen_Display", (0, -D/2 + 0.185, 2.68), (3.55, 0.04, 1.42), m_screen, col_banners)
    add_cylinder("Screen_Logo_Outer", (0, -D/2 + 0.21, 2.68), 0.48, 0.015, m_steel, col_banners, rot_euler=(math.radians(90), 0, 0), vertices=48)
    add_cylinder("Screen_Logo_Inner", (0, -D/2 + 0.215, 2.68), 0.42, 0.015, m_emblem_w, col_banners, rot_euler=(math.radians(90), 0, 0), vertices=48)

    # 5. Benches
    for bx, by in [(-5.1, -3.7), (5.1, -3.7)]:
        add_box(f"Bench_Cushion_{bx}", (bx, by, 0.42), (1.45, 0.58, 0.11), m_cushion, col_benches)
        add_box(f"Bench_Frame_{bx}", (bx, by, 0.34), (1.39, 0.52, 0.06), m_silver, col_benches)
        for lx in [bx - 0.60, bx + 0.60]:
            for ly in [by - 0.19, by + 0.19]:
                add_box(f"Bench_Leg_{bx}_{lx}_{ly}", (lx, ly, 0.16), (0.06, 0.06, 0.32), m_silver, col_benches)

    for bx, by in [(-6.25, 1.3), (6.25, 1.3)]:
        add_box(f"Bench_Side_Top_{bx}", (bx, by, 0.42), (0.62, 1.45, 0.09), m_white, col_benches)
        add_box(f"Bench_Side_Base_{bx}", (bx, by, 0.34), (0.56, 1.39, 0.07), m_silver, col_benches)

    # 6. Potted Plants
    for px, py in [(-5.1, -4.45), (5.1, -4.45)]:
        add_box(f"Planter_{px}", (px, py, 0.24), (0.72, 0.46, 0.48), m_planter, col_plants)
        for k in range(12):
            ang = k * (2 * math.pi / 12.0)
            lx = px + math.cos(ang) * 0.22
            ly = py + math.sin(ang) * 0.18
            bpy.ops.mesh.primitive_cube_add(size=1.0, location=(lx, ly, 0.58), rotation=(0.35, 0.2, ang))
            leaf = bpy.context.active_object
            leaf.name = f"Leaf_{px}_{k}"
            leaf.scale = (0.45, 0.12, 0.02)
            bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
            leaf.data.materials.append(m_leaf)
            for c in list(leaf.users_collection):
                c.objects.unlink(leaf)
            col_plants.objects.link(leaf)
            decorate_metadata(leaf, leaf.name, col_plants)

    # Straight-on entrance camera with a small downward pitch.
    bpy.ops.object.camera_add(location=(0, 15.5, 5.3))
    cam = bpy.context.active_object
    cam.name = "G2_Resting_Camera"
    cam.data.lens = 48
    direction = Vector((0, 0, 1.5)) - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam

    bpy.ops.object.camera_add(location=(0, 0, 18))
    overhead = bpy.context.active_object
    overhead.name = "G2_Overhead_Editor_Camera"
    overhead.data.type = 'ORTHO'
    overhead.data.ortho_scale = 19
    overhead.rotation_euler = (0, 0, 0)
    overhead['feature'] = 'editor-camera'

    bpy.ops.object.light_add(type='AREA', location=(4.0, 5.0, 7.5))
    light = bpy.context.active_object
    light.name = "Light"
    light.data.energy = 1200
    light.data.size = 6.0
    light.rotation_euler = (math.radians(-25), math.radians(20), 0)

    # Save the editable Blender source and a web-ready GLB beside this script.
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 1200
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = os.path.join(OUT, 'ground-gym-g2-model-preview.png')
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_percentage = 65
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'ground-gym-g2.blend'))
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'ground-gym-g2.glb'), export_format='GLB', export_extras=True, export_cameras=True, export_lights=True, export_apply=True)
    print('Created ground-gym-g2.blend and ground-gym-g2.glb')

if __name__ == "__main__":
    build_gym_room()
