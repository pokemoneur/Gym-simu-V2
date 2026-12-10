"""Render the Blender Ground Gym as two crisp, outlined 2D game views."""

import bpy
import os


ROOT = os.path.dirname(bpy.data.filepath)
scene = bpy.context.scene
rest_camera = bpy.data.objects["Gym Resting Camera Preview"]
editor_camera = bpy.data.objects["Gym Overhead Camera Preview"]
ceiling = bpy.data.objects.get("CeilingStructure")
ceiling_parts = [ceiling, *(ceiling.children_recursive if ceiling else [])]
pads = bpy.data.objects.get("EditorPads")

# Blender Workbench turns the existing 3D geometry into a clean illustrated
# frame: material-color bands, ink outlines, soft cavity, and no photoreal gloss.
scene.render.engine = "BLENDER_WORKBENCH"
shading = scene.display.shading
shading.light = "FLAT"
shading.color_type = "MATERIAL"
shading.show_shadows = False
shading.show_cavity = False
shading.show_object_outline = True
shading.object_outline_color = (0.055, 0.075, 0.12)
shading.show_specular_highlight = False
shading.background_type = "WORLD"
shading.background_color = (0.075, 0.105, 0.16)
try:
    scene.display.render_aa = "16"
except (AttributeError, TypeError):
    pass

scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.film_transparent = False
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "Medium High Contrast"
scene.view_settings.exposure = 0
scene.view_settings.gamma = 1
scene.render.filepath = os.path.join(ROOT, "ground-gym-reference-rest.png")

# Resting view: the same entrance camera and complete decorated room.
for part in ceiling_parts:
    part.hide_render = False
if pads:
    pads.hide_render = True
scene.camera = rest_camera
scene.render.resolution_x = 1672
scene.render.resolution_y = 941
bpy.ops.render.render(write_still=True)

# Editor view: the same room from directly above, with ceiling and roof hidden.
for part in ceiling_parts:
    part.hide_render = True
if pads:
    pads.hide_render = False
editor_camera.data.ortho_scale = 37
scene.camera = editor_camera
scene.render.resolution_x = 1613
scene.render.resolution_y = 975
scene.render.filepath = os.path.join(ROOT, "ground-gym-reference-editor.png")
bpy.ops.render.render(write_still=True)

print("Rendered 2D illustrated Ground Gym resting and editor views.")
