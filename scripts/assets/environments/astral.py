"""Astral Age battlefield: floating islands, celestial ruins, nebula skies, crystalline structures."""

import math
import random
from lib import aow, envkit as ek
from lib.aow import box, sphere, cylinder, empty

PALETTE = {'fog': '#9fb6ff', 'ambient': '#d9f4ff', 'particle': 'stardust', 'accent': '#8fe3ff', 'skyTop': '#0b0f2a', 'water': '#9fe8ff'}


def lights():
    aow.add_sun('Star', (0.4, 0.8, -0.6), 3.0, (0.85, 0.92, 1.0), 6.0)
    aow.add_sun('Nebula', (-0.4, 0.5, -0.8), 1.4, (0.8, 0.6, 1.0), 25.0)
    aow.add_sun('Bounce', (-0.2, -0.8, 0.3), 0.6, (0.6, 0.85, 1.0), 30.0)


DEFAULTS = {'lights': lights, 'world': (0.3, 0.32, 0.55), 'world_strength': 0.9}


def hazy(name, color, haze='#5a5f9a', amount=0.4):
    a = aow.hex_color(color)
    b = aow.hex_color(haze)
    return aow.make_material(name, tuple(a[i] * (1 - amount) + b[i] * amount for i in range(3)), rough=0.85, kind='stone', variation=0.15, bump=0.2)


def build_sky():
    ek.plane('sky', 140, 70, (0, 60, 33), ek.gradient_sky_material('sky_grad', [
        (0.0, '#6a5fc0'), (0.2, '#3a3a8a'), (0.5, '#1a1d55'), (1.0, '#07081f')]), rotation=(90, 0, 0))
    for k, (x, z, size, color) in enumerate(((-30, 45, 34, '#a04ad6'), (22, 38, 40, '#3a8ad6'), (0, 56, 28, '#d64a9a'), (40, 52, 22, '#4ad6c8'))):
        ek.plane(f'nebula{k}', size, size * 0.7, (x, 56 + k * 0.1, z), ek.glow_disc_material(f'neb{k}', color, 0.7, 0.95), rotation=(90, 0, 0))
    ek.star_field('stars', 260, (-68, 68), (6, 66), 55, ek.emission_material('star', '#ffffff', 4.0), rng=random.Random(2), size=(0.05, 0.2))
    ek.plane('planet', 14, 14, (-38, 54, 40), ek.glow_disc_material('planet', '#c9d6ff', 1.2, 0.3), rotation=(90, 0, 0))
    return {}


def build_far():
    rng = random.Random(11)
    rock = hazy('isle_rock', '#5d5a82', amount=0.4)
    top = hazy('isle_top', '#7fa8d6', amount=0.4)
    crystal = aow.preset('crystal')
    for k in range(9):
        x = -48 + k * 12 + rng.uniform(-3, 3)
        z = rng.uniform(5, 18)
        r = rng.uniform(2.2, 4.2)
        ek.floating_island(f'isle{k}', (x, 30, z), r, rock, top, rng=rng)
        if k % 2 == 0:
            ek.crystal_cluster(f'isle_crystal{k}', (x, 30, z + 0.2), r * 0.7, crystal, rng=rng, count=4)
    plate = hazy('far_plate', '#c8d2ee', amount=0.35)
    for k, x in enumerate((-26, -10, 14, 30)):
        ek.arch(f'far_arch{k}', (x, 26, 2.0), 4.0, 5.0, plate, broken=k % 2 == 1)
    for k in range(8):
        ek.hill(f'near_hill{k}', (-44 + k * 12.5, 14, 0), (rng.uniform(8, 12), 5), rng.uniform(2, 4), hazy(f'hilla{k}', '#3d3f70', amount=0.3), seed=k)
    return {}


def build_mid():
    rng = random.Random(21)
    ground = ek.ground_material('mid_ground', grass='#5a6aa0', grass_dark='#3a4478', road_half_width=-5)
    ek.terrain('mid_ground', -40, 40, -2, 22, ground, res_x=80, res_y=20,
               height_fn=lambda x, y: max(0.0, (y - 6) * 0.08) + 0.25 * math.sin(x * 0.3) * min(1.0, y / 8))
    crystal = aow.preset('crystal')
    plate = aow.preset('astral_plate')
    dark = aow.preset('astral_dark')
    star = aow.preset('star_glow')
    for k in range(16):
        ek.crystal_cluster(f'crystal{k}', (rng.uniform(-36, 36), rng.uniform(7, 15), 0.4), rng.uniform(1.2, 2.6), crystal, rng=rng, count=6)
    for k, x in enumerate((-27, -20, -14, 14, 21, 28)):
        ek.column(f'col{k}', (x, rng.uniform(4, 7), 0.3), rng.uniform(3.4, 4.6), plate, broken=k % 3 == 1, rng=rng)
        sphere(f'col_orb{k}', 0.25, (x, 5.5, 5.0), star, None, segments=10, rings=6)
    for k in range(7):
        x = rng.uniform(-32, 32)
        ek.floating_island(f'mid_isle{k}', (x, rng.uniform(9, 14), rng.uniform(4, 7)), rng.uniform(0.9, 1.6), dark,
                           aow.make_material('isle_moss', '#6a7fd6', rough=0.8, kind='foliage', variation=0.2, bump=0.2), rng=rng)
    for k in range(0):
        x = rng.uniform(-30, 30)
        ek.torus(f'halo_ring{k}', 1.4, 0.06, (x, rng.uniform(8, 12), rng.uniform(5, 8)), star, None, rotation=(rng.uniform(40, 80), 0, rng.uniform(0, 90)),
                 major_segments=28, minor_segments=5)
    return {}


def build_ground():
    rng = random.Random(31)
    mat = ek.ground_material('lane_ground', grass='#4f5c98', grass_dark='#323b6e', dirt='#b8c0e0', road_half_width=2.4, road_jitter=1.0,
                             flower='#e4f6ff')
    ek.terrain('lane', -22, 22, -34, 6, mat, res_x=150, res_y=60,
               height_fn=lambda x, y: (max(0.0, y - 3.0) * 0.12) + (0.03 * math.sin(x * 1.3) * math.sin(y * 0.9)))
    star = aow.preset('star_glow')
    for k in range(16):
        box(f'vein{k}', (rng.uniform(1.0, 2.5), 0.05, 0.02), (rng.uniform(-20, 20), rng.uniform(-2.2, 2.2), 0.02), star, None,
            rotation=(0, 0, rng.uniform(-30, 30)), bevel=0.0)
    for k in range(30):
        ek.crystal_cluster(f'fringe_crystal{k}', (rng.uniform(-21, 21), rng.uniform(4.6, 5.8), 0.2), rng.uniform(0.25, 0.5), aow.preset('crystal'),
                           rng=rng, count=3)
    return {}


def build_crystal(seed):
    def build():
        ek.crystal_cluster('crystal', (0, 0, 0), 0.6 + 0.15 * seed, aow.preset('crystal'), rng=random.Random(seed + 3), count=5)
    return build


def build_shard():
    sphere('shard', 0.2, (0, 0, 0.6), aow.preset('crystal'), None, scale=(0.6, 0.6, 1.7), segments=6, rings=4)
    sphere('shard_glow', 0.06, (0, -0.1, 0.6), aow.preset('star_glow'), None, segments=8, rings=6)


def build_ruin():
    box('ruin_block', (0.6, 0.5, 0.4), (0, 0, 0.2), aow.preset('astral_plate'), None, rotation=(0, 0, 15), bevel=0.04)
    box('ruin_block2', (0.4, 0.4, 0.3), (0.35, 0.1, 0.15), aow.preset('astral_plate'), None, rotation=(10, 20, 40), bevel=0.04)


def build_cloud(seed):
    def build():
        mat = aow.make_material('a_cloud', '#a8b4ff', rough=1.0, kind='plain', variation=0.0, bump=0.0)
        ek.cloud('cloud', (0, 0, 0), size=2.4 + seed * 0.3, rng=random.Random(seed), puffs=8 + seed, mat=mat)
    return build


LAYERS = [
    {'name': 'sky', 'size': (1056, 560), 'anchor': (528, 560), 'px_per_m': 8, 'elevation': 0.0, 'opaque': True, 'build': build_sky,
     'world_y': 700, 'scroll': 0.05, 'display_scale': 2.0, 'depth': -100, 'samples': 16},
    {'name': 'far', 'size': (2112, 480), 'anchor': (1056, 465), 'px_per_m': 20, 'elevation': 7.0, 'build': build_far,
     'world_y': 660, 'scroll': 0.25, 'depth': -90},
    {'name': 'mid', 'size': (2112, 460), 'anchor': (1056, 440), 'px_per_m': 30, 'elevation': 9.0, 'build': build_mid,
     'world_y': 772, 'scroll': 0.55, 'depth': -80, 'save_blend': True},
    {'name': 'ground', 'size': (2112, 470), 'anchor': (1056, 160), 'px_per_m': 56, 'build': build_ground,
     'world_y': 800, 'scroll': 1.0, 'depth': -70, 'save_blend': True},
]

PROPS = [
    {'name': 'cloud_0', 'size': (300, 150), 'anchor': (150, 120), 'px_per_m': 34, 'build': build_cloud(0), 'kind': 'cloud'},
    {'name': 'cloud_1', 'size': (330, 160), 'anchor': (165, 128), 'px_per_m': 34, 'build': build_cloud(1), 'kind': 'cloud'},
    {'name': 'tuft_crystal0', 'size': (100, 100), 'anchor': (50, 86), 'build': build_crystal(0), 'kind': 'static', 'outline': True},
    {'name': 'rock_crystal1', 'size': (110, 110), 'anchor': (55, 96), 'build': build_crystal(1), 'kind': 'static', 'outline': True},
    {'name': 'flowers_shard', 'size': (70, 100), 'anchor': (35, 90), 'build': build_shard, 'kind': 'static', 'outline': True},
    {'name': 'log_ruin', 'size': (120, 90), 'anchor': (60, 74), 'build': build_ruin, 'kind': 'static', 'outline': True},
    {'name': 'bush_crystal2', 'size': (120, 120), 'anchor': (60, 104), 'build': build_crystal(2), 'kind': 'static', 'outline': True},
]
