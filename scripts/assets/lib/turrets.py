"""Parametric fortress turrets for the later ages. Heads pivot at the origin and fire along +X."""

import math
from mathutils import Vector, Matrix
from . import aow
from .aow import box, sphere, cylinder, empty, torus, extrude_profile


def mount(level, stone, trim, accent=None, team=None):
    """Pedestal whose top sits at the origin (turret pivot)."""
    root = empty('Mount')
    box('pedestal', (0.9 + 0.12 * level, 0.8, 0.44), (0, 0, -0.36), stone, root, bevel=0.05, taper=(0.82, 0.85))
    cylinder('turntable', 0.32 + 0.03 * level, 0.1, (0, 0, -0.04), trim, root, segments=32, bevel=0.015)
    if level >= 1:
        for side in (-1, 1):
            box(f'brace{side}', (0.12, 0.1, 0.44), (side * 0.42, -0.05, -0.33), trim, root, rotation=(0, side * 14, 0), bevel=0.02)
    if accent is not None:
        for k in range(2 + level):
            sphere(f'mount_gem{k}', 0.035 + 0.01 * level, (-0.35 + k * (0.7 / max(1, 1 + level)), -0.41, -0.3), accent, root, segments=14, rings=10)
    if level >= 2 and team is not None:
        box('mount_banner', (0.34, 0.03, 0.28), (0, -0.42, -0.36), team, root, bevel=0.01)
    return root


def _string(name, a, b, parent, mat, radius=0.014):
    mid = (a + b) / 2
    delta = b - a
    s = cylinder(name, radius, delta.length, tuple(mid), mat, parent, segments=10, bevel=0)
    s.rotation_mode = 'QUATERNION'
    s.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(delta.normalized())
    return s


def runed_ballista(level, fired):
    wood = aow.preset('wood_dark')
    stone = aow.make_material('arc_stone', '#7b86a8', rough=0.7, kind='stone', variation=0.15, bump=0.3)
    rune = aow.preset('arcane_cyan')
    glow = aow.preset('arcane_glow')
    gold = aow.preset('gold')
    root = empty('Head')
    stock = 1.6 + 0.15 * level
    for side in (-1, 1):
        box(f'yoke{side}', (0.22, 0.06, 0.34), (0, side * 0.2, -0.08), gold, root, bevel=0.015)
    box('stock', (stock, 0.3, 0.24), (stock * 0.15, 0, 0.02), stone, root, bevel=0.05, taper=(0.9, 0.9))
    for k in range(3 + level):
        box(f'rune{k}', (0.05, 0.31, 0.03), (-0.45 + k * 0.32, 0, 0.12), rune, root, bevel=0.005)
    front = stock * 0.62
    box('frame', (0.26, 0.42, 0.7), (front, 0, 0.02), stone, root, bevel=0.05)
    sphere('core', 0.12 + 0.02 * level, (front, -0.2, 0.02), glow, root, segments=21, rings=13)
    arm_len = 0.74 + 0.1 * level
    bend = -16 if fired else 24
    tips = []
    stacks = [0.0] if level < 2 else [-0.09, 0.09]
    for s_i, dy in enumerate(stacks):
        for side in (-1, 1):
            arm = empty(f'arm{s_i}_{side}', location=(front - 0.04, dy, side * 0.3), parent=root, rotation=(0, side * bend, 0))
            box(f'arm_m{s_i}_{side}', (0.12, 0.1, arm_len), (-0.06, 0, side * arm_len / 2), wood, arm, bevel=0.03)
            sphere(f'arm_crystal{s_i}_{side}', 0.07 + 0.015 * level, (-0.08, 0, side * arm_len), rune, arm, scale=(0.8, 0.8, 1.3), segments=10, rings=6)
            tip = Vector((-0.08, 0, side * arm_len))
            tips.append(Vector((front - 0.04, dy, side * 0.3)) + Matrix.Rotation(math.radians(side * bend), 3, 'Y') @ tip)
    nock = Vector((-0.25, 0, 0.18)) if not fired else Vector((front - 0.1, 0, 0.18))
    for k, tip in enumerate(tips):
        _string(f'string{k}', tip, nock, root, rune, 0.016)
    if not fired:
        cylinder('bolt', 0.035, 1.35, (0.5, 0, 0.24), aow.preset('wood_light'), root, rotation=(0, 90, 0), segments=14, bevel=0)
        cylinder('bolt_head', 0.075, 0.3, (1.3, 0, 0.24), rune, root, radius_top=0.003, rotation=(0, 90, 0), segments=14, bevel=0)
    if level >= 1:
        torus('halo', 0.32, 0.025, (front + 0.25, 0, 0.02), rune, root, rotation=(0, 90, 0), major_segments=24, minor_segments=6)
    if level >= 2:
        for k in range(3):
            a = k * 2 * math.pi / 3
            box(f'orbit{k}', (0.1, 0.1, 0.1), (front + 0.25, math.cos(a) * 0.45, math.sin(a) * 0.45), stone, root, rotation=(45, 45, 0), bevel=0.02)
        box('crest', (0.3, 0.05, 0.3), (front, -0.24, 0.32), gold, root, bevel=0.03)
    return root


def thunder_harpoon(level, fired):
    wood = aow.preset('bark')
    bone = aow.preset('bone')
    storm = aow.preset('rune_blue')
    root = empty('Head')
    length = 1.7 + 0.15 * level
    for side in (-1, 1):
        box(f'yoke{side}', (0.24, 0.07, 0.36), (0, side * 0.2, -0.08), wood, root, bevel=0.02)
    cylinder('tube', 0.2 + 0.02 * level, length, (length * 0.2, 0, 0.02), wood, root, rotation=(0, 90, 0), radius_top=0.17, segments=21, bevel=0.02)
    for k in range(3 + level):
        torus(f'coil{k}', 0.22 + 0.02 * level, 0.025, (-0.3 + k * 0.3, 0, 0.02), storm if k % 2 == 0 else bone, root, rotation=(0, 90, 0),
              major_segments=18, minor_segments=5)
    # Horns / tusks flanking the muzzle.
    for side in (-1, 1):
        cylinder(f'tusk{side}', 0.06, 0.6, (length * 0.62, side * 0.18, 0.12), bone, root, rotation=(side * 20, 70, 0), radius_top=0.008,
                 segments=14, bevel=0)
    sphere('storm_core', 0.13 + 0.03 * level, (-0.25, 0, 0.3), storm, root, segments=21, rings=13)
    if not fired:
        cylinder('harpoon_shaft', 0.035, 1.2, (length * 0.55, 0, 0.02), aow.preset('wood_dark'), root, rotation=(0, 90, 0), segments=14, bevel=0)
        head = [(length * 0.55 + 0.6, 0.0), (length * 0.55 + 0.4, 0.1), (length * 0.55 + 0.45, 0.0), (length * 0.55 + 0.4, -0.1)]
        extrude_profile('harpoon_head', head, 0.03, (0, 0, 0.02), aow.preset('steel'), root, bevel=0.005)
    if level >= 1:
        for k in range(2):
            cylinder(f'rod{k}', 0.02, 0.5, (-0.1 + k * 0.4, 0, 0.42), aow.preset('bronze'), root, segments=10, bevel=0)
            sphere(f'rod_tip{k}', 0.045, (-0.1 + k * 0.4, 0, 0.68), storm, root, segments=14, rings=10)
    if level >= 2:
        box('skull_crest', (0.24, 0.05, 0.26), (0.2, -0.24, 0.32), bone, root, bevel=0.03)
        for side in (-1, 1):
            cylinder(f'antler{side}', 0.03, 0.45, (0.2, side * 0.12, 0.45), bone, root, rotation=(side * 30, -20, 0), radius_top=0.006, segments=10,
                     bevel=0)
    return root


def runecannon(level, fired):
    iron = aow.preset('dark_iron')
    steel = aow.preset('steel')
    rune = aow.preset('rune_orange')
    brass = aow.preset('bronze')
    root = empty('Head')
    length = 1.6 + 0.2 * level
    recoil = -0.18 if fired else 0.0
    for side in (-1, 1):
        box(f'cheek{side}', (0.5, 0.08, 0.42), (-0.05, side * 0.24, -0.02), iron, root, bevel=0.03)
    barrel = empty('barrel', location=(recoil, 0, 0.05), parent=root)
    cylinder('barrel_m', 0.2 + 0.025 * level, length, (length * 0.32, 0, 0), steel if level < 2 else iron, barrel, rotation=(0, 90, 0),
             radius_top=0.16 + 0.02 * level, segments=28, bevel=0.01)
    cylinder('breech', 0.26 + 0.02 * level, 0.36, (-0.32, 0, 0), iron, barrel, rotation=(0, 90, 0), segments=28, bevel=0.03)
    cylinder('muzzle', 0.22 + 0.025 * level, 0.18, (length * 0.82, 0, 0), brass, barrel, rotation=(0, 90, 0), segments=28, bevel=0.02)
    for k in range(2 + level):
        torus(f'band{k}', 0.21 + 0.025 * level, 0.03, (0.1 + k * 0.32, 0, 0), rune, barrel, rotation=(0, 90, 0), major_segments=20, minor_segments=5)
    sphere('muzzle_glow', 0.1, (length * 0.9, 0, 0), rune, barrel, segments=18, rings=10)
    if level >= 1:
        for side in (-1, 1):
            cylinder(f'piston{side}', 0.05, 0.6, (0.0, side * 0.3, 0.2), brass, root, rotation=(0, 80, 0), segments=14, bevel=0)
    if level >= 2:
        for side in (-1, 1):
            cylinder(f'side_barrel{side}', 0.08, length * 0.7, (length * 0.25 + recoil, side * 0.32, 0.08), iron, root, rotation=(0, 90, 0),
                     segments=18, bevel=0.01)
        box('shield', (0.08, 0.6, 0.5), (0.25, 0, 0.05), iron, root, bevel=0.03)
        box('shield_rune', (0.02, 0.4, 0.05), (0.3, 0, 0.18), rune, root, bevel=0.005)
    if fired:
        sphere('flash', 0.25, (length * 0.95 + recoil + 0.2, 0, 0.05), aow.preset('ember'), root, scale=(1.4, 1, 1), segments=18, rings=10)
    return root


def starfall_prism(level, fired):
    plate = aow.preset('astral_plate')
    dark = aow.preset('astral_dark')
    star = aow.preset('star_glow')
    crystal = aow.preset('crystal')
    root = empty('Head')
    for side in (-1, 1):
        box(f'yoke{side}', (0.24, 0.06, 0.4), (0, side * 0.22, -0.06), plate, root, bevel=0.02)
    # The prism: an elongated crystal pointing along +X, cradled by rings.
    prism = sphere('prism', 0.32 + 0.04 * level, (0.35, 0, 0.05), crystal, root, scale=(2.1, 0.75, 0.75), segments=10, rings=6)
    del prism
    for k in range(1 + level):
        torus(f'ring{k}', 0.38 + 0.08 * k, 0.03, (0.2 + k * 0.25, 0, 0.05), plate if k % 2 == 0 else dark, root, rotation=(0, 90, 0),
              major_segments=28, minor_segments=6)
    sphere('focus', 0.1 + 0.03 * level, (1.05 + 0.1 * level, 0, 0.05), star, root, segments=21, rings=13)
    box('spine', (1.0, 0.1, 0.1), (0.1, 0, -0.22), dark, root, bevel=0.02)
    if level >= 1:
        for side in (-1, 1):
            extrude_profile(f'wing{side}', [(0.0, 0.0), (-0.5, 0.35 * side), (-0.2, 0.05 * side)], 0.03, (0.0, side * 0.12, 0.05), plate, root,
                            bevel=0.005)
    if level >= 2:
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            sphere(f'orbit_star{k}', 0.05, (0.35, math.cos(a) * 0.62, 0.05 + math.sin(a) * 0.62), star, root, segments=14, rings=10)
    if fired:
        sphere('charge', 0.22, (1.2 + 0.1 * level, 0, 0.05), star, root, segments=21, rings=13)
    return root


STYLES = {
    'runed_ballista': runed_ballista,
    'thunder_harpoon': thunder_harpoon,
    'runecannon': runecannon,
    'starfall_prism': starfall_prism,
}
