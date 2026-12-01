"""Hearth Age battlefield: rolling green hills, woodland, timber village, worn dirt road, warm morning light."""

import math
import random
from lib import aow, envkit as ek
from lib.aow import box, sphere, cylinder, empty

PALETTE = {
    'fog': '#f3e2c4',
    'ambient': '#fff1d6',
    'particle': 'pollen',
    'accent': '#e8a547',
    'skyTop': '#78b2e6',
    'water': '#6fb0d8',
}


def lights():
    aow.add_sun('Sun', (0.55, 0.75, -0.6), 4.2, (1.0, 0.9, 0.74), 6.0)
    aow.add_sun('Sky', (-0.4, 0.5, -0.8), 1.1, (0.72, 0.82, 1.0), 25.0)
    aow.add_sun('Bounce', (-0.2, -0.8, 0.3), 0.4, (0.9, 0.85, 0.6), 30.0)


DEFAULTS = {'lights': lights, 'world': (0.62, 0.72, 0.86), 'world_strength': 0.8}


def hazy(name, color, haze='#cfdcc6', amount=0.3):
    """Blend a material colour toward the sky haze for aerial perspective."""
    a = aow.hex_color(color)
    b = aow.hex_color(haze)
    mixed = tuple(a[i] * (1 - amount) + b[i] * amount for i in range(3))
    return aow.make_material(name, mixed, rough=0.95, kind='foliage', variation=0.12, bump=0.1)


def build_sky():
    ek.plane('sky', 140, 70, (0, 60, 33), ek.gradient_sky_material('sky_grad', [
        (0.0, '#f7d9ab'), (0.18, '#f3e4c8'), (0.42, '#b9d7ee'), (1.0, '#5f9fdb')]), rotation=(90, 0, 0))
    ek.plane('sun_glow', 26, 26, (-34, 55, 46), ek.glow_disc_material('sun', '#ffe8b8', 0.9, 0.9), rotation=(90, 0, 0))
    ek.plane('sun_core', 5, 5, (-34, 54, 46), ek.glow_disc_material('sun_core', '#fff8e2', 3.0, 0.35), rotation=(90, 0, 0))
    rng = random.Random(3)
    cloud_mat = ek.emission_material('far_cloud', '#fff6e8', 1.0)
    for k in range(9):
        x = -60 + k * 15 + rng.uniform(-4, 4)
        ek.cloud(f'band_cloud{k}', (x, 50, rng.uniform(6, 14)), size=rng.uniform(4, 7), rng=rng, mat=cloud_mat, puffs=7)
    return {}


def build_far():
    rng = random.Random(11)
    base = hazy('far_hill_a', '#7aa25e', amount=0.42)
    base2 = hazy('far_hill_b', '#5f8f4a', amount=0.26)
    for k in range(9):
        x = -46 + k * 11.5 + rng.uniform(-3, 3)
        ek.hill(f'far_hill{k}', (x, 30 + rng.uniform(0, 8), 0), (rng.uniform(9, 15), 6), rng.uniform(5, 10), base, seed=k)
    for k in range(8):
        x = -44 + k * 12.5 + rng.uniform(-3, 3)
        ek.hill(f'near_hill{k}', (x, 12, 0), (rng.uniform(8, 13), 5), rng.uniform(3, 6), base2, seed=k + 20)
    # Hilltop castle silhouette (landmark) on the left, distant forest bumps everywhere.
    ek.hill('castle_hill', (-21, 24, 0), (8, 5), 7.5, base, seed=99)
    from lib import kaymedieval as km, envassets as ea
    if km.available():
        kit = km.Kit('hearth_far_castle')
        kit.piece('building_castle_blue', None, (-21, 24, 6.6), rotation=12, scale=2.3)
        kit.piece('wall_straight', None, (-24.2, 23.2, 6.5), rotation=12, scale=2.0)
        kit.piece('wall_straight', None, (-17.6, 23.6, 6.6), rotation=12, scale=2.0)
        mat = kit.theme(rules=[{'hue': 0.6, 'tol': 0.08, 'sat_min': 0.25, 'to_hue': 0.01, 'sat_mul': 0.8}], team=False)
        km.darken(mat, 0.45, color=aow.hex_color('#cfdcc6'), blend='MIX')
    else:
        castle = empty('castle', location=(-21, 24, 6.9))
        stone = hazy('far_stone', '#b8ad9a', amount=0.45)
        roof = hazy('far_roof', '#8c4a3a', amount=0.4)
        box('c_keep', (3, 2, 5), (0, 0, 2.5), stone, castle, bevel=0.1)
        for dx in (-2.4, 2.4):
            cylinder(f'c_tower{dx}', 0.9, 6.5, (dx, 0, 3.25), stone, castle, segments=10, bevel=0.05)
            cylinder(f'c_roof{dx}', 1.15, 2.2, (dx, 0, 7.6), roof, castle, radius_top=0.05, segments=10, bevel=0, smooth=False)
        box('c_wall', (7, 1, 2.2), (0, -1.2, 1.1), stone, castle, bevel=0.08)
    tree_mat = hazy('far_tree', '#4f7d43', amount=0.42)
    for k in range(90):
        x = rng.uniform(-56, 56)
        y, z, h = rng.uniform(6, 14), rng.uniform(-0.5, 0.8), rng.uniform(2.5, 4.5)
        if ea.available():
            ea.tree('oak' if k % 2 else 'oak_b', (x, y, z), h * 1.15, rotation=k * 37, tint=(0.0, 1.0, 1.15), haze=0.42, haze_color='#cfdcc6')
        else:
            ek.tree_round(f'far_tree{k}', (x, y, z), height=h, mat_leaf=tree_mat, mat_trunk=tree_mat, rng=rng, blobs=3)
    return {}


def build_mid():
    rng = random.Random(21)
    ground = ek.ground_material('mid_grass', grass='#6f9e47', grass_dark='#4d7a34', road_half_width=-5)
    ek.terrain('mid_ground', -40, 40, -2, 22, ground, res_x=80, res_y=20,
               height_fn=lambda x, y: max(0.0, (y - 6) * 0.08) + 0.25 * math.sin(x * 0.3) * min(1.0, y / 8))
    leaf = aow.make_material('mid_leaf', '#4f8a3a', rough=0.8, kind='foliage', variation=0.25, bump=0.3)
    leaf2 = aow.make_material('mid_leaf2', '#3f7531', rough=0.8, kind='foliage', variation=0.25, bump=0.3)
    autumn = aow.preset('leaf_autumn')
    # Dense woodland band at the back (Quaternius CC0 trees when downloaded, procedural otherwise).
    from lib import envassets as ea, kaymedieval as km
    use_trees = ea.available()
    for k in range(95):
        x = rng.uniform(-36, 36)
        y = rng.uniform(9, 17)
        if rng.random() < 0.45:
            h = rng.uniform(3.6, 5.6)
            if use_trees:
                ea.tree('pine', (x, y, 0.45), h * 1.15, rotation=k * 53, tint=(0.0, 1.0, 1.2), width=0.85)
            else:
                ek.tree_conifer(f'pine{k}', (x, y, 0.6), height=h, mat_leaf=leaf2, rng=rng)
        else:
            h = rng.uniform(3.4, 5.2)
            fall = rng.random() < 0.1
            if use_trees:
                ea.tree('oak' if k % 2 else 'oak_b', (x, y, 0.45), h * 1.2, rotation=k * 41, tint=(-0.2, 1.25, 1.2) if fall else (0.0, 1.0, 1.2))
            else:
                ek.tree_round(f'oak{k}', (x, y, 0.6), height=h, mat_leaf=autumn if fall else leaf, rng=rng)
    # Village clusters near both fortresses (left and right), open meadow in the middle for the relic.
    points = {}
    houses = [(-27.5, 5.5, 2.6, -8), (-22.2, 7.0, 2.2, 12), (-17.0, 4.5, 2.0, 4), (19.5, 6.5, 2.4, -10), (25.0, 5.0, 2.8, 8)]
    village = km.Kit('hearth_village') if km.available() else None
    kinds = ['building_home_A_blue', 'building_tavern_blue', 'building_home_B_blue', 'building_market_blue', 'building_home_A_blue']
    for k, (x, y, w, rot) in enumerate(houses):
        if village is not None:
            holder = village.piece(kinds[k], None, (x, y, 0.3), rotation=rot + 180 * (k == 3), scale=w * 1.25)
            top = village.top(holder)
            points[f'chimney{k}'] = (x + 0.2 * w, y, top + 0.2)
        else:
            ek.cottage(f'cottage{k}', (x, y, 0.3), width=w, depth=1.9, height=1.6, rotation=rot,
                       roof=aow.preset('thatch') if k % 2 == 0 else aow.preset('roof_red'))
            points[f'chimney{k}'] = (x + w * 0.28 * math.cos(math.radians(rot)), y + 0.2, 0.3 + 1.6 + w * 0.35 + 0.5)
    if village is not None:
        village.piece('building_well_blue', None, (-19.6, 4.6, 0.3), rotation=15, scale=2.6)
        village.theme(rules=[{'hue': 0.6, 'tol': 0.08, 'sat_min': 0.25, 'to_hue': 0.02, 'sat_mul': 0.85}], team=False)
    ek.windmill('windmill', (-12.5, 8.0, 0.6), with_blades=False)
    points['windmill_hub'] = (-12.5, 8.0 - 0.95, 0.6 + 4.1)
    ek.fence('fence_l', -30, -16, 3.2)
    ek.fence('fence_r', 15, 29, 3.4)
    for k, (x, y) in enumerate(((-9, 4.5), (-7.6, 5.2), (12.5, 4.6))):
        cylinder(f'hay{k}', 0.75, 1.1, (x, y, 0.55), aow.preset('thatch'), None, radius_top=0.35, segments=12, bevel=0.05)
    for k in range(30):
        ek.bush(f'mid_bush{k}', (rng.uniform(-36, 36), rng.uniform(2.5, 8), 0.1), size=rng.uniform(0.6, 1.1), mat=leaf, rng=rng)
    return points


def build_ground():
    rng = random.Random(31)
    mat = ek.ground_material('lane_ground', grass='#6aa043', grass_dark='#467a2f', dirt='#9a7248', road_half_width=2.4, road_jitter=1.6,
                             flower='#f2e6a0')
    ek.terrain('lane', -22, 22, -34, 6, mat, res_x=150, res_y=60,
               height_fn=lambda x, y: (max(0.0, y - 3.0) * 0.12) + (0.04 * math.sin(x * 1.3) * math.sin(y * 0.9)))
    stone = aow.preset('stone')
    for k in range(40):
        x = rng.uniform(-20, 20)
        y = rng.uniform(-3, 4)
        if abs(y) < 2.2:
            continue
        ek.rock(f'pebble{k}', (x, y, 0.0), size=rng.uniform(0.08, 0.22), mat=stone, rng=rng)
    # Grassy fringe along the back edge hides the seam with the midground layer.
    for k in range(80):
        ek.grass_tuft(f'fringe{k}', (rng.uniform(-21, 21), rng.uniform(4.6, 5.8), 0.25), height=rng.uniform(0.35, 0.7), rng=rng, blades=6)
    for k in range(14):
        ek.bush(f'fringe_bush{k}', (rng.uniform(-21, 21), rng.uniform(5.0, 6.0), 0.2), size=rng.uniform(0.5, 0.9), rng=rng)
    return {}


def build_cloud(seed):
    def build():
        rng = random.Random(seed)
        ek.cloud('cloud', (0, 0, 0), size=2.6 + seed * 0.3, rng=rng, puffs=8 + seed)
    return build


def build_tuft(seed):
    def build():
        ek.grass_tuft('tuft', (0, 0, 0), height=0.55 + 0.1 * seed, rng=random.Random(seed), blades=10 + seed * 2,
                      mat=aow.make_material(f'tuft{seed}', ['#6fa645', '#5c9238', '#82b552'][seed % 3], rough=0.85, kind='foliage', variation=0.2,
                                            bump=0.1))
    return build


def build_bush(seed):
    def build():
        ek.bush('bush', (0, 0, 0), size=0.9 + 0.2 * seed, rng=random.Random(seed + 9), blobs=5,
                mat=aow.make_material(f'bush{seed}', ['#4f8a3a', '#5d9440'][seed % 2], rough=0.8, kind='foliage', variation=0.25, bump=0.3))
    return build


def build_flowers():
    ek.flower_patch('flowers', (0, 0, 0), ['#f2d25c', '#e86f5a', '#f4f0e6', '#b98ae0'], rng=random.Random(4), count=7)
    ek.grass_tuft('flowers_grass', (0, 0.05, 0), height=0.35, rng=random.Random(8), blades=8)


def build_rock(seed):
    def build():
        ek.rock('rock', (0, 0, 0), size=0.45 + 0.15 * seed, rng=random.Random(seed + 40))
        ek.grass_tuft('rock_grass', (0.3, -0.1, 0), height=0.3, rng=random.Random(seed), blades=5)
    return build


def build_blades():
    ek.windmill_blades('blades', (0, 0, 0))


def build_log():
    log = empty('log', rotation=(0, 0, 8))
    cylinder('log_body', 0.22, 2.2, (0, 0, 0.22), aow.preset('bark'), log, rotation=(0, 90, 0), segments=12, bevel=0.02)
    cylinder('log_end', 0.2, 0.02, (1.1, 0, 0.22), aow.preset('wood_light'), log, rotation=(0, 90, 0), segments=12, bevel=0)
    ek.grass_tuft('log_grass', (0.6, -0.2, 0), height=0.4, rng=random.Random(2), blades=6)


LAYERS = [
    {'name': 'sky', 'size': (1056, 560), 'anchor': (528, 560), 'px_per_m': 8, 'elevation': 0.0, 'opaque': True, 'build': build_sky,
     'world_y': 700, 'scroll': 0.05, 'display_scale': 2.0, 'depth': -100, 'samples': 16},
    {'name': 'far', 'size': (2112, 380), 'anchor': (1056, 365), 'px_per_m': 20, 'elevation': 7.0, 'build': build_far,
     'world_y': 660, 'scroll': 0.25, 'depth': -90},
    {'name': 'mid', 'size': (2112, 420), 'anchor': (1056, 400), 'px_per_m': 30, 'elevation': 9.0, 'build': build_mid,
     'world_y': 772, 'scroll': 0.55, 'depth': -80, 'save_blend': True},
    {'name': 'ground', 'size': (2112, 470), 'anchor': (1056, 160), 'px_per_m': 56, 'build': build_ground,
     'world_y': 800, 'scroll': 1.0, 'depth': -70, 'save_blend': True},
]

PROPS = [
    {'name': 'cloud_0', 'size': (300, 150), 'anchor': (150, 120), 'px_per_m': 34, 'build': build_cloud(0), 'kind': 'cloud'},
    {'name': 'cloud_1', 'size': (330, 160), 'anchor': (165, 128), 'px_per_m': 34, 'build': build_cloud(1), 'kind': 'cloud'},
    {'name': 'cloud_2', 'size': (360, 170), 'anchor': (180, 136), 'px_per_m': 34, 'build': build_cloud(2), 'kind': 'cloud'},
    {'name': 'tuft_0', 'size': (80, 70), 'anchor': (40, 62), 'build': build_tuft(0), 'kind': 'sway', 'outline': True},
    {'name': 'tuft_1', 'size': (80, 70), 'anchor': (40, 62), 'build': build_tuft(1), 'kind': 'sway', 'outline': True},
    {'name': 'tuft_2', 'size': (90, 80), 'anchor': (45, 72), 'build': build_tuft(2), 'kind': 'sway', 'outline': True},
    {'name': 'bush_0', 'size': (130, 100), 'anchor': (65, 88), 'build': build_bush(0), 'kind': 'sway', 'outline': True},
    {'name': 'bush_1', 'size': (150, 110), 'anchor': (75, 96), 'build': build_bush(1), 'kind': 'sway', 'outline': True},
    {'name': 'flowers', 'size': (90, 70), 'anchor': (45, 62), 'build': build_flowers, 'kind': 'sway', 'outline': True},
    {'name': 'rock_0', 'size': (110, 80), 'anchor': (55, 66), 'build': build_rock(0), 'kind': 'static', 'outline': True},
    {'name': 'rock_1', 'size': (130, 90), 'anchor': (65, 74), 'build': build_rock(1), 'kind': 'static', 'outline': True},
    {'name': 'log', 'size': (180, 90), 'anchor': (90, 72), 'build': build_log, 'kind': 'static', 'outline': True},
    {'name': 'windmill_blades', 'size': (200, 200), 'anchor': (100, 100), 'px_per_m': 30, 'elevation': 9.0, 'build': build_blades,
     'kind': 'spin'},
]
