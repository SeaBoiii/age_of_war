"""
Castle-kit fortresses shared by every age: one composition built from KayKit Medieval Hexagon pieces (CC0), themed per
age (palette swap of the shared atlas, blue swatches -> team colour) and finished with each age's procedural accents.

Layout (fortress space, x toward the enemy, y away from the camera, z up; the root is turned -14 degrees):
  keep at the back left, curtain wall in front of it, the gatehouse (gate wall + tower) whose crenellated top is the
  slot 1 turret deck, a side yard on the lane side, flags and supplies, and damage: soot, rubble, scaffolding, ruins.
"""
from . import aow, structure as st, kaymedieval as km
from .aow import box, empty

KIT_SCALE = 1.85      # one hex unit = 1.85 m: the keep stands ~6.3 m, the gate wall 2.6 m
SLOT0_DECK_M = 5.15   # top of the gatehouse tower = slot 1's turret deck (fortressSlots.json h=318 minus the mount drop)
GATE_X, GATE_Y = 0.52, 0.45
KEEP_POS = (-2.15, 2.15)
SOOT = [0.0, 0.12, 0.3, 0.48, 0.66]

# Atlas palettes per age (kaykit.recolour rules). Shared with the turret platform towers.
THEMES = {
    'hearth': [{'hue': 0.07, 'tol': 0.05, 'sat_min': 0.2, 'sat_mul': 1.05}],
    'arcane': [km.greys(0.70, set_sat=0.17, val_mul=1.02), {'hue': 0.07, 'tol': 0.06, 'sat_min': 0.2, 'to_hue': 0.76, 'sat_mul': 0.55,
                                                               'val_mul': 0.75}],
    'beast': [km.greys(0.27, set_sat=0.14, val_mul=0.92), {'hue': 0.07, 'tol': 0.06, 'sat_min': 0.2, 'sat_mul': 1.1, 'val_mul': 0.9}],
    'runeforge': [km.greys(0.04, set_sat=0.08, val_mul=0.52), {'hue': 0.07, 'tol': 0.06, 'sat_min': 0.2, 'sat_mul': 0.9, 'val_mul': 0.55}],
    'astral': [km.greys(0.62, set_sat=0.05, val_mul=1.32), {'hue': 0.07, 'tol': 0.06, 'sat_min': 0.2, 'to_hue': 0.12, 'sat_mul': 1.15,
                                                              'val_mul': 1.35}],
}


class Ctx:
    """What age accents need: the root, kit, damage, stage, ground height and the key positions."""

    def __init__(self, root, kit, dmg, stage, z):
        self.root, self.kit, self.dmg, self.stage, self.z = root, kit, dmg, stage, z
        self.S = KIT_SCALE
        self.keep_pos = KEEP_POS
        self.gate = (GATE_X, GATE_Y)
        self.deck = SLOT0_DECK_M
        self.pennant = None   # world point the waving pennant should sit on (reported for FortressRenderer)


def mound(root, dmg=None, stage=0, mat=None):
    box('mound', (8.2, 5.2, 0.3), (-0.9, 1.9, -0.1), mat or aow.preset('dirt'), root, bevel=0.12, taper=(0.94, 0.92))
    return 0.0


def castle_keep(ctx, piece='building_castle_blue'):
    dmg, kit, z = ctx.dmg, ctx.kit, ctx.z
    if ctx.stage < 4:
        castle = kit.piece(piece, ctx.root, (KEEP_POS[0], KEEP_POS[1], z), rotation=8, scale=ctx.S * 0.86,
                           tilt=dmg.tilt(0.08) if ctx.stage >= 3 else (0, 0, 0))
        ctx.keep = castle
    else:
        ctx.keep = None
        kit.piece('building_destroyed', ctx.root, (-2.4, 2.0, z), rotation=20, scale=ctx.S * 1.25)
        kit.piece('building_destroyed', ctx.root, (-0.8, 2.6, z), rotation=-150, scale=ctx.S)


def archery_yard(ctx):
    if ctx.dmg.keep(0.7):
        ctx.kit.piece('tent', ctx.root, (2.75, 1.7, ctx.z), rotation=-25, scale=2.5, tilt=ctx.dmg.tilt(0.6))
    if ctx.dmg.keep(0.9):
        ctx.kit.piece('target', ctx.root, (3.45, 0.9, ctx.z), rotation=-70, scale=3.0, tilt=ctx.dmg.tilt(0.8))


def build(stage, tag, seed=11, ground=None, keep=None, yard=None, accents=None, props=True, team_hue=0.6):
    dmg = st.Damage(stage, seed=seed)
    kit = km.Kit(f'{tag}_fort{stage}')
    S = KIT_SCALE
    root = empty('Fortress', rotation=(0, 0, -14))
    z = (ground or mound)(root, dmg, stage)
    ctx = Ctx(root, kit, dmg, stage, z)
    ctx.keep = None

    (keep or castle_keep)(ctx)
    if stage in (2, 3):
        kit.piece('building_scaffolding', root, (-3.4, 0.9, z), rotation=12, scale=S * 0.55)

    # Curtain wall from the keep to the gatehouse, then the gatehouse with the slot 1 tower on top.
    kit.piece('wall_straight', root, (-2.7, 0.55, z), scale=S, tilt=dmg.tilt(0.25) if stage >= 3 else (0, 0, 0), sink=dmg.sink(0.6))
    kit.piece('wall_straight_gate', root, (GATE_X, GATE_Y, z), scale=S)
    if stage < 4:
        kit.piece('building_tower_base_blue', root, (GATE_X, GATE_Y + 0.05, SLOT0_DECK_M - km.TOWER_BASE_H * S), scale=S,
                  tilt=dmg.tilt(0.06) if stage >= 3 else (0, 0, 0))

    (yard or archery_yard)(ctx)

    for k, (x, y, fz) in enumerate(((-3.9, 0.6, 2.05), (-1.4, 0.6, 2.05), (2.35, 0.5, 2.6))):
        if dmg.keep(0.9):
            kit.piece('flag_blue', root, (x, y, z + fz), rotation=90, scale=3.6, tilt=dmg.tilt(0.5))
    if props:
        for name, (x, y), rot, scale in (('barrel', (2.35, -0.35), 0, 2.6), ('barrel', (2.75, -0.15), 30, 2.6), ('crate_A_big', (2.05, 0.05), 15, 2.6),
                                         ('crate_B_small', (-1.15, -0.25), -20, 2.8), ('weaponrack', (-0.55, -0.1), 0, 3.2),
                                         ('sack', (2.95, -0.55), 0, 2.6)):
            if dmg.keep(0.8):
                kit.piece(name, root, (x, y, z), rotation=rot, scale=scale, tilt=dmg.tilt(0.6))
    if stage >= 2:
        for k in range(2 + stage * 2):
            x = -3.6 + (k * 1.37) % 7.2
            kit.piece(['rock_single_A', 'rock_single_C', 'rock_single_E', 'resource_stone'][k % 4], root, (x, -0.2 + (k % 3) * 0.35, z),
                      rotation=k * 47, scale=S * (1.1 + 0.25 * (k % 3)))

    if accents:
        accents(ctx)
    kit.theme(rules=THEMES.get(tag, THEMES['hearth']), team=True, team_hue=team_hue, soot=SOOT[stage])
    return root, ctx


def report_pennant(ctx, frame, age):
    """Print where the keep's spire tip (or an explicit pennant point) lands in the frame, for FortressRenderer."""
    point = ctx.pennant
    if point is None and getattr(ctx, 'keep', None) is not None:
        point = max((o.matrix_world @ v.co for o in ctx.keep.children_recursive if o.type == 'MESH' for v in o.data.vertices),
                    key=lambda p: p.z)
    if point is not None:
        x, y = aow.project_to_frame(point, *frame['frame'])
        print(f'[{age}] pennant offset from anchor: x={x - frame["anchor"][0]:.0f}, y={y - frame["anchor"][1]:.0f}')
