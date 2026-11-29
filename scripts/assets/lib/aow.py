"""
Age of War: Echoes - shared Blender asset library.

Everything here runs inside Blender's bundled Python (bpy + numpy). It is used
by the build scripts in scripts/assets/ to model, rig, animate, render and pack
the game's pre-rendered 2.5D sprites. Assets are fully procedural: re-running a
build script regenerates identical source scenes and sprite atlases.

Conventions
-----------
* Units: 1 Blender unit = 1 metre. PX_PER_M world pixels per metre.
* Characters face +X. The camera looks along +Y from -Y, tilted down slightly.
* The ground contact point (feet) is the world origin.
* Materials named with the TEAM_ prefix form the faction-colour layer, which is
  rendered in a second pass and tinted at runtime.
"""

import bpy
import bmesh
import math
import os
import json
import random
import numpy as np
from mathutils import Vector, Euler

PX_PER_M = 56.0
CAMERA_ELEVATION_DEG = 11.0
OUTLINE_COLOR = (0.07, 0.055, 0.05)

# ---------------------------------------------------------------------------
# Scene setup
# ---------------------------------------------------------------------------


def reset_scene():
    """Remove every object/datablock so builds are reproducible."""
    global _HOLDOUT
    _MATERIAL_CACHE.clear()
    _HOLDOUT = None
    if bpy.context.object and bpy.context.object.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    for collection in (bpy.data.objects, bpy.data.meshes, bpy.data.materials, bpy.data.lights,
                       bpy.data.cameras, bpy.data.curves, bpy.data.images, bpy.data.node_groups,
                       bpy.data.actions, bpy.data.worlds, bpy.data.textures):
        for block in list(collection):
            try:
                collection.remove(block)
            except Exception:
                pass
    for coll in list(bpy.data.collections):
        bpy.data.collections.remove(coll)
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = 1
    return scene


RENDER_SAMPLE_SCALE = 2.0


def setup_render(width, height, samples=24, transparent=True, engine='BLENDER_EEVEE'):
    scene = bpy.context.scene
    try:
        scene.render.engine = engine
    except TypeError:
        scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = int(width)
    scene.render.resolution_y = int(height)
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = transparent
    scene.render.filter_size = 1.0
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    scene.render.image_settings.color_depth = '8'
    try:
        scene.view_settings.view_transform = 'Standard'
        scene.view_settings.look = 'None'
    except TypeError:
        pass
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    if scene.render.engine == 'BLENDER_EEVEE':
        ee = scene.eevee
        ee.taa_render_samples = max(samples, int(samples * RENDER_SAMPLE_SCALE))
        ee.use_shadows = True
        ee.shadow_ray_count = 3
        ee.shadow_step_count = 12
        ee.use_raytracing = True
        try:
            ee.ray_tracing_method = 'SCREEN'
        except TypeError:
            pass
        ee.use_fast_gi = True
        try:
            ee.fast_gi_method = 'GLOBAL_ILLUMINATION'
        except TypeError:
            pass
        ee.fast_gi_distance = 0.8
    else:
        scene.cycles.samples = samples
        scene.cycles.use_denoising = True
    return scene


def setup_world(color=(0.55, 0.6, 0.7), strength=0.55):
    world = bpy.data.worlds.new('AOW_World')
    bpy.context.scene.world = world
    try:
        world.use_nodes = True
    except Exception:
        pass
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = (*color, 1.0)
    bg.inputs['Strength'].default_value = strength
    return world


def setup_camera(width_px, height_px, anchor_px=None, elevation_deg=CAMERA_ELEVATION_DEG, px_per_m=PX_PER_M):
    """Orthographic camera so that the world origin projects to `anchor_px` (x from left, y from top)."""
    scene = bpy.context.scene
    cam_data = bpy.data.cameras.new('AOW_Camera')
    cam_data.type = 'ORTHO'
    cam_data.sensor_fit = 'HORIZONTAL'
    cam_data.ortho_scale = width_px / px_per_m
    cam_data.clip_start = 0.1
    cam_data.clip_end = 200.0
    cam = bpy.data.objects.new('AOW_Camera', cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    elev = math.radians(elevation_deg)
    distance = 60.0
    cam.rotation_euler = Euler((math.pi / 2 - elev, 0.0, 0.0), 'XYZ')
    cam.location = Vector((0.0, -distance * math.cos(elev), distance * math.sin(elev)))

    if anchor_px is None:
        anchor_px = (width_px / 2, height_px - 12)
    # With a horizontal sensor fit, camera shift is a fraction of the render width
    # (this matters for frames taller than they are wide, e.g. platform towers).
    largest = width_px
    cam_data.shift_x = (width_px / 2 - anchor_px[0]) / largest
    cam_data.shift_y = (anchor_px[1] - height_px / 2) / largest
    return cam


def add_sun(name, direction, energy, color=(1, 1, 1), angle_deg=6.0):
    light = bpy.data.lights.new(name, 'SUN')
    light.energy = energy
    light.color = color
    light.angle = math.radians(angle_deg)
    obj = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(obj)
    d = Vector(direction).normalized()
    obj.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return obj


def setup_studio_lights(key=3.6, fill=0.9, rim=2.2, warm=(1.0, 0.93, 0.82), cool=(0.72, 0.82, 1.0)):
    """Consistent key/fill/rim rig used for every sprite (light comes from upper front-left)."""
    add_sun('Key', (0.45, 0.85, -0.75), key, warm, 8.0)
    add_sun('Fill', (-0.6, 0.6, -0.3), fill, cool, 20.0)
    add_sun('Rim', (-0.3, -0.9, -0.35), rim, (1.0, 0.95, 0.9), 4.0)


# ---------------------------------------------------------------------------
# Materials
# ---------------------------------------------------------------------------

_MATERIAL_CACHE = {}


def _principled(mat):
    return next(n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def hex_color(value):
    value = value.lstrip('#')
    r, g, b = (int(value[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    # sRGB -> linear for shader inputs.
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b))


def make_material(name, color, rough=0.6, metal=0.0, kind='plain', emission=None, emission_strength=0.0,
                  variation=0.12, bump=0.25, coat=0.0, team=False, alpha=1.0):
    """Stylised PBR material with procedural colour variation and micro bump."""
    key = name
    if key in _MATERIAL_CACHE and _MATERIAL_CACHE[key].name in bpy.data.materials:
        return _MATERIAL_CACHE[key]
    mat_name = ('TEAM_' + name) if team else name
    mat = bpy.data.materials.new(mat_name)
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    bsdf = _principled(mat)
    base = hex_color(color) if isinstance(color, str) else color
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if coat > 0 and 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = coat
    if emission is not None:
        em = hex_color(emission) if isinstance(emission, str) else emission
        bsdf.inputs['Emission Color'].default_value = (*em, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        try:
            mat.surface_render_method = 'BLENDED'
        except Exception:
            pass

    if variation > 0 or bump > 0 or kind not in ('plain', 'magic'):
        _detail_texture(nt, bsdf, base, rough, kind, variation, bump, cavity=emission is None or emission_strength <= 0)

    mat['aow_team'] = bool(team)
    mat['aow_emissive'] = emission is not None and emission_strength > 0
    _MATERIAL_CACHE[key] = mat
    return mat


# ---------------------------------------------------------------------------
# Procedural surface detail (v2): kind-specific patterns + cavity darkening
# ---------------------------------------------------------------------------

DETAIL_QUALITY = 2  # 1 = legacy noise only, 2 = patterns + cavity occlusion


def _socket(sockets, identifier):
    for sock in sockets:
        if sock.identifier == identifier:
            return sock
    raise KeyError(identifier)


def _mix_color(nt, a, b, fac, blend='MULTIPLY'):
    """Colour mix that works on Blender 4.x and 5.x (ShaderNodeMix in RGBA mode)."""
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = blend
    if isinstance(fac, (int, float)):
        _socket(mix.inputs, 'Factor_Float').default_value = fac
    else:
        nt.links.new(fac, _socket(mix.inputs, 'Factor_Float'))
    for ident, src in (('A_Color', a), ('B_Color', b)):
        if isinstance(src, tuple):
            _socket(mix.inputs, ident).default_value = src
        else:
            nt.links.new(src, _socket(mix.inputs, ident))
    return _socket(mix.outputs, 'Result_Color')


def _math(nt, op, a, b=0.0, clamp=False):
    node = nt.nodes.new('ShaderNodeMath')
    node.operation = op
    node.use_clamp = clamp
    for idx, src in ((0, a), (1, b)):
        if isinstance(src, (int, float)):
            node.inputs[idx].default_value = src
        else:
            nt.links.new(src, node.inputs[idx])
    return node.outputs[0]


def _detail_texture(nt, bsdf, base, rough, kind, variation, bump, cavity=True):
    tex_coord = nt.nodes.new('ShaderNodeTexCoord')
    vec = tex_coord.outputs['Object']
    noise = nt.nodes.new('ShaderNodeTexNoise')
    scale = {'wood': 6.0, 'bark': 4.0, 'stone': 3.5, 'metal': 9.0, 'cloth': 14.0, 'leather': 10.0,
             'skin': 5.0, 'foliage': 7.0, 'magic': 3.0}.get(kind, 6.0)
    noise.inputs['Scale'].default_value = scale
    noise.inputs['Detail'].default_value = 5.0
    noise.inputs['Roughness'].default_value = 0.55
    noise_vec = vec
    if kind in ('wood', 'bark'):
        mapping = nt.nodes.new('ShaderNodeMapping')
        mapping.inputs['Scale'].default_value = (4.0, 4.0, 0.6)
        nt.links.new(vec, mapping.inputs['Vector'])
        noise_vec = mapping.outputs['Vector']
    nt.links.new(noise_vec, noise.inputs['Vector'])
    fac = noise.outputs['Fac']

    # Colour mottling (as before).
    color = None
    if variation > 0:
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        dark = tuple(max(0.0, c * (1 - variation * 1.6)) for c in base)
        light = tuple(min(1.0, c * (1 + variation)) for c in base)
        ramp.color_ramp.elements[0].position = 0.35
        ramp.color_ramp.elements[0].color = (*dark, 1)
        ramp.color_ramp.elements[1].position = 0.68
        ramp.color_ramp.elements[1].color = (*light, 1)
        nt.links.new(fac, ramp.inputs['Fac'])
        color = ramp.outputs['Color']

    height = fac
    rough_out = None
    if DETAIL_QUALITY >= 2:
        pattern = None
        pattern_strength = 0.0
        if kind in ('wood', 'bark'):
            # Growth bands distorted by the grain noise.
            wave = nt.nodes.new('ShaderNodeTexWave')
            wave.wave_type = 'BANDS'
            try:
                wave.bands_direction = 'Z'
            except Exception:
                pass
            wave.inputs['Scale'].default_value = 3.0 if kind == 'bark' else 5.5
            wave.inputs['Distortion'].default_value = 7.0
            wave.inputs['Detail'].default_value = 3.0
            nt.links.new(noise_vec, wave.inputs['Vector'])
            pattern = wave.outputs['Fac']
            pattern_strength = 0.28 if kind == 'wood' else 0.38
        elif kind == 'metal':
            # Brushed streaks and fine scratches that also roughen the surface.
            streak_map = nt.nodes.new('ShaderNodeMapping')
            streak_map.inputs['Scale'].default_value = (1.0, 60.0, 60.0)
            nt.links.new(vec, streak_map.inputs['Vector'])
            streak = nt.nodes.new('ShaderNodeTexNoise')
            streak.inputs['Scale'].default_value = 3.0
            streak.inputs['Detail'].default_value = 2.0
            nt.links.new(streak_map.outputs['Vector'], streak.inputs['Vector'])
            vor = nt.nodes.new('ShaderNodeTexVoronoi')
            try:
                vor.feature = 'DISTANCE_TO_EDGE'
            except Exception:
                pass
            vor.inputs['Scale'].default_value = 34.0
            nt.links.new(vec, vor.inputs['Vector'])
            scratches = _math(nt, 'MULTIPLY', _math(nt, 'LESS_THAN', vor.outputs['Distance'], 0.01), 0.5)
            pattern = _math(nt, 'MAXIMUM', _math(nt, 'MULTIPLY', streak.outputs['Fac'], 0.6), scratches)
            pattern_strength = 0.07
            rough_out = _math(nt, 'ADD', _math(nt, 'MULTIPLY', scratches, 0.18), rough, clamp=True)
        elif kind == 'cloth':
            # Fine weave: crossed bands at high frequency.
            wx = nt.nodes.new('ShaderNodeTexWave')
            wx.wave_type = 'BANDS'
            wx.inputs['Scale'].default_value = 70.0
            nt.links.new(vec, wx.inputs['Vector'])
            wy = nt.nodes.new('ShaderNodeTexWave')
            wy.wave_type = 'BANDS'
            try:
                wy.bands_direction = 'Z'
            except Exception:
                pass
            wy.inputs['Scale'].default_value = 70.0
            nt.links.new(vec, wy.inputs['Vector'])
            pattern = _math(nt, 'MULTIPLY', wx.outputs['Fac'], wy.outputs['Fac'])
            pattern_strength = 0.12
        elif kind in ('stone',):
            # Irregular cells with darker cracks between them.
            cells = nt.nodes.new('ShaderNodeTexVoronoi')
            cells.inputs['Scale'].default_value = 4.5
            nt.links.new(vec, cells.inputs['Vector'])
            edges = nt.nodes.new('ShaderNodeTexVoronoi')
            try:
                edges.feature = 'DISTANCE_TO_EDGE'
            except Exception:
                pass
            edges.inputs['Scale'].default_value = 4.5
            nt.links.new(vec, edges.inputs['Vector'])
            crack = _math(nt, 'LESS_THAN', edges.outputs['Distance'], 0.04)
            pattern = _math(nt, 'SUBTRACT', _math(nt, 'MULTIPLY', cells.outputs['Distance'], 0.8), _math(nt, 'MULTIPLY', crack, 0.6))
            pattern_strength = 0.3
        elif kind in ('leather', 'skin', 'foliage'):
            pores = nt.nodes.new('ShaderNodeTexVoronoi')
            pores.inputs['Scale'].default_value = {'leather': 55.0, 'skin': 90.0, 'foliage': 25.0}[kind]
            nt.links.new(vec, pores.inputs['Vector'])
            pattern = pores.outputs['Distance']
            pattern_strength = {'leather': 0.14, 'skin': 0.04, 'foliage': 0.18}[kind]
        if pattern is not None:
            if color is not None:
                shade = nt.nodes.new('ShaderNodeValToRGB')
                shade.color_ramp.elements[0].color = (0.62, 0.6, 0.58, 1)
                shade.color_ramp.elements[1].color = (1.08, 1.06, 1.04, 1)
                nt.links.new(pattern, shade.inputs['Fac'])
                color = _mix_color(nt, color, shade.outputs['Color'], pattern_strength * 2.2, 'MULTIPLY')
            height = _math(nt, 'ADD', fac, _math(nt, 'MULTIPLY', pattern, 0.6))

    if color is not None and cavity and DETAIL_QUALITY >= 2:
        # Cavity occlusion: creases, joints and the undersides of gear read darker.
        ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
        try:
            ao.samples = 8
        except Exception:
            pass
        ao.inputs['Distance'].default_value = 0.09
        nt.links.new(color, ao.inputs['Color'])
        cav = nt.nodes.new('ShaderNodeValToRGB')
        cav.color_ramp.elements[0].position = 0.0
        cav.color_ramp.elements[0].color = (0.5, 0.48, 0.47, 1)
        cav.color_ramp.elements[1].position = 0.85
        cav.color_ramp.elements[1].color = (1, 1, 1, 1)
        nt.links.new(ao.outputs['AO'], cav.inputs['Fac'])
        color = _mix_color(nt, color, cav.outputs['Color'], 1.0, 'MULTIPLY')

    if color is not None:
        nt.links.new(color, bsdf.inputs['Base Color'])
    if rough_out is not None:
        nt.links.new(rough_out, bsdf.inputs['Roughness'])
    if bump > 0:
        bump_node = nt.nodes.new('ShaderNodeBump')
        bump_node.inputs['Strength'].default_value = bump
        bump_node.inputs['Distance'].default_value = 0.02
        nt.links.new(height, bump_node.inputs['Height'])
        nt.links.new(bump_node.outputs['Normal'], bsdf.inputs['Normal'])


def team_material(name='cloth', rough=0.75, kind='cloth'):
    """Neutral light material that receives the faction tint at runtime."""
    return make_material('team_' + name, (0.82, 0.82, 0.84), rough=rough, kind=kind, variation=0.08, bump=0.15, team=True)


def preset(name):
    """Shared palette of stylised materials."""
    table = {
        'skin': dict(color='#d9a07a', rough=0.55, kind='skin', variation=0.08, bump=0.05),
        'skin_dark': dict(color='#9a6447', rough=0.55, kind='skin', variation=0.08, bump=0.05),
        'leather': dict(color='#6e4529', rough=0.72, kind='leather', variation=0.18, bump=0.3),
        'leather_dark': dict(color='#3f2a1c', rough=0.75, kind='leather', variation=0.16, bump=0.3),
        'iron': dict(color='#9aa3ad', rough=0.48, metal=0.8, kind='metal', variation=0.1, bump=0.12),
        'steel': dict(color='#c4ccd6', rough=0.3, metal=0.9, kind='metal', variation=0.06, bump=0.08),
        'dark_iron': dict(color='#4b5058', rough=0.4, metal=0.8, kind='metal', variation=0.12, bump=0.15),
        'bronze': dict(color='#b9803e', rough=0.3, metal=0.9, kind='metal', variation=0.1, bump=0.1),
        'gold': dict(color='#e7b84a', rough=0.25, metal=1.0, kind='metal', variation=0.08, bump=0.05),
        'wood': dict(color='#8a5a33', rough=0.7, kind='wood', variation=0.25, bump=0.35),
        'wood_dark': dict(color='#553621', rough=0.75, kind='wood', variation=0.22, bump=0.35),
        'wood_light': dict(color='#b58554', rough=0.68, kind='wood', variation=0.22, bump=0.3),
        'stone': dict(color='#8f8c86', rough=0.85, kind='stone', variation=0.22, bump=0.5),
        'stone_dark': dict(color='#5c5a58', rough=0.88, kind='stone', variation=0.22, bump=0.5),
        'stone_warm': dict(color='#a99a83', rough=0.85, kind='stone', variation=0.2, bump=0.45),
        'cloth_brown': dict(color='#7b5a3a', rough=0.85, kind='cloth', variation=0.12, bump=0.2),
        'cloth_green': dict(color='#4d6b3a', rough=0.85, kind='cloth', variation=0.14, bump=0.2),
        'cloth_cream': dict(color='#d8c9a3', rough=0.85, kind='cloth', variation=0.1, bump=0.2),
        'cloth_dark': dict(color='#2f2a33', rough=0.85, kind='cloth', variation=0.12, bump=0.2),
        'cloth_violet': dict(color='#4a3470', rough=0.8, kind='cloth', variation=0.14, bump=0.2),
        'cloth_navy': dict(color='#26324f', rough=0.82, kind='cloth', variation=0.12, bump=0.2),
        'hair_brown': dict(color='#4a2f1d', rough=0.7, kind='cloth', variation=0.2, bump=0.3),
        'hair_blond': dict(color='#c49a52', rough=0.7, kind='cloth', variation=0.2, bump=0.3),
        'hair_black': dict(color='#1f1a19', rough=0.6, kind='cloth', variation=0.2, bump=0.3),
        'hair_white': dict(color='#d9d6d0', rough=0.7, kind='cloth', variation=0.12, bump=0.3),
        'rope': dict(color='#b39864', rough=0.85, kind='cloth', variation=0.2, bump=0.4),
        'fur_grey': dict(color='#7d7670', rough=0.9, kind='cloth', variation=0.25, bump=0.5),
        'fur_dark': dict(color='#4a403b', rough=0.9, kind='cloth', variation=0.25, bump=0.5),
        'fur_light': dict(color='#c8bdb0', rough=0.9, kind='cloth', variation=0.2, bump=0.5),
        'bark': dict(color='#5d4430', rough=0.9, kind='bark', variation=0.3, bump=0.8),
        'moss': dict(color='#5e8a3a', rough=0.9, kind='foliage', variation=0.25, bump=0.5),
        'leaf': dict(color='#4f8f3c', rough=0.7, kind='foliage', variation=0.25, bump=0.3),
        'leaf_autumn': dict(color='#c47a2c', rough=0.7, kind='foliage', variation=0.25, bump=0.3),
        'bone': dict(color='#e3dccb', rough=0.6, kind='stone', variation=0.1, bump=0.2),
        'horn': dict(color='#3a2f28', rough=0.45, kind='stone', variation=0.15, bump=0.1),
        'scale_green': dict(color='#4f7f5a', rough=0.45, kind='leather', variation=0.2, bump=0.4, coat=0.3),
        'scale_belly': dict(color='#c9b27c', rough=0.6, kind='leather', variation=0.15, bump=0.3),
        'arcane_glow': dict(color='#5b3fd1', rough=0.3, kind='magic', emission='#8d74ff', emission_strength=6.0, variation=0.05, bump=0),
        'arcane_cyan': dict(color='#2d6fd6', rough=0.3, kind='magic', emission='#63d5ff', emission_strength=6.0, variation=0.05, bump=0),
        'fel_glow': dict(color='#6a2ca8', rough=0.3, kind='magic', emission='#c35cff', emission_strength=5.0, variation=0.05, bump=0),
        'rune_orange': dict(color='#b34a12', rough=0.3, kind='magic', emission='#ff9a3c', emission_strength=7.0, variation=0.05, bump=0),
        'rune_blue': dict(color='#1d4fa8', rough=0.3, kind='magic', emission='#5fd0ff', emission_strength=7.0, variation=0.05, bump=0),
        'nature_glow': dict(color='#3c8f3a', rough=0.3, kind='magic', emission='#9dff6a', emission_strength=4.0, variation=0.05, bump=0),
        'star_glow': dict(color='#9ad7ff', rough=0.2, kind='magic', emission='#e4f6ff', emission_strength=8.0, variation=0.03, bump=0),
        'void': dict(color='#120c1c', rough=0.35, metal=0.3, kind='magic', variation=0.1, bump=0.1),
        'void_glow': dict(color='#4b1670', rough=0.3, kind='magic', emission='#d14cff', emission_strength=6.0, variation=0.05, bump=0),
        'astral_plate': dict(color='#d9e2f2', rough=0.22, metal=0.85, kind='metal', variation=0.05, bump=0.05),
        'astral_dark': dict(color='#2c3456', rough=0.3, metal=0.7, kind='metal', variation=0.08, bump=0.05),
        'crystal': dict(color='#7fd6ff', rough=0.1, kind='magic', emission='#9fe8ff', emission_strength=2.5, variation=0.05, bump=0, coat=1.0),
        'eye_glow': dict(color='#ffd27a', rough=0.3, kind='magic', emission='#ffe2a0', emission_strength=10.0, variation=0, bump=0),
        'ember': dict(color='#ff6a1a', rough=0.4, kind='magic', emission='#ff7b2a', emission_strength=9.0, variation=0.05, bump=0),
        'thatch': dict(color='#b49352', rough=0.95, kind='cloth', variation=0.3, bump=0.7),
        'roof_red': dict(color='#8c3b2c', rough=0.8, kind='stone', variation=0.2, bump=0.4),
        'roof_slate': dict(color='#3f4a59', rough=0.75, kind='stone', variation=0.2, bump=0.4),
        'plaster': dict(color='#d8cbb0', rough=0.9, kind='stone', variation=0.15, bump=0.3),
        'dirt': dict(color='#7a5b3c', rough=0.95, kind='stone', variation=0.3, bump=0.6),
        'grass': dict(color='#5c8f3b', rough=0.9, kind='foliage', variation=0.3, bump=0.5),
        'black': dict(color='#141210', rough=0.6, kind='plain', variation=0.0, bump=0.0),
        'white': dict(color='#f3efe8', rough=0.5, kind='plain', variation=0.05, bump=0.0),
        'eye_white': dict(color='#f4efe6', rough=0.3, kind='plain', variation=0.0, bump=0.0),
    }
    spec = dict(table[name])
    color = spec.pop('color')
    return make_material(name, color, **spec)


# ---------------------------------------------------------------------------
# Geometry helpers (data API, no operators -> safe in background mode)
# ---------------------------------------------------------------------------

def _link(obj, parent=None, collection=None):
    (collection or bpy.context.scene.collection).objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def _finish(mesh, bm, smooth):
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = smooth
    return mesh


def _mesh_object(name, mesh, material, parent, location, rotation, scale, bevel, bevel_segments, smooth_after_bevel=True):
    obj = bpy.data.objects.new(name, mesh)
    if material is not None:
        mesh.materials.append(material)
    obj.location = location
    obj.rotation_euler = Euler(tuple(math.radians(a) for a in rotation), 'XYZ')
    obj.scale = scale
    _link(obj, parent)
    if bevel > 0:
        mod = obj.modifiers.new('Bevel', 'BEVEL')
        mod.width = bevel
        mod.segments = bevel_segments
        mod.limit_method = 'ANGLE'
        mod.angle_limit = math.radians(40)
        try:
            mod.harden_normals = True
        except Exception:
            pass
    return obj


def box(name, size, location=(0, 0, 0), material=None, parent=None, rotation=(0, 0, 0), bevel=0.02,
        segments=3, offset=(0, 0, 0), taper=None, scale=(1, 1, 1)):
    """Bevelled box. `offset` moves the geometry relative to the object origin (pivot).
    `taper` = (sx, sy) scales the top face, giving wedge/trapezoid shapes."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
        if taper is not None and v.co.z > 0:
            v.co.x *= taper[0]
            v.co.y *= taper[1]
        v.co += Vector(offset)
    _finish(mesh, bm, smooth=False)
    return _mesh_object(name, mesh, material, parent, location, rotation, scale, bevel, segments)


def sphere(name, radius, location=(0, 0, 0), material=None, parent=None, scale=(1, 1, 1), rotation=(0, 0, 0),
           segments=32, rings=18, offset=(0, 0, 0)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segments, v_segments=rings, radius=radius)
    for v in bm.verts:
        v.co += Vector(offset)
    _finish(mesh, bm, smooth=True)
    return _mesh_object(name, mesh, material, parent, location, rotation, scale, 0, 0)


def cylinder(name, radius, depth, location=(0, 0, 0), material=None, parent=None, rotation=(0, 0, 0),
             radius_top=None, segments=28, bevel=0.01, offset=(0, 0, 0), scale=(1, 1, 1), smooth=True, cap=True):
    """Cylinder/cone along local Z, centred on its origin unless offset."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, cap_tris=False, segments=segments, radius1=radius,
                          radius2=radius if radius_top is None else radius_top, depth=depth)
    for v in bm.verts:
        v.co += Vector(offset)
    _finish(mesh, bm, smooth=smooth)
    obj = _mesh_object(name, mesh, material, parent, location, rotation, scale, bevel, 2)
    return obj


def torus(name, major, minor, location=(0, 0, 0), material=None, parent=None, rotation=(0, 0, 0),
          major_segments=36, minor_segments=12, scale=(1, 1, 1)):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    for i in range(major_segments):
        a = 2 * math.pi * i / major_segments
        for j in range(minor_segments):
            b = 2 * math.pi * j / minor_segments
            x = (major + minor * math.cos(b)) * math.cos(a)
            y = (major + minor * math.cos(b)) * math.sin(a)
            z = minor * math.sin(b)
            bm.verts.new((x, y, z))
    bm.verts.ensure_lookup_table()
    for i in range(major_segments):
        for j in range(minor_segments):
            a = i * minor_segments + j
            b = ((i + 1) % major_segments) * minor_segments + j
            c = ((i + 1) % major_segments) * minor_segments + (j + 1) % minor_segments
            d = i * minor_segments + (j + 1) % minor_segments
            bm.faces.new((bm.verts[a], bm.verts[b], bm.verts[c], bm.verts[d]))
    _finish(mesh, bm, smooth=True)
    return _mesh_object(name, mesh, material, parent, location, rotation, scale, 0, 0)


def lathe(name, profile, location=(0, 0, 0), material=None, parent=None, rotation=(0, 0, 0), segments=32,
          scale=(1, 1, 1), smooth=True):
    """Revolve a list of (radius, z) points around local Z."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    rings = []
    for (r, z) in profile:
        ring = []
        for i in range(segments):
            a = 2 * math.pi * i / segments
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for i in range(segments):
            j = (i + 1) % segments
            bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    if profile[0][0] > 0.0001:
        bm.faces.new(list(reversed(rings[0])))
    if profile[-1][0] > 0.0001:
        bm.faces.new(rings[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.00001)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _finish(mesh, bm, smooth=smooth)
    return _mesh_object(name, mesh, material, parent, location, rotation, scale, 0, 0)


def extrude_profile(name, points, depth, location=(0, 0, 0), material=None, parent=None, rotation=(0, 0, 0),
                    bevel=0.01, scale=(1, 1, 1)):
    """Extrude a 2D polygon given in the XZ plane by `depth` along Y (centred). Great for blades and banners."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    front = [bm.verts.new((x, -depth / 2, z)) for (x, z) in points]
    back = [bm.verts.new((x, depth / 2, z)) for (x, z) in points]
    n = len(points)
    bm.faces.new(front)
    bm.faces.new(list(reversed(back)))
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], front[j], back[j], back[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _finish(mesh, bm, smooth=False)
    return _mesh_object(name, mesh, material, parent, location, rotation, scale, bevel, 1)


def soften(obj, levels=1, smooth=True):
    """Round a blocky mesh with a Catmull-Clark subdivision (after any bevel), for organic forms."""
    mod = obj.modifiers.new('Subsurf', 'SUBSURF')
    mod.levels = levels
    mod.render_levels = levels
    if smooth and obj.type == 'MESH':
        for poly in obj.data.polygons:
            poly.use_smooth = True
    return obj


def limb(name, radius_bottom, radius_top, length, location=(0, 0, 0), material=None, parent=None, bulge=0.12,
         segments=24, rotation=(0, 0, 0)):
    """Tapered limb segment along -Z from its origin, with a gentle muscle bulge (lathe profile)."""
    rb, rt = radius_bottom, radius_top
    mid = (rb + rt) * 0.5 * (1 + bulge)
    profile = [
        (0.0, -length * 0.5 - rb * 0.25),
        (rb * 0.9, -length * 0.5),
        (rb, -length * 0.34),
        (mid, -length * 0.02),
        (rt * (1 + bulge * 0.4), length * 0.3),
        (rt, length * 0.5),
        (0.0, length * 0.5 + rt * 0.25),
    ]
    return lathe(name, profile, location, material, parent, rotation, segments=segments)

def empty(name, location=(0, 0, 0), parent=None, rotation=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    obj.location = location
    obj.rotation_euler = Euler(tuple(math.radians(a) for a in rotation), 'XYZ')
    obj.empty_display_size = 0.1
    _link(obj, parent)
    return obj


def ground_shadow(radius_x=0.45, radius_y=0.25, darkness=0.55, name='ContactShadow'):
    """Soft blob shadow plane at the feet; keeps units grounded on any backdrop."""
    mat = bpy.data.materials.new(name + '_mat')
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emission = nt.nodes.new('ShaderNodeEmission')
    emission.inputs['Color'].default_value = (0.02, 0.015, 0.01, 1)
    transparent = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    grad = nt.nodes.new('ShaderNodeTexGradient')
    grad.gradient_type = 'SPHERICAL'
    coord = nt.nodes.new('ShaderNodeTexCoord')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (darkness, darkness, darkness, 1)
    nt.links.new(coord.outputs['Object'], grad.inputs['Vector'])
    nt.links.new(grad.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], mix.inputs['Fac'])
    nt.links.new(transparent.outputs['BSDF'], mix.inputs[1])
    nt.links.new(emission.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    try:
        mat.surface_render_method = 'BLENDED'
    except Exception:
        pass
    mat['aow_shadow'] = True
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0)
    _finish(mesh, bm, smooth=False)
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(mat)
    obj.scale = (radius_x, radius_y, 1)
    obj.location = (0, 0, 0.004)
    _link(obj)
    obj.visible_shadow = False
    return obj


# ---------------------------------------------------------------------------
# Rig + animation helpers
# ---------------------------------------------------------------------------

class Rig:
    """A forward-kinematics object hierarchy. Joints are objects whose origins sit at the joint pivot."""

    def __init__(self, root):
        self.root = root
        self.joints = {}
        self.rest = {}

    def add(self, name, obj):
        self.joints[name] = obj
        self.rest[name] = (tuple(obj.location), tuple(obj.rotation_euler))
        return obj

    def reset(self):
        for name, obj in self.joints.items():
            loc, rot = self.rest[name]
            obj.location = loc
            obj.rotation_euler = rot

    def pose(self, values):
        """values: {joint: {'rx','ry','rz' (degrees, added to rest), 'x','y','z' (added to rest)}}"""
        self.reset()
        for name, channels in values.items():
            obj = self.joints.get(name)
            if obj is None:
                continue
            loc, rot = self.rest[name]
            obj.rotation_euler = Euler((rot[0] + math.radians(channels.get('rx', 0.0)),
                                        rot[1] + math.radians(channels.get('ry', 0.0)),
                                        rot[2] + math.radians(channels.get('rz', 0.0))), 'XYZ')
            obj.location = (loc[0] + channels.get('x', 0.0), loc[1] + channels.get('y', 0.0), loc[2] + channels.get('z', 0.0))

    def keyframe(self, frame):
        for obj in self.joints.values():
            obj.keyframe_insert('location', frame=frame)
            obj.keyframe_insert('rotation_euler', frame=frame)


def ease_in_out(t):
    return 0.5 - 0.5 * math.cos(math.pi * max(0.0, min(1.0, t)))


def ease_out(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def ease_in(t):
    t = max(0.0, min(1.0, t))
    return t ** 3


def lerp(a, b, t):
    return a + (b - a) * t


def blend_poses(a, b, t):
    """Blend two pose dicts."""
    out = {}
    for name in set(a) | set(b):
        ca, cb = a.get(name, {}), b.get(name, {})
        out[name] = {k: lerp(ca.get(k, 0.0), cb.get(k, 0.0), t) for k in set(ca) | set(cb)}
    return out


def key_sequence(keys, t):
    """keys: list of (time 0..1, pose dict, easing fn). Returns blended pose at t."""
    if t <= keys[0][0]:
        return keys[0][1]
    for i in range(len(keys) - 1):
        t0, p0, _ = keys[i]
        t1, p1, ease = keys[i + 1]
        if t0 <= t <= t1:
            local = (t - t0) / max(1e-6, t1 - t0)
            return blend_poses(p0, p1, (ease or ease_in_out)(local))
    return keys[-1][1]


FRAME_SCALE = 1.75  # animation smoothness: more samples per animation, same duration


def bake_animations(rig, animations, extra_frame_fn=None):
    """
    animations: list of dicts {name, frames, fn(t, i) -> pose, loop(bool), impact(optional index)}
    Keyframes every frame on a single timeline. Returns (frame_map, meta).
    """
    scene = bpy.context.scene
    frame = 1
    frame_map = []
    meta = {}
    for anim in animations:
        base_count = anim['frames']
        count = max(base_count, int(round(base_count * FRAME_SCALE)))
        impact = anim.get('impact')
        if impact is not None and base_count > 1:
            impact = int(round(impact / (base_count - 1) * (count - 1)))
        meta[anim['name']] = {
            'frames': count,
            'fps': round(anim.get('fps', 12) * count / base_count, 2),
            'loop': anim.get('loop', False),
            'impact': impact,
        }
        for i in range(count):
            t = i / count if anim.get('loop', False) else (i / max(1, count - 1))
            pose = anim['fn'](t, i)
            rig.pose(pose)
            rig.keyframe(frame)
            if extra_frame_fn:
                extra_frame_fn(anim['name'], t, i, frame)
            frame_map.append((frame, anim['name'], i))
            frame += 1
    scene.frame_start = 1
    scene.frame_end = frame - 1
    for obj in rig.joints.values():
        if obj.animation_data and obj.animation_data.action:
            _set_constant_interpolation(obj.animation_data.action)
    return frame_map, meta


def _set_constant_interpolation(action):
    try:
        curves = action.fcurves
    except AttributeError:
        curves = []
        try:
            for layer in action.layers:
                for strip in layer.strips:
                    for bag in strip.channelbags:
                        curves.extend(bag.fcurves)
        except Exception:
            curves = []
    for fc in curves:
        for kp in fc.keyframe_points:
            kp.interpolation = 'CONSTANT'


# ---------------------------------------------------------------------------
# Rendering
# ---------------------------------------------------------------------------

def render_frames(out_dir, prefix, frames):
    scene = bpy.context.scene
    os.makedirs(out_dir, exist_ok=True)
    paths = []
    for frame in frames:
        scene.frame_set(frame)
        path = os.path.join(out_dir, f'{prefix}_{frame:04d}.png')
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        paths.append(path)
    return paths


def render_still(path):
    scene = bpy.context.scene
    os.makedirs(os.path.dirname(path), exist_ok=True)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


_HOLDOUT = None


def holdout_material():
    global _HOLDOUT
    if _HOLDOUT is not None and _HOLDOUT.name in bpy.data.materials:
        return _HOLDOUT
    mat = bpy.data.materials.new('AOW_Holdout')
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    hold = nt.nodes.new('ShaderNodeHoldout')
    nt.links.new(hold.outputs['Holdout'], out.inputs['Surface'])
    _HOLDOUT = mat
    return mat


def set_team_pass(enabled):
    """Swap every non-team material for a holdout (and hide blob shadows) so only faction-colour parts render."""
    hold = holdout_material()
    for obj in bpy.data.objects:
        if obj.type != 'MESH':
            continue
        mesh = obj.data
        if enabled:
            if 'aow_saved_mats' not in obj:
                obj['aow_saved_mats'] = [m.name if m else '' for m in mesh.materials]
            for i, m in enumerate(mesh.materials):
                if m is None:
                    continue
                if m.get('aow_shadow'):
                    obj.hide_render = True
                elif not m.get('aow_team'):
                    mesh.materials[i] = hold
        else:
            saved = obj.get('aow_saved_mats')
            if saved:
                for i, name in enumerate(saved):
                    if name:
                        mesh.materials[i] = bpy.data.materials[name]
                del obj['aow_saved_mats']
            obj.hide_render = False


def scene_has_team_material():
    return any(m.get('aow_team') for m in bpy.data.materials)


# ---------------------------------------------------------------------------
# Image processing + atlas packing (numpy)
# ---------------------------------------------------------------------------

def load_rgba(path):
    img = bpy.data.images.load(path, check_existing=False)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape(h, w, 4)[::-1].copy()
    bpy.data.images.remove(img)
    return arr


def save_rgba(arr, path, fmt='WEBP', quality=90):
    h, w = arr.shape[:2]
    img = bpy.data.images.new('aow_tmp_save', width=w, height=h, alpha=True)
    flat = np.ascontiguousarray(arr[::-1]).reshape(-1).astype(np.float32)
    img.pixels.foreach_set(flat)
    scene = bpy.context.scene
    settings = scene.render.image_settings
    prev = (settings.file_format, settings.color_mode, settings.quality, settings.color_depth)
    settings.file_format = fmt
    settings.color_mode = 'RGBA' if arr.shape[2] == 4 and fmt != 'JPEG' else 'RGB'
    settings.quality = quality
    if fmt == 'PNG':
        settings.color_depth = '8'
        settings.compression = 90
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save_render(path, scene=scene)
    bpy.data.images.remove(img)
    settings.file_format, settings.color_mode, settings.quality, settings.color_depth = prev
    return path


def dilate(alpha, radius):
    out = alpha.copy()
    h, w = alpha.shape
    r = int(math.ceil(radius))
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > radius * radius + 0.5:
                continue
            shifted = np.zeros_like(alpha)
            ys0, ys1 = max(0, dy), h + min(0, dy)
            xs0, xs1 = max(0, dx), w + min(0, dx)
            shifted[ys0:ys1, xs0:xs1] = alpha[ys0 - dy:ys1 - dy, xs0 - dx:xs1 - dx]
            np.maximum(out, shifted, out=out)
    return out


def add_outline(arr, radius=1.6, color=OUTLINE_COLOR, opacity=0.9):
    """Composite a dark silhouette outline behind the sprite for readability."""
    alpha = arr[:, :, 3]
    outline_a = np.clip(dilate(alpha, radius) * opacity, 0, 1)
    out = np.empty_like(arr)
    a_s = alpha
    a_o = outline_a * (1 - a_s)
    out_a = a_s + a_o
    safe = np.maximum(out_a, 1e-6)
    for c in range(3):
        out[:, :, c] = (arr[:, :, c] * a_s + color[c] * a_o) / safe
    out[:, :, 3] = out_a
    return out


def trim_box(arr, threshold=0.004):
    alpha = arr[:, :, 3]
    ys, xs = np.where(alpha > threshold)
    if len(xs) == 0:
        return (0, 0, 1, 1)
    return (int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1)


def pack_atlas(entries, max_size=4096, padding=2):
    """
    entries: list of (name, arr) with arr already trimmed. Simple shelf packer sorted by height.
    Returns (atlas_arr, placements{name: (x, y, w, h)}).
    """
    items = sorted(entries, key=lambda e: (-e[1].shape[0], -e[1].shape[1]))
    total_area = sum((a.shape[0] + padding) * (a.shape[1] + padding) for _, a in items)
    width = 256
    while width * width < total_area * 1.15 and width < max_size:
        width *= 2
    widest = max(a.shape[1] for _, a in items) + padding * 2
    width = max(width, 1 << (widest - 1).bit_length())
    while True:
        placements = {}
        x = padding
        y = padding
        shelf_h = 0
        ok = True
        for name, a in items:
            h, w = a.shape[:2]
            if x + w + padding > width:
                x = padding
                y += shelf_h + padding
                shelf_h = 0
            placements[name] = (x, y, w, h)
            x += w + padding
            shelf_h = max(shelf_h, h)
        height = y + shelf_h + padding
        if height <= width * 2 or width >= max_size:
            break
        width *= 2
        if width > max_size:
            ok = False
            break
    height = 1 << (max(1, height) - 1).bit_length()
    if not ok or height > max_size:
        raise RuntimeError('Atlas overflow')
    atlas = np.zeros((height, width, 4), dtype=np.float32)
    lookup = dict(items)
    for name, (x, y, w, h) in placements.items():
        atlas[y:y + h, x:x + w] = lookup[name]
    return atlas, placements


def build_sprite_atlas(base_frames, team_frames, frame_names, out_image, out_json, source_size, anchor,
                       outline=True, extra_meta=None, quality=90):
    """
    base_frames/team_frames: lists of PNG paths in the same order as frame_names.
    Writes a Phaser JSON-hash atlas (WebP) where team frames are suffixed `_team`.
    """
    entries = []
    frames_json = {}
    sw, sh = source_size
    for idx, name in enumerate(frame_names):
        layers = [(name, base_frames[idx], outline)]
        if team_frames:
            layers.append((name + '_team', team_frames[idx], False))
        for frame_name, path, use_outline in layers:
            arr = load_rgba(path)
            if use_outline:
                arr = add_outline(arr)
            x0, y0, x1, y1 = trim_box(arr)
            cropped = arr[y0:y1, x0:x1]
            entries.append((frame_name, cropped))
            frames_json[frame_name] = {
                'rotated': False,
                'trimmed': True,
                'spriteSourceSize': {'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0},
                'sourceSize': {'w': sw, 'h': sh},
            }
    atlas, placements = pack_atlas(entries)
    for frame_name, (x, y, w, h) in placements.items():
        frames_json[frame_name]['frame'] = {'x': x, 'y': y, 'w': w, 'h': h}
    save_rgba(atlas, out_image, 'WEBP', quality)
    meta = {
        'app': 'aow-echoes-blender-pipeline',
        'image': os.path.basename(out_image),
        'size': {'w': atlas.shape[1], 'h': atlas.shape[0]},
        'scale': '1',
        'anchor': {'x': anchor[0] / sw, 'y': anchor[1] / sh},
    }
    if extra_meta:
        meta.update(extra_meta)
    with open(out_json, 'w', encoding='utf-8') as fh:
        json.dump({'frames': frames_json, 'meta': meta}, fh, separators=(',', ':'))
    return atlas.shape


def build_multi_atlas(items, out_image, out_json, extra_meta=None, quality=90):
    """
    items: list of dicts {name, path, team_path(optional), size:(w,h), anchor:(x,y), outline(bool)}.
    Each frame keeps its own normalised anchor in meta.anchors so differently framed sprites share one atlas.
    """
    entries = []
    frames_json = {}
    anchors = {}
    for item in items:
        sw, sh = item['size']
        layers = [(item['name'], item['path'], item.get('outline', True))]
        if item.get('team_path'):
            layers.append((item['name'] + '_team', item['team_path'], False))
        for frame_name, path, use_outline in layers:
            arr = load_rgba(path)
            if use_outline:
                arr = add_outline(arr, radius=item.get('outline_radius', 1.6))
            x0, y0, x1, y1 = trim_box(arr)
            entries.append((frame_name, arr[y0:y1, x0:x1]))
            frames_json[frame_name] = {
                'rotated': False,
                'trimmed': True,
                'spriteSourceSize': {'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0},
                'sourceSize': {'w': sw, 'h': sh},
            }
            anchors[frame_name] = {'x': item['anchor'][0] / sw, 'y': item['anchor'][1] / sh}
    atlas, placements = pack_atlas(entries)
    for frame_name, (x, y, w, h) in placements.items():
        frames_json[frame_name]['frame'] = {'x': x, 'y': y, 'w': w, 'h': h}
    save_rgba(atlas, out_image, 'WEBP', quality)
    meta = {'app': 'aow-echoes-blender-pipeline', 'image': os.path.basename(out_image), 'size': {'w': atlas.shape[1], 'h': atlas.shape[0]},
            'scale': '1', 'anchors': anchors, 'pxPerMetre': PX_PER_M}
    if extra_meta:
        meta.update(extra_meta)
    with open(out_json, 'w', encoding='utf-8') as fh:
        json.dump({'frames': frames_json, 'meta': meta}, fh, separators=(',', ':'))
    return atlas.shape


def project_to_frame(point, width_px, height_px):
    """Pixel position (x from left, y from top) of a world point in the current camera render."""
    from bpy_extras.object_utils import world_to_camera_view
    scene = bpy.context.scene
    co = world_to_camera_view(scene, scene.camera, Vector(point))
    return (co.x * width_px, (1 - co.y) * height_px)


def save_blend(path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=path, compress=True)


def repo_root():
    here = os.path.dirname(os.path.abspath(__file__))
    return os.path.abspath(os.path.join(here, '..', '..', '..'))


def parse_args(argv):
    """Parse `-- --key value --flag` style args passed after Blender's `--`."""
    if '--' in argv:
        argv = argv[argv.index('--') + 1:]
    else:
        argv = []
    out = {}
    key = None
    for token in argv:
        if token.startswith('--'):
            key = token[2:]
            out[key] = True
        elif key is not None:
            out[key] = token
            key = None
    return out


def seeded(seed):
    random.seed(seed)
    return random
