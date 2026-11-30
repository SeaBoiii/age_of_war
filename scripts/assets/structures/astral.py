"""Astral Age: floating celestial citadel anchored by energy conduits; starfall prism; orrery relic."""

import math
from mathutils import Vector
from lib import aow, structure as st, turrets
from lib.aow import box, sphere, cylinder, empty, torus, lathe


def mats():
    return {
        'plate': aow.preset('astral_plate'),
        'dark': aow.preset('astral_dark'),
        'star': aow.preset('star_glow'),
        'crystal': aow.preset('crystal'),
        'rock': aow.make_material('island_rock', '#5d5a72', rough=0.9, kind='stone', variation=0.25, bump=0.5),
        'gold': aow.preset('gold'),
    }


def conduit(name, a, b, mat, parent, radius=0.05):
    mid = (a + b) / 2
    delta = b - a
    c = cylinder(name, radius, delta.length, tuple(mid), mat, parent, segments=14, bevel=0)
    c.rotation_mode = 'QUATERNION'
    c.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(delta.normalized())
    return c


def build_fortress(stage):
    dmg = st.Damage(stage, seed=51)
    m = mats()
    team = aow.team_material('banner')
    root = empty('Fortress', rotation=(0, 0, -14))
    # Ground anchor stones with glowing conduits rising to the floating island.
    for k, (x, y) in enumerate(((-3.3, 0.6), (0.9, 0.5), (-1.2, 2.8))):
        box(f'anchor{k}', (0.6, 0.6, 0.5), (x, y, 0.25), m['dark'], root, bevel=0.06, taper=(0.7, 0.7))
        sphere(f'anchor_glow{k}', 0.14, (x, y - 0.25, 0.4), m['star'], root, segments=14, rings=10)
    lift = 1.95 if dmg.stage < 4 else 0.15
    island = empty('island', location=(-0.9, 1.5, lift), parent=root, rotation=dmg.tilt(0.6))
    lathe('island_rock', [(0.0, -1.25), (1.1, -0.85), (2.6, -0.32), (3.4, 0.0), (3.5, 0.15), (0.0, 0.2)], (0, 0, 0), m['rock'], island,
          segments=32, scale=(1.0, 0.75, 1.0))
    if dmg.stage < 4:
        for k, (x, y) in enumerate(((-3.3, 0.6), (0.9, 0.5), (-1.2, 2.8))):
            if dmg.keep(1.0):
                conduit(f'conduit{k}', Vector((x, y, 0.45)), Vector((x * 0.55 - 0.4, y * 0.5 + 0.6, lift - 0.3)), m['star'], root, 0.05)
    # Towers on the island.
    if dmg.stage < 4:
        main = empty('main', location=(1.45, -0.15, 0.15), parent=island)
        cylinder('main_tower', 0.95, 3.0, (0, 0, 1.5), m['plate'], main, radius_top=0.8, segments=14, bevel=0.03, smooth=False)
        for k, z in enumerate((0.8, 1.7, 2.6)):
            torus(f'main_band{k}', 0.92 - k * 0.04, 0.05, (0, 0, z), m['gold'], main, major_segments=24, minor_segments=5)
        box('deck', (1.9, 1.7, 0.16), (0.0, 0.0, 3.02), m['dark'], main, bevel=0.03)
        for k in range(5):
            if dmg.keep(0.9):
                box(f'window{k}', (0.12, 0.1, 0.4), (math.cos(k) * 0.7, -0.75, 0.6 + k * 0.45), m['star'], main, bevel=0.01)
        for k, (x, y, h) in enumerate(((-1.2, 0.6, 3.6), (-2.3, 0.2, 2.6), (-0.4, 1.4, 3.0))):
            if dmg.keep(0.8):
                hh = h if dmg.stage < 3 else h * 0.5
                cylinder(f'spire{k}', 0.42, hh, (x, y, hh / 2 + 0.15), m['plate'], island, radius_top=0.2, segments=14, bevel=0.02, smooth=False)
                if dmg.stage < 3:
                    sphere(f'spire_crystal{k}', 0.24, (x, y, hh + 0.55), m['crystal'], island, scale=(0.6, 0.6, 1.8), segments=10, rings=6)
                    torus(f'spire_ring{k}', 0.38, 0.03, (x, y, hh + 0.5), m['gold'], island, rotation=(75, 0, k * 40), major_segments=20,
                          minor_segments=5)
        st.banner(island, (-1.8, -0.9, 0.15), height=2.4, width=0.6, length=1.0, team=team, dmg=dmg, name='banner_keep', pole_mat=m['dark'],
                  emblem_mat=m['star'])
    else:
        st.rubble(island, (0.0, -0.5), (2.0, 0.8), 18, dmg, m['plate'], name='shards', size=(0.2, 0.5))
    # A shimmering gate arch on the ground for the spawn point.
    gate = empty('gate', location=(1.9, 0.4, 0), parent=root)
    if dmg.keep(0.8):
        torus('gate_ring', 1.0, 0.1, (0, 0, 1.2), m['plate'], gate, rotation=(90, 0, 0), major_segments=28, minor_segments=8, scale=(0.8, 1, 1.25))
        torus('gate_glow', 0.86, 0.04, (0, -0.06, 1.2), m['star'], gate, rotation=(90, 0, 0), major_segments=28, minor_segments=6, scale=(0.8, 1, 1.25))
    if dmg.keep(0.9):
        st.banner(root, (-3.8, 0.3, 0.0), height=2.4, width=0.5, length=0.8, team=team, dmg=dmg, name='banner_wall', pole_mat=m['dark'])
    if dmg.stage >= 2:
        st.rubble(root, (0.0, 0.2), (2.5, 0.4), 6 + dmg.stage * 4, dmg, m['plate'], name='debris', size=(0.12, 0.3))
    return root


def build_mount(level):
    m = mats()
    return turrets.mount(level, m['dark'], m['gold'], accent=m['star'], team=aow.team_material('banner'))


def build_relic():
    m = mats()
    root = empty('Relic')
    root.scale = (1.45, 1.45, 1.45)
    cylinder('dais', 0.95, 0.24, (0, 0, 0.12), m['dark'], root, segments=14, bevel=0.03, smooth=False)
    cylinder('dais2', 0.7, 0.2, (0, 0, 0.34), m['plate'], root, segments=14, bevel=0.03, smooth=False)
    cylinder('pillar', 0.08, 0.8, (0, 0, 0.8), m['gold'], root, segments=14, bevel=0)
    for k in range(3):
        torus(f'orrery{k}', 0.42 + k * 0.16, 0.025, (0, 0, 1.25), m['gold'] if k % 2 == 0 else m['plate'], root, rotation=(70 - k * 25, k * 30, 0),
              major_segments=32, minor_segments=5)
        sphere(f'planet{k}', 0.06, (0.42 + k * 0.16, 0, 1.25), m['star'], root, segments=14, rings=10)
    return root


def build_relic_crystal():
    root = empty('RelicCrystal')
    root.scale = (1.5, 1.5, 1.5)
    star = aow.make_material('relic_star', '#bfe9ff', rough=0.1, kind='magic', emission='#f2fbff', emission_strength=6.0, variation=0.03, bump=0,
                             coat=1.0)
    sphere('star_core', 0.17, (0, 0, 0), star, root, segments=21, rings=13)
    for k in range(4):
        a = k * math.pi / 2
        sphere(f'ray{k}', 0.06, (math.cos(a) * 0.22, 0, math.sin(a) * 0.22), star, root, scale=(2.2, 0.5, 0.5),
               rotation=(0, -math.degrees(a), 0), segments=10, rings=6)
    return root



def _spire_tip(ctx):
    """Highest point of the keep (the castle's spire) in world space, or None."""
    if ctx.keep is None:
        return None
    return max((o.matrix_world @ v.co for o in ctx.keep.children_recursive if o.type == 'MESH' for v in o.data.vertices), key=lambda p: p.z)


def _kit_ground(root, dmg, stage):
    """A floating island tethered by star conduits; it drops to the ground when the citadel falls."""
    m = mats()
    lift = 0.95 if stage < 4 else 0.12
    island = empty('island', location=(-0.9, 1.6, lift), parent=root, rotation=dmg.tilt(0.3))
    lathe('island_rock', [(0.0, -1.3), (1.1, -0.9), (2.7, -0.34), (3.8, 0.0), (3.9, 0.15), (0.0, 0.2)], (0, 0, 0), m['rock'], island,
          segments=36, scale=(1.08, 0.78, 1.0))
    for k, (x, y) in enumerate(((-3.6, 0.5), (1.4, 0.4), (-1.4, 3.2))):
        box(f'anchor{k}', (0.6, 0.6, 0.5), (x, y, 0.25), m['dark'], root, bevel=0.06, taper=(0.7, 0.7))
        sphere(f'anchor_glow{k}', 0.14, (x, y - 0.25, 0.4), m['star'], root, segments=14, rings=10)
        if stage < 4 and dmg.keep(1.0):
            conduit(f'conduit{k}', Vector((x, y, 0.45)), Vector((x * 0.55 - 0.4, y * 0.5 + 0.7, lift - 0.4)), m['star'], root, 0.05)
    for k in range(5):
        a = k * 1.3
        sphere(f'island_crystal{k}', 0.18, (-0.9 + math.cos(a) * 1.8, 1.6 + math.sin(a) * 1.0, lift - 0.7 - 0.1 * k), m['crystal'], root,
               scale=(0.5, 0.5, 1.5), rotation=(180, 0, 0), segments=8, rings=5)
    return lift + 0.15


def _kit_yard(ctx):
    """A shimmering ring gate on the lane side."""
    m = mats()
    gate = empty('ring_gate', location=(3.0, 0.6, 0), parent=ctx.root)
    if ctx.dmg.keep(0.8):
        torus('gate_ring', 0.95, 0.1, (0, 0, 1.15), m['plate'], gate, rotation=(90, 0, 0), major_segments=32, minor_segments=8, scale=(0.8, 1, 1.25))
        torus('gate_glow', 0.82, 0.04, (0, -0.06, 1.15), m['star'], gate, rotation=(90, 0, 0), major_segments=32, minor_segments=6,
              scale=(0.8, 1, 1.25))


def _kit_accents(ctx):
    """Marble and gold citadel: a star crystal on the spire, orbiting gold rings and floating crystals."""
    m = mats()
    dmg, root, z = ctx.dmg, ctx.root, ctx.z
    tip = _spire_tip(ctx)
    if tip is not None and ctx.stage < 3:
        sphere('spire_star', 0.3, (tip.x, tip.y, tip.z + 0.5), m['crystal'], None, scale=(0.6, 0.6, 1.8), segments=10, rings=6)
        torus('spire_orbit', 0.5, 0.035, (tip.x, tip.y, tip.z + 0.4), m['gold'], None, rotation=(70, 0, 20), major_segments=28, minor_segments=5)
        ctx.pennant = tip
    if ctx.keep is not None and dmg.keep(0.7):
        torus('keep_orbit', 1.7, 0.045, (ctx.keep_pos[0], ctx.keep_pos[1], z + 3.2), m['gold'], root, rotation=(12, 0, 0), major_segments=48,
              minor_segments=6)
    gx, gy = ctx.gate
    if ctx.stage < 4 and dmg.keep(0.6):
        torus('gate_orbit', 1.05, 0.04, (gx, gy + 0.05, ctx.deck - 1.0), m['star'], root, major_segments=36, minor_segments=6)
    for k, (x, y, cz) in enumerate(((-3.8, 1.6, 5.6), (-0.4, 2.8, 6.6), (2.0, 1.0, 6.2))):
        if ctx.stage < 3 and dmg.keep(0.5):
            sphere(f'float_star{k}', 0.2, (x, y, cz), m['crystal'], root, scale=(0.55, 0.55, 1.6), segments=8, rings=5, rotation=(0, 20 * k, 15 * k))


def build_fortress_kit(stage):
    from lib import fortkit
    root, ctx = fortkit.build(stage, 'astral', seed=51, ground=_kit_ground, yard=_kit_yard, accents=_kit_accents, props=False)
    if stage == 0:
        fortkit.report_pennant(ctx, FORTRESS, 'astral')
    return root


def _fortress(stage):
    from lib import kaymedieval as km
    return build_fortress_kit(stage) if km.available() else build_fortress(stage)


FORTRESS = {'build': _fortress, 'frame': (540, 540), 'anchor': (280, 500)}
TURRET = {'mount': build_mount, 'head': turrets.starfall_prism, 'mount_frame': (110, 70), 'mount_anchor': (55, 22),
          'head_frame': (240, 170), 'head_anchor': (84, 90)}
RELIC = {'build': build_relic, 'crystal': build_relic_crystal, 'frame': (300, 220), 'anchor': (150, 200),
         'crystal_frame': (90, 100), 'crystal_anchor': (45, 50)}
