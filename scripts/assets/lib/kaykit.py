"""
KayKit character support for the unit pipeline.

KayKit's Adventurers and Skeletons packs (CC0, by Kay Lousberg) are fetched by
scripts/assets/fetch_kaykit.py into assets-build/kaykit/. This module imports a character,
dresses it (weapons, extra gear), recolours its gradient atlas per unit, splits the faction-colour
faces into a team material, scales and turns it like our other units, and samples the pack's
keyframed actions into our idle / walk / attack / hit / death clips.
"""
import math
import re
import os

import bpy
import numpy as np
from mathutils import Matrix, Vector

from . import aow

PACKS = {
    'Knight': 'adventurers', 'Barbarian': 'adventurers', 'Mage': 'adventurers', 'Rogue': 'adventurers',
    'Rogue_Hooded': 'adventurers', 'Skeleton_Warrior': 'skeletons', 'Skeleton_Mage': 'skeletons',
    'Skeleton_Rogue': 'skeletons', 'Skeleton_Minion': 'skeletons',
}

# KayKit characters face -Y after glTF import; our sprites face +X turned 32 degrees toward the camera.
FACING_DEG = 90.0 - 32.0
SOURCE_FPS = 24.0


def kaykit_root():
    return os.path.join(aow.repo_root(), 'assets-build', 'kaykit')


def character_path(name):
    path = os.path.join(kaykit_root(), PACKS[name], 'Characters', 'gltf', f'{name}.glb')
    if not os.path.exists(path):
        raise FileNotFoundError(f'{path} is missing: run `python scripts/assets/fetch_kaykit.py` first')
    return path


def weapon_path(pack, name):
    return os.path.join(kaykit_root(), pack, 'Assets', 'gltf', f'{name}.gltf')


def _import(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    return [o for o in bpy.data.objects if o not in before]


KAYKIT_BONES = {'hips': 'hips', 'foot_l': 'foot.l', 'foot_r': 'foot.r', 'hand_r': 'handslot.r', 'chest': 'chest', 'head': 'head'}
GENERATED_BONES = {'hips': 'Hips', 'foot_l': 'LeftFoot', 'foot_r': 'RightFoot', 'hand_r': 'RightHand', 'chest': 'Spine02', 'head': 'Head'}
# Quaternius creature rigs (CC0, via Poly Pizza). For the wolf, the "feet" are the two front paws (stride) and the
# striking "hand" is the head (bite); for the dragon, the right forearm throws the punch.
QUATERNIUS_WOLF_BONES = {'hips': 'Body', 'foot_l': 'FrontLowerLeg.L', 'foot_r': 'FrontLowerLeg.R', 'hand_r': 'Head', 'chest': 'Torso2',
                         'head': 'Head', 'back': 'Torso2'}
QUATERNIUS_DRAGON_BONES = {'hips': 'Root', 'foot_l': 'Body3', 'foot_r': 'Body4', 'hand_r': 'LowerArm.R', 'chest': 'Torso', 'head': 'Head'}
# "Animated Dragon Three Motion Loops" by LasquetiSpice (CC-BY 4.0, Sketchfab): a two-legged wyvern with one flight loop.
SKETCHFAB_WYVERN_BONES = {'hips': 'pelvis.5_5', 'foot_l': 'pelvis.5_5', 'foot_r': 'pelvis.5_5', 'hand_r': 'head.25_25', 'chest': 'spine_06.11_11',
                          'head': 'head.25_25'}
BONE_MAPS = {'generated': GENERATED_BONES, 'wolf': QUATERNIUS_WOLF_BONES, 'dragon': QUATERNIUS_DRAGON_BONES, 'wyvern': SKETCHFAB_WYVERN_BONES}


class Character:
    def __init__(self, name, rig, meshes, actions, scale, bones=None):
        self.name = name
        self.rig = rig
        self.meshes = meshes
        self.actions = actions
        self.scale = scale
        self.extras = []
        self.bones = bones or KAYKIT_BONES

    def bone_world(self, bone):
        pb = self.rig.pose.bones[bone]
        return self.rig.matrix_world @ pb.head


def load(name, keep=None, hide=None, height_m=1.8, facing_deg=FACING_DEG):
    """Import a KayKit character. `keep` lists mesh-name prefixes for optional parts (weapons, hats)
    that should stay visible; every handslot child not listed is removed. `hide` removes more parts."""
    before_actions = set(bpy.data.actions)
    objs = _import(character_path(name))
    rig = next(o for o in objs if o.type == 'ARMATURE')
    rig.name = 'KK_' + name
    keep = keep or []
    hide = hide or []
    meshes = []
    for o in objs:
        if o.type != 'MESH':
            if o is not rig and o.type == 'EMPTY':
                continue
            continue
        base_name = o.name.split('.')[0]
        removable = (o.parent_bone in ('handslot.r', 'handslot.l')) or base_name == 'Icosphere' or o.parent is None
        wanted = base_name in keep
        if (removable and not wanted) or base_name in hide:
            bpy.data.objects.remove(o, do_unlink=True)
            continue
        meshes.append(o)
    # Strip Blender's '.001' suffix: a mount loaded first may already own clips with the same names (Idle, Death).
    actions = {re.sub(r'\.\d{3}$', '', a.name): a for a in bpy.data.actions if a not in before_actions}
    if rig.animation_data:
        for track in list(rig.animation_data.nla_tracks):
            rig.animation_data.nla_tracks.remove(track)
    else:
        rig.animation_data_create()
    char = Character(name, rig, meshes, actions, 1.0)
    set_action(char, 'Idle', 0)
    # Measure the idle silhouette (feet to the top of the head gear) and scale to the unit's height.
    bpy.context.view_layer.update()
    headwear = ('Hat', 'Helmet', 'Hood', 'Cape', 'Cloak')
    body = [o for o in meshes if not o.name.split('.')[0].endswith(headwear) and o.parent_type != 'BONE'] or meshes
    top = max((o.matrix_world @ Vector(c)).z for o in body for c in o.bound_box)
    # KayKit heads are big: the bare head sits at ~86% of a unit's configured height (gear adds the rest).
    scale = height_m * 0.86 / max(0.1, top)
    # Scale and turn through a parent empty: the imported rig uses quaternion rotation and its
    # actions may key the rig object itself.
    holder = bpy.data.objects.new('KK_Root', None)
    bpy.context.scene.collection.objects.link(holder)
    rig.parent = holder
    holder.scale = (scale, scale, scale)
    holder.rotation_euler = (0, 0, math.radians(facing_deg))
    char.holder = holder
    char.scale = scale
    bpy.context.view_layer.update()
    return char


def set_action(char, action_name, frame):
    action = char.actions[action_name]
    ad = char.rig.animation_data
    if ad.action is not action:
        ad.action = action
        try:
            if ad.action_slot is None and len(action.slots):
                ad.action_slot = action.slots[0]
        except AttributeError:
            pass
    scene = bpy.context.scene
    frame += action.frame_range[0]
    whole = int(math.floor(frame))
    scene.frame_set(whole, subframe=frame - whole)


# Socket transforms copied from the pack's own weapon children (Knight.glb): weapon meshes are modelled
# grip-at-origin with the blade along +Z, so imported and hand-built gear sits exactly like KayKit's.
SOCKETS = {
    'hand.r': ('handslot.r', (0.0, -0.0787, 0.0), (0.0, 0.0, -0.7071068, -0.7071068)),
    'hand.l': ('handslot.l', (0.0, -0.095, 0.0), (0.7071068, -0.7071068, 0.0, 0.0)),
    'shield.l': ('handslot.l', (0.0, -0.095, 0.1559), (0.7071068, -0.7071068, 0.0, 0.0)),
}


def attach_weapon(char, pack, weapon, socket='hand.r', scale=1.0):
    """Parent a KayKit weapon .gltf to a hand socket, exactly like the pack's built-in weapons."""
    objs = _import(weapon_path(pack, weapon))
    mesh = next(o for o in objs if o.type == 'MESH')
    for o in objs:
        if o is not mesh:
            bpy.data.objects.remove(o, do_unlink=True)
    mesh.name = weapon
    return attach(char, mesh, socket, scale=scale)


def attach(char, obj, socket='hand.r', scale=1.0, bone=None, offset=(0, 0, 0)):
    """Parent `obj` (modelled grip-at-origin, along +Z, in KayKit units) to a socket or a named bone."""
    if bone is None:
        bone, loc, quat = SOCKETS[socket]
    else:
        loc, quat = (0.0, 0.0, 0.0), (1.0, 0.0, 0.0, 0.0)
    world = obj.matrix_world.copy()
    obj.parent = char.rig
    obj.parent_type = 'BONE'
    obj.parent_bone = bone
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.rotation_mode = 'QUATERNION'
    obj.location = Vector(loc) + Vector(offset)
    obj.rotation_quaternion = quat
    obj.scale = (scale, scale, scale)
    del world
    char.extras.append(obj)
    if obj.type == 'MESH' and obj not in char.meshes:
        char.meshes.append(obj)
    for child in obj.children_recursive:
        if child.type == 'MESH' and child not in char.meshes:
            char.meshes.append(child)
    return obj


# ---------------------------------------------------------------------------
# Atlas recolouring and team split
# ---------------------------------------------------------------------------

def _rgb_to_hsv(rgb):
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = np.max(rgb, axis=-1)
    mn = np.min(rgb, axis=-1)
    d = mx - mn
    h = np.zeros_like(mx)
    mask = d > 1e-6
    rm = mask & (mx == r)
    gm = mask & (mx == g) & ~rm
    bm = mask & ~rm & ~gm
    h[rm] = ((g[rm] - b[rm]) / d[rm]) % 6
    h[gm] = (b[gm] - r[gm]) / d[gm] + 2
    h[bm] = (r[bm] - g[bm]) / d[bm] + 4
    h = h / 6.0
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0)
    return np.stack([h, s, mx], axis=-1)


def _hsv_to_rgb(hsv):
    h, s, v = hsv[..., 0] * 6.0, hsv[..., 1], hsv[..., 2]
    i = np.floor(h).astype(int) % 6
    f = h - np.floor(h)
    p = v * (1 - s)
    q = v * (1 - s * f)
    t = v * (1 - s * (1 - f))
    out = np.zeros(hsv.shape)
    choices = [(v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q)]
    for k, (a, b, c) in enumerate(choices):
        m = i == k
        out[..., 0][m] = a[m]
        out[..., 1][m] = b[m]
        out[..., 2][m] = c[m]
    return out


def _hue_distance(a, b):
    d = abs(a - b) % 1.0
    return np.minimum(d, 1.0 - d)


def _atlas_image(char):
    for o in char.meshes:
        for m in o.data.materials:
            if m and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image:
                        return m, n.image
    return None, None


def recolour(char, rules, team_rule=None, tag='unit', team_parts=()):
    """
    rules: list of dicts {hue, tol, sat_min, to_hue, sat_mul, val_mul} applied to the gradient atlas.
    team_rule: {hue, tol, sat_min} marking the swatches that carry faction colour.
    Writes a recoloured copy of the atlas onto a per-unit material and moves team faces to a
    neutral team material (tinted at runtime).
    """
    base_mat, image = _atlas_image(char)
    if image is None:
        return
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    hsv = _rgb_to_hsv(px[..., :3].astype(np.float64))
    out = hsv.copy()
    for rule in rules:
        if rule.get('greys'):
            # Unsaturated swatches (stone, plaster, iron) have no meaningful hue: give them one.
            sel = hsv[..., 1] <= rule.get('sat_max', 0.12)
            if 'val_range' in rule:
                lo, hi = rule['val_range']
                sel &= (hsv[..., 2] >= lo) & (hsv[..., 2] <= hi)
            out[..., 0][sel] = rule['to_hue']
            out[..., 1][sel] = rule.get('set_sat', 0.12)
            out[..., 2][sel] = np.clip(hsv[..., 2][sel] * rule.get('val_mul', 1.0), 0, 1)
            continue
        sel = (_hue_distance(hsv[..., 0], rule['hue']) <= rule.get('tol', 0.06)) & (hsv[..., 1] >= rule.get('sat_min', 0.15))
        if 'val_range' in rule:
            lo, hi = rule['val_range']
            sel &= (hsv[..., 2] >= lo) & (hsv[..., 2] <= hi)
        if 'to_hue' in rule:
            out[..., 0][sel] = rule['to_hue']
        out[..., 1][sel] = np.clip(hsv[..., 1][sel] * rule.get('sat_mul', 1.0), 0, 1)
        out[..., 2][sel] = np.clip(hsv[..., 2][sel] * rule.get('val_mul', 1.0), 0, 1)
    rgb = _hsv_to_rgb(out)
    new_px = px.copy()
    new_px[..., :3] = rgb
    new_img = bpy.data.images.new(f'{tag}_atlas', width=w, height=h, alpha=True)
    new_img.pixels.foreach_set(new_px.reshape(-1))
    new_img.pack()

    mat = base_mat.copy()
    mat.name = f'{tag}_skin'
    for n in mat.node_tree.nodes:
        if n.type == 'TEX_IMAGE':
            n.image = new_img
    _enrich(mat, new_img, out, w, h, tag)

    team = None
    team_sel = None
    if team_rule or team_parts:
        team_rule = team_rule or {'hue': 0.0, 'tol': -1.0, 'sat_min': 2.0}
        team_sel = (_hue_distance(hsv[..., 0], team_rule['hue']) <= team_rule.get('tol', 0.06)) & (hsv[..., 1] >= team_rule.get('sat_min', 0.25))
        if 'val_range' in team_rule:
            lo, hi = team_rule['val_range']
            team_sel &= (hsv[..., 2] >= lo) & (hsv[..., 2] <= hi)
        team = _team_material(tag, new_px, team_sel, w, h)

    for o in char.meshes:
        mesh = o.data
        if o.type != 'MESH' or not any(m == base_mat for m in mesh.materials):
            continue
        for i, m in enumerate(mesh.materials):
            if m == base_mat:
                mesh.materials[i] = mat
        if team is None:
            continue
        mesh.materials.append(team)
        team_index = len(mesh.materials) - 1
        if o.name.split('.')[0].endswith(tuple(team_parts)):
            for poly in mesh.polygons:
                poly.material_index = team_index
            continue
        uv = mesh.uv_layers.active
        if uv is None:
            continue
        for poly in mesh.polygons:
            us = [uv.data[li].uv for li in poly.loop_indices]
            u = sum(c.x for c in us) / len(us)
            v = sum(c.y for c in us) / len(us)
            x = min(w - 1, max(0, int(u * w)))
            y = min(h - 1, max(0, int(v * h)))
            if team_sel[y, x]:
                poly.material_index = team_index
    return mat


def _team_material(tag, px, sel, w, h):
    """Neutral light material keeping the atlas shading (luminance) on faction-colour faces."""
    lum = px[..., 0] * 0.3 + px[..., 1] * 0.59 + px[..., 2] * 0.11
    # Bright neutral (the runtime tint multiplies it) that keeps the atlas gradients as shading.
    grey = np.clip(0.8 + (lum - lum.mean()) * 0.5, 0.55, 0.98)
    tex = np.ones((h, w, 4), dtype=np.float32)
    tex[..., 0] = grey
    tex[..., 1] = grey
    tex[..., 2] = grey * 1.02
    img = bpy.data.images.new(f'{tag}_team_atlas', width=w, height=h, alpha=True)
    img.pixels.foreach_set(tex.reshape(-1))
    img.pack()
    mat = bpy.data.materials.new(f'TEAM_{tag}')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    texnode = nt.nodes.new('ShaderNodeTexImage')
    texnode.image = img
    nt.links.new(texnode.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.7
    mat['aow_team'] = True
    return mat


# ---------------------------------------------------------------------------
# Animation sampling
# ---------------------------------------------------------------------------

def action_length(char, name):
    a = char.actions[name]
    return a.frame_range[1] - a.frame_range[0]


def walk_cycle_fps(char, action, frames, speed_px):
    """Pick a playback rate so the feet do not slide at the unit's march speed."""
    length = action_length(char, action)
    xs = []
    rig = char.rig
    for k in range(24):
        set_action(char, action, length * k / 24)
        bpy.context.view_layer.update()
        hips = rig.matrix_world @ rig.pose.bones[char.bones['hips']].head
        for foot in (char.bones['foot_l'], char.bones['foot_r']):
            p = rig.matrix_world @ rig.pose.bones[foot].head
            xs.append(((p - hips).dot(Vector((math.cos(math.radians(FACING_DEG)), math.sin(math.radians(FACING_DEG)), 0)))))
    span_m = (max(xs) - min(xs))
    distance_px = 2.0 * span_m * aow.PX_PER_M
    cycle_s = distance_px / max(1.0, speed_px)
    return round(frames / max(0.25, cycle_s), 2)


def clip(char, action, frames, loop=False, start=0.0, end=1.0, impact=None, fps=None):
    """A sampled clip: `frames` evenly spaced samples of the action between start and end (0-1)."""
    length = action_length(char, action)
    t0, t1 = start * length, end * length
    samples = []
    for i in range(frames):
        t = i / frames if loop else i / max(1, frames - 1)
        samples.append(t0 + (t1 - t0) * t)
    duration_s = (t1 - t0) / SOURCE_FPS
    if fps is None:
        fps = frames / max(0.1, duration_s)
    imp = None
    if impact is not None:
        imp = int(round((impact - start) / max(1e-6, end - start) * (frames - 1)))
    return {'action': action, 'samples': samples, 'loop': loop, 'fps': round(fps, 2), 'impact': imp}


def cape_team_rule(char, parts=('Cape', 'Cloak'), tol=0.06, sat_min=0.25):
    """Faction colour = the saturated swatch most used by the character's cape (or cloak)."""
    _, image = _atlas_image(char)
    if image is None:
        return None
    w, h = image.size
    px = np.empty(w * h * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    hsv = _rgb_to_hsv(px[..., :3].astype(np.float64))
    hues = []
    for o in char.meshes:
        if not any(o.name.split('.')[0].endswith(part) for part in parts):
            continue
        uv = o.data.uv_layers.active
        for poly in o.data.polygons:
            us = [uv.data[li].uv for li in poly.loop_indices]
            x = min(w - 1, max(0, int(sum(c.x for c in us) / len(us) * w)))
            y = min(h - 1, max(0, int(sum(c.y for c in us) / len(us) * h)))
            if hsv[y, x, 1] >= sat_min:
                hues.append(hsv[y, x, 0])
    if not hues:
        return None
    # Circular mean of the cape hues.
    ang = np.array(hues) * 2 * math.pi
    mean = (math.atan2(np.sin(ang).mean(), np.cos(ang).mean()) / (2 * math.pi)) % 1.0
    return {'hue': mean, 'tol': tol, 'sat_min': sat_min}


def auto_impact(char, action, start=0.0, end=1.0, bone=None, samples=48):
    """Fraction (0-1 of the action) where the striking hand moves fastest: the moment of impact/release."""
    length = action_length(char, action)
    bone = bone or char.bones['hand_r']
    prev = None
    best = (0.0, start)
    for k in range(samples + 1):
        f = start + (end - start) * k / samples
        set_action(char, action, f * length)
        bpy.context.view_layer.update()
        p = char.rig.matrix_world @ char.rig.pose.bones[bone].head
        if prev is not None and k > 1:
            speed = (p - prev).length
            if speed > best[0]:
                best = (speed, f)
        prev = p
    return best[1]


def walk_fps(char, action, frames, speed_px, min_mult=1.0, max_mult=1.7):
    """Foot-matched playback, clamped so chunky legs never look frantic or sluggish."""
    authored = frames / (action_length(char, action) / SOURCE_FPS)
    matched = walk_cycle_fps(char, action, frames, speed_px)
    return round(min(max(matched, authored * min_mult), authored * max_mult), 2)


def _enrich(mat, image, hsv, w, h, tag):
    """Richer shading on the gradient atlas: steel swatches turn metallic and glossy, cloth and leather
    stay matte, and an ambient-occlusion term darkens crevices so armour plates and folds read clearly."""
    metal = ((hsv[..., 1] < 0.14) & (hsv[..., 2] > 0.3)).astype(np.float32)
    mask_px = np.ones((h, w, 4), dtype=np.float32)
    for c in range(3):
        mask_px[..., c] = metal
    mask = bpy.data.images.new(f'{tag}_metal_mask', width=w, height=h, alpha=True)
    mask.pixels.foreach_set(mask_px.reshape(-1))
    mask.pack()
    try:
        mask.colorspace_settings.name = 'Non-Color'
    except TypeError:
        pass
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = next(n for n in nt.nodes if n.type == 'TEX_IMAGE')
    uv_src = tex.inputs['Vector'].links[0].from_socket if tex.inputs['Vector'].is_linked else None
    mtex = nt.nodes.new('ShaderNodeTexImage')
    mtex.image = mask
    if uv_src is not None:
        nt.links.new(uv_src, mtex.inputs['Vector'])
    metallic = nt.nodes.new('ShaderNodeMapRange')
    metallic.inputs['To Min'].default_value = 0.0
    metallic.inputs['To Max'].default_value = 0.38
    nt.links.new(mtex.outputs['Color'], metallic.inputs['Value'])
    nt.links.new(metallic.outputs['Result'], bsdf.inputs['Metallic'])
    rough = nt.nodes.new('ShaderNodeMapRange')
    rough.inputs['To Min'].default_value = 0.72
    rough.inputs['To Max'].default_value = 0.42
    nt.links.new(mtex.outputs['Color'], rough.inputs['Value'])
    nt.links.new(rough.outputs['Result'], bsdf.inputs['Roughness'])
    # Crevice occlusion on the base colour.
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = 0.12
    ao.samples = 8
    shade = nt.nodes.new('ShaderNodeMapRange')
    shade.inputs['To Min'].default_value = 0.62
    shade.inputs['To Max'].default_value = 1.0
    nt.links.new(ao.outputs['AO'], shade.inputs['Value'])
    mul = nt.nodes.new('ShaderNodeMix')
    mul.data_type = 'RGBA'
    mul.blend_type = 'MULTIPLY'
    mul.inputs['Factor'].default_value = 1.0
    color_in = bsdf.inputs['Base Color'].links[0].from_socket if bsdf.inputs['Base Color'].is_linked else tex.outputs['Color']
    a_sock = next(i for i in mul.inputs if i.identifier == 'A_Color')
    b_sock = next(i for i in mul.inputs if i.identifier == 'B_Color')
    nt.links.new(color_in, a_sock)
    nt.links.new(shade.outputs['Result'], b_sock)
    nt.links.new(next(o for o in mul.outputs if o.identifier == 'Result_Color'), bsdf.inputs['Base Color'])



def team_material_plain(tag):
    """A plain bright team material for hand-built team gear (pennants, plumes)."""
    mat = bpy.data.materials.new(f'TEAM_{tag}_gear')
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (0.82, 0.82, 0.84, 1.0)
    bsdf.inputs['Roughness'].default_value = 0.7
    mat['aow_team'] = True
    return mat


def pennant(char, tag, pole_color='#5b3a22', trim_color='#ffd56a', height=2.05):
    """A small team-coloured banner on a pole strapped to the back: readable from every angle."""
    team = team_material_plain(tag)
    pole_mat = aow.make_material('kk_pennant_pole', pole_color, rough=0.7, kind='wood', variation=0.06, bump=0.08)
    trim = aow.make_material('kk_pennant_trim', trim_color, rough=0.35, metal=0.8, kind='metal', variation=0.04, bump=0.05)
    holder = aow.empty('Pennant')
    aow.cylinder('PennantPole', 0.03, height, location=(0, 0, height / 2), material=pole_mat, parent=holder, segments=10)
    aow.sphere('PennantFinial', 0.06, location=(0, 0, height + 0.04), material=trim, parent=holder, segments=12, rings=8)
    flag = aow.extrude_profile('PennantFlag', [(0.0, 0.0), (0.58, -0.1), (0.46, -0.34), (0.58, -0.58), (0.0, -0.66)], 0.03,
                               material=team, parent=holder, bevel=0.006)
    flag.location = (0.0, 0.0, height - 0.04)
    obj = attach(char, holder, bone='chest', offset=(0, 0.05, 0))
    # Upright on the back (chest-bone space: +Y runs up the spine, -Z points out of the back), tall
    # enough to clear KayKit's big helmets and hats.
    obj.rotation_mode = 'XYZ'
    obj.rotation_euler = (math.radians(-90), 0, 0)
    obj.location = Vector((0.0, 0.05, -0.3))
    return obj



def load_generated(base_path, clip_paths, height_m, facing_deg=FACING_DEG, bones='generated'):
    """Import a generated, auto-rigged character (humanoid skeleton) and merge extra animation clips from
    sibling GLBs that share its skeleton. Action names keep only the clip name (e.g. 'Heavy_Hammer_Swing')."""
    before_actions = set(bpy.data.actions)
    objs = _import(base_path)
    rig = next(o for o in objs if o.type == 'ARMATURE')
    meshes = []
    for o in objs:
        if o.type == 'MESH':
            if o.name.split('.')[0] == 'Icosphere' or o.parent is None:
                bpy.data.objects.remove(o, do_unlink=True)
            else:
                meshes.append(o)

    def clip_name(action):
        parts = action.name.split('|')
        return parts[1] if len(parts) > 1 else action.name

    actions = {}
    for a in bpy.data.actions:
        if a not in before_actions:
            a.use_fake_user = True
            actions[clip_name(a)] = a
    for path in clip_paths:
        seen = set(bpy.data.actions)
        # Each clip GLB carries a full copy of the textured mesh; keep only its action. Materials and images
        # left behind by removed objects would otherwise still be saved, multiplying the .blend size.
        kept = {coll: set(getattr(bpy.data, coll)) for coll in ('meshes', 'materials', 'images', 'armatures')}
        extra = _import(path)
        for a in bpy.data.actions:
            if a not in seen:
                a.use_fake_user = True
                actions[clip_name(a)] = a
        for o in extra:
            bpy.data.objects.remove(o, do_unlink=True)
        for coll, old in kept.items():
            blocks = getattr(bpy.data, coll)
            for block in [b for b in blocks if b not in old]:
                blocks.remove(block)
    if rig.animation_data:
        for track in list(rig.animation_data.nla_tracks):
            rig.animation_data.nla_tracks.remove(track)
    else:
        rig.animation_data_create()
    char = Character('generated', rig, meshes, actions, 1.0, bones=BONE_MAPS[bones])
    idle = next((k for k in actions if 'Idle' in k), next(iter(actions)))
    set_action(char, idle, 0)
    holder = bpy.data.objects.new('KK_Root', None)
    bpy.context.scene.collection.objects.link(holder)
    # Re-parent first (a glTF RootNode may carry its own scale), then measure in the holder's space.
    world = rig.matrix_world.copy()
    rig.parent = holder
    rig.matrix_world = world
    for leftover in [o for o in bpy.data.objects if o.type == 'EMPTY' and o.name.startswith('RootNode') and not o.children]:
        bpy.data.objects.remove(leftover, do_unlink=True)
    bpy.context.view_layer.update()
    top = max((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    bottom = min((o.matrix_world @ Vector(c)).z for o in meshes for c in o.bound_box)
    scale = height_m / max(0.1, top - min(0.0, bottom))
    holder.scale = (scale, scale, scale)
    holder.rotation_euler = (0, 0, math.radians(facing_deg))
    char.holder = holder
    char.scale = scale
    bpy.context.view_layer.update()
    return char


def attach_world(char, obj, bone_role):
    """Parent obj to a bone keeping its current world transform (works for any rig scale or bone roll)."""
    bpy.context.view_layer.update()
    bone = char.bones[bone_role]
    world = obj.matrix_world.copy()
    obj.parent = char.rig
    obj.parent_type = 'BONE'
    obj.parent_bone = bone
    pb = char.rig.pose.bones[bone]
    bone_world = char.rig.matrix_world @ pb.matrix @ Matrix.Translation((0, pb.bone.length, 0))
    obj.matrix_parent_inverse = bone_world.inverted()
    obj.matrix_world = world
    obj.matrix_parent_inverse = bone_world.inverted()
    obj.matrix_basis = Matrix.Identity(4)
    obj.matrix_world = world
    char.extras.append(obj)
    for child in [obj] + list(obj.children_recursive):
        if child.type == 'MESH' and child not in char.meshes:
            char.meshes.append(child)
    return obj


def back_pennant(char, tag, height_m, back_offset_m=0.25):
    """A team pennant standing on the upper back of a large creature, attached to its chest bone."""
    team = team_material_plain(tag)
    pole_mat = aow.make_material('kk_pennant_pole', '#5b3a22', rough=0.7, kind='wood', variation=0.06, bump=0.08)
    trim = aow.make_material('kk_pennant_trim', '#ffd56a', rough=0.35, metal=0.8, kind='metal', variation=0.04, bump=0.05)
    pole_h = height_m * 0.55
    holder = aow.empty('PennantBig')
    aow.cylinder('PennantBigPole', 0.035, pole_h, location=(0, 0, pole_h / 2), material=pole_mat, parent=holder, segments=10)
    aow.sphere('PennantBigFinial', 0.07, location=(0, 0, pole_h + 0.04), material=trim, parent=holder, segments=12, rings=8)
    flag = aow.extrude_profile('PennantBigFlag', [(0.0, 0.0), (0.62, -0.1), (0.5, -0.36), (0.62, -0.62), (0.0, -0.7)], 0.03,
                               material=team, parent=holder, bevel=0.006)
    flag.location = (0.0, 0.0, pole_h - 0.05)
    bpy.context.view_layer.update()
    rig = char.rig
    chest = rig.matrix_world @ rig.pose.bones[char.bones['chest']].head
    facing = math.radians(FACING_DEG)
    back = Vector((-math.cos(facing), -math.sin(facing), 0.0))
    holder.location = chest + back * back_offset_m + Vector((0, 0, -0.1))
    holder.rotation_euler = (0, 0, facing)
    return attach_world(char, holder, 'chest')


RIDER_LOCKED = ('root', 'hips', 'leg', 'foot', 'toe', 'knee', 'heel', 'IK-', 'control-')


def capture_pose(char):
    return {pb.name: pb.matrix_basis.copy() for pb in char.rig.pose.bones}


def freeze_rider(rider, action, frame, seated):
    """Pose a rider from `action` at `frame`, keep the seated legs and hips, then detach the action so the mount's
    timeline (which shares the scene frame) cannot overwrite the frozen pose."""
    set_action(rider, action, frame)
    bpy.context.view_layer.update()
    pose = capture_pose(rider)
    rider.rig.animation_data.action = None
    for pb in rider.rig.pose.bones:
        source = seated if any(key in pb.name for key in RIDER_LOCKED) else pose
        pb.matrix_basis = source[pb.name]
