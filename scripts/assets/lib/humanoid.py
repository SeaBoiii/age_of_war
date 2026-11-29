"""
Parametric stylised humanoid ("miniature") builder + reusable animation sets.

Rotation conventions (local joint space, character faces +X):
  * Limbs hang along -Z. A *forward* swing is a negative Y rotation  -> use fwd(deg).
  * Upright parts (spine, head) lean forward with a positive Y rotation -> use lean(deg).
"""

import math
from . import aow
from .aow import box, sphere, cylinder, empty, Rig, key_sequence, ease_in_out, ease_out, ease_in

TURN_TO_CAMERA_DEG = -32.0


def fwd(deg):
    return -deg


def lean(deg):
    return deg


class Humanoid:
    """Holds joints and attach points for a built character."""

    def __init__(self, rig, dims, attach):
        self.rig = rig
        self.dims = dims
        self.attach = attach


DEFAULT_DIMS = {
    'scale': 1.0,
    'hip_height': 0.78,
    'thigh': 0.37,
    'shin': 0.35,
    'leg_gap': 0.11,
    'pelvis': (0.32, 0.27, 0.17),
    'torso': (0.40, 0.29, 0.44),
    'torso_taper': (1.2, 1.1),
    'shoulder_width': 0.245,
    'shoulder_height': 0.42,
    'upper_arm': 0.27,
    'forearm': 0.25,
    'arm_radius': 0.072,
    'leg_radius': 0.097,
    'head_radius': 0.158,
    'neck': 0.06,
    'hand_radius': 0.07,
    'boot': (0.25, 0.135, 0.125),
}


def build_humanoid(name='Hero', dims=None, mats=None, turn=TURN_TO_CAMERA_DEG):
    """
    Build the base body. `mats` keys: skin, shirt, pants, boots, belt, hair (optional),
    tunic (optional, usually a TEAM material), gloves (optional).
    Returns Humanoid with attach points: head, hand_R, hand_L, chest, back, forearm_L, hips.
    """
    d = dict(DEFAULT_DIMS)
    if dims:
        d.update(dims)
    m = mats
    s = d['scale']

    root = empty(name + '_root')
    root.rotation_euler = (0, 0, math.radians(turn))
    root.scale = (s, s, s)
    body = empty('body', parent=root)
    rig = Rig(root)
    rig.add('body', body)

    hips = empty('hips', location=(0, 0, d['hip_height']), parent=body)
    rig.add('hips', hips)
    px, py, pz = d['pelvis']
    aow.soften(box('pelvis', (px, py, pz), (0, 0, 0.02), m['pants'], hips, bevel=0.04))

    # Legs (L = far side +Y, R = near side -Y)
    for side, sy in (('L', 1), ('R', -1)):
        thigh = empty('thigh_' + side, location=(0, sy * d['leg_gap'], -0.02), parent=hips)
        rig.add('thigh_' + side, thigh)
        aow.limb('thigh_mesh_' + side, d['leg_radius'], d['leg_radius'] * 1.14, d['thigh'], (0, 0, -d['thigh'] / 2), m['pants'], thigh, bulge=0.1)
        shin = empty('shin_' + side, location=(0, 0, -d['thigh']), parent=thigh)
        rig.add('shin_' + side, shin)
        sphere('knee_' + side, d['leg_radius'] * 0.98, (0, 0, 0), m['pants'], shin, segments=21, rings=13)
        aow.limb('shin_mesh_' + side, d['leg_radius'] * 0.78, d['leg_radius'] * 0.96, d['shin'], (0, 0, -d['shin'] / 2), m['boots'], shin, bulge=0.16)
        # Folded boot cuff below the knee.
        aow.torus('bootcuff_' + side, d['leg_radius'] * 0.98, d['leg_radius'] * 0.16, (0, 0, -d['shin'] * 0.28), m['boots'], shin)
        foot = empty('foot_' + side, location=(0, 0, -d['shin']), parent=shin)
        rig.add('foot_' + side, foot)
        bx, by, bz = d['boot']
        aow.soften(box('boot_' + side, (bx, by, bz), (bx * 0.22, 0, -bz * 0.25), m['boots'], foot, bevel=0.035, taper=(0.92, 0.95)))
        box('sole_' + side, (bx * 1.04, by * 1.02, bz * 0.22), (bx * 0.22, 0, -bz * 0.72), aow.preset('leather_dark'), foot, bevel=0.012)

    # Spine / torso
    spine = empty('spine', location=(0, 0, 0.08), parent=hips)
    rig.add('spine', spine)
    tx, ty, tz = d['torso']
    torso_mat = m.get('tunic', m['shirt'])
    aow.soften(box('torso', (tx, ty, tz), (0, 0, tz / 2), torso_mat, spine, bevel=0.05, taper=d['torso_taper']))
    # Chest volume and a collar so the torso reads as a body rather than a crate.
    sphere('pecs', tx * 0.36, (tx * 0.16, 0, tz * 0.72), torso_mat, spine, scale=(0.75, 1.45, 0.75))
    aow.torus('collar', 0.072, 0.022, (0, 0, tz * 1.0), m['shirt'], spine)
    chest = empty('chest', location=(0, 0, tz * 0.55), parent=spine)
    rig.add('chest', chest)
    box('belt', (tx * 1.04, ty * 1.06, 0.075), (0, 0, 0.02), m['belt'], spine, bevel=0.015)
    box('buckle', (0.03, 0.08, 0.06), (tx * 0.53, 0, 0.02), aow.preset('bronze'), spine, bevel=0.01)
    if m.get('skirt') is not None:
        box('skirt', (px * 1.12, py * 1.12, d.get('skirt_len', 0.27)), (0, 0, -d.get('skirt_len', 0.27) / 2 + 0.06), m['skirt'], hips,
            bevel=0.03, taper=(0.82, 0.86))

    neck = empty('neck', location=(0, 0, tz * 0.45 + 0.02), parent=chest)
    rig.add('neck', neck)
    cylinder('neck_mesh', 0.055, d['neck'] + 0.04, (0, 0, 0.02), m['skin'], neck, segments=18, bevel=0)
    head = empty('head', location=(0, 0, d['neck'] + 0.02), parent=neck)
    rig.add('head', head)
    hr = d['head_radius']
    sphere('skull', hr, (0.0, 0, hr * 0.95), m['skin'], head, scale=(1.0, 0.92, 1.08), segments=35, rings=22)
    # Face features: nose, brow, eyes (on +X side, the face).
    sphere('nose', hr * 0.22, (hr * 0.95, 0, hr * 0.85), m['skin'], head, scale=(1.1, 0.8, 1.0), segments=18, rings=10)
    sphere('chin', hr * 0.42, (hr * 0.62, 0, hr * 0.42), m['skin'], head, scale=(0.9, 1.25, 0.7))
    eye_mat = aow.preset('black')
    white_mat = aow.preset('eye_white')
    brow_mat = m.get('hair') or aow.preset('hair_brown')
    box('mouth', (0.01, hr * 0.42, hr * 0.06), (hr * 0.9, 0, hr * 0.56), aow.preset('leather_dark'), head, bevel=0.004)
    for side, sy in (('L', 1), ('R', -1)):
        sphere('eyewhite_' + side, hr * 0.14, (hr * 0.8, sy * hr * 0.37, hr * 1.08), white_mat, head, scale=(0.6, 1.0, 0.8))
        sphere('eye_' + side, hr * 0.085, (hr * 0.88, sy * hr * 0.37, hr * 1.08), eye_mat, head, segments=14, rings=10)
        box('brow_' + side, (hr * 0.12, hr * 0.32, hr * 0.07), (hr * 0.86, sy * hr * 0.36, hr * 1.3), brow_mat, head,
            rotation=(sy * -8, -12, 0), bevel=0.006)
        sphere('ear_' + side, hr * 0.22, (0.0, sy * hr * 0.9, hr * 0.95), m['skin'], head, scale=(0.6, 0.4, 1.0), segments=14, rings=10)
    if m.get('hair') is not None:
        sphere('hair', hr * 1.04, (-hr * 0.12, 0, hr * 1.12), m['hair'], head, scale=(0.95, 0.95, 0.85), segments=32, rings=16)

    # Arms
    for side, sy in (('L', 1), ('R', -1)):
        shoulder = empty('shoulder_' + side, location=(0, sy * d['shoulder_width'], d['shoulder_height'] - tz * 0.55), parent=chest)
        rig.add('shoulder_' + side, shoulder)
        sphere('deltoid_' + side, d['arm_radius'] * 1.35, (0, 0, -0.02), torso_mat, shoulder, segments=21, rings=13)
        upper = empty('upperarm_' + side, location=(0, 0, 0), parent=shoulder)
        rig.add('upperarm_' + side, upper)
        aow.limb('upperarm_mesh_' + side, d['arm_radius'], d['arm_radius'] * 1.12, d['upper_arm'], (0, 0, -d['upper_arm'] / 2), m['shirt'], upper, bulge=0.14)
        fore = empty('forearm_' + side, location=(0, 0, -d['upper_arm']), parent=upper)
        rig.add('forearm_' + side, fore)
        sphere('elbow_' + side, d['arm_radius'] * 0.95, (0, 0, 0), m['shirt'], fore, segments=18, rings=10)
        aow.limb('forearm_mesh_' + side, d['arm_radius'] * 0.78, d['arm_radius'] * 0.98, d['forearm'], (0, 0, -d['forearm'] / 2),
                 m.get('gloves', m['skin']), fore, bulge=0.16)
        aow.torus('cuff_' + side, d['arm_radius'] * 0.86, d['arm_radius'] * 0.2, (0, 0, -d['forearm'] * 0.78), m.get('gloves', m['shirt']), fore)
        hand = empty('hand_' + side, location=(0, 0, -d['forearm'] - d['hand_radius'] * 0.6), parent=fore)
        rig.add('hand_' + side, hand)
        sphere('fist_' + side, d['hand_radius'], (0, 0, 0), m.get('gloves', m['skin']), hand, scale=(1.1, 0.9, 1.0), segments=18, rings=13)
        sphere('thumb_' + side, d['hand_radius'] * 0.42, (d['hand_radius'] * 0.55, -sy * d['hand_radius'] * 0.55, d['hand_radius'] * 0.25),
               m.get('gloves', m['skin']), hand, scale=(1.4, 0.8, 0.8))
        for k in range(3):
            # Knuckle ridge so the fist reads as a gripping hand.
            sphere(f'knuckle_{side}{k}', d['hand_radius'] * 0.3, (d['hand_radius'] * 0.82, (k - 1) * d['hand_radius'] * 0.45, -d['hand_radius'] * 0.1),
                   m.get('gloves', m['skin']), hand)

    attach = {
        'head': head,
        'hand_R': rig.joints['hand_R'],
        'hand_L': rig.joints['hand_L'],
        'forearm_L': rig.joints['forearm_L'],
        'forearm_R': rig.joints['forearm_R'],
        'chest': chest,
        'spine': spine,
        'hips': hips,
        'shoulder_L': rig.joints['shoulder_L'],
        'shoulder_R': rig.joints['shoulder_R'],
        'thigh_L': rig.joints['thigh_L'],
        'thigh_R': rig.joints['thigh_R'],
    }
    return Humanoid(rig, d, attach)


# ---------------------------------------------------------------------------
# Generic animation sets
# ---------------------------------------------------------------------------

def stance(weapon='sword'):
    """Combat-ready base pose shared by idle/walk."""
    if weapon == 'bow':
        return {
            'upperarm_L': {'ry': fwd(70), 'rx': -8}, 'forearm_L': {'ry': fwd(8)},
            'upperarm_R': {'ry': fwd(20), 'rx': 10}, 'forearm_R': {'ry': fwd(70)},
            'spine': {'ry': lean(4)}, 'hand_L': {'rx': 0},
        }
    if weapon == 'spear':
        # Levelled pike: upper + fore + hand rotations sum to ~0 so the shaft points forward.
        return {
            'upperarm_R': {'ry': fwd(12), 'rx': 8}, 'forearm_R': {'ry': fwd(78)}, 'hand_R': {'ry': fwd(-92)},
            'upperarm_L': {'ry': fwd(62), 'rx': -10}, 'forearm_L': {'ry': fwd(22)},
            'spine': {'ry': lean(6)},
        }
    if weapon == 'staff':
        return {
            'upperarm_R': {'ry': fwd(24), 'rx': 10}, 'forearm_R': {'ry': fwd(58)},
            'upperarm_L': {'ry': fwd(12), 'rx': -10}, 'forearm_L': {'ry': fwd(30)},
            'spine': {'ry': lean(3)},
        }
    if weapon == 'gun':
        return {
            'upperarm_R': {'ry': fwd(30), 'rx': 10}, 'forearm_R': {'ry': fwd(70)},
            'upperarm_L': {'ry': fwd(60), 'rx': -10}, 'forearm_L': {'ry': fwd(30)},
            'spine': {'ry': lean(5)},
        }
    if weapon == 'twohand':
        return {
            'upperarm_R': {'ry': fwd(30), 'rx': 14}, 'forearm_R': {'ry': fwd(60)},
            'upperarm_L': {'ry': fwd(40), 'rx': -14}, 'forearm_L': {'ry': fwd(50)},
            'spine': {'ry': lean(5)},
        }
    # sword + shield: sword low and forward, shield raised on the far arm.
    return {
        'upperarm_R': {'ry': fwd(12), 'rx': -6}, 'forearm_R': {'ry': fwd(48)}, 'hand_R': {'ry': fwd(-18)},
        'upperarm_L': {'ry': fwd(46), 'rx': -12}, 'forearm_L': {'ry': fwd(52)},
        'spine': {'ry': lean(4)},
    }


def merge(*poses):
    out = {}
    for pose in poses:
        for joint, channels in pose.items():
            target = out.setdefault(joint, {})
            for key, value in channels.items():
                target[key] = target.get(key, 0.0) + value
    return out


def idle_anim(weapon='sword', frames=6, breath=1.0):
    base = stance(weapon)

    def fn(t, i):
        s = math.sin(2 * math.pi * t)
        return merge(base, {
            'body': {'z': -0.008 * breath * (1 - math.cos(2 * math.pi * t)) * 0.5},
            'spine': {'ry': lean(1.4 * s * breath)},
            'chest': {'ry': lean(1.0 * s * breath)},
            'head': {'ry': lean(-1.5 * s * breath)},
            'upperarm_R': {'ry': fwd(2.0 * s)}, 'upperarm_L': {'ry': fwd(-1.5 * s)},
            'thigh_L': {'ry': fwd(4)}, 'shin_L': {'ry': 6}, 'thigh_R': {'ry': fwd(-6)}, 'shin_R': {'ry': 4},
        })
    return {'name': 'idle', 'frames': frames, 'fn': fn, 'loop': True, 'fps': 8}


def walk_anim(weapon='sword', frames=8, stride=30.0, bounce=0.035, arm_swing=1.0, fps=12):
    base = stance(weapon)

    def fn(t, i):
        p = 2 * math.pi * t
        swing = math.sin(p)
        bob = abs(math.cos(p))
        pose = merge(base, {
            'body': {'z': -bounce * (1 - bob)},
            'hips': {'rz': 6 * swing},
            'spine': {'ry': lean(4), 'rz': -5 * swing},
            'head': {'rz': 3 * swing},
            'thigh_R': {'ry': fwd(stride * swing)},
            'thigh_L': {'ry': fwd(-stride * swing)},
            'shin_R': {'ry': 8 + 42 * max(0.0, math.sin(p - 1.3))},
            'shin_L': {'ry': 8 + 42 * max(0.0, math.sin(p + math.pi - 1.3))},
            'foot_R': {'ry': fwd(-10 * swing)},
            'foot_L': {'ry': fwd(10 * swing)},
        })
        if weapon in ('sword', 'staff'):
            pose = merge(pose, {'upperarm_L': {'ry': fwd(10 * swing * arm_swing)}})
        if weapon == 'sword':
            pose = merge(pose, {'upperarm_R': {'ry': fwd(-8 * swing * arm_swing)}})
        if weapon == 'staff':
            pose = merge(pose, {'upperarm_R': {'ry': fwd(-6 * swing * arm_swing)}})
        return pose
    return {'name': 'walk', 'frames': frames, 'fn': fn, 'loop': True, 'fps': fps}


def melee_swing_anim(frames=8, weapon='sword', impact_t=0.5, power=1.0):
    base = stance(weapon)
    ready = base
    windup = merge(base, {
        'upperarm_R': {'ry': fwd(138 * power), 'rx': 14}, 'forearm_R': {'ry': fwd(22)},
        'hand_R': {'ry': fwd(-10)},
        'spine': {'ry': lean(-6), 'rz': 18}, 'chest': {'rz': 10},
        'upperarm_L': {'ry': fwd(10)},
        'thigh_R': {'ry': fwd(-10)}, 'thigh_L': {'ry': fwd(12)}, 'shin_L': {'ry': 10},
        'body': {'z': 0.01},
    })
    strike = merge(base, {
        'upperarm_R': {'ry': fwd(70), 'rx': 6}, 'forearm_R': {'ry': fwd(-42)},
        'hand_R': {'ry': fwd(-58)},
        'spine': {'ry': lean(16), 'rz': -18}, 'chest': {'rz': -10},
        'upperarm_L': {'ry': fwd(-10)},
        'thigh_R': {'ry': fwd(26)}, 'shin_R': {'ry': 18}, 'thigh_L': {'ry': fwd(-18)}, 'shin_L': {'ry': 16},
        'body': {'z': -0.05, 'x': 0.06},
    })
    follow = merge(base, {
        'upperarm_R': {'ry': fwd(34), 'rx': 2}, 'forearm_R': {'ry': fwd(-30)},
        'hand_R': {'ry': fwd(-70)},
        'spine': {'ry': lean(12), 'rz': -12},
        'thigh_R': {'ry': fwd(20)}, 'shin_R': {'ry': 16},
        'body': {'z': -0.04, 'x': 0.04},
    })
    keys = [(0.0, ready, None), (impact_t - 0.18, windup, ease_out), (impact_t, strike, ease_in),
            (impact_t + 0.2, follow, ease_out), (1.0, ready, ease_in_out)]
    impact = round(impact_t * (frames - 1))

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'attack', 'frames': frames, 'fn': fn, 'loop': False, 'impact': impact, 'fps': 14}


def thrust_anim(frames=8, impact_t=0.5, weapon='spear'):
    """Level thrust: hand rotation compensates the arm so the weapon stays horizontal."""
    base = stance(weapon)

    def arm(upper, fore):
        return {'upperarm_R': {'ry': fwd(upper)}, 'forearm_R': {'ry': fwd(fore)}, 'hand_R': {'ry': fwd(-(upper + fore))}}

    windup = merge(base, arm(-22, 30), {
        'upperarm_L': {'ry': fwd(-14)}, 'forearm_L': {'ry': fwd(18)},
        'spine': {'ry': lean(-6), 'rz': 12}, 'body': {'x': -0.08},
        'thigh_L': {'ry': fwd(10)}, 'thigh_R': {'ry': fwd(-16)}, 'shin_R': {'ry': 10},
    })
    strike = merge(base, arm(38, -44), {
        'upperarm_L': {'ry': fwd(18)}, 'forearm_L': {'ry': fwd(-22)},
        'spine': {'ry': lean(16), 'rz': -8}, 'body': {'x': 0.14, 'z': -0.04},
        'thigh_R': {'ry': fwd(32)}, 'shin_R': {'ry': 22}, 'thigh_L': {'ry': fwd(-24)}, 'shin_L': {'ry': 14},
    })
    keys = [(0.0, base, None), (impact_t - 0.2, windup, ease_out), (impact_t, strike, ease_in),
            (impact_t + 0.22, merge(strike, {'body': {'x': -0.04}}), ease_out), (1.0, base, ease_in_out)]

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'attack', 'frames': frames, 'fn': fn, 'loop': False, 'impact': round(impact_t * (frames - 1)), 'fps': 14}


def bow_anim(frames=8, impact_t=0.55):
    base = stance('bow')
    draw = merge(base, {
        'upperarm_L': {'ry': fwd(18), 'rx': -6}, 'forearm_L': {'ry': fwd(0)},
        'upperarm_R': {'ry': fwd(62), 'rx': 20}, 'forearm_R': {'ry': fwd(138)},
        'spine': {'ry': lean(-4), 'rz': 12}, 'head': {'rz': -6},
    })
    release = merge(draw, {'upperarm_R': {'ry': fwd(-30)}, 'forearm_R': {'ry': fwd(-40)}, 'spine': {'rz': -4}})
    keys = [(0.0, base, None), (impact_t - 0.05, draw, ease_in_out), (impact_t, release, ease_out),
            (impact_t + 0.2, release, None), (1.0, base, ease_in_out)]

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'attack', 'frames': frames, 'fn': fn, 'loop': False, 'impact': round(impact_t * (frames - 1)), 'fps': 12}


def cast_anim(frames=8, impact_t=0.55, two_handed=False):
    base = stance('staff')
    gather = merge(base, {
        'upperarm_R': {'ry': fwd(120), 'rx': 10}, 'forearm_R': {'ry': fwd(10)},
        'upperarm_L': {'ry': fwd(70 if two_handed else 40), 'rx': -16}, 'forearm_L': {'ry': fwd(40)},
        'spine': {'ry': lean(-10)}, 'head': {'ry': lean(-8)}, 'body': {'z': 0.02},
    })
    release = merge(base, {
        'upperarm_R': {'ry': fwd(80), 'rx': 6}, 'forearm_R': {'ry': fwd(-10)},
        'upperarm_L': {'ry': fwd(85), 'rx': -6}, 'forearm_L': {'ry': fwd(-10)},
        'spine': {'ry': lean(16)}, 'head': {'ry': lean(4)}, 'body': {'z': -0.03, 'x': 0.05},
        'thigh_R': {'ry': fwd(20)}, 'shin_R': {'ry': 12},
    })
    keys = [(0.0, base, None), (impact_t - 0.12, gather, ease_in_out), (impact_t, release, ease_in),
            (impact_t + 0.2, release, None), (1.0, base, ease_in_out)]

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'attack', 'frames': frames, 'fn': fn, 'loop': False, 'impact': round(impact_t * (frames - 1)), 'fps': 12}


def gun_anim(frames=7, impact_t=0.4):
    base = stance('gun')
    aim = merge(base, {'upperarm_R': {'ry': fwd(40)}, 'forearm_R': {'ry': fwd(50)}, 'upperarm_L': {'ry': fwd(72)},
                       'forearm_L': {'ry': fwd(18)}, 'spine': {'ry': lean(6)}, 'head': {'ry': lean(4)}})
    recoil = merge(aim, {'upperarm_R': {'ry': fwd(-14)}, 'upperarm_L': {'ry': fwd(-14)}, 'spine': {'ry': lean(-6)},
                         'body': {'x': -0.05}})
    keys = [(0.0, base, None), (impact_t - 0.08, aim, ease_in_out), (impact_t, recoil, ease_out),
            (impact_t + 0.25, aim, ease_in_out), (1.0, base, ease_in_out)]

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'attack', 'frames': frames, 'fn': fn, 'loop': False, 'impact': round(impact_t * (frames - 1)), 'fps': 14}


def hit_anim(weapon='sword', frames=3):
    base = stance(weapon)
    flinch = merge(base, {'spine': {'ry': lean(-14)}, 'head': {'ry': lean(-14)}, 'body': {'x': -0.04},
                          'upperarm_L': {'ry': fwd(14)}, 'upperarm_R': {'ry': fwd(-10)}})
    keys = [(0.0, flinch, None), (1.0, base, ease_out)]

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'hit', 'frames': frames, 'fn': fn, 'loop': False, 'fps': 14}


def death_anim(weapon='sword', frames=9, direction=-1):
    base = stance(weapon)
    stagger = merge(base, {'spine': {'ry': lean(-18)}, 'head': {'ry': lean(-20)}, 'body': {'x': -0.06},
                           'upperarm_R': {'ry': fwd(60)}, 'upperarm_L': {'ry': fwd(40)},
                           'thigh_R': {'ry': fwd(14)}, 'shin_R': {'ry': 20}})
    kneel = merge(base, {'body': {'ry': 30 * direction, 'z': -0.18, 'x': -0.12}, 'spine': {'ry': lean(-10)},
                         'thigh_R': {'ry': fwd(70)}, 'shin_R': {'ry': 90}, 'thigh_L': {'ry': fwd(40)}, 'shin_L': {'ry': 70},
                         'upperarm_R': {'ry': fwd(100)}, 'upperarm_L': {'ry': fwd(70)}, 'head': {'ry': lean(-20)}})
    down = merge(base, {'body': {'ry': 84 * direction, 'z': -0.02, 'x': -0.55}, 'spine': {'ry': lean(-6)},
                        'thigh_R': {'ry': fwd(30)}, 'shin_R': {'ry': 40}, 'thigh_L': {'ry': fwd(10)}, 'shin_L': {'ry': 20},
                        'upperarm_R': {'ry': fwd(150)}, 'upperarm_L': {'ry': fwd(120)}, 'head': {'ry': lean(-14)},
                        'forearm_R': {'ry': fwd(-20)}})
    keys = [(0.0, base, None), (0.18, stagger, ease_out), (0.55, kneel, ease_in_out), (0.85, down, ease_in), (1.0, down, None)]

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'death', 'frames': frames, 'fn': fn, 'loop': False, 'fps': 12}


def slam_anim(frames=9, impact_t=0.55, weapon='twohand', power=1.0):
    """Both arms raised overhead, then a heavy downward smash (treants, golems)."""
    base = stance(weapon)
    raise_pose = merge(base, {
        'upperarm_R': {'ry': fwd(150 * power), 'rx': 10}, 'forearm_R': {'ry': fwd(30)},
        'upperarm_L': {'ry': fwd(150 * power), 'rx': -10}, 'forearm_L': {'ry': fwd(30)},
        'spine': {'ry': lean(-16)}, 'head': {'ry': lean(-10)}, 'body': {'z': 0.04, 'x': -0.05},
        'thigh_R': {'ry': fwd(-8)}, 'thigh_L': {'ry': fwd(10)},
    })
    smash = merge(base, {
        'upperarm_R': {'ry': fwd(60), 'rx': 6}, 'forearm_R': {'ry': fwd(-20)},
        'upperarm_L': {'ry': fwd(60), 'rx': -6}, 'forearm_L': {'ry': fwd(-20)},
        'spine': {'ry': lean(30)}, 'head': {'ry': lean(10)}, 'body': {'z': -0.12, 'x': 0.1},
        'thigh_R': {'ry': fwd(30)}, 'shin_R': {'ry': 35}, 'thigh_L': {'ry': fwd(-10)}, 'shin_L': {'ry': 25},
    })
    keys = [(0.0, base, None), (impact_t - 0.25, raise_pose, ease_in_out), (impact_t, smash, ease_in),
            (impact_t + 0.2, smash, None), (1.0, base, ease_in_out)]

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'attack', 'frames': frames, 'fn': fn, 'loop': False, 'impact': round(impact_t * (frames - 1)), 'fps': 11}


def throw_anim(frames=8, impact_t=0.55):
    """Overhand throw (bombs)."""
    base = stance('sword')
    wind = merge(base, {'upperarm_R': {'ry': fwd(160), 'rx': 10}, 'forearm_R': {'ry': fwd(70)}, 'spine': {'ry': lean(-12), 'rz': 20},
                        'upperarm_L': {'ry': fwd(60)}, 'thigh_L': {'ry': fwd(20)}, 'thigh_R': {'ry': fwd(-15)}})
    release = merge(base, {'upperarm_R': {'ry': fwd(70)}, 'forearm_R': {'ry': fwd(-20)}, 'spine': {'ry': lean(20), 'rz': -15},
                           'upperarm_L': {'ry': fwd(-10)}, 'thigh_R': {'ry': fwd(25)}, 'shin_R': {'ry': 20}, 'body': {'x': 0.06}})
    keys = [(0.0, base, None), (impact_t - 0.2, wind, ease_out), (impact_t, release, ease_in), (impact_t + 0.2, release, None),
            (1.0, base, ease_in_out)]

    def fn(t, i):
        return key_sequence(keys, t)
    return {'name': 'attack', 'frames': frames, 'fn': fn, 'loop': False, 'impact': round(impact_t * (frames - 1)), 'fps': 12}


def heavy_walk_anim(frames=8, weapon='twohand', stride=22.0, sway=8.0, fps=9):
    """Lumbering gait with body sway for big creatures."""
    base = stance(weapon)

    def fn(t, i):
        p = 2 * math.pi * t
        swing = math.sin(p)
        return merge(base, {
            'body': {'z': -0.05 * (1 - abs(math.cos(p))), 'rx': sway * 0.4 * swing},
            'hips': {'rz': sway * swing},
            'spine': {'ry': lean(6), 'rz': -sway * swing},
            'thigh_R': {'ry': fwd(stride * swing)}, 'thigh_L': {'ry': fwd(-stride * swing)},
            'shin_R': {'ry': 10 + 30 * max(0.0, math.sin(p - 1.3))}, 'shin_L': {'ry': 10 + 30 * max(0.0, math.sin(p + math.pi - 1.3))},
            'upperarm_R': {'ry': fwd(-12 * swing)}, 'upperarm_L': {'ry': fwd(12 * swing)},
        })
    return {'name': 'walk', 'frames': frames, 'fn': fn, 'loop': True, 'fps': fps}
