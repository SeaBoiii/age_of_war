"""
KayKit Medieval Hexagon pack (CC0, Kay Lousberg) pieces for fortresses, turret platforms and battlefield props.

Models are fetched by scripts/assets/fetch_kaykit.py into assets-build/kaykit/medieval/. They all share one gradient
atlas (hexagons_medieval.png); `theme` re-colours that atlas per age (the blue swatches become the runtime team
colour), `soot` darkens it for damage stages, and `trim_above` cuts a model at a height so tower shafts can be stacked.
Models face -Y (towards the game camera); 1 unit = one hex tile.
"""
import math
import os
import types

import bmesh
import bpy
from mathutils import Vector

from . import aow, kaykit

FOLDERS = ('buildings/blue', 'buildings/neutral', 'decoration/nature', 'decoration/props')


def root_dir():
    return os.path.join(aow.repo_root(), 'assets-build', 'kaykit', 'medieval', 'Assets', 'gltf')


def available():
    return os.path.isdir(root_dir())


def model_path(name):
    for folder in FOLDERS:
        path = os.path.join(root_dir(), folder, name + '.gltf')
        if os.path.exists(path):
            return path
    raise FileNotFoundError(f'KayKit medieval model {name!r} not found: run python scripts/assets/fetch_kaykit.py')


class Kit:
    """Collects every imported piece so a whole structure can be themed with one material."""

    def __init__(self, tag):
        self.tag = tag
        self.meshes = []

    def piece(self, name, parent=None, location=(0, 0, 0), rotation=0.0, scale=1.0, tilt=(0.0, 0.0, 0.0), sink=0.0, mirror=False):
        """Import a model under an empty at `location` (metres), turned `rotation` degrees about Z and scaled uniformly."""
        objs = kaykit._import(model_path(name))
        holder = aow.empty(f'kk_{name}', location=(location[0], location[1], location[2] + sink), parent=parent,
                           rotation=(tilt[0], tilt[1], rotation + tilt[2]))
        holder.scale = (-scale if mirror else scale, scale, scale)
        for o in objs:
            if o.parent is None:
                o.parent = holder
            if o.type == 'MESH':
                self.meshes.append(o)
        return holder

    def top(self, holder):
        """World-space height of a piece's highest vertex."""
        bpy.context.view_layer.update()
        best = -1e9
        for o in holder.children_recursive:
            if o.type == 'MESH':
                mw = o.matrix_world
                best = max(best, max((mw @ v.co).z for v in o.data.vertices))
        return best

    def theme(self, rules=(), team=True, team_hue=0.6, soot=0.0):
        """Recolour the shared atlas for this structure; blue swatches become the team material."""
        base = None
        for o in self.meshes:
            for i, m in enumerate(o.data.materials):
                if m and m.use_nodes and any(n.type == 'TEX_IMAGE' and n.image for n in m.node_tree.nodes):
                    base = base or m
                    o.data.materials[i] = base
        if base is None:
            return None
        ns = types.SimpleNamespace(meshes=self.meshes)
        team_rule = {'hue': team_hue, 'tol': 0.07, 'sat_min': 0.3} if team else None
        mat = kaykit.recolour(ns, list(rules), team_rule=team_rule, tag=self.tag)
        if mat is not None and soot > 0:
            darken(mat, soot)
        return mat


def darken(mat, amount, color=(0.22, 0.19, 0.17), blend='MULTIPLY'):
    """Multiply the base colour toward soot (damage stages), or blend='MIX' to fade it toward a haze colour."""
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None or not bsdf.inputs['Base Color'].is_linked:
        return
    link = bsdf.inputs['Base Color'].links[0]
    src = link.from_socket
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = blend
    mix.inputs['Factor'].default_value = amount
    nt.links.new(src, mix.inputs['A'])
    mix.inputs['B'].default_value = (*color, 1.0)
    nt.links.remove(link)
    nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])


def trim_above(holder, z_world):
    """Cut every mesh under `holder` at a world height and drop what is above (to stack tower shafts)."""
    _trim(holder, z_world, keep_below=True)


def trim_below(holder, z_world):
    """Cut every mesh under `holder` at a world height and drop what is below (nothing pokes under the ground line)."""
    _trim(holder, z_world, keep_below=False)


def _trim(holder, z_world, keep_below):
    bpy.context.view_layer.update()
    for o in holder.children_recursive:
        if o.type != 'MESH':
            continue
        local = o.matrix_world.inverted()
        co = local @ Vector((0, 0, z_world))
        no = (local.to_3x3() @ Vector((0, 0, 1 if keep_below else -1))).normalized()
        bm = bmesh.new()
        bm.from_mesh(o.data)
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=co, plane_no=no, clear_outer=True)
        bm.to_mesh(o.data)
        bm.free()


def greys(to_hue, set_sat=0.12, val_mul=1.0, sat_max=0.12, val_range=None):
    """Rule that tints the unsaturated swatches (stone, plaster, iron) toward a hue."""
    rule = {'greys': True, 'to_hue': to_hue, 'set_sat': set_sat, 'val_mul': val_mul, 'sat_max': sat_max}
    if val_range:
        rule['val_range'] = val_range
    return rule


def deg(v):
    return math.radians(v)


TOWER_BASE_H = 1.5   # building_tower_base: crenellated top from ~1.18 units up
TOWER_SHAFT_H = 1.18


def stone_tower(kit, parent, deck_height, scale=1.15, rotation=0.0):
    """A free-standing stone tower whose crenellated top sits at `deck_height` metres: a building_tower_base crown on
    trimmed shafts of the same model (doors turned to the back above the ground floor)."""
    crown_z = deck_height - TOWER_BASE_H * scale
    kit.piece('building_tower_base_blue', parent, (0, 0, crown_z), rotation=rotation + (180 if crown_z > 0.4 else 0), scale=scale)
    step = TOWER_SHAFT_H * scale
    z = crown_z
    k = 0
    while z > 0.0:
        z -= step
        shaft = kit.piece('building_tower_base_blue', parent, (0, 0, z), rotation=rotation + (0 if z <= 0.05 else 180), scale=scale)
        trim_above(shaft, z + step)
        if z < 0:
            trim_below(shaft, 0.0)
        k += 1
    return k
