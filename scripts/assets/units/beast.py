"""Beast Age roster: Wolf Rider, Treant, Wyvern Skirmisher."""

import math
import random
from lib import aow, creature
from lib import humanoid as hu
from lib.aow import box, sphere, cylinder, empty


def build_treant():
    bark = aow.preset('bark')
    bark_dark = aow.make_material('bark_dark', '#3e2c1f', rough=0.95, kind='bark', variation=0.3, bump=0.9)
    moss = aow.preset('moss')
    leaf = aow.make_material('treant_leaf', '#5c9a3c', rough=0.75, kind='foliage', variation=0.3, bump=0.35)
    team = aow.team_material('sash', kind='cloth')
    mats = {'skin': bark, 'shirt': bark, 'pants': bark, 'boots': bark_dark, 'belt': moss, 'tunic': bark, 'gloves': bark_dark, 'hair': None}
    dims = {'scale': 1.75, 'torso': (0.5, 0.42, 0.56), 'torso_taper': (1.15, 1.05), 'arm_radius': 0.085, 'leg_radius': 0.12,
            'upper_arm': 0.33, 'forearm': 0.33, 'hand_radius': 0.09, 'head_radius': 0.17, 'shoulder_width': 0.31, 'boot': (0.3, 0.2, 0.12)}
    h = hu.build_humanoid('Treant', dims, mats, turn=-22)
    rng = random.Random(9)
    r = h.dims['head_radius']
    # Face: deep-set glowing eyes in the trunk, a knot mouth, and a crown of leaves + branches.
    for side in (-1, 1):
        sphere(f't_eye{side}', r * 0.16, (r * 0.85, side * r * 0.34, r * 1.0), aow.preset('nature_glow'), h.attach['head'], segments=14, rings=10)
        box(f't_brow{side}', (0.08, 0.1, 0.04), (r * 0.9, side * r * 0.34, r * 1.22), bark_dark, h.attach['head'], rotation=(side * 15, 0, 0),
            bevel=0.01)
    box('t_mouth', (0.04, 0.12, 0.05), (r * 0.95, 0, r * 0.55), bark_dark, h.attach['head'], bevel=0.01)
    crown = empty('t_crown', location=(0, 0, r * 1.7), parent=h.attach['head'])
    for k in range(9):
        a = k * 2 * math.pi / 9
        rr = rng.uniform(0.1, 0.26)
        sphere(f't_leaf{k}', rng.uniform(0.16, 0.24), (math.cos(a) * rr - 0.06, math.sin(a) * rr, rng.uniform(0.0, 0.22)), leaf, crown,
               scale=(1.1, 1.0, 0.85), segments=18, rings=11)
    for k in range(4):
        cylinder(f't_branch{k}', 0.035, 0.42, (rng.uniform(-0.1, 0.1), rng.uniform(-0.12, 0.12), 0.15), bark, crown,
                 rotation=(rng.uniform(-40, 40), rng.uniform(-40, 40), 0), radius_top=0.008, segments=10, bevel=0)
    # Branch fingers and moss patches.
    for side in ('L', 'R'):
        for k in range(3):
            cylinder(f't_finger{side}{k}', 0.025, 0.22, (0.05, (k - 1) * 0.05, -0.08), bark_dark, h.attach['hand_' + side],
                     rotation=((k - 1) * 20, 30, 0), radius_top=0.006, segments=10, bevel=0)
        sphere(f't_moss_sh{side}', 0.12, (0, 0, 0.06), moss, h.attach['shoulder_' + side], scale=(1.2, 1.1, 0.6), segments=18, rings=10)
    for k in range(5):
        sphere(f't_moss{k}', rng.uniform(0.06, 0.1), (rng.uniform(-0.2, 0.2), -0.21, rng.uniform(0.05, 0.4)), moss, h.attach['spine'],
               scale=(1.2, 0.5, 1.0), segments=14, rings=10)
    # Root toes spreading from the feet.
    for side in ('L', 'R'):
        for k in range(3):
            cylinder(f't_root{side}{k}', 0.04, 0.3, (0.08, (k - 1) * 0.07, -0.08), bark_dark, h.rig.joints['foot_' + side],
                     rotation=(0, 70 + rng.uniform(-10, 10), (k - 1) * 25), radius_top=0.01, segments=10, bevel=0)
    # Faction sash woven from vines.
    box('t_sash', (0.55, 0.47, 0.1), (0, 0, 0.18), team, h.attach['spine'], bevel=0.03)
    aow.ground_shadow(0.75, 0.34)
    return h


def anims_treant():
    return [
        hu.idle_anim('twohand', breath=1.4),
        hu.heavy_walk_anim(stride=20, sway=7, fps=8),
        hu.slam_anim(frames=9, impact_t=0.56),
        hu.hit_anim('twohand'),
        hu.death_anim('twohand', frames=10),
    ]


UNITS = {
    'wolf_rider': {
        'build': creature.build_wolf_rider, 'anims': creature.anims_wolf_rider, 'age': 'beast',
        'frame': (300, 210), 'anchor': (150, 194),
        'portrait': {'center_z': 1.5, 'scale': 1.5, 'turn': -50, 'center_x': 0.15},
    },
    'treant': {
        'build': build_treant, 'anims': anims_treant, 'age': 'beast',
        'frame': (330, 300), 'anchor': (180, 282),
        'portrait': {'center_z': 2.55, 'scale': 1.7, 'turn': -50, 'center_x': 0.1},
    },
    'wyvern_skirmisher': {
        'build': creature.build_wyvern_unit, 'anims': creature.anims_wyvern, 'age': 'beast',
        'frame': (380, 360), 'anchor': (190, 210),
        'portrait': {'center_z': 0.55, 'scale': 1.6, 'turn': -40, 'center_x': 0.45},
    },
}
