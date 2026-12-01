"""
Parametric turret heads for the barrage and rapid-fire lines of every age, plus the
turret platform towers raised on extra fortress slots.

Heads pivot at the origin and fire along +X (the game rotates them to aim; barrage
heads are tilted to a fixed lob angle). `level` 0..2 adds visible upgrades (Mk I-III),
`fired` renders the recoil / muzzle-flash pose.
"""

import math
from . import aow
from mathutils import Vector
from .aow import box, sphere, cylinder, empty, torus, lathe
from .turrets import _string


# ---------------------------------------------------------------------------
# Barrage (lobbed splash) heads
# ---------------------------------------------------------------------------

def stone_thrower(level, fired):
    """Hearth: counterweight catapult arm with a boulder in its sling cup."""
    wood = aow.preset('wood')
    dark = aow.preset('wood_dark')
    iron = aow.preset('iron')
    rope = aow.preset('rope')
    stone = aow.preset('stone')
    root = empty('Head')
    for side in (-1, 1):
        box(f'cheek{side}', (0.8, 0.08, 0.6), (-0.05, side * 0.24, 0.0), dark, root, bevel=0.025, taper=(0.8, 1.0))
        cylinder(f'hub{side}', 0.11, 0.06, (0.0, side * 0.28, 0.02), iron, root, rotation=(90, 0, 0), bevel=0.01)
    swing = 18 if fired else 0
    arm = empty('arm', location=(0, 0, 0.04), parent=root, rotation=(0, -swing, 0))
    length = 1.7 + 0.15 * level
    box('arm_beam', (length, 0.14, 0.14), (length * 0.42, 0, 0), wood, arm, bevel=0.02, taper=(0.75, 0.75))
    for k in range(2 + level):
        torus(f'arm_band{k}', 0.075, 0.016, (0.15 + k * 0.32, 0, 0), iron, arm, rotation=(0, 90, 0))
    cup = lathe('sling_cup', [(0.0, -0.08), (0.17, -0.06), (0.21, 0.04), (0.19, 0.08)], (length * 0.86, 0, 0.08), wood, arm)
    cup.rotation_euler = (0, math.radians(-10), 0)
    if not fired:
        sphere('boulder', 0.21 + 0.03 * level, (length * 0.86, 0, 0.24), stone, arm, scale=(1.0, 0.95, 0.88))
    # Counterweight crate behind the pivot.
    box('counterweight', (0.32 + 0.05 * level, 0.3, 0.3), (-0.42, 0, -0.08), dark, arm, bevel=0.03)
    for side in (-1, 1):
        cylinder(f'rope{side}', 0.012, 0.42, (-0.22, side * 0.12, 0.12), rope, root, rotation=(side * 18, 60, 0), bevel=0)
    if level >= 1:
        box('arm_plate', (0.5, 0.13, 0.04), (0.55, 0, 0.07), iron, arm, bevel=0.01)
    if level >= 2:
        box('crest', (0.2, 0.04, 0.2), (-0.05, -0.29, 0.25), aow.team_material('banner'), root, bevel=0.01)
        for side in (-1, 1):
            cylinder(f'spike{side}', 0.03, 0.22, (-0.05, side * 0.24, 0.32), iron, root, radius_top=0.004, bevel=0)
    return root


def ember_font(level, fired):
    """Arcane: a squat stone brazier-mortar cradling an ember core in runic rings."""
    stone = aow.make_material('arc_stone', '#7b86a8', rough=0.7, kind='stone', variation=0.15, bump=0.3)
    rune = aow.preset('arcane_cyan')
    ember = aow.preset('ember')
    gold = aow.preset('gold')
    root = empty('Head')
    length = 0.95 + 0.1 * level
    bore = 0.24 + 0.03 * level
    bowl = lathe('font', [(0.0, -0.3), (bore * 1.3, -0.3), (bore * 1.45, -0.05), (bore * 1.2, length * 0.6), (bore * 1.35, length * 0.78),
                          (bore * 1.05, length * 0.8), (bore * 0.95, -0.05)], (0.05, 0, 0), stone, root)
    bowl.rotation_euler = (0, math.radians(90), 0)
    for k in range(2 + level):
        torus(f'runering{k}', bore * 1.42, 0.022, (0.1 + k * 0.22, 0, 0), rune, root, rotation=(0, 90, 0))
    sphere('ember_core', bore * (0.9 if fired else 0.75), (length * 0.55, 0, 0), ember, root)
    for side in (-1, 1):
        box(f'yoke{side}', (0.26, 0.07, 0.34), (-0.05, side * (bore * 1.5 + 0.04), -0.05), gold, root, bevel=0.015)
    if level >= 1:
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            box(f'fin{k}', (0.32, 0.03, 0.12), (length * 0.4, math.cos(a) * bore * 1.5, math.sin(a) * bore * 1.5), stone, root,
                rotation=(math.degrees(a), 0, 0), bevel=0.01)
    if level >= 2:
        torus('halo', bore * 1.9, 0.03, (length * 0.8, 0, 0), aow.preset('arcane_glow'), root, rotation=(0, 90, 0))
        sphere('crown_gem', 0.07, (0.0, 0, bore * 1.6), rune, root)
    if fired:
        sphere('flare', bore * 1.4, (length * 0.95, 0, 0), ember, root, scale=(1.4, 1, 1))
    root.scale = (1.1, 1.1, 1.1)
    return root


def boulder_sling(level, fired):
    """Beast: a living-wood sling tube bound with vines, a boulder resting in its maw."""
    bark = aow.preset('bark')
    moss = aow.preset('moss')
    bone = aow.preset('bone')
    stone = aow.preset('stone_dark')
    glow = aow.preset('nature_glow')
    root = empty('Head')
    length = 1.25 + 0.12 * level
    r = 0.25 + 0.025 * level
    tube = lathe('tube', [(0.0, -0.2), (r * 1.05, -0.2), (r * 1.2, 0.2), (r * 1.0, length * 0.6), (r * 1.25, length * 0.8), (r * 0.9, length * 0.82)],
                 (0, 0, 0), bark, root)
    tube.rotation_euler = (0, math.radians(90), 0)
    for k in range(3 + level):
        torus(f'vine{k}', r * 1.15, 0.03, (0.05 + k * 0.24, 0, 0), moss, root, rotation=(0, 90, 12 * (k % 2) - 6))
    if not fired:
        sphere('boulder', r * 0.95, (length * 0.82, 0, 0), stone, root, scale=(0.95, 1.0, 0.9))
    for side in (-1, 1):
        cylinder(f'tusk{side}', 0.05, 0.5, (length * 0.62, side * r * 1.05, 0.08), bone, root, rotation=(side * 25, 70, 0), radius_top=0.006, bevel=0)
    sphere('spirit_knot', 0.09 + 0.02 * level, (-0.15, 0, r * 1.2), glow, root)
    if level >= 1:
        for k in range(3):
            cylinder(f'thorn{k}', 0.035, 0.22, (0.1 + k * 0.3, 0, r * 1.15), bone, root, radius_top=0.004, bevel=0)
    if level >= 2:
        for side in (-1, 1):
            cylinder(f'antler{side}', 0.035, 0.5, (-0.05, side * 0.14, r * 1.3), bone, root, rotation=(side * 30, -25, 0), radius_top=0.006, bevel=0)
    root.scale = (1.15, 1.15, 1.15)
    return root


def rocket_battery(level, fired):
    """Runeforge: an iron rack of rune rockets, more tubes with each mark."""
    iron = aow.preset('dark_iron')
    steel = aow.preset('steel')
    brass = aow.preset('bronze')
    rune = aow.preset('rune_orange')
    root = empty('Head')
    cols = 2 + (1 if level >= 1 else 0)
    rows = 2 + (1 if level >= 2 else 0)
    tube_r = 0.1
    length = 1.1 + 0.1 * level
    width = cols * tube_r * 2.3
    height = rows * tube_r * 2.3
    box('rack', (length * 0.75, width + 0.1, height + 0.1), (length * 0.3, 0, 0.0), iron, root, bevel=0.03)
    for c in range(cols):
        for rr in range(rows):
            y = (c - (cols - 1) / 2) * tube_r * 2.3
            z = (rr - (rows - 1) / 2) * tube_r * 2.3
            cylinder(f'tube{c}{rr}', tube_r, length * 0.82, (length * 0.38, y, z), steel, root, rotation=(0, 90, 0), bevel=0.01)
            if not (fired and c == 0 and rr == 0):
                cylinder(f'rocket{c}{rr}', tube_r * 0.7, 0.28, (length * 0.8, y, z), rune, root, rotation=(0, 90, 0), radius_top=0.01, bevel=0)
    for side in (-1, 1):
        box(f'cheek{side}', (0.42, 0.07, 0.46), (-0.08, side * (width / 2 + 0.1), -0.02), iron, root, bevel=0.02)
        cylinder(f'gear{side}', 0.16, 0.05, (-0.12, side * (width / 2 + 0.14), 0.0), brass, root, rotation=(90, 0, 0), bevel=0.01)
    torus('rune_band', 0.08, 0.015, (0.0, 0, height / 2 + 0.08), rune, root)
    if level >= 2:
        box('blast_shield', (0.06, width + 0.3, height + 0.3), (-0.12, 0, 0.0), iron, root, bevel=0.02)
    if fired:
        sphere('smoke_puff', 0.25, (length * 1.05, 0, 0.1), aow.preset('ember'), root, scale=(1.4, 1, 1))
    root.scale = (1.4, 1.4, 1.4)
    return root


def nova_mortar(level, fired):
    """Astral: a wide crystal-lined mortar with orbiting rings around a star core."""
    plate = aow.preset('astral_plate')
    dark = aow.preset('astral_dark')
    star = aow.preset('star_glow')
    crystal = aow.preset('crystal')
    root = empty('Head')
    length = 0.95 + 0.1 * level
    bore = 0.28 + 0.03 * level
    body = lathe('mortar', [(0.0, -0.25), (bore * 1.2, -0.25), (bore * 1.35, 0.1), (bore * 1.15, length * 0.7), (bore * 1.4, length * 0.82),
                            (bore * 1.0, length * 0.84)], (0, 0, 0), plate, root)
    body.rotation_euler = (0, math.radians(90), 0)
    torus('dark_band', bore * 1.32, 0.04, (0.25, 0, 0), dark, root, rotation=(0, 90, 0))
    sphere('nova_core', bore * (1.0 if fired else 0.7), (length * 0.6, 0, 0), star, root)
    for k in range(1 + level):
        ring = torus(f'orbit{k}', bore * (1.8 + 0.3 * k), 0.02, (length * 0.45, 0, 0), crystal, root, rotation=(0, 90, 0))
        ring.rotation_euler = (math.radians(25 * k), math.radians(90), 0)
    for side in (-1, 1):
        box(f'yoke{side}', (0.26, 0.06, 0.36), (-0.02, side * (bore * 1.45 + 0.05), -0.05), dark, root, bevel=0.015)
    if level >= 2:
        for k in range(3):
            a = k * 2 * math.pi / 3
            sphere(f'shard{k}', 0.07, (length * 0.45, math.cos(a) * bore * 2.3, math.sin(a) * bore * 2.3), crystal, root, scale=(0.6, 0.6, 1.6))
    if fired:
        sphere('flare', bore * 1.6, (length * 1.0, 0, 0), star, root, scale=(1.3, 1, 1))
    return root


# ---------------------------------------------------------------------------
# Rapid-fire heads
# ---------------------------------------------------------------------------

def volley_loft(level, fired):
    """Hearth: a repeating crossbow, one more stacked prod (and bolt) per mark."""
    wood = aow.preset('wood')
    dark = aow.preset('wood_dark')
    iron = aow.preset('iron')
    rope = aow.preset('rope')
    root = empty('Head')
    prods = 1 + level
    stock = 1.5 + 0.1 * level
    box('stock', (stock, 0.18, 0.16), (stock * 0.28, 0, 0.0), dark, root, bevel=0.025)
    box('magazine', (0.36, 0.2, 0.24 + 0.1 * prods), (0.05, 0, 0.18 + 0.05 * prods), wood, root, bevel=0.025)
    cylinder('crank', 0.09, 0.05, (-0.2, -0.13, 0.05), iron, root, rotation=(90, 0, 0), bevel=0.01)
    for k in range(prods):
        y = (k - (prods - 1) / 2) * 0.12
        front = stock * 0.82
        bend = 12 if fired else 26
        for side in (-1, 1):
            # Prod arms stand upright (visible from the side camera), swept back when drawn.
            arm = empty(f'prod{k}_{side}', location=(front, y, side * 0.06), parent=root, rotation=(0, side * bend, 0))
            box(f'prod_m{k}_{side}', (0.08, 0.06, 0.62), (0, 0, side * 0.31), wood, arm, bevel=0.012)
            sphere(f'prod_tip{k}_{side}', 0.035, (0, 0, side * 0.62), iron, arm)
        nock = Vector((front - (0.42 if not fired else 0.1), y, 0.0))
        for side in (-1, 1):
            tip = Vector((front - math.sin(math.radians(bend)) * 0.62, y, side * (0.06 + math.cos(math.radians(bend)) * 0.62)))
            _string(f'string{k}_{side}', tip, nock, root, rope, 0.01)
        if not fired:
            cylinder(f'bolt{k}', 0.022, 0.85, (front * 0.62, y, 0.1), aow.preset('wood_light'), root, rotation=(0, 90, 0), bevel=0)
            cylinder(f'bolt_tip{k}', 0.04, 0.12, (front * 0.62 + 0.48, y, 0.1), iron, root, rotation=(0, 90, 0), radius_top=0.004, bevel=0)
    for side in (-1, 1):
        box(f'yoke{side}', (0.26, 0.07, 0.34), (0, side * 0.17, -0.1), iron, root, bevel=0.015)
    if level >= 1:
        box('iron_bands', (0.06, 0.2, 0.2), (stock * 0.5, 0, 0.0), iron, root, bevel=0.01)
    if level >= 2:
        box('pavise', (0.07, 0.42, 0.5), (stock * 0.18, -0.12, 0.3), aow.team_material('banner'), root, bevel=0.015)
    return root


def frost_spire(level, fired):
    """Arcane: a long crystal emitter in a stone cradle, shards orbiting with each mark."""
    stone = aow.make_material('arc_stone', '#7b86a8', rough=0.7, kind='stone', variation=0.15, bump=0.3)
    crystal = aow.make_material('frost_crystal', '#6ec3ef', rough=0.12, kind='magic', emission='#9fe8ff', emission_strength=0.7, variation=0.06, bump=0, coat=1.0)
    rune = aow.preset('arcane_cyan')
    root = empty('Head')
    length = 1.3 + 0.12 * level
    box('cradle', (0.6, 0.3, 0.26), (0.0, 0, -0.04), stone, root, bevel=0.04, taper=(0.8, 0.9))
    sphere('spire', 0.16 + 0.02 * level, (length * 0.42, 0, 0.04), crystal, root, scale=(length * 2.6, 1.0, 1.0))
    sphere('tip_glow', 0.09 if not fired else 0.16, (length * 0.88, 0, 0.04), aow.preset('star_glow'), root)
    for k in range(2 + level):
        torus(f'clasp{k}', 0.19 + 0.02 * level, 0.018, (0.12 + k * 0.28, 0, 0.04), rune, root, rotation=(0, 90, 0))
    for k in range(level):
        a = k * math.pi
        sphere(f'shard{k}', 0.06, (length * 0.55, math.cos(a) * 0.32, 0.04 + math.sin(a) * 0.32), crystal, root, scale=(0.5, 0.5, 1.5))
    root.scale = (1.2, 1.2, 1.2)
    return root


def thorn_spitter(level, fired):
    """Beast: a carnivorous bloom on a vine stalk, its maw lined with thorns."""
    leaf = aow.preset('leaf')
    moss = aow.preset('moss')
    bone = aow.preset('bone')
    flesh = aow.make_material('bloom_flesh', '#b8466a', rough=0.5, kind='leather', variation=0.18, bump=0.3)
    root = empty('Head')
    r = 0.22 + 0.02 * level
    bulb = sphere('bulb', r, (0.15, 0, 0.02), flesh, root, scale=(1.4, 1.0, 1.0))
    maw = lathe('maw', [(0.0, 0.0), (r * 0.7, 0.0), (r * 0.62, 0.35)], (0.45, 0, 0.02), aow.preset('black'), root)
    maw.rotation_euler = (0, math.radians(90), 0)
    petals = 5 + 2 * level
    for k in range(petals):
        a = k * 2 * math.pi / petals
        petal = sphere(f'petal{k}', 0.16, (0.48, math.cos(a) * r * 0.9, 0.02 + math.sin(a) * r * 0.9), leaf, root, scale=(1.6, 0.4, 0.9))
        petal.rotation_euler = (a, math.radians(-30 if not fired else -10), 0)
    for k in range(6):
        a = k * 2 * math.pi / 6
        cylinder(f'thorn{k}', 0.02, 0.14, (0.52, math.cos(a) * r * 0.55, 0.02 + math.sin(a) * r * 0.55), bone, root, rotation=(0, 90, 0), radius_top=0.003, bevel=0)
    cylinder('stalk', 0.07, 0.5, (-0.15, 0, -0.12), moss, root, rotation=(0, 60, 0), bevel=0)
    if level >= 1:
        for side in (-1, 1):
            sphere(f'pod{side}', 0.09, (-0.05, side * 0.24, 0.08), flesh, root, scale=(1.2, 0.8, 0.8))
    if level >= 2:
        for k in range(3):
            cylinder(f'crown{k}', 0.03, 0.26, (0.05 + k * 0.12, 0, r + 0.05), bone, root, radius_top=0.004, bevel=0)
    root.scale = (1.45, 1.45, 1.45)
    return root


def storm_coil(level, fired):
    """Runeforge: a horizontal tesla coil, more rings and a bigger emitter per mark."""
    copper = aow.make_material('copper', '#c46a3a', rough=0.3, metal=0.95, kind='metal', variation=0.08, bump=0.08)
    iron = aow.preset('dark_iron')
    rune = aow.preset('rune_blue')
    root = empty('Head')
    length = 1.2 + 0.1 * level
    cylinder('core_rod', 0.06, length, (length * 0.4, 0, 0.04), iron, root, rotation=(0, 90, 0), bevel=0.005)
    rings = 3 + level
    for k in range(rings):
        torus(f'coil{k}', 0.17 - k * 0.012, 0.035, (0.05 + k * (length * 0.6 / rings), 0, 0.04), copper, root, rotation=(0, 90, 0))
    sphere('emitter', 0.14 + 0.03 * level, (length * 0.88, 0, 0.04), rune if fired else copper, root)
    torus('emitter_ring', 0.2 + 0.03 * level, 0.02, (length * 0.88, 0, 0.04), rune, root, rotation=(0, 90, 0))
    box('base_block', (0.5, 0.32, 0.22), (-0.05, 0, -0.1), iron, root, bevel=0.03)
    for side in (-1, 1):
        cylinder(f'insulator{side}', 0.05, 0.22, (0.15, side * 0.13, 0.14), aow.preset('white'), root, bevel=0.005)
    if level >= 2:
        for side in (-1, 1):
            cylinder(f'side_coil{side}', 0.04, length * 0.5, (length * 0.35, side * 0.26, 0.04), copper, root, rotation=(0, 90, 0), bevel=0)
    root.scale = (1.45, 1.45, 1.45)
    return root


def void_lance(level, fired):
    """Astral: a sleek dark lance emitter split by glowing void channels."""
    dark = aow.preset('astral_dark')
    plate = aow.preset('astral_plate')
    glow = aow.preset('void_glow')
    root = empty('Head')
    length = 1.55 + 0.15 * level
    body = sphere('lance', 0.17, (length * 0.38, 0, 0.04), dark, root, scale=(length * 3.0, 1.0, 0.9))
    for side in (-1, 1):
        prong = box(f'prong{side}', (length * 0.45, 0.05, 0.08), (length * 0.72, side * 0.12, 0.04), plate, root, bevel=0.01, taper=(0.4, 0.6))
        prong.rotation_euler = (0, 0, math.radians(side * 4))
    box('channel', (length * 0.7, 0.03, 0.03), (length * 0.4, 0, 0.17), glow, root, bevel=0.005)
    sphere('focus', 0.08 if not fired else 0.15, (length * 0.92, 0, 0.04), glow, root)
    for side in (-1, 1):
        box(f'yoke{side}', (0.24, 0.06, 0.32), (0, side * 0.2, -0.06), plate, root, bevel=0.015)
    for k in range(level):
        torus(f'band{k}', 0.2, 0.02, (0.25 + k * 0.35, 0, 0.04), glow, root, rotation=(0, 90, 0))
    root.scale = (1.3, 1.3, 1.3)
    return root


# ---------------------------------------------------------------------------
# Platform towers for extra turret slots
# ---------------------------------------------------------------------------

def platform_tower(age, deck_height, seed=0):
    """A free-standing tower whose deck top sits `deck_height` metres above the ground at the origin."""
    root = empty('Platform')
    h = deck_height
    if age == 'astral':
        # Floating crystal pad over a beam of light: no ground support needed.
        pad = cylinder('pad', 0.55, 0.16, (0, 0, h - 0.08), aow.preset('astral_plate'), root, radius_top=0.6, bevel=0.03)
        torus('pad_ring', 0.62, 0.03, (0, 0, h - 0.1), aow.preset('star_glow'), root)
        cylinder('keel', 0.28, 0.5, (0, 0, h - 0.4), aow.preset('astral_dark'), root, radius_top=0.5, bevel=0.02)
        sphere('keel_gem', 0.12, (0, 0, h - 0.68), aow.preset('crystal'), root, scale=(1, 1, 1.6))
        beam = cylinder('beam', 0.08, max(0.1, h - 0.7), (0, 0, (h - 0.7) / 2), aow.preset('star_glow'), root, radius_top=0.02, bevel=0)
        beam.hide_render = h < 1.0
        return root
    if age in ('hearth', 'arcane', 'beast', 'runeforge'):
        # Stone towers from the KayKit castle pieces in each age's palette, matching the castle-kit fortresses.
        from . import kaymedieval as km, fortkit
        if km.available():
            kit = km.Kit(f'{age}_platform{seed}')
            km.stone_tower(kit, root, h, scale=1.15, rotation=-14)
            kit.theme(rules=fortkit.THEMES[age], team=True)
            return root
    if age == 'hearth':
        wood = aow.preset('wood')
        dark = aow.preset('wood_dark')
        for sx in (-1, 1):
            for sy in (-1, 1):
                cylinder(f'leg{sx}{sy}', 0.07, h, (sx * 0.38, sy * 0.3, h / 2), wood, root, radius_top=0.06, bevel=0.01)
        steps = max(1, int(h / 0.9))
        for k in range(steps):
            z = (k + 0.5) * h / steps
            for sy in (-1, 1):
                brace = box(f'brace{k}{sy}', (0.95, 0.05, 0.06), (0, sy * 0.3, z), dark, root, bevel=0.01)
                brace.rotation_euler = (0, math.radians(32 if k % 2 == 0 else -32), 0)
        box('deck', (1.1, 0.95, 0.12), (0, 0, h - 0.06), dark, root, bevel=0.02)
        for k in range(4):
            box(f'rail{k}', (0.06, 0.06, 0.28), (-0.5 + k * 0.33, -0.45, h + 0.12), wood, root, bevel=0.01)
        box('banner', (0.3, 0.03, 0.45), (0.42, -0.47, h - 0.3), aow.team_material('banner'), root, bevel=0.01)
        return root
    if age == 'arcane':
        stone = aow.make_material('arc_stone', '#7b86a8', rough=0.7, kind='stone', variation=0.15, bump=0.3)
        rune = aow.preset('arcane_cyan')
        cylinder('pillar', 0.32, h, (0, 0, h / 2), stone, root, radius_top=0.27, bevel=0.03)
        for k in range(max(1, int(h / 1.2))):
            torus(f'rune_band{k}', 0.3, 0.025, (0, 0, 0.6 + k * 1.2), rune, root)
        cylinder('cap', 0.55, 0.18, (0, 0, h - 0.09), stone, root, radius_top=0.6, bevel=0.03)
        cylinder('foot', 0.45, 0.2, (0, 0, 0.1), stone, root, radius_top=0.36, bevel=0.03)
        return root
    if age == 'beast':
        bark = aow.preset('bark')
        moss = aow.preset('moss')
        cylinder('trunk', 0.36, h, (0, 0, h / 2), bark, root, radius_top=0.3, bevel=0.02)
        for k in range(3):
            a = k * 2 * math.pi / 3 + seed
            root_obj = cylinder(f'root{k}', 0.12, 0.7, (math.cos(a) * 0.35, math.sin(a) * 0.35, 0.15), bark, root, radius_top=0.05, bevel=0)
            root_obj.rotation_euler = (math.sin(a) * 1.1, -math.cos(a) * 1.1, 0)
        cylinder('deck', 0.62, 0.14, (0, 0, h - 0.07), aow.preset('wood_dark'), root, bevel=0.02)
        torus('moss_ring', 0.5, 0.06, (0, 0, h - 0.2), moss, root)
        sphere('leafy', 0.35, (0.3, 0.2, h - 0.35), aow.preset('leaf'), root, scale=(1.2, 1.0, 0.7))
        return root
    # runeforge: riveted iron girder tower
    iron = aow.preset('dark_iron')
    brass = aow.preset('bronze')
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(f'girder{sx}{sy}', (0.1, 0.1, h), (sx * 0.34, sy * 0.28, h / 2), iron, root, bevel=0.01)
    steps = max(1, int(h / 0.7))
    for k in range(steps):
        z = (k + 0.5) * h / steps
        for sy in (-1, 1):
            cross = box(f'x{k}{sy}', (0.85, 0.04, 0.05), (0, sy * 0.28, z), iron, root, bevel=0.005)
            cross.rotation_euler = (0, math.radians(35 if k % 2 else -35), 0)
    box('deck', (1.0, 0.85, 0.14), (0, 0, h - 0.07), iron, root, bevel=0.02)
    cylinder('gear', 0.26, 0.06, (0.42, -0.42, h - 0.35), brass, root, rotation=(90, 0, 0), bevel=0.01)
    box('lamp', (0.12, 0.12, 0.12), (-0.4, -0.42, h - 0.2), aow.preset('rune_orange'), root, bevel=0.01)
    return root
