"""Creature rigs: quadruped wolf mount and winged wyvern, plus their animation sets."""

import math
from . import aow, gear
from . import humanoid as hu
from .aow import box, sphere, cylinder, empty, extrude_profile, Rig, key_sequence, ease_in_out, ease_out, ease_in
from .humanoid import fwd, lean, merge


class Creature:
    def __init__(self, rig, attach):
        self.rig = rig
        self.attach = attach


def _merge_rigs(target, other):
    for name, obj in other.joints.items():
        target.add(name, obj)


# ---------------------------------------------------------------------------
# Wolf + rider
# ---------------------------------------------------------------------------

def build_wolf(fur=None, belly=None, team=None, turn=-22):
    fur = fur or aow.preset('fur_grey')
    belly = belly or aow.preset('fur_light')
    root = empty('Wolf_root', rotation=(0, 0, turn))
    rig = Rig(root)
    body = rig.add('w_body', empty('w_body', location=(0, 0, 0.86), parent=root))
    sphere('w_torso', 1.0, (0, 0, 0), fur, body, scale=(0.72, 0.3, 0.3), segments=35, rings=19)
    sphere('w_chest', 0.36, (0.38, 0, 0.04), fur, body, scale=(1.0, 0.95, 1.05), segments=28, rings=16)
    sphere('w_belly', 0.3, (0.05, 0, -0.12), belly, body, scale=(1.6, 0.85, 0.6), segments=24, rings=13)
    sphere('w_haunch', 0.3, (-0.42, 0, 0.02), fur, body, scale=(1.05, 1.0, 1.0), segments=24, rings=16)
    # Ruff of fur around the neck.
    for k in range(5):
        a = (k - 2) * 0.5
        cylinder(f'w_ruff{k}', 0.1, 0.32, (0.5, math.sin(a) * 0.22, 0.12 + math.cos(a) * 0.08), aow.preset('fur_dark'), body,
                 rotation=(math.degrees(a) * 0.6, 55, 0), radius_top=0.01, segments=10, bevel=0, smooth=False)
    # Saddle + faction blanket.
    saddle = empty('w_saddle', location=(0.02, 0, 0.28), parent=body)
    rig.add('w_saddle', saddle)
    box('w_blanket', (0.56, 0.66, 0.06), (0, 0, -0.02), team or aow.preset('cloth_brown'), saddle, bevel=0.02, taper=(1.0, 0.9))
    box('w_seat', (0.4, 0.34, 0.1), (0, 0, 0.04), aow.preset('leather_dark'), saddle, bevel=0.04)
    neck = rig.add('w_neck', empty('w_neck', location=(0.55, 0, 0.1), parent=body, rotation=(0, -24, 0)))
    cylinder('w_neck_mesh', 0.17, 0.42, (0.17, 0, 0.0), fur, neck, rotation=(0, 70, 0), radius_top=0.13, segments=21, bevel=0)
    head = rig.add('w_head', empty('w_head', location=(0.36, 0, 0.06), parent=neck, rotation=(0, 24, 0)))
    sphere('w_skull', 0.2, (0, 0, 0), fur, head, scale=(1.1, 0.95, 0.9), segments=28, rings=16)
    cylinder('w_snout', 0.11, 0.32, (0.24, 0, -0.04), fur, head, rotation=(0, 90, 0), radius_top=0.06, segments=21, bevel=0)
    sphere('w_nose', 0.045, (0.41, 0, -0.03), aow.preset('black'), head, segments=14, rings=10)
    jaw = rig.add('w_jaw', empty('w_jaw', location=(0.08, 0, -0.1), parent=head))
    cylinder('w_jaw_mesh', 0.07, 0.28, (0.15, 0, -0.01), belly, jaw, rotation=(0, 90, 0), radius_top=0.045, segments=18, bevel=0)
    for k in range(3):
        cylinder(f'w_fang{k}', 0.014, 0.05, (0.22 + k * 0.05, -0.04, -0.02), aow.preset('bone'), jaw, radius_top=0.002, segments=9, bevel=0)
    for side in (-1, 1):
        cylinder(f'w_ear{side}', 0.06, 0.16, (-0.06, side * 0.1, 0.17), fur, head, rotation=(side * -15, -10, 0), radius_top=0.005, segments=10,
                 bevel=0, smooth=False)
        sphere(f'w_eye{side}', 0.028, (0.15, side * 0.1, 0.05), aow.preset('eye_glow'), head, segments=14, rings=10)
    tail = rig.add('w_tail', empty('w_tail', location=(-0.66, 0, 0.08), parent=body, rotation=(0, 30, 0)))
    cylinder('w_tail1', 0.09, 0.32, (-0.15, 0, 0), fur, tail, rotation=(0, 90, 0), radius_top=0.08, segments=18, bevel=0)
    tail2 = rig.add('w_tail2', empty('w_tail2', location=(-0.3, 0, 0), parent=tail, rotation=(0, 15, 0)))
    cylinder('w_tail2_mesh', 0.08, 0.3, (-0.14, 0, 0), aow.preset('fur_dark'), tail2, rotation=(0, 90, 0), radius_top=0.02, segments=18, bevel=0)
    for name, x, y in (('fl', 0.42, -0.15), ('fr', 0.42, 0.15), ('bl', -0.44, -0.15), ('br', -0.44, 0.15)):
        upper = rig.add(f'w_{name}_up', empty(f'w_{name}_up', location=(x, y, -0.08), parent=body))
        cylinder(f'w_{name}_up_m', 0.09 if name[0] == 'f' else 0.11, 0.42, (0, 0, -0.2), fur, upper, radius_top=0.12, segments=18, bevel=0)
        lower = rig.add(f'w_{name}_lo', empty(f'w_{name}_lo', location=(0, 0, -0.4), parent=upper))
        cylinder(f'w_{name}_lo_m', 0.055, 0.36, (0, 0, -0.17), fur, lower, radius_top=0.07, segments=14, bevel=0)
        paw = rig.add(f'w_{name}_paw', empty(f'w_{name}_paw', location=(0, 0, -0.35), parent=lower))
        box(f'w_{name}_paw_m', (0.16, 0.1, 0.07), (0.04, 0, -0.02), aow.preset('fur_dark'), paw, bevel=0.03)
    return Creature(rig, {'saddle': saddle, 'head': head, 'body': body})


def build_wolf_rider():
    team = aow.team_material('blanket')
    wolf = build_wolf(team=team)
    mats = {
        'skin': aow.preset('skin'), 'shirt': aow.preset('leather'), 'pants': aow.preset('cloth_brown'), 'boots': aow.preset('leather_dark'),
        'belt': aow.preset('leather_dark'), 'tunic': team, 'gloves': aow.preset('leather_dark'), 'hair': aow.preset('hair_black'),
    }
    rider = hu.build_humanoid('Rider', {'scale': 0.9}, mats, turn=0)
    rider.rig.root.parent = wolf.attach['saddle']
    rider.rig.root.location = (-0.02, 0, -0.62)
    r = rider.dims['head_radius']
    gear.beard(rider.attach['head'], r, aow.preset('hair_black'), length=1.0)
    # Wolf-pelt hood with ears.
    sphere('pelt', r * 1.15, (-r * 0.2, 0, r * 1.25), aow.preset('fur_grey'), rider.attach['head'], scale=(1.1, 1.0, 0.75), segments=24, rings=13)
    for side in (-1, 1):
        cylinder(f'pelt_ear{side}', 0.05, 0.13, (-0.02, side * 0.09, r * 1.75), aow.preset('fur_grey'), rider.attach['head'], radius_top=0.004,
                 segments=10, bevel=0, smooth=False)
    gear.pauldron(rider.attach['shoulder_R'], 0.1, aow.preset('fur_dark'), 'r_pauldron_R')
    gear.pauldron(rider.attach['shoulder_L'], 0.1, aow.preset('fur_dark'), 'r_pauldron_L')
    axe = empty('axe', parent=rider.attach['hand_R'])
    cylinder('axe_handle', 0.026, 0.78, (0.26, 0, 0), aow.preset('wood_dark'), axe, rotation=(0, 90, 0), segments=14, bevel=0)
    blade = [(0.5, 0.02), (0.72, 0.2), (0.78, 0.0), (0.72, -0.2), (0.5, -0.02)]
    extrude_profile('axe_blade', [(x, z) for (x, z) in blade], 0.025, (0, 0, 0), aow.preset('steel'), axe, bevel=0.005)
    _merge_rigs(wolf.rig, rider.rig)
    aow.ground_shadow(0.8, 0.3)
    return Creature(wolf.rig, {'rider': rider})


RIDER_SEAT = {
    'thigh_L': {'ry': fwd(78), 'rx': -18}, 'thigh_R': {'ry': fwd(78), 'rx': 18},
    'shin_L': {'ry': 96}, 'shin_R': {'ry': 96},
    'spine': {'ry': lean(10)},
    'upperarm_R': {'ry': fwd(30), 'rx': -8}, 'forearm_R': {'ry': fwd(70)}, 'hand_R': {'ry': fwd(-30)},
    'upperarm_L': {'ry': fwd(40), 'rx': 6}, 'forearm_L': {'ry': fwd(50)},
}


def wolf_gait(t, speed=1.0, stride=38.0):
    p = 2 * math.pi * t
    pose = {
        'w_body': {'z': -0.04 * abs(math.sin(p)) * speed, 'ry': 5 * math.sin(p) * speed},
        'w_neck': {'ry': -6 * math.sin(p + 0.6) * speed},
        'w_head': {'ry': 4 * math.sin(p + 1.2) * speed},
        'w_tail': {'ry': 10 * math.sin(p + 2.0), 'rz': 12 * math.sin(p * 0.5)},
        'w_tail2': {'ry': 12 * math.sin(p + 2.6)},
    }
    for name, offset in (('fl', 0.0), ('fr', 0.35), ('bl', math.pi * 0.95), ('br', math.pi * 0.95 + 0.35)):
        swing = math.sin(p + offset)
        pose[f'w_{name}_up'] = {'ry': fwd(stride * swing * speed)}
        bend = max(0.0, math.sin(p + offset - 1.4)) * 55 * speed
        pose[f'w_{name}_lo'] = {'ry': -bend if name[0] == 'f' else bend}
        pose[f'w_{name}_paw'] = {'ry': fwd(-swing * 18)}
    return pose


def rider_bob(t, amount=1.0):
    p = 2 * math.pi * t
    return {'body': {'z': 0.025 * math.sin(2 * p) * amount}, 'spine': {'ry': lean(3 * math.sin(2 * p) * amount)},
            'head': {'ry': lean(-2 * math.sin(2 * p))}}


def anims_wolf_rider():
    def idle(t, i):
        p = 2 * math.pi * t
        return merge(RIDER_SEAT, {
            'w_body': {'z': -0.01 * math.sin(p)}, 'w_head': {'ry': 4 * math.sin(p), 'rz': 6 * math.sin(p * 0.5)},
            'w_tail': {'rz': 15 * math.sin(p)}, 'w_tail2': {'rz': 15 * math.sin(p + 0.8)}, 'w_jaw': {'ry': -6 - 4 * math.sin(p)},
            'spine': {'ry': lean(1.5 * math.sin(p))},
        })

    def walk(t, i):
        return merge(RIDER_SEAT, wolf_gait(t), rider_bob(t))

    keys_wolf = [
        (0.0, {}, None),
        (0.32, {'w_body': {'x': -0.1, 'ry': -8}, 'w_neck': {'ry': 10}, 'w_jaw': {'ry': -5}, 'w_fl_up': {'ry': fwd(-15)}, 'w_fr_up': {'ry': fwd(-10)}}, ease_out),
        (0.5, {'w_body': {'x': 0.22, 'ry': 10}, 'w_neck': {'ry': -18}, 'w_head': {'ry': -10}, 'w_jaw': {'ry': -35},
               'w_fl_up': {'ry': fwd(45)}, 'w_fr_up': {'ry': fwd(40)}, 'w_bl_up': {'ry': fwd(-30)}, 'w_br_up': {'ry': fwd(-25)}}, ease_in),
        (0.72, {'w_body': {'x': 0.1}, 'w_jaw': {'ry': -10}}, ease_out),
        (1.0, {}, ease_in_out),
    ]
    keys_rider = [
        (0.0, {}, None),
        (0.32, {'upperarm_R': {'ry': fwd(120)}, 'forearm_R': {'ry': fwd(20)}, 'spine': {'ry': lean(-10), 'rz': 15}}, ease_out),
        (0.5, {'upperarm_R': {'ry': fwd(10)}, 'forearm_R': {'ry': fwd(-60)}, 'hand_R': {'ry': fwd(-40)}, 'spine': {'ry': lean(25), 'rz': -15}}, ease_in),
        (0.72, {'upperarm_R': {'ry': fwd(-5)}, 'spine': {'ry': lean(15)}}, ease_out),
        (1.0, {}, ease_in_out),
    ]

    def attack(t, i):
        return merge(RIDER_SEAT, key_sequence(keys_wolf, t), key_sequence(keys_rider, t))

    def hit(t, i):
        k = 1 - t
        return merge(RIDER_SEAT, {'w_body': {'ry': -8 * k, 'x': -0.05 * k}, 'w_neck': {'ry': 12 * k}, 'spine': {'ry': lean(-15 * k)}})

    death_keys = [
        (0.0, {}, None),
        (0.3, {'w_body': {'ry': -15, 'z': -0.05}, 'w_neck': {'ry': 20}, 'spine': {'ry': lean(-25)}}, ease_out),
        (0.75, {'w_body': {'rx': -70, 'z': -0.45, 'ry': -5}, 'w_neck': {'ry': 25}, 'w_fl_up': {'ry': fwd(30)}, 'w_bl_up': {'ry': fwd(-30)},
                'body': {'x': -0.4, 'z': 0.15, 'ry': -60}, 'spine': {'ry': lean(-20)}, 'upperarm_R': {'ry': fwd(140)}}, ease_in),
        (1.0, {'w_body': {'rx': -85, 'z': -0.58, 'ry': -5}, 'w_neck': {'ry': 30}, 'w_head': {'ry': 15}, 'body': {'x': -0.7, 'z': -0.2, 'ry': -85},
               'upperarm_R': {'ry': fwd(160)}, 'upperarm_L': {'ry': fwd(120)}}, ease_out),
    ]

    def death(t, i):
        return merge(RIDER_SEAT, key_sequence(death_keys, t))

    return [
        {'name': 'idle', 'frames': 6, 'fn': idle, 'loop': True, 'fps': 8},
        {'name': 'walk', 'frames': 8, 'fn': walk, 'loop': True, 'fps': 14},
        {'name': 'attack', 'frames': 8, 'fn': attack, 'loop': False, 'impact': 4, 'fps': 14},
        {'name': 'hit', 'frames': 3, 'fn': hit, 'loop': False, 'fps': 14},
        {'name': 'death', 'frames': 9, 'fn': death, 'loop': False, 'fps': 12},
    ]


# ---------------------------------------------------------------------------
# Wyvern
# ---------------------------------------------------------------------------

def _membrane(name, parent, points, mat, depth=0.02):
    return extrude_profile(name, points, depth, (0, 0, 0), mat, parent, bevel=0.004)


def build_wyvern(team=None):
    scale_mat = aow.make_material('wyvern_scale', '#7a3f2a', rough=0.45, kind='leather', variation=0.22, bump=0.45, coat=0.25)
    belly = aow.make_material('wyvern_belly', '#d9a464', rough=0.6, kind='leather', variation=0.15, bump=0.3)
    wing_mat = aow.make_material('wyvern_wing', '#a5542f', rough=0.6, kind='leather', variation=0.2, bump=0.2)
    horn = aow.preset('horn')
    root = empty('Wyvern_root', rotation=(0, 0, -14))
    rig = Rig(root)
    # The origin is the unit's position in the air; the body hangs around it.
    body = rig.add('y_body', empty('y_body', location=(0, 0, 0.35), parent=root))
    sphere('y_torso', 1.0, (0, 0, 0), scale_mat, body, scale=(0.62, 0.3, 0.3), segments=32, rings=19)
    sphere('y_chest', 0.3, (0.28, 0, -0.03), belly, body, scale=(1.1, 0.9, 0.95), segments=24, rings=16)
    for k in range(5):
        cylinder(f'y_spine_ridge{k}', 0.05, 0.14, (0.3 - k * 0.16, 0, 0.28), horn, body, radius_top=0.004, rotation=(0, -20, 0), segments=9,
                 bevel=0, smooth=False)
    if team is not None:
        box('y_harness', (0.36, 0.64, 0.08), (0.05, 0, 0.18), team, body, bevel=0.02)
    neck1 = rig.add('y_neck1', empty('y_neck1', location=(0.5, 0, 0.05), parent=body, rotation=(0, -35, 0)))
    cylinder('y_neck1_m', 0.14, 0.4, (0.18, 0, 0), scale_mat, neck1, rotation=(0, 90, 0), radius_top=0.11, segments=21, bevel=0)
    neck2 = rig.add('y_neck2', empty('y_neck2', location=(0.38, 0, 0), parent=neck1, rotation=(0, 15, 0)))
    cylinder('y_neck2_m', 0.11, 0.36, (0.16, 0, 0), scale_mat, neck2, rotation=(0, 90, 0), radius_top=0.09, segments=21, bevel=0)
    head = rig.add('y_head', empty('y_head', location=(0.34, 0, 0.02), parent=neck2, rotation=(0, 25, 0)))
    sphere('y_skull', 0.15, (0.05, 0, 0.02), scale_mat, head, scale=(1.3, 0.85, 0.85), segments=24, rings=16)
    cylinder('y_snout', 0.09, 0.3, (0.27, 0, 0.0), scale_mat, head, rotation=(0, 90, 0), radius_top=0.05, segments=18, bevel=0)
    jaw = rig.add('y_jaw', empty('y_jaw', location=(0.1, 0, -0.07), parent=head))
    cylinder('y_jaw_m', 0.055, 0.28, (0.15, 0, 0), belly, jaw, rotation=(0, 90, 0), radius_top=0.035, segments=18, bevel=0)
    for side in (-1, 1):
        cylinder(f'y_horn{side}', 0.04, 0.26, (-0.1, side * 0.07, 0.12), horn, head, rotation=(0, -60, side * 15), radius_top=0.004, segments=10,
                 bevel=0, smooth=False)
        sphere(f'y_eye{side}', 0.025, (0.12, side * 0.08, 0.07), aow.preset('eye_glow'), head, segments=14, rings=10)
    sphere('y_mouth_glow', 0.04, (0.36, 0, -0.04), aow.preset('ember'), head, segments=14, rings=10)
    tail = rig.add('y_tail1', empty('y_tail1', location=(-0.56, 0, 0.0), parent=body, rotation=(0, 12, 0)))
    cylinder('y_tail1_m', 0.13, 0.5, (-0.24, 0, 0), scale_mat, tail, rotation=(0, 90, 0), radius_top=0.09, segments=18, bevel=0)
    tail2 = rig.add('y_tail2', empty('y_tail2', location=(-0.48, 0, 0), parent=tail, rotation=(0, -10, 0)))
    cylinder('y_tail2_m', 0.09, 0.5, (-0.24, 0, 0), scale_mat, tail2, rotation=(0, 90, 0), radius_top=0.04, segments=18, bevel=0)
    tail3 = rig.add('y_tail3', empty('y_tail3', location=(-0.48, 0, 0), parent=tail2, rotation=(0, -10, 0)))
    tail_tip = [(0.0, 0.03), (-0.3, 0.14), (-0.42, 0.0), (-0.3, -0.14), (0.0, -0.03)]
    _membrane('y_tail_spade', tail3, tail_tip, horn, 0.03)
    for side, y in (('L', 0.18), ('R', -0.18)):
        wing = rig.add(f'y_wing_{side}', empty(f'y_wing_{side}', location=(0.12, y, 0.2), parent=body))
        arm = rig.add(f'y_warm_{side}', empty(f'y_warm_{side}', location=(0, 0, 0), parent=wing))
        cylinder(f'y_wbone_{side}', 0.05, 1.15, (0.08, 0, 0.52), scale_mat, arm, rotation=(0, 10, 0), radius_top=0.03, segments=14, bevel=0)
        tip = rig.add(f'y_wtip_{side}', empty(f'y_wtip_{side}', location=(0.18, 0, 1.08), parent=arm))
        cylinder(f'y_wbone2_{side}', 0.03, 1.0, (-0.18, 0, 0.42), scale_mat, tip, rotation=(0, -25, 0), radius_top=0.012, segments=14, bevel=0)
        sphere(f'y_wclaw_{side}', 0.045, (0, 0, 0), horn, tip, segments=14, rings=10)
        _membrane(f'y_wmem1_{side}', arm, [(0.09, 0.0), (0.26, 1.12), (-0.8, 0.65), (-0.95, 0.0)], wing_mat)
        _membrane(f'y_wmem2_{side}', tip, [(0.0, 0.0), (-0.4, 0.9), (-0.8, 0.42), (-1.05, -1.08)], wing_mat)
    for side, y in (('L', 0.12), ('R', -0.12)):
        leg = rig.add(f'y_leg_{side}', empty(f'y_leg_{side}', location=(-0.15, y, -0.2), parent=body, rotation=(0, 40, 0)))
        cylinder(f'y_leg_m_{side}', 0.06, 0.32, (0, 0, -0.15), scale_mat, leg, radius_top=0.08, segments=14, bevel=0)
        box(f'y_claw_{side}', (0.16, 0.1, 0.06), (0.02, 0, -0.32), horn, leg, bevel=0.02)
    return Creature(rig, {'body': body, 'head': head})


def build_wyvern_unit():
    team = aow.team_material('harness')
    return build_wyvern(team=team)


def wyvern_flap(t, speed=1.0, glide=0.0):
    p = 2 * math.pi * t
    flap = math.sin(p)
    pose = {
        'y_body': {'z': -0.06 * flap * speed, 'ry': 4 * math.sin(p + 1.0)},
        'y_neck1': {'ry': -5 * math.sin(p + 0.8)},
        'y_head': {'ry': 5 * math.sin(p + 1.4)},
        'y_tail1': {'ry': 8 * math.sin(p + 2.0)},
        'y_tail2': {'ry': 10 * math.sin(p + 2.6)},
        'y_tail3': {'ry': 12 * math.sin(p + 3.2)},
        'y_leg_L': {'ry': 10 * math.sin(p + 1.0)},
        'y_leg_R': {'ry': 10 * math.sin(p + 1.0)},
    }
    amp = 62 * speed * (1 - glide)
    for side, sign in (('L', 1), ('R', -1)):
        # Upstroke shows the full membrane; the downstroke swings it toward/away from the camera.
        pose[f'y_wing_{side}'] = {'rx': sign * (-35 + amp * flap), 'ry': 8 * flap}
        pose[f'y_wtip_{side}'] = {'rx': sign * (10 + 35 * math.sin(p - 0.9)), 'ry': -14 * flap}
    return pose


def anims_wyvern():
    def idle(t, i):
        return wyvern_flap(t, 0.8)

    def walk(t, i):
        return merge(wyvern_flap(t, 1.0), {'y_body': {'ry': 8}})

    keys = [
        (0.0, {}, None),
        (0.4, {'y_neck1': {'ry': 25}, 'y_head': {'ry': 20}, 'y_body': {'ry': -10, 'x': -0.08}, 'y_jaw': {'ry': 0}}, ease_out),
        (0.55, {'y_neck1': {'ry': -30}, 'y_neck2': {'ry': -10}, 'y_head': {'ry': -20}, 'y_jaw': {'ry': -40}, 'y_body': {'ry': 6, 'x': 0.06}}, ease_in),
        (0.8, {'y_neck1': {'ry': -10}, 'y_jaw': {'ry': -15}}, ease_out),
        (1.0, {}, ease_in_out),
    ]

    def attack(t, i):
        return merge(wyvern_flap(t, 0.9), key_sequence(keys, t))

    def hit(t, i):
        k = 1 - t
        return merge(wyvern_flap(t, 0.6), {'y_body': {'ry': -15 * k, 'x': -0.08 * k}, 'y_neck1': {'ry': 20 * k}})

    death_keys = [
        (0.0, {}, None),
        (0.3, {'y_body': {'ry': -25, 'z': 0.15}, 'y_neck1': {'ry': 35}, 'y_wing_L': {'rx': 60}, 'y_wing_R': {'rx': -60}}, ease_out),
        (1.0, {'y_body': {'ry': 35, 'rx': -50, 'z': -2.0, 'x': 0.4}, 'y_neck1': {'ry': 40}, 'y_head': {'ry': 30}, 'y_wing_L': {'rx': -40},
               'y_wing_R': {'rx': 40}, 'y_tail1': {'ry': -20}}, ease_in),
    ]

    def death(t, i):
        return key_sequence(death_keys, t)

    return [
        {'name': 'idle', 'frames': 8, 'fn': idle, 'loop': True, 'fps': 12},
        {'name': 'walk', 'frames': 8, 'fn': walk, 'loop': True, 'fps': 14},
        {'name': 'attack', 'frames': 8, 'fn': attack, 'loop': False, 'impact': 4, 'fps': 12},
        {'name': 'hit', 'frames': 3, 'fn': hit, 'loop': False, 'fps': 14},
        {'name': 'death', 'frames': 10, 'fn': death, 'loop': False, 'fps': 12},
    ]
