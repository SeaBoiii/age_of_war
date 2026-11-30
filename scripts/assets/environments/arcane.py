"""Arcane Age battlefield: enchanted twilight forest, ancient ruins, floating stones, luminous flowers."""

import math
import random
from lib import aow, envkit as ek
from lib.aow import box, sphere, cylinder, empty

PALETTE = {'fog': '#b9b6ff', 'ambient': '#cfc8ff', 'particle': 'wisp', 'accent': '#9b7cff', 'skyTop': '#232a6b', 'water': '#7fb8ff'}


def lights():
    aow.add_sun('Moon', (0.45, 0.8, -0.55), 2.6, (0.72, 0.78, 1.0), 8.0)
    aow.add_sun('Sky', (-0.4, 0.5, -0.8), 1.3, (0.75, 0.55, 1.0), 25.0)
    aow.add_sun('Bounce', (-0.2, -0.8, 0.3), 0.5, (0.5, 0.7, 1.0), 30.0)


DEFAULTS = {'lights': lights, 'world': (0.35, 0.32, 0.6), 'world_strength': 0.85}


def hazy(name, color, haze='#8e8fd6', amount=0.4):
    a = aow.hex_color(color)
    b = aow.hex_color(haze)
    return aow.make_material(name, tuple(a[i] * (1 - amount) + b[i] * amount for i in range(3)), rough=0.9, kind='foliage', variation=0.12, bump=0.1)


def build_sky():
    ek.plane('sky', 140, 70, (0, 60, 33), ek.gradient_sky_material('sky_grad', [
        (0.0, '#f0a8c8'), (0.16, '#b48ae0'), (0.45, '#4f4aa8'), (1.0, '#151a4a')]), rotation=(90, 0, 0))
    ek.plane('moon_glow', 22, 22, (30, 55, 44), ek.glow_disc_material('moon_glow', '#d8dcff', 0.8, 0.9), rotation=(90, 0, 0))
    ek.plane('moon', 5.2, 5.2, (30, 54, 44), ek.glow_disc_material('moon', '#f4f6ff', 3.5, 0.18), rotation=(90, 0, 0))
    ek.star_field('stars', 140, (-68, 68), (22, 66), 58, ek.emission_material('star', '#ffffff', 3.0), rng=random.Random(2), size=(0.06, 0.18))
    rng = random.Random(3)
    cloud_mat = ek.emission_material('far_cloud', '#c9b6f0', 0.7)
    for k in range(7):
        ek.cloud(f'band_cloud{k}', (-60 + k * 20 + rng.uniform(-4, 4), 50, rng.uniform(6, 12)), size=rng.uniform(4, 7), rng=rng, mat=cloud_mat, puffs=7)
    return {}


def build_far():
    rng = random.Random(11)
    rock = hazy('far_rock', '#5a4f8a', amount=0.45)
    rock2 = hazy('far_rock2', '#463e78', amount=0.3)
    for k in range(7):
        ek.mountain(f'far_mtn{k}', (-48 + k * 16 + rng.uniform(-4, 4), 34 + rng.uniform(0, 8), 0), rng.uniform(8, 13), rng.uniform(10, 16), rock, seed=k)
    for k in range(8):
        ek.hill(f'near_hill{k}', (-44 + k * 12.5 + rng.uniform(-3, 3), 14, 0), (rng.uniform(8, 12), 5), rng.uniform(3, 5), rock2, seed=k + 20)
    stone = hazy('far_ruin', '#8d8fc0', amount=0.35)
    for k, (x, h) in enumerate(((-24, 9), (-20, 6.5), (18, 8))):
        cylinder(f'ruin_spire{k}', 0.9, h, (x, 20, h / 2 + 3), stone, None, radius_top=0.45, segments=8, bevel=0.03, smooth=False)
    for k in range(4):
        ek.floating_island(f'far_isle{k}', (-30 + k * 18 + rng.uniform(-3, 3), 26, rng.uniform(12, 18)), rng.uniform(1.5, 3.0), rock2,
                           hazy(f'isle_top{k}', '#4d7a6a', amount=0.3), rng=rng)
    return {}


def build_mid():
    rng = random.Random(21)
    ground = ek.ground_material('mid_grass', grass='#3f7a6a', grass_dark='#2c5a55', road_half_width=-5)
    ek.terrain('mid_ground', -40, 40, -2, 22, ground, res_x=80, res_y=20,
               height_fn=lambda x, y: max(0.0, (y - 6) * 0.08) + 0.25 * math.sin(x * 0.3) * min(1.0, y / 8))
    leaf_a = aow.make_material('arc_leaf', '#3b8a8a', rough=0.75, kind='foliage', variation=0.28, bump=0.3)
    leaf_b = aow.make_material('arc_leaf2', '#6a4fa8', rough=0.75, kind='foliage', variation=0.28, bump=0.3)
    bark = aow.make_material('arc_bark', '#3d3352', rough=0.9, kind='bark', variation=0.25, bump=0.7)
    from lib import envassets as ea
    use_trees = ea.available()
    for k in range(80):
        x = rng.uniform(-36, 36)
        y = rng.uniform(9, 17)
        if rng.random() < 0.4:
            h = rng.uniform(3.6, 5.4)
            if use_trees:
                ea.tree('pine', (x, y, 0.45), h * 1.15, rotation=k * 53, tint=(0.17, 0.9, 1.25), width=0.85, haze=0.12, haze_color='#8a7fc0')
            else:
                ek.tree_conifer(f'pine{k}', (x, y, 0.6), height=h, mat_leaf=leaf_a, mat_trunk=bark, rng=rng)
        else:
            h = rng.uniform(3.4, 5.0)
            violet = rng.random() < 0.45
            if use_trees:
                if violet:
                    ea.tree('twisted', (x, y, 0.45), h * 1.2, rotation=k * 41, tint=(-0.25, 0.9, 1.15), haze=0.12, haze_color='#8a7fc0')
                else:
                    ea.tree('oak_b', (x, y, 0.45), h * 1.2, rotation=k * 41, tint=(0.17, 0.85, 1.25), haze=0.12, haze_color='#8a7fc0')
            else:
                ek.tree_round(f'oak{k}', (x, y, 0.6), height=h, mat_leaf=leaf_b if violet else leaf_a, mat_trunk=bark, rng=rng)
    stone = aow.make_material('ruin_stone', '#8f93b8', rough=0.8, kind='stone', variation=0.2, bump=0.4)
    for k, x in enumerate((-26, -21, -17, 17, 22, 27)):
        ek.column(f'col{k}', (x, rng.uniform(4, 7), 0.3), rng.uniform(3, 4.2), stone, broken=k % 2 == 1, rng=rng)
    ek.arch('arch_l', (-12, 7.5, 0.4), 3.2, 3.0, stone)
    ek.arch('arch_r', (12.5, 8.0, 0.4), 3.0, 2.8, stone, broken=True)
    glow_cap = aow.preset('arcane_cyan')
    glow_cap2 = aow.preset('fel_glow')
    points = {}
    for k in range(18):
        ek.mushroom(f'shroom{k}', (rng.uniform(-36, 36), rng.uniform(3, 8), 0.2), rng.uniform(0.4, 0.9), glow_cap if k % 2 else glow_cap2)
    for k in range(6):
        x = rng.uniform(-30, 30)
        box(f'float_stone{k}', (0.7, 0.6, 0.55), (x, rng.uniform(6, 10), rng.uniform(3.5, 5.5)), stone, None,
            rotation=(rng.uniform(0, 40), rng.uniform(0, 40), rng.uniform(0, 90)), bevel=0.08)
    for k in range(26):
        ek.bush(f'mid_bush{k}', (rng.uniform(-36, 36), rng.uniform(2.5, 8), 0.1), size=rng.uniform(0.6, 1.1), mat=leaf_a, rng=rng)
    return points


def build_ground():
    rng = random.Random(31)
    mat = ek.ground_material('lane_ground', grass='#3f8a72', grass_dark='#2b5f57', dirt='#8b88a8', road_half_width=2.4, road_jitter=1.4,
                             flower='#9fe8ff')
    ek.terrain('lane', -22, 22, -34, 6, mat, res_x=150, res_y=60,
               height_fn=lambda x, y: (max(0.0, y - 3.0) * 0.12) + (0.04 * math.sin(x * 1.3) * math.sin(y * 0.9)))
    stone = aow.make_material('flag', '#9a9cc0', rough=0.8, kind='stone', variation=0.2, bump=0.4)
    for k in range(34):
        x = rng.uniform(-20, 20)
        y = rng.uniform(-2.0, 2.0)
        box(f'flagstone{k}', (rng.uniform(0.4, 0.8), rng.uniform(0.3, 0.6), 0.06), (x, y, 0.01), stone, None, rotation=(0, 0, rng.uniform(0, 40)),
            bevel=0.02)
    for k in range(80):
        ek.grass_tuft(f'fringe{k}', (rng.uniform(-21, 21), rng.uniform(4.6, 5.8), 0.25), height=rng.uniform(0.35, 0.7), rng=rng, blades=6,
                      mat=aow.make_material('arc_tuft', '#4a9a80', rough=0.8, kind='foliage', variation=0.2, bump=0.1))
    for k in range(10):
        ek.mushroom(f'f_shroom{k}', (rng.uniform(-21, 21), rng.uniform(4.8, 5.8), 0.2), rng.uniform(0.3, 0.5), aow.preset('arcane_cyan'))
    return {}


def build_cloud(seed):
    def build():
        mat = aow.make_material('arc_cloud', '#d6c8ff', rough=1.0, kind='plain', variation=0.0, bump=0.0)
        ek.cloud('cloud', (0, 0, 0), size=2.6 + seed * 0.3, rng=random.Random(seed), puffs=8 + seed, mat=mat)
    return build


def build_tuft(seed):
    def build():
        ek.grass_tuft('tuft', (0, 0, 0), height=0.55 + 0.1 * seed, rng=random.Random(seed), blades=10 + seed * 2,
                      mat=aow.make_material(f'atuft{seed}', ['#4a9a80', '#3f8a8a', '#6a5fb0'][seed % 3], rough=0.85, kind='foliage', variation=0.2, bump=0.1))
    return build


def build_flowers():
    ek.flower_patch('flowers', (0, 0, 0), ['#9fe8ff', '#c9a6ff', '#f2f0ff'], rng=random.Random(4), count=7)
    for k in range(3):
        sphere(f'fglow{k}', 0.05, (k * 0.15 - 0.15, 0, 0.32), aow.preset('arcane_cyan'), None, segments=8, rings=6)


def build_shroom(seed):
    def build():
        ek.mushroom('shroom', (0, 0, 0), 0.7 + 0.2 * seed, aow.preset('arcane_cyan') if seed % 2 == 0 else aow.preset('fel_glow'))
        ek.mushroom('shroom_s', (0.25, 0.1, 0), 0.4, aow.preset('arcane_cyan'))
    return build


def build_crystal():
    ek.crystal_cluster('crystal', (0, 0, 0), 0.7, aow.preset('arcane_cyan'), rng=random.Random(3))
    ek.rock('crystal_rock', (0.1, 0.05, 0), size=0.3, rng=random.Random(5))


def build_rock(seed):
    def build():
        ek.rock('rock', (0, 0, 0), size=0.45 + 0.15 * seed, rng=random.Random(seed + 40),
                mat=aow.make_material('arock', '#7a7fa8', rough=0.85, kind='stone', variation=0.2, bump=0.4))
    return build


LAYERS = [
    {'name': 'sky', 'size': (1056, 560), 'anchor': (528, 560), 'px_per_m': 8, 'elevation': 0.0, 'opaque': True, 'build': build_sky,
     'world_y': 700, 'scroll': 0.05, 'display_scale': 2.0, 'depth': -100, 'samples': 16},
    {'name': 'far', 'size': (2112, 420), 'anchor': (1056, 405), 'px_per_m': 20, 'elevation': 7.0, 'build': build_far,
     'world_y': 660, 'scroll': 0.25, 'depth': -90},
    {'name': 'mid', 'size': (2112, 420), 'anchor': (1056, 400), 'px_per_m': 30, 'elevation': 9.0, 'build': build_mid,
     'world_y': 772, 'scroll': 0.55, 'depth': -80, 'save_blend': True},
    {'name': 'ground', 'size': (2112, 470), 'anchor': (1056, 160), 'px_per_m': 56, 'build': build_ground,
     'world_y': 800, 'scroll': 1.0, 'depth': -70, 'save_blend': True},
]

PROPS = [
    {'name': 'cloud_0', 'size': (300, 150), 'anchor': (150, 120), 'px_per_m': 34, 'build': build_cloud(0), 'kind': 'cloud'},
    {'name': 'cloud_1', 'size': (330, 160), 'anchor': (165, 128), 'px_per_m': 34, 'build': build_cloud(1), 'kind': 'cloud'},
    {'name': 'tuft_0', 'size': (80, 70), 'anchor': (40, 62), 'build': build_tuft(0), 'kind': 'sway', 'outline': True},
    {'name': 'tuft_1', 'size': (80, 70), 'anchor': (40, 62), 'build': build_tuft(1), 'kind': 'sway', 'outline': True},
    {'name': 'tuft_2', 'size': (90, 80), 'anchor': (45, 72), 'build': build_tuft(2), 'kind': 'sway', 'outline': True},
    {'name': 'flowers', 'size': (90, 70), 'anchor': (45, 62), 'build': build_flowers, 'kind': 'sway', 'outline': True},
    {'name': 'bush_shroom0', 'size': (110, 90), 'anchor': (55, 80), 'build': build_shroom(0), 'kind': 'static', 'outline': True},
    {'name': 'bush_shroom1', 'size': (110, 90), 'anchor': (55, 80), 'build': build_shroom(1), 'kind': 'static', 'outline': True},
    {'name': 'rock_crystal', 'size': (110, 100), 'anchor': (55, 86), 'build': build_crystal, 'kind': 'static', 'outline': True},
    {'name': 'rock_0', 'size': (110, 80), 'anchor': (55, 66), 'build': build_rock(0), 'kind': 'static', 'outline': True},
    {'name': 'log_rock', 'size': (130, 90), 'anchor': (65, 74), 'build': build_rock(1), 'kind': 'static', 'outline': True},
]
