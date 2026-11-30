"""
CC0 Quaternius trees (via Poly Pizza, see scripts/assets/thirdparty_manifest.json) for the battlefield layers.

Each model is imported once, its transforms baked, normalised to 1 m tall with its base at the origin, and then placed as
cheap linked copies. Copies can tint the leaves (hue shift, saturation, value) and mix every material toward the layer's
haze colour for aerial perspective; material variants are cached per (material, tint, haze).
"""
import os

import bpy
from mathutils import Matrix, Vector

from . import aow

TREES = {
    'oak': 'tree_oak_a.glb',       # "Tree" by Quaternius (CC0)
    'oak_b': 'tree_oak_b.glb',     # "Tree" by Quaternius (CC0)
    'twisted': 'tree_twisted.glb',  # "Twisted Tree" by Quaternius (CC0), red leaves
    'pine': 'tree_pine.glb',       # "Pine" by Quaternius (CC0)
    'dead': 'tree_dead.glb',       # "Dead Tree" by Quaternius (CC0)
}

_TEMPLATES = {}
_VARIANTS = {}


def path(kind):
    return os.path.join(aow.repo_root(), 'assets-build', 'polypizza', TREES[kind])


def available():
    return all(os.path.exists(path(k)) for k in TREES)


def _template(kind):
    cached = _TEMPLATES.get(kind)
    if cached:
        try:
            if all(bpy.data.meshes.get(m.name) == m for m in cached):
                return cached
        except ReferenceError:
            pass  # the scene was reset between layers: import again
        _VARIANTS.clear()
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path(kind))
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    meshes = []
    for o in new:
        if o.type == 'MESH':
            o.data.transform(o.matrix_world)
            meshes.append(o.data)
    lo = Vector((min(v.co.x for m in meshes for v in m.vertices), min(v.co.y for m in meshes for v in m.vertices),
                 min(v.co.z for m in meshes for v in m.vertices)))
    hi_z = max(v.co.z for m in meshes for v in m.vertices)
    cx = sum(v.co.x for v in meshes[0].vertices) / max(1, len(meshes[0].vertices))
    cy = sum(v.co.y for v in meshes[0].vertices) / max(1, len(meshes[0].vertices))
    fix = Matrix.Scale(1.0 / max(1e-6, hi_z - lo.z), 4) @ Matrix.Translation((-cx, -cy, -lo.z))
    for m in meshes:
        m.transform(fix)
        m.use_fake_user = True
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    _TEMPLATES[kind] = meshes
    return meshes


def _variant(mat, tint, haze, haze_color):
    key = (mat.name, tint, haze, haze_color)
    if key in _VARIANTS and _VARIANTS[key].name in bpy.data.materials:
        return _VARIANTS[key]
    if not tint and not haze:
        _VARIANTS[key] = mat
        return mat
    var = mat.copy()
    var.name = f'{mat.name}_v{len(_VARIANTS)}'
    nt = var.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None or not bsdf.inputs['Base Color'].is_linked:
        _VARIANTS[key] = var
        return var
    link = bsdf.inputs['Base Color'].links[0]
    src = link.from_socket
    nt.links.remove(link)
    if tint and 'leaves' in mat.name.lower():
        hue, sat, val = tint
        hs = nt.nodes.new('ShaderNodeHueSaturation')
        hs.inputs['Hue'].default_value = 0.5 + hue
        hs.inputs['Saturation'].default_value = sat
        hs.inputs['Value'].default_value = val
        nt.links.new(src, hs.inputs['Color'])
        src = hs.outputs['Color']
    if haze:
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.inputs['Factor'].default_value = haze
        mix.inputs['B'].default_value = (*aow.hex_color(haze_color), 1.0)
        nt.links.new(src, mix.inputs['A'])
        src = mix.outputs['Result']
    nt.links.new(src, bsdf.inputs['Base Color'])
    _VARIANTS[key] = var
    return var


def tree(kind, location, height, rotation=0.0, tint=None, haze=0.0, haze_color='#cfdcc6', name=None, width=1.0):
    """Place a tree: `tint` = (hue shift -0.5..0.5, saturation mult, value mult) for the leaves; `haze` 0..1 toward haze_color."""
    holder = aow.empty(name or f'tree_{kind}', location=location, rotation=(0, 0, rotation))
    holder.scale = (height * width, height * width, height)
    for k, data in enumerate(_template(kind)):
        obj = bpy.data.objects.new(f'{holder.name}_{k}', data)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = holder
        for slot in obj.material_slots:
            if slot.material is None:
                continue
            slot.link = 'OBJECT'
            slot.material = _variant(data.materials[slot.slot_index] if slot.slot_index < len(data.materials) else slot.material,
                                     tint, haze, haze_color)
    return holder
