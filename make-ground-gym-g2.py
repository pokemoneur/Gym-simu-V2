import bpy
import math
import sys
import os
import shutil
from mathutils import Vector

OUT = os.path.dirname(os.path.abspath(__file__))

def material(name, color, roughness=.35, metallic=0.0, emission=None, emission_strength=0.0, clearcoat=0.0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = clearcoat
        bsdf.inputs['Coat Roughness'].default_value = .18
    if emission:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    return mat

def cube(name, loc, size, mat, bevel=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.name = name
    obj.dimensions = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new('Soft machined edges', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod.profile = .5
        normal = obj.modifiers.new('Weighted corner normals', 'WEIGHTED_NORMAL')
        bpy.context.view_layer.objects.active = obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bpy.ops.object.modifier_apply(modifier=normal.name)
    return obj

def join(name, objects):
    objects = [o for o in objects if o and o.name in bpy.context.scene.objects]
    if len(objects) == 1:
        objects[0].name = name
        return objects[0]
    if not objects:
        return None
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    objects[0].name = name
    return objects[0]

def feature_tag(objects, feature, value=None):
    for obj in objects:
        if not obj:
            continue
        obj['feature'] = feature
        if value is not None:
            obj['variant'] = value
    return objects

def area_light(name, loc, power, color, size, target):
    data = bpy.data.lights.new(name, 'AREA')
    data.energy = power
    data.color = color
    data.shape = 'RECTANGLE'
    data.size = size
    data.size_y = size * .72
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()
    return obj

def disk_half(name, x, y, z, radius, upper, mat, vertical=False):
    # Fan mesh with its face in XY (floor) or XZ (wall/sign).
    steps = 36
    start, end = (0, math.pi) if upper else (math.pi, 2 * math.pi)
    verts = [(x, y, z)]
    for i in range(steps + 1):
        a = start + (end - start) * i / steps
        px, py = x + radius * math.cos(a), z + radius * math.sin(a)
        verts.append((px, y, py) if vertical else (px, y + radius * math.sin(a), z))
    faces = [(0, i + 1, i + 2) for i in range(steps)]
    mesh = bpy.data.meshes.new(name + ' mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj

def ring(name, loc, major, minor, mat, vertical=False):
    bpy.ops.mesh.primitive_torus_add(major_radius=major, minor_radius=minor, major_segments=64, minor_segments=12, location=loc)
    obj = bpy.context.object
    obj.name = name
    if vertical:
        obj.rotation_euler[0] = math.pi / 2
    obj.data.materials.append(mat)
    return obj

def ball_mark(name, x, y, z, radius, vertical=False):
    disk_half(name + ' red', x, y, z, radius, True, red, vertical)
    disk_half(name + ' ivory', x, y - .002 if vertical else y, z, radius, False, ivory, vertical)
    if vertical:
        ring(name + ' outline', (x, y - .015, z), radius, radius * .075, charcoal, True)
        cube(name + ' center bar', (x, y - .025, z), (radius * 1.98, radius * .12, radius * .13), charcoal, radius * .035)
        ring(name + ' center ring', (x, y - .04, z), radius * .25, radius * .075, charcoal, True)
        disk_half(name + ' center button', x, y - .052, z, radius * .17, True, ivory, True)
    else:
        ring(name + ' outline', (x, y, z + .012), radius, radius * .075, charcoal)
        cube(name + ' center bar', (x, y, z + .025), (radius * 1.98, radius * .12, radius * .13), charcoal, radius * .035)
        ring(name + ' center ring', (x, y, z + .04), radius * .25, radius * .075, charcoal)
        disk_half(name + ' center button', x, y, z + .055, radius * .17, True, ivory)

def leaf(name, center, length, width, angle, mat):
    # Curved, pointed leaf strip with a raised center vein.
    verts = [(-width * .5, 0, 0), (width * .5, 0, 0),
             (-width * .37, length * .35, length * .07), (width * .37, length * .35, length * .07),
             (0, length, length * .015), (0, length * .35, length * .18)]
    faces = [(0, 2, 5), (2, 4, 5), (5, 4, 3), (5, 3, 1)]
    mesh = bpy.data.meshes.new(name + ' mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = center
    obj.rotation_euler[2] = angle
    obj.modifiers.new('Leaf normals', 'WEIGHTED_NORMAL')
    return obj

def plant(name, x, y, scale=1.0):
    pot = cube(name + ' Planter', (x, y, .43 * scale), (.9 * scale, .9 * scale, .82 * scale), porcelain, .08 * scale)
    soil_obj = cube(name + ' Soil', (x, y, .86 * scale), (.72 * scale, .72 * scale, .07 * scale), soil)
    leaves = []
    for tier, count in [(0, 8), (1, 7), (2, 5)]:
        base = .9 * scale + tier * .43 * scale
        for i in range(count):
            angle = 2 * math.pi * i / count + tier * .29
            length = (1.25 - tier * .12) * scale
            cx = x + math.cos(angle) * (.25 + tier * .06) * scale
            cy = y + math.sin(angle) * (.25 + tier * .06) * scale
            leaves.append(leaf(name + ' Leaf', (cx, cy, base), length, .32 * scale, angle,
                               foliage[(i + tier) % len(foliage)]))
    return pot, soil_obj, leaves

def banner(name, x, y, top, width, height):
    # Fabric with subtle folds, hung on the back wall facing the entrance.
    cols, rows = 12, 14
    verts, faces = [], []
    for row in range(rows + 1):
        v = row / rows
        for col in range(cols + 1):
            u = col / cols
            fold = math.sin(u * math.pi * 6) * .035
            verts.append((x + (u - .5) * width, y - fold, top - v * height))
    for row in range(rows):
        for col in range(cols):
            a = row * (cols + 1) + col
            faces.append((a, a + 1, a + cols + 2, a + cols + 1))
    mesh = bpy.data.meshes.new(name + ' cloth mesh')
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(banner_red)
    mesh.materials.append(banner_gold)
    obj = bpy.data.objects.new(name + ' Banner', mesh)
    bpy.context.collection.objects.link(obj)
    obj['feature'] = 'banner'
    # Fine gold edging and a centered Poké emblem provide dimensional trim.
    cube(name + ' Banner Top Rail', (x, y - .05, top + .045), (width * 1.03, .12, .09), gold, .025)
    cube(name + ' Banner Bottom Rail', (x, y - .05, top - height), (width * .9, .06, .045), gold, .018)
    ball_mark(name + ' Emblem', x, y - .09, top - height * .38, width * .26, True)
    return obj

def create_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for datablocks in (bpy.data.materials, bpy.data.meshes, bpy.data.curves, bpy.data.lights, bpy.data.cameras):
        for block in list(datablocks):
            if block.users == 0:
                datablocks.remove(block)

    global ivory, charcoal, graphite, red, red_dark, gold, porcelain, soil, foliage, banner_red, banner_gold, floor, court, glow
    # Cool blue-gray alloy and white LED palette from the supplied red-accent art.
    ivory = material('Frosted Silver Ceramic', (.82, .86, .96), .22, .16, clearcoat=.38)
    charcoal = material('Midnight Blue Enamel', (.055, .071, .12), .22, .42, clearcoat=.42)
    graphite = material('Blue Steel Structure', (.25, .30, .42), .3, .32, clearcoat=.28)
    red = material('Pokeball Scarlet', (.82, .02, .04), .18, .18, clearcoat=.62)
    red_dark = material('Deep Scarlet Trim', (.46, .01, .025), .24, .28, clearcoat=.4)
    gold = material('Satin Titanium Accent', (.54, .64, .82), .2, .62, clearcoat=.35)
    porcelain = material('Pale Blue Porcelain', (.86, .88, .96), .2, .1, clearcoat=.48)
    soil = material('Planter Soil', (.16, .105, .07), .92)
    foliage = [material('Leaf Emerald', (.035, .27, .095), .45), material('Leaf Green', (.07, .4, .12), .42), material('Leaf Lime', (.22, .49, .12), .4)]
    banner_red = material('Banner Red Cloth', (.72, .018, .04), .7)
    banner_gold = material('Banner Silver Stitching', (.78, .83, .95), .3, .38)
    floor = material('GymFloor', (.53, .58, .69), .18, .12, clearcoat=.55)
    court = material('CourtSurface', (.82, .035, .065), .17, .12, clearcoat=.62)
    glow = material('Cool White Luminous Glass', (.94, .96, 1), .12, .04, (.78, .84, 1), 3.2)
    wall = material('WallFinish', (.72, .78, .9), .44, .06)

    # Brushed porcelain floor: individual inset tiles preserve the reference grid.
    cube('Gym_Floor_Base', (0, 0, -.26), (20.2, 22.2, .5), floor)
    tiles = []
    for ix, x in enumerate(range(-9, 10, 2)):
        for iy, y in enumerate(range(-10, 11, 2)):
            if abs(x) < 6 and -5 <= y <= 3:
                continue
            tiles.append(cube('Floor Tile', (x, y, .015), (1.94, 1.94, .055), floor))
    join('Floor Tile Field', tiles)

    # Fixed red tournament court, beveled edge, inset markings, tile scoring.
    cube('Battlefield_Base', (0, -1.05, .09), (12.25, 8.35, .18), charcoal, .09)
    cube('Court Brass Reveal', (0, -1.05, .19), (12.08, 8.18, .045), gold, .025)
    cube('Battlefield_Surface', (0, -1.05, .23), (11.88, 7.98, .055), court, .025)
    court_tiles = []
    for x in range(-5, 6):
        court_tiles.append(cube('Court Tile Score', (x, -1.05, .261), (.012, 7.85, .004), red_dark))
    for y in range(-4, 3):
        court_tiles.append(cube('Court Tile Score', (0, y - 1.05, .262), (11.75, .012, .004), red_dark))
    join('Battlefield_Tile_Inlays', court_tiles)
    # Thin, crisp competition lines on the lacquered court.
    white = material('Court Porcelain Markings', (.97, .91, .9), .19, .12, clearcoat=.2)
    # Solid top-face line strips avoid a filled rectangle and stay crisp in both cameras.
    for x in [-5.62, 5.62]: cube('Court Boundary Side', (x, -1.05, .276), (.07, 7.23, .012), white)
    for y in [-4.66, 2.56]: cube('Court Boundary End', (0, y, .276), (11.3, .07, .012), white)
    cube('Court Center Line', (0, -1.05, .282), (.045, 7.15, .012), white)
    ring('Battlefield_Center_Ring', (0, -1.05, .30), 1.25, .045, white)
    ball_mark('Battlefield_Center_Emblem', 0, -1.05, .318, .83)

    # Architectural shell and cool, illuminated blue-gray inset panels.
    cube('Gym_Wall_Back', (0, 10.85, 3.9), (20.6, .65, 7.8), charcoal)
    cube('Gym_Wall_Left', (-10.15, 0, 3.9), (.55, 22, 7.8), charcoal)
    cube('Gym_Wall_Right', (10.15, 0, 3.9), (.55, 22, 7.8), charcoal)
    cube('Back Wall Warm Panels', (0, 10.48, 3.55), (19.9, .12, 4.15), wall)
    for x in [-8.0, -5.3, -2.6, 2.6, 5.3, 8.0]:
        cube('Back Wall Panel Recess', (x, 10.385, 3.45), (2.36, .055, 3.35), ivory, .035)
    cube('Back Wall Red Lower Band', (0, 10.34, 1.13), (20, .22, .76), red)
    cube('Back Wall Red Header Band', (0, 10.34, 6.05), (20, .24, .48), red)
    cube('Back Wall Brass Lower Line', (0, 10.20, 1.53), (19.82, .045, .05), gold)
    cube('Back Wall Brass Header Line', (0, 10.20, 5.78), (19.82, .045, .05), gold)
    piers = []
    for x in [-9.2, -6.5, -3.8, 3.8, 6.5, 9.2]:
        piers.append(cube('Back Wall Pier', (x, 10.14, 3.55), (.58, .52, 6.35), graphite, .045))
        cube('Pier Brass Inlay', (x, 9.86, 3.55), (.055, .025, 5.95), gold)
    join('Back Wall Structural Piers', piers)

    # Side-wall panels, repeated sconces and continuous red championship stripe.
    cube('Left Wall Warm Insets', (-9.83, 0, 3.48), (.08, 19.8, 4.15), wall)
    cube('Right Wall Warm Insets', (9.83, 0, 3.48), (.08, 19.8, 4.15), wall)
    for side in [-1, 1]:
        cube('Side Wall Red Band', (side * 9.70, 0, 1.12), (.18, 21.7, .74), red)
        for y in [-8.0, -4.0, 0.0, 4.0, 8.0]:
            cube('Side Wall Recess', (side * 9.68, y, 3.5), (.22, .12, 4.6), ivory, .04)
            cube('Side Wall Pier', (side * 9.52, y - 1.15, 3.6), (.5, .42, 6.1), graphite, .04)
            cube('Wall Sconce Frame', (side * 9.34, y, 3.55), (.13, .48, 1.28), charcoal, .07)
            cube('Wall Sconce Glass', (side * 9.25, y, 3.55), (.075, .30, 1.03), glow, .04)
            data = bpy.data.lights.new('Wall Sconce Glow', 'POINT')
            data.energy = 120
            data.color = (.62, .78, 1.0)
            data.shadow_soft_size = 1.0
            obj = bpy.data.objects.new('Wall Sconce Glow', data)
            bpy.context.collection.objects.link(obj)
            obj.location = (side * 8.85, y, 3.55)

    # Back-wall illuminated league screen with a true 3D Poké-style emblem.
    cube('League Screen Housing', (0, 10.0, 5.12), (5.95, .52, 2.75), charcoal, .15)
    screen = material('League Screen Scarlet Glass', (.78, .018, .045), .17, .16, (.78, .012, .035), .42, .45)
    cube('League Screen', (0, 9.72, 5.12), (5.45, .05, 2.25), screen, .08)
    cube('Screen Brass Top', (0, 9.68, 6.30), (5.42, .07, .07), gold, .025)
    ball_mark('League Screen Emblem', 0, 9.65, 5.12, .84, True)
    for x in [-3.4, 3.4]:
        cube('Vertical Warm Sconce', (x, 10.12, 3.75), (.35, .25, 1.65), glow, .1)
        data = bpy.data.lights.new('Back Sconce', 'AREA')
        data.energy = 90
        data.color = (.62, .78, 1.0)
        data.shape = 'RECTANGLE'
        data.size = .4
        obj = bpy.data.objects.new('Back Sconce', data)
        bpy.context.collection.objects.link(obj)
        obj.location = (x, 9.8, 3.75)
        obj.rotation_euler = (math.pi / 2, 0, 0)

    # Four draped scarlet-and-silver league banners on the rear wall.
    banner_objects = []
    for index, x in enumerate([-7.8, -4.8, 4.8, 7.8], 1):
        made = set(bpy.context.scene.objects)
        banner(f'Gym_Banner_{index:02d}', x, 10.0, 5.7, 1.15, 3.55)
        parts = [o for o in bpy.context.scene.objects if o not in made]
        group = bpy.data.objects.new(f'Gym_Banner_{index:02d}_Assembly', None)
        bpy.context.collection.objects.link(group)
        group['feature'] = 'banner'
        for obj in parts:
            obj.parent = group
        banner_objects.extend(parts)
        banner_objects.append(group)
    feature_tag(banner_objects, 'banner')

    # Upholstered benches, distinct replaceable furniture sets, and lush planters.
    def bench(x, y, name='Gym_Bench'):
        parts = []
        parts.append(cube(name + ' Seat', (x, y, .72), (2.35, .76, .2), charcoal, .08))
        parts.append(cube(name + ' Cushion', (x, y - .015, .86), (2.2, .66, .13), ivory, .06))
        for dx in [-.94, .94]:
            parts.append(cube(name + ' Leg', (x + dx, y, .36), (.12, .57, .12), gold, .025))
        return join(name, parts)
    furniture = []
    bench_index = 0
    table_index = 0
    for side in [-1, 1]:
        for y in [-7.2, -1.0, 6.2]:
            bench_index += 1
            bench_name = f'Gym_Bench_{bench_index:02d}'
            if y < 0:
                obj = bench(side * 8.15, y, bench_name)
                obj['feature'] = 'furniture'; obj['variant'] = 'bench'
                furniture.append(obj)
            else:
                obj = bench(side * 8.15, y, bench_name)
                obj['feature'] = 'furniture'; obj['variant'] = 'seat'
                furniture.append(obj)
        table_index += 1
        table_parts = [cube('FurnishingTable Top', (side * 8.15, 6.2, .92), (2.25, .92, .16), graphite, .07)]
        for dx in [-.88, .88]:
            for dy in [-.30, .30]:
                table_parts.append(cube('FurnishingTable Leg', (side * 8.15 + dx, 6.2 + dy, .47), (.11, .11, .82), gold, .025))
        table_obj = join(f'Gym_Table_{table_index:02d}', table_parts)
        table_obj['feature'] = 'furniture'; table_obj['variant'] = 'table'
    for obj in furniture:
        obj['feature'] = 'furniture'

    plants = []
    plant_index = 0
    for side in [-1, 1]:
        for y, scale in [(-8.1, 1.0), (7.4, .94)]:
            plant_index += 1
            plant_name = f'Gym_Plant_{plant_index:02d}'
            pot, soil_obj, leaves = plant(plant_name, side * 8.15, y, scale)
            group = bpy.data.objects.new(plant_name + '_Assembly', None)
            bpy.context.collection.objects.link(group)
            group['feature'] = 'plant'
            for obj in [pot, soil_obj, *leaves]:
                obj.parent = group
                obj['feature'] = 'plant'
            plants.append(group)

    # Entry podium and polished red threshold in the foreground.
    cube('Entry Pedestal Base', (0, -9.4, .19), (4.15, 1.65, .38), graphite, .12)
    cube('Entry Pedestal Top', (0, -9.4, .42), (3.85, 1.38, .12), red, .06)
    cube('Entry Pedestal Brass Inlay', (0, -9.4, .49), (3.54, 1.12, .025), gold, .025)
    cube('Entry Pedestal Center', (0, -9.4, .51), (3.42, 1.0, .04), red_dark, .02)

    # Blue-steel ceiling ribs with restrained scarlet accents and cool LED panels;
    # hidden in the overhead editor so the fixed room remains easy to customize.
    roof = bpy.data.objects.new('Gym_Ceiling', None)
    bpy.context.collection.objects.link(roof)
    roof['feature'] = 'ceiling'
    ceiling_parts = [cube('Ceiling', (0, 0, 7.9), (20.5, 22.5, .4), graphite)]
    for y in [-8, -4, 0, 4, 8]:
        ceiling_parts.append(cube('Blue Steel Ceiling Beam', (0, y, 7.55), (20, .28, .32), graphite, .06))
    for x in [-8, -4, 0, 4, 8]:
        ceiling_parts.append(cube('Blue Steel Ceiling Beam', (x, 0, 7.55), (.32, 22, .28), graphite, .06))
    for y in [-7.95, 7.95]:
        ceiling_parts.append(cube('Scarlet Ceiling Accent', (0, y, 7.365), (19.8, .045, .045), red, .02))
    for x in [-7, -3.5, 0, 3.5, 7]:
        for y in [-6, 0, 6]:
            if abs(x) != 7 or abs(y) != 6:
                ceiling_parts.append(cube('Ceiling Dark Panel', (x, y, 7.31), (2.9, 3.55, .08), graphite, .045))
    lamps = []
    for x in [-7, -3.5, 0, 3.5, 7]:
        for y in [-6, 0, 6]:
            lamps.append(cube('Ceiling Warm Light', (x, y, 7.30), (1.15, .92, .13), glow, .15))
            data = bpy.data.lights.new('Ceiling Softbox', 'AREA')
            data.energy = 260
            data.color = (1.0, .78, .58)
            data.shape = 'RECTANGLE'
            data.size = 2.2
            data.size_y = 1.4
            obj = bpy.data.objects.new('Ceiling Softbox', data)
            bpy.context.collection.objects.link(obj)
            obj.location = (x, y, 7.0)
    joined_roof = join('Ceiling and Light Panels', ceiling_parts + lamps)
    if joined_roof:
        joined_roof.parent = roof

    # Keep an empty editor group so existing visibility controls remain valid.
    pads = bpy.data.objects.new('EditorPads', None)
    bpy.context.collection.objects.link(pads)
    pads['feature'] = 'editor-pads'
    # Cool softbox lighting and polished reflections, matching the supplied art.
    area_light('Entrance Cool Softbox', (0, -4, 11), 2100, (.72, .84, 1.0), 10, (0, 0, 0))
    area_light('Blue Floor Fill', (-8, -2, 6), 1350, (.6, .75, 1.0), 8, (0, 0, 1))
    area_light('Back Wall White Wash', (0, 7, 7), 1850, (.72, .82, 1.0), 8, (0, 10, 3))
    area_light('Court Front Strip', (0, -7, 5), 1250, (.72, .82, 1.0), 7, (0, -1, 0))

    # G2 is a compact 14 m × 14 m × 5 m room. Keep every modeled part separate
    # beneath one scalable root so the glTF preserves reusable component names.
    room_root = bpy.data.objects.new('Gym_G2_Room_Root', None)
    bpy.context.collection.objects.link(room_root)
    room_root['version'] = 'G2'
    room_root['dimensions_metres'] = '14 x 14 x 5'
    for obj in list(bpy.context.scene.objects):
        if obj is room_root or obj.type in {'CAMERA', 'LIGHT'} or obj.parent is not None:
            continue
        if obj.type in {'MESH', 'EMPTY'}:
            obj.parent = room_root
    room_root.scale = (.6715, .6285, .6173)
    for obj in bpy.context.scene.objects:
        if obj.type == 'LIGHT':
            obj.location.x *= .6715
            obj.location.y *= .6285
            obj.location.z *= .6173
            obj.data.energy *= .52
            if hasattr(obj.data, 'size'):
                obj.data.size *= .67
            if hasattr(obj.data, 'size_y'):
                obj.data.size_y *= .64

    # Organize the editable file into practical artist-facing collections.
    groups = {
        'G2 | Architecture': bpy.data.collections.new('G2 | Architecture'),
        'G2 | Battlefield': bpy.data.collections.new('G2 | Battlefield'),
        'G2 | Decor': bpy.data.collections.new('G2 | Decor'),
        'G2 | Lighting': bpy.data.collections.new('G2 | Lighting'),
        'G2 | Cameras': bpy.data.collections.new('G2 | Cameras'),
    }
    for collection in groups.values():
        bpy.context.scene.collection.children.link(collection)
    for obj in list(bpy.context.scene.objects):
        lower = obj.name.lower()
        if obj.type == 'CAMERA':
            destination = groups['G2 | Cameras']
        elif obj.type == 'LIGHT':
            destination = groups['G2 | Lighting']
        elif any(token in lower for token in ('battlefield', 'court', 'emblem')):
            destination = groups['G2 | Battlefield']
        elif any(token in lower for token in ('bench', 'plant', 'planter', 'banner', 'furnish', 'table', 'seat', 'leaf')):
            destination = groups['G2 | Decor']
        else:
            destination = groups['G2 | Architecture']
        for old_collection in list(obj.users_collection):
            old_collection.objects.unlink(obj)
        destination.objects.link(obj)

    # Blender preview camera, useful when opening the editable source file.
    # Straight-on resting angle matches the supplied G1 resting PNG.
    bpy.ops.object.camera_add(location=(0, -15.0, 3.55))
    cam = bpy.context.object
    cam.name = 'Gym Resting Camera Preview'
    cam.data.name = 'Gym Resting Camera'
    cam.rotation_euler = (Vector((0, 0.0, 2.4)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = 40
    bpy.context.scene.camera = cam
    cam.data.type = 'PERSP'
    cam.data.dof.use_dof = False
    # Pack the requested G1 resting angle and the G2 cutaway art for reference.
    reference_art = bpy.data.images.load(OUT + '/ground-g2-resting-angle-reference.png', check_existing=True)
    reference_art.name = 'Reference Art - G1 Straight-On Resting Angle'
    reference_art.pack()
    cutaway_art = bpy.data.images.load(OUT + '/ground-g2-cutaway-reference.jpeg', check_existing=True)
    cutaway_art.name = 'Reference Art - G2 Open Top Cutaway'
    cutaway_art.pack()
    cam_ref = cam.data.background_images.new()
    cam_ref.image = reference_art
    cam_ref.alpha = .55
    cam_ref.frame_method = 'FIT'
    # Keep both camera setups in the .blend file for editing.
    editor_camera_data = bpy.data.cameras.new('Gym Overhead Camera Preview')
    editor_camera = bpy.data.objects.new('Gym Overhead Camera Preview', editor_camera_data)
    bpy.context.collection.objects.link(editor_camera)
    editor_camera.location = (0, 0, 21)
    editor_camera.rotation_euler = (0, 0, 0)
    editor_camera.data.type = 'ORTHO'
    editor_camera.data.ortho_scale = 25.5
    editor_art_path = OUT + '/ground-gym-editor-art-source.png'
    if os.path.exists(editor_art_path):
        editor_art = bpy.data.images.load(editor_art_path, check_existing=True)
        editor_art.name = 'Reference Art - Blender Overhead Layout'
        editor_art.pack()
        editor_ref = editor_camera.data.background_images.new()
        editor_ref.image = editor_art
        editor_ref.alpha = .5
        editor_ref.frame_method = 'FIT'

    world = bpy.context.scene.world or bpy.data.worlds.new('Gym World')
    bpy.context.scene.world = world
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (.43, .49, .63, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = .58
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 1600
    scene.render.resolution_y = 900
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = 'AgX'
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = OUT + '/gym-g2-preview.png'
    return scene

scene = create_scene()
bpy.ops.export_scene.gltf(filepath=OUT + '/ground-gym-g2.glb', export_format='GLB', export_apply=True,
                          export_materials='EXPORT', export_lights=False, export_cameras=True,
                          export_texcoords=True, export_normals=True, export_yup=True, export_extras=True)
bpy.data.objects['EditorPads'].hide_render = True
bpy.data.objects['EditorPads'].hide_viewport = True
if '--render' in sys.argv or '--render-rest-only' in sys.argv:
    # Headless preview renders use CPU Cycles because Eevee needs a display GPU;
    # restore Eevee as the saved scene's realtime engine before writing the .blend.
    scene.render.engine = 'CYCLES'
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 576
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 12
    scene.cycles.use_denoising = True
    rest_camera = bpy.data.objects['Gym Resting Camera Preview']
    scene.camera = rest_camera
    rest_path = OUT + '/ground-gym-g2-rest.png'
    scene.render.filepath = rest_path
    bpy.ops.render.render(write_still=True)
    rest_render = bpy.data.images.load(rest_path, check_existing=True)
    rest_render.name = 'G2 Render - Resting Angle matched to G1 art'
    rest_render.pack()

    if '--render' in sys.argv:
        # Render the coordinated overhead view from the same Blender room.
        pads = bpy.data.objects['EditorPads']
        pads.hide_render = True
        overhead = bpy.data.objects['Gym Overhead Camera Preview']
        scene.camera = overhead
        # Open the roof for a clear editor shot, then restore it for resting.
        ceiling_root = bpy.data.objects.get('Gym_Ceiling')
        ceiling_parts = [ceiling_root, *ceiling_root.children_recursive] if ceiling_root else []
        for part in ceiling_parts:
            part.hide_render = True
        scene.render.filepath = OUT + '/ground-gym-g2-overhead.png'
        bpy.ops.render.render(write_still=True)
        overhead_art = bpy.data.images.get('Reference Art - Blender Overhead Layout')
        if overhead_art:
            overhead_art.reload()
            overhead_art.pack()
        else:
            overhead_art = bpy.data.images.load(OUT + '/ground-gym-g2-overhead.png', check_existing=True)
            overhead_art.name = 'Reference Art - Blender Overhead Layout'
            overhead_art.pack()
        pads.hide_render = True
        for part in ceiling_parts:
            part.hide_render = False
            part.hide_viewport = False
        scene.camera = rest_camera
        scene.render.filepath = OUT + '/gym-g2-preview.png'
        shutil.copyfile(rest_path, scene.render.filepath)
    else:
        scene.render.filepath = OUT + '/gym-g2-preview.png'
        shutil.copyfile(rest_path, scene.render.filepath)
scene.render.engine = 'BLENDER_EEVEE'
bpy.ops.wm.save_as_mainfile(filepath=OUT + '/ground-gym-g2.blend')


