"""Runeforge Age: armoured industrial fortress with forges, gears and smokestacks; runecannon; anvil relic."""

import math
from lib import aow, structure as st, turrets
from lib.aow import box, sphere, cylinder, empty, torus


def mats():
    return {
        'iron': aow.preset('dark_iron'),
        'steel': aow.preset('steel'),
        'stone': aow.make_material('forge_stone', '#5a5150', rough=0.85, kind='stone', variation=0.2, bump=0.45),
        'brass': aow.preset('bronze'),
        'rune': aow.preset('rune_orange'),
        'ember': aow.preset('ember'),
        'brick': aow.make_material('forge_brick', '#7a3e2a', rough=0.85, kind='stone', variation=0.25, bump=0.4),
    }


def gear_wheel(name, location, radius, mat, parent, teeth=12, rotation=(90, 0, 0)):
    g = empty(name, location=location, parent=parent, rotation=rotation)
    cylinder(name + '_disc', radius, 0.12, (0, 0, 0), mat, g, segments=42, bevel=0.01)
    cylinder(name + '_hub', radius * 0.28, 0.18, (0, 0, 0), aow.preset('bronze'), g, segments=21, bevel=0.01)
    for k in range(teeth):
        a = k * 2 * math.pi / teeth
        box(f'{name}_tooth{k}', (radius * 0.24, radius * 0.18, 0.12), (math.cos(a) * radius, math.sin(a) * radius, 0), mat, g,
            rotation=(0, 0, math.degrees(a)), bevel=0.01)
    return g


def build_fortress(stage):
    dmg = st.Damage(stage, seed=41)
    m = mats()
    team = aow.team_material('banner', kind='cloth')
    root = empty('Fortress', rotation=(0, 0, -14))
    box('mound', (7.8, 5.0, 0.3), (-0.8, 2.0, -0.08), aow.make_material('forge_ground', '#4a403a', rough=0.95, kind='stone', variation=0.25, bump=0.5),
        root, bevel=0.12, taper=(0.94, 0.92))

    keep = empty('keep', parent=root)
    if dmg.stage < 4:
        box('keep_body', (3.2, 2.0, 4.9), (-0.2, 1.6, 2.45), m['stone'], keep, bevel=0.06)
        for k in range(4):
            if dmg.keep(0.9):
                box(f'plate{k}', (0.74, 0.12, 4.4), (-1.4 + k * 0.8, 0.55, 2.4), st.pick(dmg, m['iron']), keep, rotation=dmg.tilt(0.3), bevel=0.03)
                for j in range(5):
                    sphere(f'rivet{k}_{j}', 0.04, (-1.4 + k * 0.8 - 0.28, 0.48, 0.6 + j * 0.9), m['brass'], keep, segments=10, rings=6)
        box('furnace', (1.0, 0.2, 1.1), (-0.6, 0.45, 0.8), m['iron'], keep, bevel=0.04)
        box('furnace_glow', (0.7, 0.1, 0.7), (-0.6, 0.38, 0.75), m['ember'], keep, bevel=0.03)
        for k in range(3):
            box(f'rune_line{k}', (0.05, 0.06, 3.5), (-1.0 + k * 0.8, 0.42, 2.6), m['rune'], keep, bevel=0.005)
        box('deck', (2.0, 1.8, 0.2), (0.55, 1.3, 5.12), m['iron'], keep, bevel=0.03)
        st.crenellations(keep, -1.8, 1.4, 0.6, 4.9, dmg, stone=m['iron'], merlon=0.38, gap=0.22, height=0.35, name='keepcren')
    else:
        st.rubble(keep, (-0.2, 1.0), (1.6, 0.8), 24, dmg, m['iron'], name='keeprubble', size=(0.25, 0.6))

    # Smokestacks.
    for k, (x, y, h) in enumerate(((-2.4, 2.4, 6.8), (-1.6, 2.9, 6.0))):
        if dmg.keep(0.7):
            hh = h if dmg.stage < 3 else h * 0.55
            cylinder(f'stack{k}', 0.38, hh, (x, y, hh / 2), m['brick'], root, radius_top=0.32, segments=21, bevel=0.02, rotation=dmg.tilt(0.4))
            torus(f'stack_band{k}', 0.38, 0.05, (x, y, hh * 0.7), m['iron'], root, major_segments=18, minor_segments=5)
    # Gears on the side wall.
    if dmg.keep(0.8):
        gear_wheel('gear_big', (-2.4, 0.4, 2.6), 0.9, m['iron'], root)
    if dmg.keep(0.8):
        gear_wheel('gear_small', (-1.7, 0.35, 1.5), 0.5, m['brass'], root, teeth=9)
    # Plated curtain wall.
    for k in range(6):
        if dmg.keep(0.8):
            box(f'wall_plate{k}', (0.78, 0.4, 1.9), (-3.6 + k * 0.8, 0.6, 0.95 + dmg.sink(0.5)), st.pick(dmg, m['iron']), root, rotation=dmg.tilt(0.6),
                bevel=0.04)
            box(f'wall_spike{k}', (0.12, 0.12, 0.5), (-3.6 + k * 0.8, 0.6, 2.05), m['steel'], root, taper=(0.1, 0.1), bevel=0.0)
    # Pipes.
    for k in range(3):
        if dmg.keep(0.6):
            cylinder(f'pipe{k}', 0.08, 2.4, (-3.2 + k * 0.5, 0.1, 1.2), m['brass'], root, rotation=(0, 90 if k == 1 else 0, 0), segments=14, bevel=0)
    gate = empty('gate', location=(1.6, 0.45, 0), parent=root)
    for side, gx in (('back', -0.55), ('front', 0.55)):
        if dmg.keep(0.6):
            box(f'gate_pillar_{side}', (0.5, 0.6, 3.1), (gx, 0, 1.55), m['iron'], gate, bevel=0.04)
            sphere(f'gate_lamp_{side}', 0.12, (gx, -0.32, 2.6), m['rune'], gate, segments=18, rings=10)
    if dmg.keep(1.0):
        box('gate_lintel', (1.5, 0.6, 0.45), (0, 0, 3.0), m['iron'], gate, rotation=dmg.tilt(0.3), bevel=0.04)
        box('gate_shutter', (0.6, 0.1, 1.2), (0, 0.2, 2.2), m['steel'], gate, bevel=0.02)
    if dmg.stage < 4:
        st.banner(keep, (-1.6, 0.45, 4.9), height=1.8, width=0.6, length=1.0, team=team, dmg=dmg, name='banner_keep', pole_mat=m['iron'],
                  emblem_mat=m['rune'])
    if dmg.keep(0.9):
        st.banner(root, (-3.8, 0.3, 2.0), height=1.8, width=0.5, length=0.8, team=team, dmg=dmg, name='banner_wall', pole_mat=m['iron'])
    if dmg.stage >= 2:
        st.rubble(root, (0.2, 0.2), (2.5, 0.4), 6 + dmg.stage * 4, dmg, m['iron'], name='debris', size=(0.12, 0.3))
    return root


def build_mount(level):
    m = mats()
    return turrets.mount(level, m['stone'], m['iron'], accent=m['rune'], team=aow.team_material('banner'))


def build_relic():
    m = mats()
    root = empty('Relic')
    root.scale = (1.45, 1.45, 1.45)
    box('base', (1.6, 1.0, 0.3), (0, 0, 0.15), m['stone'], root, bevel=0.05)
    box('anvil_foot', (0.5, 0.4, 0.4), (0, 0, 0.5), m['iron'], root, bevel=0.04, taper=(0.7, 0.8))
    box('anvil_top', (1.0, 0.4, 0.22), (0.05, 0, 0.8), m['iron'], root, bevel=0.04)
    cylinder('anvil_horn', 0.15, 0.4, (0.6, 0, 0.8), m['iron'], root, rotation=(0, 90, 0), radius_top=0.02, segments=18, bevel=0)
    box('anvil_rune', (0.7, 0.02, 0.05), (0.05, -0.21, 0.8), m['rune'], root, bevel=0.005)
    for k, x in enumerate((-1.0, 1.0)):
        cylinder(f'brazier_post{k}', 0.06, 1.0, (x, 0.3, 0.5), m['iron'], root, segments=14, bevel=0)
        cylinder(f'brazier{k}', 0.2, 0.18, (x, 0.3, 1.05), m['iron'], root, radius_top=0.26, segments=21, bevel=0.01)
        sphere(f'brazier_fire{k}', 0.16, (x, 0.3, 1.2), m['ember'], root, scale=(1, 1, 1.4), segments=18, rings=10)
    return root


def build_relic_crystal():
    root = empty('RelicCrystal')
    root.scale = (1.5, 1.5, 1.5)
    core = aow.make_material('relic_core', '#c2410c', rough=0.2, kind='magic', emission='#ffae4a', emission_strength=5.0, variation=0.05, bump=0,
                             coat=1.0)
    sphere('core', 0.2, (0, 0, 0), core, root, segments=21, rings=13)
    for k in range(2):
        torus(f'cage{k}', 0.27, 0.025, (0, 0, 0), aow.preset('bronze'), root, rotation=(90 * k, 45, 0), major_segments=20, minor_segments=5)
    return root


FORTRESS = {'build': build_fortress, 'frame': (520, 520), 'anchor': (272, 480)}
TURRET = {'mount': build_mount, 'head': turrets.runecannon, 'mount_frame': (110, 70), 'mount_anchor': (55, 22),
          'head_frame': (250, 170), 'head_anchor': (90, 90)}
RELIC = {'build': build_relic, 'crystal': build_relic_crystal, 'frame': (300, 200), 'anchor': (150, 180),
         'crystal_frame': (90, 100), 'crystal_anchor': (45, 50)}
