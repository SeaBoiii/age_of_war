"""Runeforge Age battlefield: volcanic mountains, forges, smokestacks, glowing metal channels, embers."""

import math
import random
from lib import aow, envkit as ek
from lib.aow import box, sphere, cylinder, empty

PALETTE = {'fog': '#d99a72', 'ambient': '#ffb07a', 'particle': 'ember', 'accent': '#ff8a3c', 'skyTop': '#3a1f22', 'water': '#ff7a2a'}


def lights():
    aow.add_sun('Sun', (0.45, 0.75, -0.55), 3.0, (1.0, 0.72, 0.5), 10.0)
    aow.add_sun('Sky', (-0.4, 0.5, -0.8), 1.1, (0.85, 0.55, 0.5), 25.0)
    aow.add_sun('Lava', (0.0, -0.3, 1.0), 0.9, (1.0, 0.45, 0.15), 40.0)


DEFAULTS = {'lights': lights, 'world': (0.5, 0.35, 0.3), 'world_strength': 0.8}


def hazy(name, color, haze='#8a5a4a', amount=0.4):
    a = aow.hex_color(color)
    b = aow.hex_color(haze)
    return aow.make_material(name, tuple(a[i] * (1 - amount) + b[i] * amount for i in range(3)), rough=0.9, kind='stone', variation=0.15, bump=0.2)


def build_sky():
    ek.plane('sky', 140, 70, (0, 60, 33), ek.gradient_sky_material('sky_grad', [
        (0.0, '#ffb070'), (0.15, '#e0704a'), (0.42, '#7a3a3a'), (1.0, '#24141c')]), rotation=(90, 0, 0))
    ek.plane('sun_glow', 26, 26, (-20, 55, 30), ek.glow_disc_material('sun', '#ffb36b', 1.0, 0.9), rotation=(90, 0, 0))
    rng = random.Random(3)
    smoke = ek.emission_material('ash_cloud', '#6a4a48', 0.9)
    for k in range(9):
        ek.cloud(f'ash{k}', (-60 + k * 15 + rng.uniform(-4, 4), 50, rng.uniform(10, 20)), size=rng.uniform(5, 8), rng=rng, mat=smoke, puffs=7)
    return {}


def build_far():
    rng = random.Random(11)
    rock = hazy('volcano_rock', '#3d2a2a', amount=0.35)
    lava = aow.preset('ember')
    for k in range(6):
        ek.mountain(f'volcano{k}', (-48 + k * 19 + rng.uniform(-4, 4), 34 + rng.uniform(0, 6), 0), rng.uniform(9, 14), rng.uniform(13, 20), rock, seed=k,
                    lava=lava if k % 2 == 0 else None)
    for k in range(5):
        x = -40 + k * 20 + rng.uniform(-3, 3)
        cylinder(f'lava_flow{k}', 0.5, 10, (x, 28, 5), lava, None, rotation=(0, rng.uniform(-25, 25), 0), radius_top=0.2, segments=6, bevel=0)
    for k in range(8):
        ek.hill(f'near_hill{k}', (-44 + k * 12.5, 14, 0), (rng.uniform(8, 12), 5), rng.uniform(3, 5), hazy(f'hillr{k}', '#4a3632', amount=0.3), seed=k)
    return {}


def build_mid():
    rng = random.Random(21)
    ground = ek.ground_material('mid_ground', grass='#4a3a34', grass_dark='#2f2422', road_half_width=-5)
    ek.terrain('mid_ground', -40, 40, -2, 22, ground, res_x=80, res_y=20,
               height_fn=lambda x, y: max(0.0, (y - 6) * 0.1) + 0.3 * math.sin(x * 0.3) * min(1.0, y / 8))
    iron = aow.preset('dark_iron')
    brick = aow.make_material('forge_brick', '#7a3e2a', rough=0.85, kind='stone', variation=0.25, bump=0.4)
    stone = aow.make_material('forge_stone', '#5a5150', rough=0.85, kind='stone', variation=0.2, bump=0.45)
    lava = aow.preset('ember')
    rune = aow.preset('rune_orange')
    points = {}
    from lib import kaymedieval as km, fortkit
    halls = km.Kit('runeforge_halls') if km.available() else None
    for k, x in enumerate((-30, -22, -14, 15, 23, 31)):
        y = rng.uniform(8, 13)
        w = rng.uniform(3.5, 5.0)
        h = rng.uniform(3.0, 4.5)
        if halls is not None:
            # KayKit smithies and mines in the Runeforge basalt palette, with glowing doors and brick stacks.
            halls.piece('building_blacksmith_blue' if k % 2 == 0 else 'building_mine_blue', None, (x, y, 0.2), rotation=(k * 23) % 40 - 20,
                        scale=w * 0.95)
            box(f'forge_door{k}', (1.0, 0.1, 1.2), (x, y - 1.6, 0.6), lava, None, bevel=0.04)
        else:
            box(f'forge{k}', (w, 3.0, h), (x, y, h / 2), stone, None, bevel=0.08)
            box(f'forge_roof{k}', (w + 0.4, 3.4, 0.4), (x, y, h + 0.2), iron, None, bevel=0.05)
            box(f'forge_door{k}', (1.0, 0.1, 1.4), (x, y - 1.55, 0.7), lava, None, bevel=0.04)
        stack_h = rng.uniform(3.5, 6.0)
        if halls is not None:
            # Rooted on the ground just behind the hall (KayKit halls are lower than the old boxes).
            ek.chimney(f'stack{k}', (x + w * 0.3, y + 1.4, 0.2), h + stack_h, brick, band=iron)
        else:
            ek.chimney(f'stack{k}', (x + w * 0.3, y + 0.5, h), stack_h, brick, band=iron)
        points[f'chimney{k}'] = (x + w * 0.3, y + 0.5, h + 5.0)
    if halls is not None:
        halls.theme(rules=fortkit.THEMES['runeforge'] + [{'hue': 0.6, 'tol': 0.08, 'sat_min': 0.25, 'to_hue': 0.03, 'sat_mul': 0.7, 'val_mul': 0.6}],
                    team=False)
    for k in range(5):
        x = -24 + k * 12 + rng.uniform(-2, 2)
        ek.chimney(f'tall_stack{k}', (x, rng.uniform(14, 17), 0), rng.uniform(7, 10), brick, band=iron)
        points[f'chimney_t{k}'] = (x, 15.5, 9.0)
    for k in range(4):
        x = rng.uniform(-30, 30)
        g = empty(f'gearwheel{k}', location=(x, rng.uniform(6, 9), 2.0), rotation=(90, 0, 0))
        cylinder(f'gw_disc{k}', 1.4, 0.2, (0, 0, 0), iron, g, segments=20, bevel=0.02)
        for j in range(10):
            a = j * 2 * math.pi / 10
            box(f'gw_tooth{k}_{j}', (0.35, 0.3, 0.2), (math.cos(a) * 1.45, math.sin(a) * 1.45, 0), iron, g, rotation=(0, 0, math.degrees(a)), bevel=0.02)
    for k in range(5):
        box(f'channel{k}', (6.0, 0.4, 0.1), (rng.uniform(-30, 30), rng.uniform(3, 6), 0.05), rune, None, rotation=(0, 0, rng.uniform(-8, 8)), bevel=0.02)
    for k in range(10):
        ek.rock(f'slag{k}', (rng.uniform(-34, 34), rng.uniform(3, 8), 0.2), size=rng.uniform(0.6, 1.2), mat=stone, rng=rng)
    from lib import envassets as ea
    if ea.available():
        # Charred dead trees between the forges.
        for k, x in enumerate((-34, -26, -18, -9, -4, 6, 11, 19, 27, 35)):
            ea.tree('dead', (x + rng.uniform(-1.5, 1.5), rng.uniform(5.5, 10.5), 0.3), rng.uniform(3.6, 5.4), rotation=k * 71, haze=0.45,
                    haze_color='#2a1c17')
    return points


def build_ground():
    rng = random.Random(31)
    mat = ek.ground_material('lane_ground', grass='#4a3a34', grass_dark='#2c2220', dirt='#6e5a50', road_half_width=2.4, road_jitter=1.0,
                             flower='#ff8a3c')
    ek.terrain('lane', -22, 22, -34, 6, mat, res_x=150, res_y=60,
               height_fn=lambda x, y: (max(0.0, y - 3.0) * 0.12) + (0.04 * math.sin(x * 1.3) * math.sin(y * 0.9)))
    iron = aow.preset('dark_iron')
    for side in (-1, 1):
        box(f'rail{side}', (44, 0.12, 0.08), (0, side * 1.0, 0.03), iron, None, bevel=0.01)
    for k in range(44):
        box(f'sleeper{k}', (0.24, 2.6, 0.05), (-21.5 + k, 0, 0.01), aow.preset('wood_dark'), None, bevel=0.01)
    for k in range(8):
        box(f'crack{k}', (rng.uniform(1.0, 2.0), 0.08, 0.02), (rng.uniform(-20, 20), rng.uniform(2.6, 4.0), 0.02), aow.preset('ember'), None,
            rotation=(0, 0, rng.uniform(-30, 30)), bevel=0.0)
    stone = aow.make_material('dark_rock', '#4f4544', rough=0.9, kind='stone', variation=0.25, bump=0.5)
    for k in range(40):
        ek.rock(f'fringe_rock{k}', (rng.uniform(-21, 21), rng.uniform(4.6, 5.8), 0.2), size=rng.uniform(0.2, 0.5), mat=stone, rng=rng)
    return {}


def build_cloud(seed):
    def build():
        mat = aow.make_material('r_cloud', '#8a6a66', rough=1.0, kind='plain', variation=0.0, bump=0.0)
        ek.cloud('cloud', (0, 0, 0), size=2.8 + seed * 0.3, rng=random.Random(seed), puffs=8 + seed, mat=mat)
    return build


def build_rock(seed):
    def build():
        ek.rock('rock', (0, 0, 0), size=0.5 + 0.15 * seed, rng=random.Random(seed + 40),
                mat=aow.make_material('rrock', '#4f4544', rough=0.9, kind='stone', variation=0.25, bump=0.5))
        box('rock_glow', (0.3, 0.04, 0.02), (0.05, -0.3, 0.2), aow.preset('ember'), None, rotation=(0, 20, 0), bevel=0)
    return build


def build_cog():
    g = empty('cog', rotation=(70, 0, 20))
    cylinder('cog_disc', 0.35, 0.08, (0, 0, 0.3), aow.preset('bronze'), g, segments=16, bevel=0.01)
    for j in range(8):
        a = j * 2 * math.pi / 8
        box(f'cog_tooth{j}', (0.1, 0.08, 0.08), (math.cos(a) * 0.38, math.sin(a) * 0.38, 0.3), aow.preset('bronze'), g, rotation=(0, 0, math.degrees(a)),
            bevel=0.01)


def build_anvil():
    box('anvil_base', (0.3, 0.25, 0.3), (0, 0, 0.15), aow.preset('dark_iron'), None, bevel=0.03, taper=(0.7, 0.8))
    box('anvil_top', (0.6, 0.25, 0.14), (0.05, 0, 0.36), aow.preset('dark_iron'), None, bevel=0.03)
    cylinder('anvil_horn', 0.09, 0.25, (0.42, 0, 0.36), aow.preset('dark_iron'), None, rotation=(0, 90, 0), radius_top=0.01, segments=8, bevel=0)


def build_crate():
    box('crate', (0.6, 0.5, 0.5), (0, 0, 0.25), aow.preset('wood'), None, bevel=0.03)
    box('crate_band', (0.62, 0.52, 0.06), (0, 0, 0.3), aow.preset('dark_iron'), None, bevel=0.01)


LAYERS = [
    {'name': 'sky', 'size': (1056, 560), 'anchor': (528, 560), 'px_per_m': 8, 'elevation': 0.0, 'opaque': True, 'build': build_sky,
     'world_y': 700, 'scroll': 0.05, 'display_scale': 2.0, 'depth': -100, 'samples': 16},
    {'name': 'far', 'size': (2112, 480), 'anchor': (1056, 465), 'px_per_m': 20, 'elevation': 7.0, 'build': build_far,
     'world_y': 660, 'scroll': 0.25, 'depth': -90},
    {'name': 'mid', 'size': (2112, 480), 'anchor': (1056, 460), 'px_per_m': 30, 'elevation': 9.0, 'build': build_mid,
     'world_y': 772, 'scroll': 0.55, 'depth': -80, 'save_blend': True},
    {'name': 'ground', 'size': (2112, 470), 'anchor': (1056, 160), 'px_per_m': 56, 'build': build_ground,
     'world_y': 800, 'scroll': 1.0, 'depth': -70, 'save_blend': True},
]

PROPS = [
    {'name': 'cloud_0', 'size': (300, 150), 'anchor': (150, 120), 'px_per_m': 34, 'build': build_cloud(0), 'kind': 'cloud'},
    {'name': 'cloud_1', 'size': (330, 160), 'anchor': (165, 128), 'px_per_m': 34, 'build': build_cloud(1), 'kind': 'cloud'},
    {'name': 'rock_0', 'size': (120, 90), 'anchor': (60, 74), 'build': build_rock(0), 'kind': 'static', 'outline': True},
    {'name': 'rock_1', 'size': (140, 100), 'anchor': (70, 82), 'build': build_rock(1), 'kind': 'static', 'outline': True},
    {'name': 'log_crate', 'size': (100, 90), 'anchor': (50, 78), 'build': build_crate, 'kind': 'static', 'outline': True},
    {'name': 'bush_anvil', 'size': (100, 80), 'anchor': (50, 66), 'build': build_anvil, 'kind': 'static', 'outline': True},
    {'name': 'tuft_cog', 'size': (90, 80), 'anchor': (45, 66), 'build': build_cog, 'kind': 'static', 'outline': True},
]
