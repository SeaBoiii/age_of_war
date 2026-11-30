"""Beast Age battlefield: dense ancient forest, massive roots, broken rock, moss-covered ruins, mist."""

import math
import random
from lib import aow, envkit as ek
from lib.aow import box, sphere, cylinder, empty

PALETTE = {'fog': '#c9e0c0', 'ambient': '#e6ffd0', 'particle': 'firefly', 'accent': '#59c27a', 'skyTop': '#7fa89a', 'water': '#5f9f8a'}


def lights():
    aow.add_sun('Sun', (0.4, 0.8, -0.6), 3.4, (1.0, 0.95, 0.8), 10.0)
    aow.add_sun('Sky', (-0.4, 0.5, -0.8), 1.4, (0.7, 0.9, 0.8), 25.0)
    aow.add_sun('Bounce', (-0.2, -0.8, 0.3), 0.5, (0.7, 0.85, 0.5), 30.0)


DEFAULTS = {'lights': lights, 'world': (0.55, 0.65, 0.55), 'world_strength': 0.8}


def hazy(name, color, haze='#a9c6b0', amount=0.4):
    a = aow.hex_color(color)
    b = aow.hex_color(haze)
    return aow.make_material(name, tuple(a[i] * (1 - amount) + b[i] * amount for i in range(3)), rough=0.9, kind='foliage', variation=0.12, bump=0.1)


def build_sky():
    ek.plane('sky', 140, 70, (0, 60, 33), ek.gradient_sky_material('sky_grad', [
        (0.0, '#e4efd2'), (0.2, '#cfe3c8'), (0.5, '#9cc2b6'), (1.0, '#6a958f')]), rotation=(90, 0, 0))
    ek.plane('sun_glow', 24, 24, (-26, 55, 40), ek.glow_disc_material('sun', '#fff6cc', 0.8, 0.9), rotation=(90, 0, 0))
    rng = random.Random(3)
    cloud_mat = ek.emission_material('far_cloud', '#f0f7e6', 0.9)
    for k in range(9):
        ek.cloud(f'band_cloud{k}', (-60 + k * 15 + rng.uniform(-4, 4), 50, rng.uniform(4, 10)), size=rng.uniform(5, 8), rng=rng, mat=cloud_mat, puffs=7)
    return {}


def build_far():
    rng = random.Random(11)
    tree_far = hazy('far_tree', '#3f6e45', amount=0.5)
    rock = hazy('far_rock', '#7a7d6a', amount=0.45)
    for k in range(6):
        x = -46 + k * 18 + rng.uniform(-4, 4)
        cylinder(f'spire{k}', rng.uniform(1.5, 2.5), rng.uniform(9, 15), (x, 30, 5), rock, None, radius_top=rng.uniform(0.4, 0.9), segments=8,
                 bevel=0.04, smooth=False)
    from lib import envassets as ea
    for k in range(10):
        x = -50 + k * 11 + rng.uniform(-3, 3)
        h = rng.uniform(12, 18)
        if ea.available():
            ea.tree('oak_b' if k % 2 else 'oak', (x, 24, 0), h * 1.35, rotation=k * 33, tint=(0.0, 1.0, 1.0), width=1.8, haze=0.5, haze_color='#9fb59a')
            for j in range(5):
                rng.uniform(3.5, 5.0), rng.uniform(-3, 3), rng.uniform(-1, 1), rng.uniform(-1, 2)
            continue
        cylinder(f'giant_trunk{k}', 1.2, h, (x, 24, h / 2), tree_far, None, radius_top=0.8, segments=10, bevel=0)
        for j in range(5):
            sphere(f'giant_crown{k}_{j}', rng.uniform(3.5, 5.0), (x + rng.uniform(-3, 3), 24 + rng.uniform(-1, 1), h + rng.uniform(-1, 2)), tree_far,
                   None, scale=(1.2, 1.0, 0.8), segments=12, rings=8)
    for k in range(8):
        ek.hill(f'near_hill{k}', (-44 + k * 12.5, 14, 0), (rng.uniform(8, 12), 5), rng.uniform(3, 5), hazy(f'hillm{k}', '#4f7d4a', amount=0.3), seed=k)
    return {}


def build_mid():
    rng = random.Random(21)
    ground = ek.ground_material('mid_grass', grass='#4f7d3a', grass_dark='#35582c', road_half_width=-5)
    ek.terrain('mid_ground', -40, 40, -2, 22, ground, res_x=80, res_y=20,
               height_fn=lambda x, y: max(0.0, (y - 6) * 0.1) + 0.35 * math.sin(x * 0.25) * min(1.0, y / 8))
    leaf = aow.make_material('beast_leaf', '#3f7f35', rough=0.75, kind='foliage', variation=0.3, bump=0.35)
    leaf2 = aow.make_material('beast_leaf2', '#2f6630', rough=0.75, kind='foliage', variation=0.3, bump=0.35)
    bark = aow.preset('bark')
    bark_dark = aow.make_material('bark_dark', '#3e2c1f', rough=0.95, kind='bark', variation=0.3, bump=0.9)
    moss = aow.preset('moss')
    # Massive trees with buttress roots (Quaternius CC0 trees when downloaded).
    from lib import envassets as ea
    use_trees = ea.available()
    for k in range(14):
        x = -36 + k * 5.4 + rng.uniform(-1.5, 1.5)
        y = rng.uniform(11, 16)
        h = rng.uniform(6.5, 9.0)
        if use_trees:
            ea.tree('oak' if k % 2 else 'oak_b', (x, y, 0.3), h * 1.45, rotation=k * 61, tint=(0.02, 1.2, 1.05), width=1.35)
        else:
            cylinder(f'big_trunk{k}', 0.9, h, (x, y, h / 2), bark, None, radius_top=0.6, segments=12, bevel=0.01)
        for j in range(4):
            a = j * math.pi / 2 + 0.4
            cylinder(f'buttress{k}_{j}', 0.32, 1.8, (x + math.cos(a) * 0.9, y + math.sin(a) * 0.6, 0.4), bark_dark, None,
                     rotation=(math.degrees(math.sin(a)) * 0.9, -math.degrees(math.cos(a)) * 0.9, 0), radius_top=0.06, segments=6, bevel=0)
        for j in range(5):
            cx, cy, cz = x + rng.uniform(-1.6, 1.6), y + rng.uniform(-0.8, 0.8), h + rng.uniform(-0.6, 1.2)
            r = rng.uniform(1.8, 2.6)
            if not use_trees:
                sphere(f'big_crown{k}_{j}', r, (cx, cy, cz), leaf if j % 2 else leaf2, None, scale=(1.2, 1.0, 0.8), segments=12, rings=8)
    for k in range(40):
        x, y, h = rng.uniform(-36, 36), rng.uniform(8, 12), rng.uniform(3.0, 4.6)
        if use_trees:
            ea.tree('twisted' if k % 3 == 0 else 'pine', (x, y, 0.4), h * 1.2, rotation=k * 47,
                    tint=(0.3, 1.1, 0.95) if k % 3 == 0 else (0.0, 1.1, 1.0), width=0.9)
        else:
            ek.tree_conifer(f'pine{k}', (x, y, 0.5), height=h, mat_leaf=leaf2, rng=rng)
    stone = aow.make_material('mossy_stone', '#7d7f6a', rough=0.9, kind='stone', variation=0.25, bump=0.5)
    for k, x in enumerate((-24, -19, 18, 23)):
        ek.column(f'col{k}', (x, rng.uniform(4, 7), 0.3), rng.uniform(2.6, 3.6), stone, broken=True, rng=rng)
        sphere(f'col_moss{k}', 0.5, (x, 4.5, 1.6), moss, None, scale=(1.3, 1.0, 0.5), segments=8, rings=6)
    for k in range(8):
        ek.rock(f'boulder{k}', (rng.uniform(-34, 34), rng.uniform(4, 9), 0.2), size=rng.uniform(0.8, 1.6), mat=stone, rng=rng)
    for k in range(8):
        x = rng.uniform(-34, 34)
        cylinder(f'surface_root{k}', 0.35, 4.0, (x, rng.uniform(3, 6), 0.25), bark_dark, None, rotation=(0, 85, rng.uniform(-30, 30)),
                 radius_top=0.1, segments=8, bevel=0)
    for k in range(30):
        ek.bush(f'mid_bush{k}', (rng.uniform(-36, 36), rng.uniform(2.5, 8), 0.1), size=rng.uniform(0.6, 1.1), mat=leaf, rng=rng)
    return {}


def build_ground():
    rng = random.Random(31)
    mat = ek.ground_material('lane_ground', grass='#4f8a3a', grass_dark='#2f5f2b', dirt='#6e5638', road_half_width=2.4, road_jitter=1.8,
                             flower='#e8f2a0')
    ek.terrain('lane', -22, 22, -34, 6, mat, res_x=150, res_y=60,
               height_fn=lambda x, y: (max(0.0, y - 3.0) * 0.12) + (0.05 * math.sin(x * 1.1) * math.sin(y * 0.9)))
    bark_dark = aow.make_material('bark_dark', '#3e2c1f', rough=0.95, kind='bark', variation=0.3, bump=0.9)
    for k in range(10):
        x = rng.uniform(-20, 20)
        cylinder(f'lane_root{k}', 0.14, 2.6, (x, rng.uniform(-2.5, 2.5), 0.04), bark_dark, None, rotation=(0, 88, rng.uniform(-40, 40)),
                 radius_top=0.04, segments=6, bevel=0)
    for k in range(80):
        ek.grass_tuft(f'fringe{k}', (rng.uniform(-21, 21), rng.uniform(4.6, 5.8), 0.25), height=rng.uniform(0.4, 0.8), rng=rng, blades=6,
                      mat=aow.make_material('bt_tuft', '#4f8f3a', rough=0.8, kind='foliage', variation=0.2, bump=0.1))
    for k in range(16):
        ek.bush(f'fringe_bush{k}', (rng.uniform(-21, 21), rng.uniform(5.0, 6.0), 0.2), size=rng.uniform(0.6, 1.0), rng=rng,
                mat=aow.make_material('bt_bush', '#3f7f35', rough=0.8, kind='foliage', variation=0.3, bump=0.3))
    return {}


def build_fern(seed):
    def build():
        rng = random.Random(seed)
        root = empty('fern')
        leaf = aow.make_material(f'fern{seed}', '#4f9a3a', rough=0.7, kind='foliage', variation=0.2, bump=0.2)
        for k in range(8):
            a = k * 45 + rng.uniform(-10, 10)
            frond = empty(f'frond{k}', parent=root, rotation=(rng.uniform(40, 65), 0, a))
            box(f'frond_m{k}', (0.06, 0.18, 0.7), (0, 0, 0.35), leaf, frond, bevel=0.01, taper=(0.3, 0.2))
    return build


def build_mushrooms():
    cap = aow.make_material('red_cap', '#c2412f', rough=0.5, kind='plain', variation=0.08, bump=0)
    ek.mushroom('m1', (0, 0, 0), 0.6, cap)
    ek.mushroom('m2', (0.25, 0.05, 0), 0.35, cap)
    for k in range(3):
        sphere(f'dot{k}', 0.03, (0.05 * k - 0.05, -0.15, 0.48), aow.preset('white'), None, segments=6, rings=4)


def build_root_log():
    log = empty('log', rotation=(0, 0, 8))
    cylinder('log_body', 0.24, 2.0, (0, 0, 0.24), aow.preset('bark'), log, rotation=(0, 90, 0), segments=12, bevel=0.02)
    sphere('log_moss', 0.25, (0.2, 0, 0.42), aow.preset('moss'), log, scale=(2.2, 1.0, 0.4), segments=10, rings=6)


def build_rock(seed):
    def build():
        ek.rock('rock', (0, 0, 0), size=0.5 + 0.15 * seed, rng=random.Random(seed + 40),
                mat=aow.make_material('brock', '#7d7f6a', rough=0.9, kind='stone', variation=0.25, bump=0.5))
        sphere('rock_moss', 0.25, (0, 0, 0.35), aow.preset('moss'), None, scale=(1.4, 1.0, 0.45), segments=8, rings=6)
    return build


def build_cloud(seed):
    def build():
        mat = aow.make_material('b_cloud', '#f4fbef', rough=1.0, kind='plain', variation=0.0, bump=0.0)
        ek.cloud('cloud', (0, 0, 0), size=2.8 + seed * 0.3, rng=random.Random(seed), puffs=8 + seed, mat=mat)
    return build


LAYERS = [
    {'name': 'sky', 'size': (1056, 560), 'anchor': (528, 560), 'px_per_m': 8, 'elevation': 0.0, 'opaque': True, 'build': build_sky,
     'world_y': 700, 'scroll': 0.05, 'display_scale': 2.0, 'depth': -100, 'samples': 16},
    {'name': 'far', 'size': (2112, 460), 'anchor': (1056, 445), 'px_per_m': 20, 'elevation': 7.0, 'build': build_far,
     'world_y': 660, 'scroll': 0.25, 'depth': -90},
    {'name': 'mid', 'size': (2112, 520), 'anchor': (1056, 500), 'px_per_m': 30, 'elevation': 9.0, 'build': build_mid,
     'world_y': 772, 'scroll': 0.55, 'depth': -80, 'save_blend': True},
    {'name': 'ground', 'size': (2112, 470), 'anchor': (1056, 160), 'px_per_m': 56, 'build': build_ground,
     'world_y': 800, 'scroll': 1.0, 'depth': -70, 'save_blend': True},
]

PROPS = [
    {'name': 'cloud_0', 'size': (300, 150), 'anchor': (150, 120), 'px_per_m': 34, 'build': build_cloud(0), 'kind': 'cloud'},
    {'name': 'cloud_1', 'size': (330, 160), 'anchor': (165, 128), 'px_per_m': 34, 'build': build_cloud(1), 'kind': 'cloud'},
    {'name': 'tuft_fern0', 'size': (120, 90), 'anchor': (60, 80), 'build': build_fern(1), 'kind': 'sway', 'outline': True},
    {'name': 'tuft_fern1', 'size': (120, 90), 'anchor': (60, 80), 'build': build_fern(2), 'kind': 'sway', 'outline': True},
    {'name': 'flowers_shroom', 'size': (90, 80), 'anchor': (45, 70), 'build': build_mushrooms, 'kind': 'static', 'outline': True},
    {'name': 'log_root', 'size': (180, 90), 'anchor': (90, 72), 'build': build_root_log, 'kind': 'static', 'outline': True},
    {'name': 'rock_0', 'size': (120, 90), 'anchor': (60, 74), 'build': build_rock(0), 'kind': 'static', 'outline': True},
    {'name': 'rock_1', 'size': (140, 100), 'anchor': (70, 82), 'build': build_rock(1), 'kind': 'static', 'outline': True},
    {'name': 'bush_fern', 'size': (140, 100), 'anchor': (70, 88), 'build': build_fern(3), 'kind': 'sway', 'outline': True},
]
