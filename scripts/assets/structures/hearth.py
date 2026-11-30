"""Hearth Age: palisade + stone keep fortress, ballista Mk I-III, standing-stone relic."""

import math
from lib import aow, structure as st
from lib.aow import box, sphere, cylinder, empty, extrude_profile, torus


def build_fortress(stage):
    dmg = st.Damage(stage, seed=11)
    root = empty('Fortress', rotation=(0, 0, -14))
    stone = aow.preset('stone_warm')
    stone_dark = aow.preset('stone')
    wood = aow.preset('wood')
    team = aow.team_material('banner')

    # Earth mound / foundation.
    box('mound', (7.6, 5.0, 0.3), (-0.8, 2.0, -0.08), aow.preset('dirt'), root, bevel=0.12, taper=(0.94, 0.92))

    # Stone keep (back, slightly left of centre).
    keep_x0, keep_x1 = -1.75, 1.25
    keep = empty('keep', location=(0, 0, 0), parent=root)
    st.stone_block_wall(keep, keep_x0, keep_x1, 1.25, 0.25, 4.85, dmg, stone=stone, block=0.5, depth=1.6, name='keepwall')
    if dmg.stage < 4:
        box('keep_core', (keep_x1 - keep_x0 - 0.2, 1.2, 4.6), ((keep_x0 + keep_x1) / 2, 1.85, 2.5), stone_dark, keep, bevel=0.05)
        st.crenellations(keep, keep_x0 - 0.05, keep_x1 + 0.05, 0.6, 5.1, dmg, stone=stone, merlon=0.38, gap=0.26, name='keepcren')
        # Arrow slits + door.
        for k, z in enumerate((2.0, 3.4)):
            if dmg.keep(0.8):
                box(f'slit{k}', (0.12, 0.1, 0.55), (-0.25, 0.42, z), aow.preset('black'), keep, bevel=0.01)
        box('keep_door', (0.7, 0.12, 1.3), (-0.9, 0.42, 0.95), aow.preset('wood_dark'), keep, bevel=0.03)
        box('keep_door_arch', (0.86, 0.14, 0.18), (-0.9, 0.4, 1.66), stone_dark, keep, bevel=0.03)
        # Turret platform (wooden deck + hoarding) the ballista sits on.
        box('deck', (1.9, 1.7, 0.16), (0.55, 1.3, 5.12), aow.preset('wood_dark'), keep, bevel=0.03)
        for k in range(4):
            if dmg.keep(1.0):
                box(f'corbel{k}', (0.18, 0.3, 0.3), (keep_x0 + 0.3 + k * 0.85, 0.5, 4.95), stone_dark, keep, bevel=0.03)
    else:
        st.rubble(keep, ((keep_x0 + keep_x1) / 2, 1.0), (1.6, 0.8), 26, dmg, stone, name='keeprubble', size=(0.25, 0.6))

    # Thatched hall behind the keep.
    hall = empty('hall', location=(-2.65, 2.9, 0.25), parent=root)
    if dmg.keep(0.5):
        box('hall_wall', (1.9, 1.6, 1.4), (0, 0, 0.7), aow.preset('plaster'), hall, bevel=0.03)
        for k in (-0.8, 0.0, 0.8):
            box(f'hall_beam{k}', (0.1, 0.08, 1.4), (k, -0.82, 0.7), aow.preset('wood_dark'), hall, bevel=0.01)
        st.thatch_roof(hall, (0, 0, 1.4), 1.9, 1.6, 1.15, dmg=dmg, name='hall_roof')
    elif dmg.stage >= 2:
        st.rubble(hall, (0, 0), (0.8, 0.5), 10, dmg, st.charred_mat(), name='hallrubble', size=(0.2, 0.45))

    # Palisade wall in front of the keep, plus a gatehouse on the lane side.
    st.log_palisade(root, -3.9, 0.95, 0.55, 2.3, dmg, wood=wood, radius=0.14, name='palisade')
    gate = empty('gatehouse', location=(1.6, 0.4, 0), parent=root)
    for side, gx in (('back', -0.45), ('front', 0.45)):
        if dmg.keep(0.7):
            tilt = dmg.tilt(0.6)
            post = empty(f'gatepost_{side}', location=(gx, 0, 0), parent=gate, rotation=tilt)
            cylinder(f'gatepost_mesh_{side}', 0.2, 3.3, (0, 0, 1.65), st.pick(dmg, aow.preset('wood_dark')), post, segments=18, bevel=0.01, smooth=False)
            cylinder(f'gatepost_tip_{side}', 0.2, 0.42, (0, 0, 3.5), st.pick(dmg, aow.preset('wood_dark')), post, radius_top=0.01, segments=18,
                     bevel=0, smooth=False)
    if dmg.keep(1.2):
        box('gate_lintel', (1.3, 0.3, 0.3), (0, 0, 2.95), st.pick(dmg, wood), gate, rotation=dmg.tilt(0.5), bevel=0.03)
        box('gate_roof', (1.5, 0.9, 0.12), (0, 0.15, 3.2), aow.preset('wood_dark'), gate, rotation=dmg.tilt(0.5), bevel=0.03)
    # Watchtower with a conical shingled roof over the gate.
    if dmg.keep(0.9) and dmg.stage < 4:
        tower = empty('gate_tower', location=(0.0, 0.25, 3.25), parent=gate, rotation=dmg.tilt(0.6))
        box('gt_floor', (1.35, 1.0, 0.14), (0, 0, 0), aow.preset('wood_dark'), tower, bevel=0.03)
        for k, gx in enumerate((-0.55, 0.55)):
            box(f'gt_post{k}', (0.12, 0.12, 0.9), (gx, -0.4, 0.5), aow.preset('wood_dark'), tower, bevel=0.02)
        box('gt_rail', (1.3, 0.08, 0.1), (0, -0.44, 0.45), aow.preset('wood'), tower, bevel=0.02)
        roof = st.pick(dmg, aow.preset('roof_red'))
        cylinder('gt_roof', 0.95, 1.05, (0, 0, 1.45), roof, tower, radius_top=0.02, segments=14, bevel=0.02, smooth=False)
        sphere('gt_finial', 0.07, (0, 0, 2.0), aow.preset('gold'), tower, segments=14, rings=10)
    # Painted shields hung on the palisade (faction colour).
    for k, x in enumerate((-3.2, -2.2, -0.2)):
        if dmg.keep(1.1):
            sh = empty(f'wall_shield{k}', location=(x, 0.32, 1.35), parent=root, rotation=(90, 0, 0))
            cylinder(f'wall_shield_face{k}', 0.26, 0.05, (0, 0, 0), team if k != 1 else aow.preset('wood'), sh, segments=35, bevel=0.01, smooth=False)
            torus(f'wall_shield_rim{k}', 0.26, 0.02, (0, 0, 0), aow.preset('iron'), sh, major_segments=20, minor_segments=4)
            sphere(f'wall_shield_boss{k}', 0.06, (0, 0, -0.03), aow.preset('iron'), sh, scale=(1, 1, 0.6), segments=14, rings=10)
    if dmg.keep(0.9):
        # Open gate doors swung back.
        box('gate_door', (0.08, 0.7, 2.2), (-0.38, 0.4, 1.15), st.pick(dmg, wood), gate, rotation=(0, 0, 18), bevel=0.02)

    # Banners (faction colour).
    if dmg.stage < 4:
        st.banner(keep, (keep_x0 + 0.2, 0.45, 5.1), height=1.8, width=0.62, length=0.95, team=team, dmg=dmg, name='banner_keep',
                  emblem_mat=aow.preset('gold'))
    if dmg.keep(0.8):
        st.banner(gate, (0.0, -0.05, 3.3), height=1.2, width=0.5, length=0.7, team=team, dmg=dmg, name='banner_gate')
    if dmg.keep(0.9):
        st.banner(root, (-3.7, 0.4, 0.0), height=3.1, width=0.55, length=0.85, team=team, dmg=dmg, name='banner_wall')

    # Torches at the gate.
    if dmg.stage < 4:
        st.torch(root, (2.25, 0.05, 0.0), name='torch_gate', flame=True)
    # Barrels and crates for scale.
    for k, (x, y) in enumerate(((-3.2, 0.0), (-2.75, -0.1), (0.55, 0.0))):
        if dmg.keep(0.9):
            cylinder(f'barrel{k}', 0.22, 0.5, (x, y, 0.25), st.pick(dmg, aow.preset('wood_light')), root, segments=21, bevel=0.02)
            torus(f'barrel_hoop{k}', 0.225, 0.015, (x, y, 0.4), aow.preset('dark_iron'), root, major_segments=16, minor_segments=4)
    if dmg.stage >= 2:
        st.rubble(root, (0.2, 0.2), (2.5, 0.4), 6 + dmg.stage * 4, dmg, stone, name='debris', size=(0.12, 0.3))
    return root


KIT_SCALE = 1.85  # KayKit castle pieces: one hex unit = 1.85 m, so the keep stands ~7.4 m tall
SLOT0_DECK_M = 5.15  # top of the gatehouse tower = slot 1's turret deck (fortressSlots.json h=318 minus the mount drop)
SOOT = [0.0, 0.12, 0.3, 0.48, 0.66]


def build_fortress_kit(stage):
    """Stone castle from KayKit Medieval Hexagon pieces: keep, curtain wall, gatehouse tower (turret deck), watchtower."""
    from lib import kaymedieval as km
    dmg = st.Damage(stage, seed=11)
    kit = km.Kit(f'hearth_fort{stage}')
    S = KIT_SCALE
    root = empty('Fortress', rotation=(0, 0, -14))
    box('mound', (8.2, 5.2, 0.3), (-0.9, 1.9, -0.1), aow.preset('dirt'), root, bevel=0.12, taper=(0.94, 0.92))

    # Keep (back left). Gone at stage 4: two ruined halls and scaffolding stand in its place.
    if stage < 4:
        castle = kit.piece('building_castle_blue', root, (-2.15, 2.15, 0.0), rotation=8, scale=S * 0.86,
                           tilt=dmg.tilt(0.08) if stage >= 3 else (0, 0, 0))
    else:
        castle = None
        kit.piece('building_destroyed', root, (-2.4, 2.0, 0.0), rotation=20, scale=S * 1.25)
        kit.piece('building_destroyed', root, (-0.8, 2.6, 0.0), rotation=-150, scale=S)
    if stage == 2 or stage == 3:
        kit.piece('building_scaffolding', root, (-3.4, 0.9, 0.0), rotation=12, scale=S * 0.55)

    # Curtain wall from the keep to the gatehouse.
    kit.piece('wall_straight', root, (-2.7, 0.55, 0.0), scale=S, tilt=dmg.tilt(0.25) if stage >= 3 else (0, 0, 0), sink=dmg.sink(0.6))

    # Gatehouse: the gate wall with the turret tower on top. Its x is chosen so the tower centre projects onto slot 1.
    gate_x, gate_y = 0.52, 0.45
    kit.piece('wall_straight_gate', root, (gate_x, gate_y, 0.0), scale=S)
    tower_z = SLOT0_DECK_M - 1.5 * S
    if stage < 4:
        kit.piece('building_tower_base_blue', root, (gate_x, gate_y + 0.05, tower_z), rotation=0, scale=S,
                  tilt=dmg.tilt(0.06) if stage >= 3 else (0, 0, 0))

    # Archery yard on the lane side (the slot 2 tower rises here when it is opened).
    if dmg.keep(0.7):
        kit.piece('tent', root, (2.75, 1.7, 0.0), rotation=-25, scale=2.5, tilt=dmg.tilt(0.6))
    if dmg.keep(0.9):
        kit.piece('target', root, (3.45, 0.9, 0.0), rotation=-70, scale=3.0, tilt=dmg.tilt(0.8))

    # Team flags on the walls, supplies by the gate.
    for k, (x, y, z) in enumerate(((-3.9, 0.6, 2.05), (-1.4, 0.6, 2.05), (2.35, 0.5, 2.6))):
        if dmg.keep(0.9):
            kit.piece('flag_blue', root, (x, y, z), rotation=90, scale=3.6, tilt=dmg.tilt(0.5))
    props = [('barrel', (2.35, -0.35), 0, 2.6), ('barrel', (2.75, -0.15), 30, 2.6), ('crate_A_big', (2.05, 0.05), 15, 2.6),
             ('crate_B_small', (-1.15, -0.25), -20, 2.8), ('weaponrack', (-0.55, -0.1), 0, 3.2), ('sack', (2.95, -0.55), 0, 2.6)]
    for name, (x, y), rot, scale in props:
        if dmg.keep(0.8):
            kit.piece(name, root, (x, y, 0.0), rotation=rot, scale=scale, tilt=dmg.tilt(0.6))
    if stage >= 2:
        for k in range(2 + stage * 2):
            x = -3.6 + (k * 1.37) % 7.2
            kit.piece(['rock_single_A', 'rock_single_C', 'rock_single_E', 'resource_stone'][k % 4], root, (x, -0.2 + (k % 3) * 0.35, 0.0),
                      rotation=k * 47, scale=S * (1.1 + 0.25 * (k % 3)))

    kit.theme(rules=[{'hue': 0.07, 'tol': 0.05, 'sat_min': 0.2, 'sat_mul': 1.05}], team=True, soot=SOOT[stage])
    if stage < 4 and dmg.stage < 3:
        st.torch(root, (2.0, 0.0, 0.0), name='torch_gate', flame=True)
    if castle is not None and stage == 0:
        # Report where the keep's spire tip lands so FortressRenderer's pennant can sit on it.
        tip = max((o.matrix_world @ v.co for o in castle.children_recursive if o.type == 'MESH' for v in o.data.vertices), key=lambda p: p.z)
        print('[hearth] spire tip (frame px):', aow.project_to_frame(tip, *FORTRESS['frame']))
    return root


def _ballista_mount(level):
    # Turntable top sits at the origin (the turret pivot); the pedestal extends down onto the keep deck.
    root = empty('Mount')
    wood = aow.preset('wood_dark')
    stone = aow.preset('stone') if level == 0 else aow.preset('stone_dark')
    trim = [aow.preset('iron'), aow.preset('iron'), aow.preset('gold')][level]
    box('pedestal', (0.9 + 0.1 * level, 0.8, 0.42), (0, 0, -0.36), stone, root, bevel=0.05, taper=(0.82, 0.85))
    box('yoke_base', (0.55, 0.5, 0.12), (0, 0, -0.1), wood, root, bevel=0.03)
    cylinder('turntable', 0.3, 0.1, (0, 0, -0.03), trim, root, segments=32, bevel=0.015)
    if level >= 1:
        for side in (-1, 1):
            box(f'brace{side}', (0.12, 0.1, 0.42), (side * 0.38, -0.05, -0.33), aow.preset('dark_iron'), root, rotation=(0, side * 14, 0), bevel=0.02)
    if level >= 2:
        for k in range(5):
            sphere(f'stud{k}', 0.04, (-0.4 + k * 0.2, -0.41, -0.3), aow.preset('gold'), root, segments=14, rings=10)
        box('mount_banner', (0.34, 0.03, 0.28), (0, -0.42, -0.34), aow.team_material('banner'), root, bevel=0.01)
    return root


def _ballista_head(level, fired):
    """Pivot at the origin, firing along +X. Chunky silhouette so it reads at ~120px."""
    from mathutils import Vector, Matrix
    root = empty('Head')
    wood = [aow.preset('wood'), aow.preset('wood_dark'), aow.preset('wood_dark')][level]
    metal = [aow.preset('iron'), aow.preset('dark_iron'), aow.preset('bronze')][level]
    stock_len = 1.55 + 0.15 * level
    for side in (-1, 1):
        box(f'yoke{side}', (0.22, 0.06, 0.34), (0, side * 0.2, -0.08), metal, root, bevel=0.015)
    cylinder('trunnion', 0.07, 0.48, (0, 0, 0), metal, root, rotation=(90, 0, 0), segments=21, bevel=0.01)
    box('stock', (stock_len, 0.3, 0.24), (stock_len * 0.15, 0, 0.02), wood, root, bevel=0.04, taper=(0.9, 0.9))
    box('rail', (stock_len * 0.95, 0.1, 0.06), (stock_len * 0.18, 0, 0.16), metal, root, bevel=0.012)
    for k in range(2 + level):
        box(f'band{k}', (0.06, 0.33, 0.28), (-0.35 + k * 0.42, 0, 0.02), metal, root, bevel=0.01)
    front = stock_len * 0.62
    box('frame', (0.28, 0.4, 0.62 + 0.08 * level), (front, 0, 0.02), wood, root, bevel=0.04)
    for side in (-1, 1):
        cylinder(f'spring{side}', 0.11 + 0.015 * level, 0.3, (front, 0, side * 0.16), aow.preset('rope'), root, rotation=(90, 0, 0), segments=21,
                 bevel=0)
    if level >= 1:
        box('mantlet', (0.07, 0.46, 0.5), (front + 0.2, 0, -0.18), aow.preset('dark_iron'), root, bevel=0.02)
        sphere('mantlet_boss', 0.07, (front + 0.25, 0, -0.18), metal, root, scale=(0.6, 1, 1), segments=18, rings=10)
    arm_len = 0.72 + 0.1 * level
    bend = -16 if fired else 24
    tips = []
    stacks = [0.0] if level < 2 else [-0.09, 0.09]
    for s_i, dy in enumerate(stacks):
        for side in (-1, 1):
            arm = empty(f'arm{s_i}_{side}', location=(front - 0.04, dy, side * 0.28), parent=root, rotation=(0, side * bend, 0))
            box(f'arm_mesh{s_i}_{side}', (0.14, 0.11, arm_len), (-0.06, 0, side * arm_len / 2), wood, arm, bevel=0.03)
            sphere(f'arm_cap{s_i}_{side}', 0.075, (-0.08, 0, side * arm_len), metal, arm, segments=21, rings=13)
            tip_local = Vector((-0.08, 0, side * arm_len))
            rot = Matrix.Rotation(math.radians(side * bend), 3, 'Y')
            tips.append(Vector((front - 0.04, dy, side * 0.28)) + rot @ tip_local)
    nock = Vector((-0.25, 0, 0.18)) if not fired else Vector((front - 0.1, 0, 0.18))
    for k, tip in enumerate(tips):
        mid = (tip + nock) / 2
        delta = nock - tip
        string = cylinder(f'string{k}', 0.014, delta.length, tuple(mid), aow.preset('cloth_cream'), root, segments=10, bevel=0)
        string.rotation_mode = 'QUATERNION'
        string.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(delta.normalized())
    if not fired:
        cylinder('bolt_shaft', 0.035, 1.35, (0.5, 0, 0.24), aow.preset('wood_light'), root, rotation=(0, 90, 0), segments=14, bevel=0)
        cylinder('bolt_head', 0.075, 0.3, (1.3, 0, 0.24), aow.preset('steel'), root, radius_top=0.003, rotation=(0, 90, 0), segments=14, bevel=0)
        for k in (-1, 1):
            box(f'bolt_fletch{k}', (0.24, 0.012, 0.1), (-0.08, 0, 0.24 + k * 0.05), aow.preset('cloth_cream'), root, bevel=0)
    cylinder('winch', 0.16 + 0.02 * level, 0.42, (-stock_len * 0.3, 0, 0.0), metal, root, rotation=(90, 0, 0), segments=24, bevel=0.01)
    for k in range(4 + 2 * level):
        a = k * 360 / (4 + 2 * level)
        box(f'winch_spoke{k}', (0.04, 0.04, 0.46), (-stock_len * 0.3, -0.24, 0.0), wood, root, rotation=(0, a, 0), bevel=0.005)
    if level >= 2:
        box('magazine', (0.7, 0.24, 0.3), (0.15, 0, 0.42), aow.preset('wood_dark'), root, bevel=0.04)
        for k in range(3):
            cylinder(f'mag_bolt{k}', 0.03, 0.74, (0.15, -0.13, 0.36 + k * 0.08), aow.preset('wood_light'), root, rotation=(0, 90, 0), segments=10,
                     bevel=0)
            cylinder(f'mag_tip{k}', 0.045, 0.14, (0.57, -0.13, 0.36 + k * 0.08), aow.preset('steel'), root, radius_top=0.003, rotation=(0, 90, 0),
                     segments=10, bevel=0)
        box('crest', (0.3, 0.05, 0.3), (front, -0.23, 0.3), aow.preset('gold'), root, bevel=0.03)
        sphere('crest_gem', 0.07, (front, -0.27, 0.32), aow.preset('ember'), root, segments=18, rings=10)
    return root


def build_relic():
    root = empty('Relic')
    root.scale = (1.45, 1.45, 1.45)
    stone = aow.preset('stone')
    box('plinth', (1.5, 1.1, 0.3), (0, 0, 0.15), aow.preset('stone_dark'), root, bevel=0.05)
    box('plinth2', (1.1, 0.8, 0.25), (0, 0, 0.42), stone, root, bevel=0.05)
    for k, (x, y, h, r) in enumerate(((-1.15, 0.5, 1.7, -6), (1.2, 0.55, 1.45, 7), (-0.6, 0.9, 1.1, -3), (0.7, 0.95, 1.25, 4))):
        box(f'menhir{k}', (0.38, 0.3, h), (x, y, h / 2), stone, root, rotation=(0, r, 0), bevel=0.06, taper=(0.75, 0.8))
        box(f'rune{k}', (0.1, 0.02, 0.3), (x, y - 0.16, h * 0.55), aow.preset('rune_orange'), root, rotation=(0, r, 0), bevel=0.005)
    # Iron cradle that holds the crystal (crystal rendered separately so it can float).
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        box(f'cradle{k}', (0.05, 0.05, 0.55), (math.cos(a) * 0.22, math.sin(a) * 0.22, 0.8), aow.preset('dark_iron'), root,
            rotation=(math.degrees(math.sin(a)) * -0.35, math.degrees(math.cos(a)) * 0.35, 0), bevel=0.01)
    torus('cradle_ring', 0.26, 0.03, (0, 0, 0.6), aow.preset('dark_iron'), root, major_segments=20, minor_segments=6)
    return root


def build_relic_crystal():
    root = empty('RelicCrystal')
    root.scale = (1.5, 1.5, 1.5)
    crystal = aow.make_material('relic_amber', '#d9772a', rough=0.15, kind='magic', emission='#ffb347', emission_strength=4.0, variation=0.05,
                                bump=0, coat=1.0)
    sphere('crystal', 0.28, (0, 0, 0.0), crystal, root, scale=(0.75, 0.75, 1.5), segments=10, rings=6)
    for k in range(3):
        a = k * 2 * math.pi / 3
        sphere(f'shard{k}', 0.1, (math.cos(a) * 0.26, math.sin(a) * 0.26, -0.15), crystal, root, scale=(0.6, 0.6, 1.4), segments=9, rings=5,
               rotation=(math.degrees(math.sin(a)) * 0.4, -math.degrees(math.cos(a)) * 0.4, 0))
    return root


def _fortress(stage):
    from lib import kaymedieval as km
    return build_fortress_kit(stage) if km.available() else build_fortress(stage)


FORTRESS = {
    'build': _fortress,
    'frame': (500, 470), 'anchor': (262, 430),
}
TURRET = {
    'mount': _ballista_mount,
    'head': _ballista_head,
    'mount_frame': (100, 70), 'mount_anchor': (50, 22),
    'head_frame': (200, 150), 'head_anchor': (76, 80),
}
RELIC = {
    'build': build_relic, 'crystal': build_relic_crystal,
    'frame': (300, 200), 'anchor': (150, 180),
    'crystal_frame': (90, 110), 'crystal_anchor': (45, 55),
}
