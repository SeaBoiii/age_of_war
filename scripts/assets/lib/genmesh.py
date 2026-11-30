"""
Static generated meshes (Higgsfield / Meshy image-to-3D) dropped onto procedural rigs.

The GLBs live in assets-build/gen/ (see scripts/assets/generated_manifest.json). A body mesh replaces a rig's
procedural hull: it is centred, scaled to a target length, turned to face +X and parented to a rig joint, so
the existing keyframed animation (hover, bob, recoil, crash) drives it unchanged.
"""
import math
import os

import bpy
from mathutils import Vector

from . import aow


def generated_path(name):
    return os.path.join(aow.repo_root(), 'assets-build', 'gen', name)


def available(name):
    return os.path.exists(generated_path(name))


def import_body(name, parent, length_m, location=(0.0, 0.0, 0.0), flip=True, lift=0.0):
    """Import `name` (a GLB in assets-build/gen) as a single mesh under `parent`.
    Returns (mesh_object, info) where info has the local-space bounding box after placement."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=generated_path(name))
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH' and o.name.split('.')[0] != 'Icosphere']
    for o in new:
        if o not in meshes:
            bpy.data.objects.remove(o, do_unlink=True)
    mesh = meshes[0]
    for extra in meshes[1:]:
        extra.parent = mesh
    bpy.context.view_layer.update()
    corners = [mesh.matrix_world @ Vector(c) for c in mesh.bound_box]
    mn = Vector((min(c.x for c in corners), min(c.y for c in corners), min(c.z for c in corners)))
    mx = Vector((max(c.x for c in corners), max(c.y for c in corners), max(c.z for c in corners)))
    centre = (mn + mx) / 2
    scale = length_m / max(1e-4, mx.x - mn.x)
    # Bake the normalisation into the mesh so the object transform is clean.
    mesh.data.transform(mesh.matrix_world)
    mesh.matrix_world = mesh.matrix_world.Identity(4)
    for v in mesh.data.vertices:
        co = (v.co - centre) * scale
        if flip:
            co.x, co.y = -co.x, -co.y
        v.co = co
    mesh.data.update()
    mesh.parent = parent
    mesh.location = Vector(location) + Vector((0, 0, lift))
    mesh.rotation_euler = (0, 0, 0)
    mesh.scale = (1, 1, 1)
    half = (mx - mn) * scale / 2
    info = {'half': half, 'scale': scale}
    # Highest vertices (mast tips, crests): useful anchor for spinning parts.
    zs = sorted(v.co.z for v in mesh.data.vertices)
    top_z = zs[-1]
    tops = [v.co for v in mesh.data.vertices if v.co.z > top_z - 0.06]
    info['top'] = sum(tops, Vector()) / max(1, len(tops))
    return mesh, info


def hide(*names):
    for name in names:
        for obj in bpy.data.objects:
            if obj.name == name or obj.name.startswith(name + '.'):
                obj.hide_render = True
                obj.hide_viewport = True


def team_flag(parent, location, height=0.55, width=0.42, name='TeamFlag'):
    """A small team-coloured flag on a pole (faction colour for generated bodies with no team parts)."""
    team = aow.team_material('flag')
    pole = aow.preset('dark_iron')
    root = aow.empty(name, location=location, parent=parent)
    aow.cylinder(name + '_pole', 0.022, height, (0, 0, height / 2), pole, root, bevel=0)
    flag = aow.box(name + '_cloth', (width, 0.02, height * 0.42), (-width / 2, 0, height * 0.75), team, root, bevel=0.005, taper=(0.55, 1.0))
    flag.rotation_euler = (0, 0, math.radians(8))
    return root
