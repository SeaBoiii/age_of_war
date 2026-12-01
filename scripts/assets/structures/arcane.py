"""Arcane Age: enchanted stone citadel with glowing runes, runed ballista, floating-obelisk relic."""

import math
from lib import aow, structure as st, turrets
from lib.aow import box, sphere, cylinder, empty, torus


def mats():
    return {
        'stone': aow.make_material('arc_stone', '#7b86a8', rough=0.7, kind='stone', variation=0.15, bump=0.3),
        'stone_dark': aow.make_material('arc_stone_dark', '#4f587a', rough=0.75, kind='stone', variation=0.18, bump=0.35),
        'roof': aow.preset('roof_slate'),
        'rune': aow.preset('arcane_cyan'),
        'glow': aow.preset('arcane_glow'),
        'gold': aow.preset('gold'),
    }


def build_fortress(stage):
    dmg = st.Damage(stage, seed=21)
    m = mats()
    team = aow.team_material('banner')
    root = empty('Fortress', rotation=(0, 0, -14))
    box('mound', (7.6, 5.0, 0.3), (-0.8, 2.0, -0.08), aow.make_material('arc_ground', '#55617a', rough=0.9, kind='stone', variation=0.2, bump=0.4),
        root, bevel=0.12, taper=(0.94, 0.92))

    # Main keep with rune bands.
    keep = empty('keep', parent=root)
    st.stone_block_wall(keep, -1.7, 1.3, 1.25, 0.25, 4.85, dmg, stone=m['stone'], block=0.55, depth=1.6, name='keepwall')
    if dmg.stage < 4:
        box('keep_core', (2.8, 1.2, 4.6), (-0.2, 1.85, 2.5), m['stone_dark'], keep, bevel=0.05)
        st.crenellations(keep, -1.75, 1.35, 0.6, 5.1, dmg, stone=m['stone'], merlon=0.4, gap=0.24, name='keepcren')
        for k, z in enumerate((1.6, 3.2, 4.6)):
            if dmg.keep(0.7):
                box(f'rune_band{k}', (3.05, 0.06, 0.07), (-0.2, 0.42, z), m['rune'], keep, bevel=0.01)
        for k, x in enumerate((-1.0, 0.6)):
            if dmg.keep(0.8):
                box(f'window{k}', (0.3, 0.1, 0.6), (x, 0.42, 2.4), m['glow'], keep, bevel=0.03)
        box('deck', (1.9, 1.7, 0.16), (0.55, 1.3, 5.12), m['stone_dark'], keep, bevel=0.03)
        box('gate', (0.9, 0.14, 1.5), (-0.6, 0.42, 1.0), aow.preset('wood_dark'), keep, bevel=0.03)
        torus('gate_arch', 0.5, 0.08, (-0.6, 0.44, 1.65), m['stone'], keep, rotation=(90, 0, 0), major_segments=20, minor_segments=6)
    else:
        st.rubble(keep, (-0.2, 1.0), (1.6, 0.8), 26, dmg, m['stone'], name='keeprubble', size=(0.25, 0.6))

    # Slender wizard tower behind, with a conical slate roof and crystal spire.
    tower = empty('tower', location=(-2.5, 2.4, 0.2), parent=root, rotation=dmg.tilt(0.6))
    tower_h = 6.6 if dmg.stage < 3 else 4.2 if dmg.stage < 4 else 1.6
    cylinder('tower_body', 0.75, tower_h, (0, 0, tower_h / 2), m['stone'], tower, radius_top=0.65, segments=28, bevel=0.02)
    if dmg.stage < 3:
        cylinder('tower_roof', 1.05, 1.8, (0, 0, tower_h + 0.85), st.pick(dmg, m['roof']), tower, radius_top=0.02, segments=28, bevel=0.02,
                 smooth=False)
        sphere('spire_crystal', 0.28, (0, 0, tower_h + 2.2), m['rune'], tower, scale=(0.6, 0.6, 1.6), segments=10, rings=6)
        torus('spire_ring', 0.45, 0.04, (0, 0, tower_h + 2.1), m['gold'], tower, rotation=(70, 0, 0), major_segments=24, minor_segments=6)
    for k in range(3):
        if dmg.keep(0.6):
            torus(f'tower_rune{k}', 0.72, 0.04, (0, 0, 1.2 + k * 1.6), m['rune'], tower, major_segments=24, minor_segments=5)

    # Crenellated curtain wall instead of a palisade.
    st.stone_block_wall(root, -3.9, 0.95, 0.55, 0.0, 1.9, dmg, stone=m['stone'], block=0.5, depth=0.5, name='curtain')
    st.crenellations(root, -3.9, 0.95, 0.55, 1.9, dmg, stone=m['stone'], merlon=0.34, gap=0.22, height=0.36, depth=0.45, name='curtaincren')
    if dmg.keep(0.6):
        for k in range(4):
            box(f'wall_rune{k}', (0.05, 0.04, 0.4), (-3.4 + k * 1.2, 0.3, 1.0), m['rune'], root, bevel=0.005)

    # Gate towers on the lane side.
    gate = empty('gatehouse', location=(1.6, 0.45, 0), parent=root)
    for side, gx in (('back', -0.55), ('front', 0.55)):
        if dmg.keep(0.6):
            cylinder(f'gt_{side}', 0.38, 3.2, (gx, 0, 1.6), m['stone'], gate, segments=21, bevel=0.02)
            if dmg.stage < 3:
                cylinder(f'gt_roof_{side}', 0.5, 0.9, (gx, 0, 3.6), m['roof'], gate, radius_top=0.02, segments=21, bevel=0.01, smooth=False)
    if dmg.keep(1.0):
        box('gt_arch', (1.1, 0.6, 0.35), (0, 0, 2.7), m['stone_dark'], gate, rotation=dmg.tilt(0.4), bevel=0.04)
        box('gt_portcullis', (0.75, 0.06, 2.0), (0, 0.15, 1.6), m['rune'], gate, bevel=0.01)

    # Floating stones orbiting the citadel (they fall at critical damage).
    rng_float = [(-3.0, 1.5, 4.8), (-1.6, 0.6, 6.0), (1.3, 1.0, 5.9), (2.5, 1.6, 4.2)]
    for k, (x, y, z) in enumerate(rng_float):
        if dmg.stage < 3 and dmg.keep(0.5):
            stone = box(f'float{k}', (0.42, 0.4, 0.36), (x, y, z), m['stone'], root, rotation=(20 * k, 35, 15 * k), bevel=0.06)
            del stone
            box(f'float_rune{k}', (0.03, 0.2, 0.2), (x + 0.22, y - 0.05, z), m['rune'], root, rotation=(20 * k, 35, 15 * k), bevel=0.005)

    if dmg.stage < 4:
        st.banner(keep, (-1.5, 0.45, 5.1), height=1.9, width=0.62, length=1.0, team=team, dmg=dmg, name='banner_keep', emblem_mat=m['rune'])
    if dmg.keep(0.9):
        st.banner(root, (-3.7, 0.3, 1.9), height=2.0, width=0.5, length=0.8, team=team, dmg=dmg, name='banner_wall')
    for k, x in enumerate((-3.2, -2.2)):
        if dmg.keep(0.8):
            cylinder(f'lantern_post{k}', 0.05, 1.3, (x, -0.1, 0.65), aow.preset('dark_iron'), root, segments=14, bevel=0)
            sphere(f'lantern{k}', 0.12, (x, -0.1, 1.38), m['rune'], root, segments=18, rings=10)
    if dmg.stage >= 2:
        st.rubble(root, (0.2, 0.2), (2.5, 0.4), 6 + dmg.stage * 4, dmg, m['stone'], name='debris', size=(0.12, 0.3))
    return root


def build_mount(level):
    m = mats()
    return turrets.mount(level, m['stone_dark'], m['gold'], accent=m['rune'], team=aow.team_material('banner'))


def build_relic():
    m = mats()
    root = empty('Relic')
    root.scale = (1.45, 1.45, 1.45)
    box('plinth', (1.6, 1.1, 0.28), (0, 0, 0.14), m['stone_dark'], root, bevel=0.05)
    box('plinth2', (1.2, 0.8, 0.22), (0, 0, 0.39), m['stone'], root, bevel=0.05)
    for k, (x, y, h, r) in enumerate(((-1.1, 0.5, 1.5, -5), (1.15, 0.55, 1.35, 6))):
        cylinder(f'column{k}', 0.16, h, (x, y, h / 2), m['stone'], root, segments=18, bevel=0.01, rotation=(0, r, 0))
        box(f'capital{k}', (0.42, 0.42, 0.14), (x, y, h + 0.05), m['stone_dark'], root, bevel=0.03, rotation=(0, r, 0))
    for k in range(3):
        torus(f'rune_ring{k}', 0.45 + k * 0.12, 0.022, (0, 0, 0.95 + k * 0.18), m['rune'], root, rotation=(80, 0, k * 40), major_segments=28,
              minor_segments=5)
    return root


def build_relic_crystal():
    root = empty('RelicCrystal')
    root.scale = (1.5, 1.5, 1.5)
    crystal = aow.make_material('relic_arcane', '#4a6fff', rough=0.12, kind='magic', emission='#8fd8ff', emission_strength=4.5, variation=0.05,
                                bump=0, coat=1.0)
    sphere('crystal', 0.26, (0, 0, 0), crystal, root, scale=(0.7, 0.7, 1.6), segments=10, rings=6)
    for k in range(4):
        a = k * math.pi / 2
        box(f'rune_shard{k}', (0.06, 0.06, 0.16), (math.cos(a) * 0.32, math.sin(a) * 0.32, 0), crystal, root, rotation=(0, 0, math.degrees(a) + 45),
            bevel=0.01)
    return root



def _spire_tip(ctx):
    """Highest point of the keep (the castle's spire) in world space, or None."""
    if ctx.keep is None:
        return None
    return max((o.matrix_world @ v.co for o in ctx.keep.children_recursive if o.type == 'MESH' for v in o.data.vertices), key=lambda p: p.z)


def _kit_accents(ctx):
    """Arcane citadel: violet stone, rune rings, a crystal on the spire, floating crystals and rune lanterns."""
    m = mats()
    dmg, root, z = ctx.dmg, ctx.root, ctx.z
    gx, gy = ctx.gate
    if ctx.stage < 4 and dmg.keep(0.6):
        torus('gate_rune_ring', 1.05, 0.05, (gx, gy + 0.05, ctx.deck - 1.15), m['rune'], root, major_segments=36, minor_segments=6)
    if ctx.keep is not None and dmg.keep(0.7):
        torus('keep_rune_ring', 1.55, 0.05, (ctx.keep_pos[0], ctx.keep_pos[1], z + 2.6), m['rune'], root, major_segments=44, minor_segments=6)
    tip = _spire_tip(ctx)
    if tip is not None and ctx.stage < 3:
        sphere('spire_crystal', 0.26, (tip.x, tip.y, tip.z + 0.45), m['rune'], None, scale=(0.6, 0.6, 1.7), segments=10, rings=6)
        torus('spire_halo', 0.42, 0.035, (tip.x, tip.y, tip.z + 0.35), m['gold'], None, rotation=(72, 0, 0), major_segments=24, minor_segments=5)
        ctx.pennant = tip
    for k, (x, y, cz) in enumerate(((-3.7, 1.5, 5.0), (-0.6, 2.7, 6.3), (1.9, 0.9, 6.1), (-1.3, 0.9, 4.3))):
        if ctx.stage < 3 and dmg.keep(0.5):
            sphere(f'float_crystal{k}', 0.2, (x, y, cz), m['rune'], root, scale=(0.55, 0.55, 1.7), segments=8, rings=5, rotation=(0, 15 * k, 20 * k))
    for k, x in enumerate((-3.25, -2.15)):
        if dmg.keep(0.8):
            cylinder(f'lantern_post{k}', 0.05, 1.3, (x, -0.15, 0.65), aow.preset('dark_iron'), root, segments=14, bevel=0)
            sphere(f'lantern{k}', 0.12, (x, -0.15, 1.38), m['rune'], root, segments=18, rings=10)


def _kit_yard(ctx):
    """A rune obelisk on the lane side instead of the archery yard."""
    m = mats()
    if ctx.dmg.keep(0.6):
        ob = empty('obelisk', location=(3.05, 1.0, ctx.z), parent=ctx.root, rotation=ctx.dmg.tilt(0.5))
        box('obelisk_body', (0.55, 0.55, 2.8), (0, 0, 1.4), m['stone_dark'], ob, bevel=0.04, taper=(0.62, 0.62))
        box('obelisk_rune', (0.08, 0.06, 1.9), (0, -0.25, 1.35), m['rune'], ob, bevel=0.01)
        if ctx.stage < 3:
            sphere('obelisk_crystal', 0.2, (0, 0, 3.15), m['rune'], ob, scale=(0.6, 0.6, 1.6), segments=8, rings=5)


def build_fortress_kit(stage):
    from lib import fortkit
    root, ctx = fortkit.build(stage, 'arcane', seed=21, yard=_kit_yard, accents=_kit_accents)
    if stage == 0:
        fortkit.report_pennant(ctx, FORTRESS, 'arcane')
    return root


def _fortress(stage):
    from lib import kaymedieval as km
    return build_fortress_kit(stage) if km.available() else build_fortress(stage)


FORTRESS = {'build': _fortress, 'frame': (520, 500), 'anchor': (272, 460)}
TURRET = {'mount': build_mount, 'head': turrets.runed_ballista, 'mount_frame': (110, 70), 'mount_anchor': (55, 22),
          'head_frame': (220, 170), 'head_anchor': (80, 90)}
RELIC = {'build': build_relic, 'crystal': build_relic_crystal, 'frame': (300, 220), 'anchor': (150, 200),
         'crystal_frame': (90, 110), 'crystal_anchor': (45, 55)}
