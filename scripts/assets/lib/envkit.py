"""Environment kit: terrain, vegetation, buildings and sky helpers used by the per-age battlefield builders."""

import math
import random
import bmesh
import bpy
from mathutils import Vector, noise
from . import aow
from .aow import box, sphere, cylinder, empty, extrude_profile


def emission_material(name, color, strength=1.0):
    mat = bpy.data.materials.new(name)
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*(aow.hex_color(color) if isinstance(color, str) else color), 1)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return mat


def gradient_sky_material(name, stops):
    """Vertical gradient emission (stops: list of (position 0 bottom..1 top, '#hex'))."""
    mat = bpy.data.materials.new(name)
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    coord = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(coord.outputs['Generated'], sep.inputs['Vector'])
    # Planes are built in local XY; local +Y points up once rotated to face the camera.
    nt.links.new(sep.outputs['Y'], ramp.inputs['Fac'])
    elements = ramp.color_ramp.elements
    while len(elements) < len(stops):
        elements.new(0.5)
    for element, (pos, color) in zip(elements, stops):
        element.position = pos
        element.color = (*aow.hex_color(color), 1)
    nt.links.new(ramp.outputs['Color'], em.inputs['Color'])
    nt.links.new(em.outputs['Emission'], out.inputs['Surface'])
    return mat


def glow_disc_material(name, color, strength=3.0, falloff=0.5):
    """Radial glow: emission fading to transparent (for suns, moons, nebula glows)."""
    mat = bpy.data.materials.new(name)
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    for node in list(nt.nodes):
        nt.nodes.remove(node)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*aow.hex_color(color), 1)
    em.inputs['Strength'].default_value = strength
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix = nt.nodes.new('ShaderNodeMixShader')
    grad = nt.nodes.new('ShaderNodeTexGradient')
    grad.gradient_type = 'SPHERICAL'
    coord = nt.nodes.new('ShaderNodeTexCoord')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp.color_ramp.elements[1].position = falloff
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    flat = nt.nodes.new('ShaderNodeSeparateXYZ')
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(coord.outputs['Object'], flat.inputs['Vector'])
    nt.links.new(flat.outputs['X'], comb.inputs['X'])
    nt.links.new(flat.outputs['Y'], comb.inputs['Y'])
    nt.links.new(comb.outputs['Vector'], grad.inputs['Vector'])
    nt.links.new(grad.outputs['Fac'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], mix.inputs['Fac'])
    nt.links.new(tr.outputs['BSDF'], mix.inputs[1])
    nt.links.new(em.outputs['Emission'], mix.inputs[2])
    nt.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    try:
        mat.surface_render_method = 'BLENDED'
    except Exception:
        pass
    return mat


def plane(name, size_x, size_y, location, material, rotation=(0, 0, 0), subdivisions=0, parent=None):
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    # Unit mesh (-1..1) scaled by the object so Object/Generated coordinates stay normalised for shaders.
    bmesh.ops.create_grid(bm, x_segments=max(1, subdivisions), y_segments=max(1, subdivisions), size=1.0)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(material)
    obj.scale = (size_x / 2, size_y / 2, 1)
    obj.location = location
    obj.rotation_euler = tuple(math.radians(a) for a in rotation)
    (bpy.context.scene.collection).objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def terrain(name, x0, x1, y0, y1, material, res_x=120, res_y=40, height_fn=None, parent=None):
    """Displaced ground grid. height_fn(x, y) -> z."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts = []
    for j in range(res_y + 1):
        row = []
        for i in range(res_x + 1):
            x = x0 + (x1 - x0) * i / res_x
            y = y0 + (y1 - y0) * j / res_y
            z = height_fn(x, y) if height_fn else 0.0
            row.append(bm.verts.new((x, y, z)))
        verts.append(row)
    for j in range(res_y):
        for i in range(res_x):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(material)
    bpy.context.scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    return obj


def ground_material(name, grass='#5f9440', dirt='#8a6a43', road_half_width=2.4, road_jitter=0.6, grass_dark='#3f6e2c',
                    flower=None):
    """Grass with a winding dirt road along the lane (road centred on y = 0)."""
    mat = bpy.data.materials.new(name)
    try:
        mat.use_nodes = True
    except Exception:
        pass
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Roughness'].default_value = 0.95
    coord = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(coord.outputs['Object'], sep.inputs['Vector'])
    # Road mask: |y + noise| < width
    road_noise = nt.nodes.new('ShaderNodeTexNoise')
    road_noise.inputs['Scale'].default_value = 0.35
    road_noise.inputs['Detail'].default_value = 3
    nt.links.new(coord.outputs['Object'], road_noise.inputs['Vector'])
    offset = nt.nodes.new('ShaderNodeMath')
    offset.operation = 'MULTIPLY_ADD'
    offset.inputs[1].default_value = road_jitter * 2
    offset.inputs[2].default_value = -road_jitter
    nt.links.new(road_noise.outputs['Fac'], offset.inputs[0])
    add = nt.nodes.new('ShaderNodeMath')
    add.operation = 'ADD'
    nt.links.new(sep.outputs['Y'], add.inputs[0])
    nt.links.new(offset.outputs['Value'], add.inputs[1])
    absn = nt.nodes.new('ShaderNodeMath')
    absn.operation = 'ABSOLUTE'
    nt.links.new(add.outputs['Value'], absn.inputs[0])
    edge = nt.nodes.new('ShaderNodeMapRange')
    edge.inputs['From Min'].default_value = road_half_width - 0.5
    edge.inputs['From Max'].default_value = road_half_width + 0.4
    nt.links.new(absn.outputs['Value'], edge.inputs['Value'])
    # Grass colour variation.
    gnoise = nt.nodes.new('ShaderNodeTexNoise')
    gnoise.inputs['Scale'].default_value = 1.6
    gnoise.inputs['Detail'].default_value = 6
    nt.links.new(coord.outputs['Object'], gnoise.inputs['Vector'])
    gramp = nt.nodes.new('ShaderNodeValToRGB')
    gramp.color_ramp.elements[0].position = 0.35
    gramp.color_ramp.elements[0].color = (*aow.hex_color(grass_dark), 1)
    gramp.color_ramp.elements[1].position = 0.7
    gramp.color_ramp.elements[1].color = (*aow.hex_color(grass), 1)
    nt.links.new(gnoise.outputs['Fac'], gramp.inputs['Fac'])
    dnoise = nt.nodes.new('ShaderNodeTexNoise')
    dnoise.inputs['Scale'].default_value = 3.0
    dnoise.inputs['Detail'].default_value = 5
    nt.links.new(coord.outputs['Object'], dnoise.inputs['Vector'])
    dramp = nt.nodes.new('ShaderNodeValToRGB')
    d = aow.hex_color(dirt)
    dramp.color_ramp.elements[0].position = 0.3
    dramp.color_ramp.elements[0].color = (d[0] * 0.7, d[1] * 0.7, d[2] * 0.7, 1)
    dramp.color_ramp.elements[1].position = 0.75
    dramp.color_ramp.elements[1].color = (min(1, d[0] * 1.15), min(1, d[1] * 1.15), min(1, d[2] * 1.15), 1)
    nt.links.new(dnoise.outputs['Fac'], dramp.inputs['Fac'])
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    nt.links.new(edge.outputs['Result'], mix.inputs['Factor'])
    nt.links.new(dramp.outputs['Color'], mix.inputs[6])
    nt.links.new(gramp.outputs['Color'], mix.inputs[7])
    final = mix.outputs[2]
    if flower:
        fnoise = nt.nodes.new('ShaderNodeTexVoronoi')
        fnoise.inputs['Scale'].default_value = 9.0
        nt.links.new(coord.outputs['Object'], fnoise.inputs['Vector'])
        fr = nt.nodes.new('ShaderNodeMapRange')
        fr.inputs['From Min'].default_value = 0.06
        fr.inputs['From Max'].default_value = 0.03
        nt.links.new(fnoise.outputs['Distance'], fr.inputs['Value'])
        fmul = nt.nodes.new('ShaderNodeMath')
        fmul.operation = 'MULTIPLY'
        nt.links.new(fr.outputs['Result'], fmul.inputs[0])
        nt.links.new(edge.outputs['Result'], fmul.inputs[1])
        fmix = nt.nodes.new('ShaderNodeMix')
        fmix.data_type = 'RGBA'
        nt.links.new(fmul.outputs['Value'], fmix.inputs['Factor'])
        nt.links.new(final, fmix.inputs[6])
        fmix.inputs[7].default_value = (*aow.hex_color(flower), 1)
        final = fmix.outputs[2]
    nt.links.new(final, bsdf.inputs['Base Color'])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.35
    nt.links.new(gnoise.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


def tree_conifer(name, location, height=4.0, mat_leaf=None, mat_trunk=None, parent=None, tiers=4, rng=None):
    rng = rng or random.Random(1)
    mat_leaf = mat_leaf or aow.preset('leaf')
    mat_trunk = mat_trunk or aow.preset('bark')
    root = empty(name, location=location, parent=parent, rotation=(0, 0, rng.uniform(0, 360)))
    cylinder(name + '_trunk', height * 0.05, height * 0.35, (0, 0, height * 0.17), mat_trunk, root, segments=14, bevel=0)
    for k in range(tiers):
        t = k / tiers
        r = height * (0.33 - 0.22 * t)
        cylinder(name + f'_tier{k}', r, height * 0.38, (0, 0, height * (0.28 + 0.2 * k)), mat_leaf, root, radius_top=r * 0.15,
                 segments=18, bevel=0, smooth=False)
    return root


def tree_round(name, location, height=4.5, mat_leaf=None, mat_trunk=None, parent=None, rng=None, blobs=6):
    rng = rng or random.Random(2)
    mat_leaf = mat_leaf or aow.preset('leaf')
    mat_trunk = mat_trunk or aow.preset('bark')
    root = empty(name, location=location, parent=parent)
    cylinder(name + '_trunk', height * 0.07, height * 0.55, (0, 0, height * 0.27), mat_trunk, root, radius_top=height * 0.045, segments=14, bevel=0)
    crown_z = height * 0.68
    for k in range(blobs):
        a = rng.uniform(0, math.tau)
        rr = rng.uniform(0.0, height * 0.18)
        r = height * rng.uniform(0.17, 0.27)
        sphere(name + f'_crown{k}', r, (math.cos(a) * rr, math.sin(a) * rr, crown_z + rng.uniform(-0.1, 0.25) * height),
               mat_leaf, root, scale=(1, 1, 0.85), segments=18, rings=11)
    return root


def bush(name, location, size=0.8, mat=None, parent=None, rng=None, blobs=4):
    rng = rng or random.Random(3)
    mat = mat or aow.preset('leaf')
    root = empty(name, location=location, parent=parent)
    for k in range(blobs):
        r = size * rng.uniform(0.35, 0.55)
        sphere(name + f'_b{k}', r, (rng.uniform(-size * 0.5, size * 0.5), rng.uniform(-0.2, 0.2), r * 0.7), mat, root,
               scale=(1.1, 1, 0.85), segments=18, rings=11)
    return root


def rock(name, location, size=0.6, mat=None, parent=None, rng=None):
    rng = rng or random.Random(4)
    mat = mat or aow.preset('stone')
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=size)
    seed = rng.uniform(0, 100)
    for v in bm.verts:
        n = noise.noise(v.co * 1.7 + Vector((seed, 0, 0)))
        v.co *= 1.0 + 0.35 * n
        v.co.z *= 0.62
        if v.co.z < 0:
            v.co.z *= 0.3
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(mat)
    obj.location = location
    obj.rotation_euler = (0, 0, rng.uniform(0, math.tau))
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def hill(name, location, radius, height, mat, parent=None, seed=0.0, res=48):
    """Smooth half-ellipsoid hill with gentle noise."""
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=res, v_segments=res // 2, radius=1.0)
    for v in bm.verts:
        n = noise.noise(Vector((v.co.x * 2 + seed, v.co.y * 2, v.co.z * 2)))
        v.co.x *= radius[0] * (1 + 0.08 * n)
        v.co.y *= radius[1]
        v.co.z = max(0.0, v.co.z) * height * (1 + 0.12 * n)
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    mesh.materials.append(mat)
    obj.location = location
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def cottage(name, location, width=2.4, depth=1.8, height=1.5, wall=None, roof=None, parent=None, rotation=0.0, chimney=True):
    wall = wall or aow.preset('plaster')
    roof = roof or aow.preset('thatch')
    root = empty(name, location=location, parent=parent, rotation=(0, 0, rotation))
    box(name + '_walls', (width, depth, height), (0, 0, height / 2), wall, root, bevel=0.04)
    for k in range(3):
        x = -width / 2 + width * (k + 0.5) / 3
        box(name + f'_beam{k}', (0.1, 0.06, height), (x, -depth / 2 - 0.02, height / 2), aow.preset('wood_dark'), root, bevel=0.01)
    box(name + '_beam_top', (width, 0.06, 0.1), (0, -depth / 2 - 0.02, height - 0.05), aow.preset('wood_dark'), root, bevel=0.01)
    box(name + '_door', (0.5, 0.05, 0.9), (-width * 0.2, -depth / 2 - 0.03, 0.45), aow.preset('wood_dark'), root, bevel=0.01)
    box(name + '_window', (0.35, 0.05, 0.3), (width * 0.25, -depth / 2 - 0.03, height * 0.6), emission_material(name + '_glow', '#ffc46b', 1.6), root,
        bevel=0.01)
    pts = [(-width / 2 - 0.25, height), (width / 2 + 0.25, height), (0, height + width * 0.55)]
    extrude_profile(name + '_roof', pts, depth + 0.35, (0, 0, 0), roof, root, bevel=0.05)
    if chimney:
        box(name + '_chimney', (0.3, 0.3, 0.9), (width * 0.28, 0.2, height + width * 0.35), aow.preset('stone'), root, bevel=0.03)
    return root


def windmill(name, location, parent=None, with_blades=True):
    root = empty(name, location=location, parent=parent)
    cylinder(name + '_tower', 1.0, 4.2, (0, 0, 2.1), aow.preset('plaster'), root, radius_top=0.7, segments=21, bevel=0.03)
    cylinder(name + '_cap', 0.85, 1.1, (0, 0, 4.7), aow.preset('roof_red'), root, radius_top=0.05, segments=21, bevel=0.02, smooth=False)
    box(name + '_door', (0.5, 0.1, 0.9), (0, -0.95, 0.45), aow.preset('wood_dark'), root, bevel=0.02)
    if with_blades:
        windmill_blades(name + '_blades', (0, -0.95, 4.1), parent=root)
    return root


def windmill_blades(name, location, parent=None):
    root = empty(name, location=location, parent=parent)
    sphere(name + '_hub', 0.22, (0, 0, 0), aow.preset('wood_dark'), root, segments=18, rings=10)
    for k in range(4):
        arm = empty(name + f'_arm{k}', parent=root, rotation=(0, k * 90 + 20, 0))
        box(name + f'_spar{k}', (0.1, 0.06, 2.6), (0, 0, 1.3), aow.preset('wood'), arm, bevel=0.01)
        box(name + f'_sail{k}', (0.6, 0.03, 2.0), (0.32, 0, 1.55), aow.preset('cloth_cream'), arm, bevel=0.01)
    return root


def fence(name, x0, x1, y, parent=None, mat=None):
    mat = mat or aow.preset('wood')
    root = empty(name, parent=parent)
    count = int((x1 - x0) / 0.9) + 1
    for k in range(count):
        x = x0 + k * 0.9
        box(name + f'_post{k}', (0.1, 0.1, 0.8), (x, y, 0.4), mat, root, bevel=0.01)
    for z in (0.35, 0.65):
        box(name + f'_rail{z}', (x1 - x0, 0.06, 0.07), ((x0 + x1) / 2, y - 0.03, z), mat, root, bevel=0.01)
    return root


def grass_tuft(name, location, height=0.45, mat=None, parent=None, rng=None, blades=9):
    rng = rng or random.Random(5)
    mat = mat or aow.preset('grass')
    root = empty(name, location=location, parent=parent)
    for k in range(blades):
        a = rng.uniform(-35, 35)
        h = height * rng.uniform(0.6, 1.1)
        blade = empty(name + f'_bl{k}', location=(rng.uniform(-0.15, 0.15), rng.uniform(-0.05, 0.05), 0), parent=root, rotation=(rng.uniform(-10, 10), a, 0))
        cylinder(name + f'_blm{k}', 0.035, h, (0, 0, h / 2), mat, blade, radius_top=0.002, segments=7, bevel=0, smooth=False)
    return root


def flower_patch(name, location, colors, parent=None, rng=None, count=5):
    rng = rng or random.Random(6)
    root = empty(name, location=location, parent=parent)
    for k in range(count):
        x, y = rng.uniform(-0.3, 0.3), rng.uniform(-0.1, 0.1)
        h = rng.uniform(0.2, 0.38)
        cylinder(name + f'_stem{k}', 0.012, h, (x, y, h / 2), aow.preset('leaf'), root, segments=7, bevel=0)
        mat = aow.make_material('flower_' + colors[k % len(colors)], colors[k % len(colors)], rough=0.6, variation=0.05, bump=0)
        sphere(name + f'_head{k}', 0.05, (x, y, h), mat, root, scale=(1, 1, 0.6), segments=14, rings=8)
    return root


def cloud(name, location, size=3.0, parent=None, rng=None, mat=None, puffs=9):
    rng = rng or random.Random(7)
    mat = mat or aow.make_material('cloud', '#ffffff', rough=1.0, kind='plain', variation=0.0, bump=0.0)
    root = empty(name, location=location, parent=parent)
    for k in range(puffs):
        t = k / max(1, puffs - 1)
        x = (t - 0.5) * size * 1.6
        r = size * (0.28 + 0.22 * math.sin(math.pi * t)) * rng.uniform(0.8, 1.15)
        sphere(name + f'_p{k}', r, (x, rng.uniform(-0.3, 0.3), r * 0.55 + rng.uniform(0, 0.25) * size * math.sin(math.pi * t)), mat, root,
               scale=(1.15, 0.8, 0.9), segments=24, rings=14)
    box(name + '_flat', (size * 1.7, size * 0.5, size * 0.15), (0, 0, size * 0.08), mat, root, bevel=size * 0.07)
    return root


# ---------------------------------------------------------------------------
# Later-age kit pieces
# ---------------------------------------------------------------------------

def column(name, location, height, mat, parent=None, broken=False, rng=None, radius=0.32):
    rng = rng or random.Random(11)
    root = empty(name, location=location, parent=parent, rotation=(rng.uniform(-3, 3), rng.uniform(-3, 3), 0))
    box(name + '_base', (radius * 3, radius * 3, 0.3), (0, 0, 0.15), mat, root, bevel=0.04)
    h = height * (rng.uniform(0.35, 0.7) if broken else 1.0)
    cylinder(name + '_shaft', radius, h, (0, 0, 0.3 + h / 2), mat, root, segments=21, bevel=0.02)
    if not broken:
        box(name + '_cap', (radius * 3, radius * 3, 0.28), (0, 0, 0.3 + h + 0.14), mat, root, bevel=0.04)
    else:
        box(name + '_chunk', (radius * 1.6, radius * 1.6, radius * 1.2), (radius * 2.2, rng.uniform(-0.3, 0.3), radius * 0.5), mat, None,
            rotation=(rng.uniform(0, 40), rng.uniform(0, 40), rng.uniform(0, 90)), bevel=0.05).location = (
            location[0] + radius * 2.4, location[1] + rng.uniform(-0.3, 0.3), radius * 0.5)
    return root


def arch(name, location, width, height, mat, parent=None, broken=False):
    root = empty(name, location=location, parent=parent)
    for side in (-1, 1):
        if broken and side > 0:
            box(name + f'_pier{side}', (0.6, 0.6, height * 0.45), (side * width / 2, 0, height * 0.225), mat, root, bevel=0.05)
            continue
        box(name + f'_pier{side}', (0.6, 0.6, height), (side * width / 2, 0, height / 2), mat, root, bevel=0.05)
    segments = 7 if not broken else 4
    for k in range(segments):
        a = math.pi * k / 6
        x = -math.cos(a) * width / 2
        z = height + math.sin(a) * width * 0.45
        box(name + f'_vous{k}', (0.62, 0.62, 0.5), (x, 0, z), mat, root, rotation=(0, math.degrees(a) - 90, 0), bevel=0.04)
    return root


def mushroom(name, location, size, cap_mat, stem_mat=None, parent=None):
    stem_mat = stem_mat or aow.preset('bone')
    root = empty(name, location=location, parent=parent)
    cylinder(name + '_stem', size * 0.14, size * 0.7, (0, 0, size * 0.35), stem_mat, root, radius_top=size * 0.1, segments=18, bevel=0)
    sphere(name + '_cap', size * 0.4, (0, 0, size * 0.7), cap_mat, root, scale=(1, 1, 0.55), segments=24, rings=13)
    return root


def crystal_cluster(name, location, size, mat, parent=None, rng=None, count=6):
    rng = rng or random.Random(13)
    root = empty(name, location=location, parent=parent)
    for k in range(count):
        h = size * rng.uniform(0.5, 1.2)
        cylinder(name + f'_c{k}', size * rng.uniform(0.12, 0.2), h, (rng.uniform(-0.2, 0.2) * size, rng.uniform(-0.2, 0.2) * size, h * 0.45), mat, root,
                 rotation=(rng.uniform(-25, 25), rng.uniform(-25, 25), rng.uniform(0, 60)), radius_top=0.005, segments=10, bevel=0, smooth=False)
    return root


def mountain(name, location, radius, height, mat, parent=None, seed=0.0, snow=None, lava=None):
    root = empty(name, location=location, parent=parent)
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=48, radius1=radius, radius2=radius * 0.06, depth=height)
    for v in bm.verts:
        n = noise.noise(Vector((v.co.x * 0.35 + seed, v.co.y * 0.35, v.co.z * 0.35)))
        v.co.x *= 1 + 0.2 * n
        v.co.y *= 1 + 0.2 * n
        v.co.z += height / 2
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=2, use_grid_fill=True)
    for v in bm.verts:
        n = noise.noise(Vector((v.co.x * 0.6 + seed, v.co.y * 0.6, v.co.z * 0.6)))
        v.co += Vector((n * 0.25, n * 0.25, n * 0.3)) * (radius * 0.2)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name + '_mesh', mesh)
    mesh.materials.append(mat)
    obj.parent = root
    bpy.context.scene.collection.objects.link(obj)
    if snow is not None:
        cylinder(name + '_cap', radius * 0.28, height * 0.22, (0, 0, height * 0.86), snow, root, radius_top=radius * 0.05, segments=35, bevel=0,
                 smooth=False)
    if lava is not None:
        cylinder(name + '_crater', radius * 0.12, height * 0.06, (0, 0, height * 0.96), lava, root, segments=28, bevel=0)
    return root


def chimney(name, location, height, mat, parent=None, band=None):
    root = empty(name, location=location, parent=parent)
    cylinder(name + '_body', 0.5, height, (0, 0, height / 2), mat, root, radius_top=0.4, segments=21, bevel=0.02)
    if band is not None:
        for k in range(3):
            torus(name + f'_band{k}', 0.47 - k * 0.03, 0.05, (0, 0, height * (0.3 + 0.25 * k)), band, root, major_segments=16, minor_segments=5)
    return root


def floating_island(name, location, radius, mat_rock, mat_top, parent=None, rng=None):
    rng = rng or random.Random(17)
    root = empty(name, location=location, parent=parent)
    lathe(name + '_rock', [(0.0, -radius * 1.2), (radius * 0.5, -radius * 0.8), (radius, -radius * 0.15), (radius * 1.05, 0.0), (0.0, 0.05)],
          (0, 0, 0), mat_rock, root, segments=24, scale=(1.0, 0.7, 1.0))
    cylinder(name + '_top', radius * 1.02, radius * 0.12, (0, 0, 0.02), mat_top, root, segments=24, bevel=radius * 0.04, scale=(1.0, 0.7, 1.0))
    return root


def torus(name, major, minor, location=(0, 0, 0), material=None, parent=None, rotation=(0, 0, 0), major_segments=24, minor_segments=8,
          scale=(1, 1, 1)):
    return aow.torus(name, major, minor, location, material, parent, rotation, major_segments, minor_segments, scale)


def lathe(name, profile, location, material, parent=None, segments=35, scale=(1, 1, 1)):
    return aow.lathe(name, profile, location, material, parent, segments=segments, scale=scale)


def star_field(name, count, x_range, z_range, y, mat, rng=None, size=(0.08, 0.22)):
    rng = rng or random.Random(19)
    root = empty(name)
    for k in range(count):
        sphere(name + f'_s{k}', rng.uniform(*size), (rng.uniform(*x_range), y, rng.uniform(*z_range)), mat, root, segments=10, rings=6)
    return root
