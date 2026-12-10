"""Render polished, anime-inspired views from the editable Blender Ground Gym."""

import bpy
import os

ROOT = os.path.dirname(bpy.data.filepath)
scene = bpy.context.scene
rest_camera = bpy.data.objects["Gym Resting Camera Preview"]
editor_camera = bpy.data.objects["Gym Overhead Camera Preview"]
ceiling = bpy.data.objects.get("CeilingStructure")
ceiling_parts = [ceiling, *(ceiling.children_recursive if ceiling else [])]
pads = bpy.data.objects.get("EditorPads")

# Keep the original modeled materials, bevels, softboxes, emission, and polished
# floor reflections. Cycles gives the image-rendered views the same lighting
# response as the 3D source instead of flattening them into Workbench colors.
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 8
scene.cycles.use_denoising = True
scene.render.use_file_extension = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.film_transparent = False
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - High Contrast"
scene.view_settings.exposure = -0.28
scene.view_settings.gamma = 1
scene.render.image_settings.color_depth = "8"

# Use the scene's existing anime-inspired cool lighting and red accent palette.
# A restrained high-contrast AgX grade preserves material detail and gives
# the cel-shaded geometry a richer, cinematic finish.
scene.render.filepath = os.path.join(ROOT, "ground-gym-reference-rest.png")

for part in ceiling_parts:
    part.hide_render = False
if pads:
    pads.hide_render = True
scene.camera = rest_camera
scene.render.resolution_x = 1440
scene.render.resolution_y = 810
bpy.ops.render.render(write_still=True)

# Keep the very same modeled room for the editor image and hide the ceiling
# from the actual directly-overhead camera.
for part in ceiling_parts:
    part.hide_render = True
if pads:
    pads.hide_render = True
scene.camera = editor_camera
editor_camera.data.type = "ORTHO"
editor_camera.data.ortho_scale = 40
scene.render.resolution_x = 1440
scene.render.resolution_y = 810
scene.render.filepath = os.path.join(ROOT, "ground-gym-reference-editor.png")
bpy.ops.render.render(write_still=True)

print("Rendered polished anime-inspired Ground Gym resting and overhead views.")
