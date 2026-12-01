"""
Render the T-pose references for the painted units: each KayKit unit body (with its hat, hood or helmet, without hand-held
weapons) in its rest T-pose, front orthographic view, matte clay on flat grey. Codex repaints these in the portrait
style (scripts/assets/codex_units.sh), so the reconstructed meshes keep the KayKit skeleton's proportions and pose.

  blender -b --factory-startup -P scripts/assets/render_pose_refs.py -- [unit ...]

Output: assets-build/codex/units/pose_<unit>.png
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402
from mathutils import Vector  # noqa: E402
from lib import aow, kaykit  # noqa: E402
from units import kaykit_units  # noqa: E402

SIZE = 1024
GREY = (0.46, 0.46, 0.46)  # sRGB ~#B4B4B4 after the Standard view transform


def render_ref(unit_id, out_dir):
    spec = kaykit_units.UNITS[unit_id]
    aow.reset_scene()
    keep = [k for k in spec['keep'] if not any(w in k for w in ('Sword', 'Shield', 'Staff', 'Crossbow', 'Knife', 'Axe', 'Wand'))]
    char = kaykit.load(spec['character'], keep=keep, hide=spec['hide'], height_m=1.8)
    if spec.get('gear') and unit_id != 'spirit_shaman':  # the shaman's antlers float off the head in the rest pose
        spec['gear'](char)
    char.holder.rotation_euler = (0, 0, 0)
    char.rig.animation_data.action = None
    char.rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in char.meshes for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    centre = (lo + hi) / 2
    span = max(hi.x - lo.x, hi.z - lo.z) * 1.12

    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE' if 'BLENDER_EEVEE' in [e.identifier for e in bpy.types.RenderSettings.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE_NEXT'
    scene.render.resolution_x = scene.render.resolution_y = SIZE
    scene.render.film_transparent = False
    scene.view_settings.view_transform = 'Standard'
    world = bpy.data.worlds.new('ref_world')
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (*GREY, 1.0)
    bg.inputs[1].default_value = 1.0
    scene.world = world

    clay = bpy.data.materials.new('clay')
    clay.use_nodes = True
    bsdf = next(n for n in clay.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (0.8, 0.78, 0.74, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.8
    scene.view_layers[0].material_override = clay

    cam_data = bpy.data.cameras.new('ref_cam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = span
    cam = bpy.data.objects.new('ref_cam', cam_data)
    scene.collection.objects.link(cam)
    cam.location = (centre.x, -10.0, centre.z)
    cam.rotation_euler = (1.5707963, 0.0, 0.0)
    scene.camera = cam
    sun_data = bpy.data.lights.new('ref_sun', 'SUN')
    sun_data.energy = 3.0
    sun = bpy.data.objects.new('ref_sun', sun_data)
    scene.collection.objects.link(sun)
    sun.rotation_euler = (1.1, 0.0, -0.5)
    path = os.path.join(out_dir, f'pose_{unit_id}.png')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('[pose_refs]', unit_id, path)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out_dir = os.path.join(aow.repo_root(), 'assets-build', 'codex', 'units')
    os.makedirs(out_dir, exist_ok=True)
    for unit_id in argv or list(kaykit_units.UNITS):
        render_ref(unit_id, out_dir)


main()
