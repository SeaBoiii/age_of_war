"""Astral Age roster: Portal Knight, Starcaller, Void Reaper."""

import math
import random
from lib import aow, gear
from lib import humanoid as hu
from lib.aow import box, sphere, cylinder, empty, torus, extrude_profile


def build_knight():
    team = aow.team_material('cape')
    plate = aow.preset('astral_plate')
    dark = aow.preset('astral_dark')
    mats = {'skin': aow.preset('skin'), 'shirt': dark, 'pants': dark, 'boots': plate, 'belt': aow.preset('gold'), 'tunic': plate,
            'skirt': team, 'gloves': plate, 'hair': None}
    h = hu.build_humanoid('Knight', {'scale': 1.12, 'skirt_len': 0.34, 'torso': (0.42, 0.3, 0.46), 'shoulder_width': 0.26}, mats)
    r = h.dims['head_radius']
    gear.breastplate(h.attach['chest'], h.dims['torso'], plate, trim=aow.preset('gold'))
    sphere('k_star', 0.05, (0.26, 0, 0.0), aow.preset('star_glow'), h.attach['chest'], scale=(0.4, 1, 1), segments=14, rings=10)
    for side in ('L', 'R'):
        gear.pauldron(h.attach['shoulder_' + side], 0.14, plate, 'pauldron_' + side, trim=aow.preset('gold'))
        box(f'k_greave_{side}', (0.15, 0.15, 0.3), (0.02, 0, -0.16), plate, h.rig.joints['shin_' + side], bevel=0.03)
    # Great helm with a star crest and glowing visor.
    helm = empty('helm', location=(0, 0, r * 0.95), parent=h.attach['head'])
    sphere('helm_dome', r * 1.18, (0, 0, r * 0.05), plate, helm, scale=(1.05, 1.0, 1.05), segments=32, rings=19)
    box('helm_visor', (0.04, r * 1.2, r * 0.14), (r * 1.1, 0, -r * 0.05), aow.preset('star_glow'), helm, bevel=0.006)
    crest = [(-0.02, 0.0), (0.04, 0.32), (-0.18, 0.12)]
    extrude_profile('helm_crest', crest, 0.03, (0, 0, r * 1.0), aow.preset('gold'), helm, bevel=0.006)
    gear.cape(h.attach['chest'], width=0.42, length=0.95, mat=team, flare=1.4)
    gear.sword(h.attach['hand_R'], length=1.05, width=0.1, blade_mat=plate, guard_mat=aow.preset('gold'))
    box('k_blade_rune', (0.7, 0.026, 0.02), (0.55, -0.014, 0), aow.preset('star_glow'), h.attach['hand_R'], bevel=0.002)
    aow.ground_shadow(0.46, 0.24)
    return h


def anims_knight():
    return [
        hu.idle_anim('sword'),
        hu.walk_anim('sword', stride=30),
        hu.melee_swing_anim(frames=8, weapon='sword', impact_t=0.5, power=1.1),
        hu.hit_anim('sword'),
        hu.death_anim('sword'),
    ]


def build_starcaller():
    team = aow.team_material('stole')
    robe = aow.make_material('star_robe', '#1d2a5c', rough=0.75, kind='cloth', variation=0.14, bump=0.2)
    mats = {'skin': aow.preset('skin'), 'shirt': robe, 'pants': robe, 'boots': aow.preset('astral_dark'), 'belt': aow.preset('gold'), 'tunic': robe,
            'skirt': robe, 'gloves': aow.preset('skin'), 'hair': aow.preset('hair_white')}
    h = hu.build_humanoid('Starcaller', {'skirt_len': 0.66, 'torso': (0.34, 0.26, 0.46)}, mats)
    r = h.dims['head_radius']
    rng = random.Random(5)
    # Long hair, a floating halo of starlight, and constellations stitched into the robe.
    sphere('long_hair', r * 1.0, (-r * 0.45, 0, r * 0.55), aow.preset('hair_white'), h.attach['head'], scale=(0.8, 0.95, 1.4), segments=24, rings=13)
    torus('halo', r * 1.25, r * 0.08, (-r * 0.25, 0, r * 2.1), aow.preset('star_glow'), h.attach['head'], rotation=(0, -15, 0), major_segments=28,
          minor_segments=6)
    for k in range(9):
        sphere(f'robe_star{k}', 0.018, (rng.uniform(-0.15, 0.17), -0.16, rng.uniform(-0.45, 0.05)), aow.preset('star_glow'), h.attach['hips'],
               segments=10, rings=6)
    box('stole', (0.06, 0.12, 0.6), (0.18, -0.06, 0.15), team, h.attach['spine'], bevel=0.02)
    box('stole2', (0.06, 0.12, 0.6), (0.18, 0.06, 0.15), team, h.attach['spine'], bevel=0.02)
    aow.box('mantle', (0.42, 0.34, 0.14), (-0.02, 0, 0.17), aow.preset('astral_dark'), h.attach['chest'], bevel=0.05, taper=(0.7, 0.8))
    gear.staff(h.attach['hand_R'], length=1.75, shaft_mat=aow.preset('astral_dark'), crystal_mat=aow.preset('star_glow'), head='orb', back=0.55,
               ornament_mat=aow.preset('gold'))
    sphere('hand_star', 0.06, (0.08, 0, 0), aow.preset('star_glow'), h.attach['hand_L'], segments=14, rings=10)
    aow.ground_shadow(0.4, 0.22)
    return h


def anims_starcaller():
    return [
        hu.idle_anim('staff', breath=1.2),
        hu.walk_anim('staff', stride=22, bounce=0.018),
        hu.cast_anim(frames=9, impact_t=0.6, two_handed=True),
        hu.hit_anim('staff'),
        hu.death_anim('staff'),
    ]


def scythe(parent, name='scythe'):
    root = empty(name, parent=parent, rotation=(0, -20, 0))
    cylinder(name + '_pole', 0.03, 1.9, (0.35, 0, 0), aow.preset('void'), root, rotation=(0, 90, 0), segments=18, bevel=0)
    blade = [(1.25, 0.04), (1.3, -0.05), (0.95, -0.38), (0.55, -0.55), (0.75, -0.36), (1.0, -0.12)]
    extrude_profile(name + '_blade', blade, 0.03, (0, 0, 0), aow.preset('void_glow'), root, bevel=0.006)
    cylinder(name + '_collar', 0.05, 0.12, (1.25, 0, 0), aow.preset('astral_dark'), root, rotation=(0, 90, 0), segments=18, bevel=0.005)
    sphere(name + '_pommel', 0.06, (-0.6, 0, 0), aow.preset('void_glow'), root, segments=14, rings=10)
    return root


def build_reaper():
    team = aow.team_material('sigil')
    cloak = aow.make_material('reaper_cloak', '#17121f', rough=0.8, kind='cloth', variation=0.18, bump=0.25)
    mats = {'skin': aow.preset('void'), 'shirt': cloak, 'pants': cloak, 'boots': aow.preset('void'), 'belt': aow.preset('bone'), 'tunic': cloak,
            'skirt': cloak, 'gloves': aow.preset('bone'), 'hair': None}
    h = hu.build_humanoid('Reaper', {'scale': 1.22, 'skirt_len': 0.72, 'torso': (0.38, 0.28, 0.5), 'arm_radius': 0.06}, mats)
    r = h.dims['head_radius']
    gear.hood(h.attach['head'], r * 1.1, cloth=cloak, trim=None)
    sphere('veil', r * 0.95, (r * 0.3, 0, r * 0.9), aow.preset('void'), h.attach['head'], scale=(0.75, 0.95, 1.05), segments=24, rings=13)
    for side in (-1, 1):
        sphere(f'r_eye{side}', r * 0.13, (r * 0.95, side * r * 0.3, r * 1.0), aow.preset('void_glow'), h.attach['head'], segments=14, rings=10)
    for side in ('L', 'R'):
        gear.pauldron(h.attach['shoulder_' + side], 0.13, aow.preset('astral_dark'), 'pauldron_' + side, trim=aow.preset('void_glow'))
    box('sigil', (0.05, 0.18, 0.2), (0.21, 0, 0.0), team, h.attach['chest'], bevel=0.02)
    # Tattered cloak strips trailing behind.
    rng = random.Random(3)
    for k in range(4):
        box(f'tatter{k}', (0.03, 0.1, rng.uniform(0.4, 0.7)), (-0.2, (k - 1.5) * 0.1, -0.35), cloak, h.attach['chest'],
            rotation=(0, rng.uniform(5, 20), 0), bevel=0.01, taper=(1.0, 0.4))
    scythe(h.attach['hand_R'])
    aow.ground_shadow(0.5, 0.26)
    return h


def anims_reaper():
    return [
        hu.idle_anim('twohand', breath=1.2),
        hu.walk_anim('twohand', stride=30, bounce=0.02),
        hu.melee_swing_anim(frames=8, weapon='twohand', impact_t=0.5, power=1.1),
        hu.hit_anim('twohand'),
        hu.death_anim('twohand', frames=10),
    ]


UNITS = {
    'portal_knight': {
        'build': build_knight, 'anims': anims_knight, 'age': 'astral',
        'frame': (290, 210), 'anchor': (160, 194),
        'portrait': {'center_z': 1.55, 'scale': 1.3, 'turn': -52, 'center_x': 0.12},
    },
    'starcaller': {
        'build': build_starcaller, 'anims': anims_starcaller, 'age': 'astral',
        'frame': (270, 220), 'anchor': (150, 204),
        'portrait': {'center_z': 1.5, 'scale': 1.4, 'turn': -50, 'center_x': 0.08},
    },
    'void_reaper': {
        'build': build_reaper, 'anims': anims_reaper, 'age': 'astral',
        'frame': (360, 240), 'anchor': (180, 224),
        'portrait': {'center_z': 1.7, 'scale': 1.45, 'turn': -50, 'center_x': 0.12},
    },
}
