"""Beast Age: living-tree stronghold bound with stone and roots, thunder harpoon, heart-seed relic."""

import math
import random
from lib import aow, structure as st, turrets, envkit as ek
from lib.aow import box, sphere, cylinder, empty, torus


def mats():
    return {
        'bark': aow.preset('bark'),
        'bark_dark': aow.make_material('bark_dark', '#3e2c1f', rough=0.95, kind='bark', variation=0.3, bump=0.9),
        'moss': aow.preset('moss'),
        'leaf': aow.make_material('beast_leaf', '#4d8f3a', rough=0.75, kind='foliage', variation=0.3, bump=0.35),
        'stone': aow.make_material('beast_stone', '#86856e', rough=0.9, kind='stone', variation=0.25, bump=0.5),
        'hide': aow.make_material('hide', '#a87a52', rough=0.85, kind='leather', variation=0.25, bump=0.3),
        'bone': aow.preset('bone'),
        'glow': aow.preset('nature_glow'),
    }


def build_fortress(stage):
    dmg = st.Damage(stage, seed=31)
    m = mats()
    team = aow.team_material('banner')
    rng = random.Random(4)
    root = empty('Fortress', rotation=(0, 0, -14))
    box('mound', (7.8, 5.2, 0.32), (-0.8, 2.0, -0.08), aow.preset('dirt'), root, bevel=0.12, taper=(0.94, 0.92))

    # Great living tree as the keep.
    tree = empty('tree', location=(-0.3, 1.7, 0), parent=root, rotation=dmg.tilt(0.4))
    trunk_h = 5.0 if dmg.stage < 4 else 2.2
    cylinder('trunk', 1.35, trunk_h, (0, 0, trunk_h / 2), st.pick(dmg, m['bark']), tree, radius_top=1.05, segments=28, bevel=0.02)
    for k in range(7):
        a = k * 2 * math.pi / 7 + 0.3
        cylinder(f'root{k}', 0.32, 2.2, (math.cos(a) * 1.4, math.sin(a) * 1.1, 0.45), m['bark_dark'], tree,
                 rotation=(math.degrees(math.sin(a)) * 0.9, -math.degrees(math.cos(a)) * 0.9 + 0, 0), radius_top=0.08, segments=14, bevel=0)
    if dmg.stage < 4:
        box('deck', (2.0, 1.8, 0.18), (0.85, -0.4, 5.1), aow.preset('wood_dark'), tree, bevel=0.04)
        for k, x in enumerate((0.1, 1.6)):
            cylinder(f'deck_post{k}', 0.08, 1.2, (x, -1.2, 4.5), aow.preset('wood_dark'), tree, segments=14, bevel=0)
        canopy_n = [9, 7, 4, 2][min(3, dmg.stage)]
        for k in range(canopy_n):
            a = k * 2 * math.pi / max(1, canopy_n)
            sphere(f'canopy{k}', rng.uniform(1.0, 1.5), (math.cos(a) * 1.3 - 0.6, math.sin(a) * 0.9 + 0.6, trunk_h + rng.uniform(0.6, 1.6)), m['leaf'],
                   tree, scale=(1.2, 1.0, 0.8), segments=21, rings=13)
        # Glowing knot window and a carved door.
        sphere('knot_glow', 0.28, (0.9, -0.9, 3.0), m['glow'], tree, scale=(0.6, 0.5, 1.0), segments=18, rings=13)
        box('door', (0.8, 0.2, 1.4), (0.2, -1.32, 0.75), aow.preset('wood_dark'), tree, bevel=0.05)
    else:
        st.rubble(tree, (0, -0.5), (1.4, 0.6), 14, dmg, m['bark_dark'], name='splinters', size=(0.2, 0.5))

    # Stone ring wall overgrown with roots.
    st.stone_block_wall(root, -3.9, 0.9, 0.55, 0.0, 1.6, dmg, stone=m['stone'], block=0.62, depth=0.55, name='wall', jitter=0.06)
    for k in range(5):
        if dmg.keep(0.7):
            cylinder(f'wall_root{k}', 0.09, 1.8, (-3.4 + k * 0.95, 0.3, 0.9), m['bark_dark'], root, rotation=(0, 60 + k * 15, 0), radius_top=0.03,
                     segments=10, bevel=0)
            sphere(f'wall_moss{k}', 0.2, (-3.2 + k * 0.95, 0.3, 1.6), m['moss'], root, scale=(1.4, 0.8, 0.5), segments=14, rings=10)

    # Hide tents and horn totems.
    for k, (x, y) in enumerate(((-2.7, 2.6), (-3.4, 1.6))):
        if dmg.keep(0.6):
            cylinder(f'tent{k}', 0.8, 1.5, (x, y, 0.75), st.pick(dmg, m['hide']), root, radius_top=0.05, segments=14, bevel=0.01, smooth=False)
    gate = empty('gate', location=(1.6, 0.45, 0), parent=root)
    for side, gx in (('back', -0.5), ('front', 0.5)):
        if dmg.keep(0.6):
            cylinder(f'totem_{side}', 0.22, 3.0, (gx, 0, 1.5), m['bark'], gate, radius_top=0.18, segments=18, bevel=0.01)
            for k in range(2):
                cylinder(f'horn_{side}{k}', 0.08, 0.7, (gx, 0, 2.8 - k * 0.6), m['bone'], gate, rotation=(0, 60 * (1 if k else -1), 0),
                         radius_top=0.01, segments=14, bevel=0)
            sphere(f'totem_eye_{side}', 0.09, (gx + 0.2, -0.05, 2.3), m['glow'], gate, segments=14, rings=10)
    if dmg.keep(1.0):
        cylinder('gate_beam', 0.12, 1.3, (0, 0, 2.6), m['bark'], gate, rotation=(0, 90, 0), segments=14, bevel=0)

    if dmg.stage < 4:
        st.banner(root, (-1.5, 0.2, 3.6), height=1.8, width=0.6, length=1.0, team=team, dmg=dmg, name='banner_keep', emblem_mat=m['glow'])
    if dmg.keep(0.9):
        st.banner(root, (-3.7, 0.3, 1.6), height=2.0, width=0.5, length=0.8, team=team, dmg=dmg, name='banner_wall', pole_mat=m['bark'])
    for k in range(6):
        if dmg.keep(0.5):
            ek.bush(f'f_bush{k}', (rng.uniform(-3.8, 1.8), rng.uniform(-0.2, 0.2), 0.0), size=rng.uniform(0.4, 0.7), mat=m['leaf'], rng=rng, blobs=3)
    if dmg.stage >= 2:
        st.rubble(root, (0.2, 0.2), (2.5, 0.4), 6 + dmg.stage * 4, dmg, m['stone'], name='debris', size=(0.12, 0.3))
    return root


def build_mount(level):
    m = mats()
    return turrets.mount(level, m['stone'], m['bark_dark'], accent=aow.preset('rune_blue'), team=aow.team_material('banner'))


def build_relic():
    m = mats()
    root = empty('Relic')
    root.scale = (1.45, 1.45, 1.45)
    cylinder('stump', 0.65, 0.9, (0, 0, 0.45), m['bark'], root, radius_top=0.55, segments=24, bevel=0.02)
    cylinder('stump_top', 0.56, 0.04, (0, 0, 0.91), aow.preset('wood_light'), root, segments=24, bevel=0)
    for k in range(6):
        a = k * math.pi / 3
        cylinder(f'relic_root{k}', 0.12, 0.9, (math.cos(a) * 0.65, math.sin(a) * 0.55, 0.15), m['bark_dark'], root,
                 rotation=(math.degrees(math.sin(a)) * 1.2, -math.degrees(math.cos(a)) * 1.2, 0), radius_top=0.03, segments=10, bevel=0)
    for k in range(4):
        a = k * math.pi / 2 + 0.4
        sphere(f'relic_moss{k}', 0.18, (math.cos(a) * 0.5, math.sin(a) * 0.4, 0.75), m['moss'], root, scale=(1.3, 1.0, 0.5), segments=14, rings=10)
    for k, (x, y, h) in enumerate(((-1.1, 0.5, 1.2), (1.1, 0.6, 1.0))):
        box(f'standing{k}', (0.35, 0.3, h), (x, y, h / 2), m['stone'], root, bevel=0.06, taper=(0.75, 0.8))
        sphere(f'standing_moss{k}', 0.15, (x, y - 0.12, h * 0.8), m['moss'], root, scale=(1.3, 0.6, 1.0), segments=14, rings=10)
    return root


def build_relic_crystal():
    root = empty('RelicCrystal')
    root.scale = (1.5, 1.5, 1.5)
    seed_mat = aow.make_material('relic_seed', '#3aa84a', rough=0.15, kind='magic', emission='#b9ff8a', emission_strength=4.0, variation=0.05,
                                 bump=0, coat=1.0)
    sphere('seed', 0.24, (0, 0, 0), seed_mat, root, scale=(0.85, 0.85, 1.2), segments=18, rings=13)
    for k in range(3):
        a = k * 2 * math.pi / 3
        sphere(f'leaflet{k}', 0.12, (math.cos(a) * 0.2, math.sin(a) * 0.2, 0.22), aow.preset('leaf'), root, scale=(1.6, 0.6, 0.3),
               rotation=(0, -30, math.degrees(a)), segments=14, rings=10)
    return root


FORTRESS = {'build': build_fortress, 'frame': (540, 540), 'anchor': (280, 500)}
TURRET = {'mount': build_mount, 'head': turrets.thunder_harpoon, 'mount_frame': (110, 70), 'mount_anchor': (55, 22),
          'head_frame': (230, 170), 'head_anchor': (84, 90)}
RELIC = {'build': build_relic, 'crystal': build_relic_crystal, 'frame': (300, 200), 'anchor': (150, 180),
         'crystal_frame': (90, 110), 'crystal_anchor': (45, 55)}
