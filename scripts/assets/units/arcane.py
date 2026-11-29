"""Arcane Age roster: Ward Acolyte, Battlemage, Hexer."""

import math
from lib import aow, gear
from lib import humanoid as hu
from lib.aow import box, sphere, cylinder, empty, torus


def mace(parent, mat_head=None, mat_handle=None, glow=None):
    root = empty('mace', parent=parent)
    cylinder('mace_handle', 0.028, 0.62, (0.22, 0, 0), mat_handle or aow.preset('wood_dark'), root, rotation=(0, 90, 0), segments=14, bevel=0)
    sphere('mace_head', 0.1, (0.55, 0, 0), mat_head or aow.preset('steel'), root, segments=21, rings=13)
    for k in range(6):
        a = k * math.pi / 3
        cylinder(f'mace_spike{k}', 0.03, 0.12, (0.55, math.cos(a) * 0.1, math.sin(a) * 0.1), mat_head or aow.preset('steel'), root,
                 rotation=(math.degrees(-a) + 90 if False else 0, 0, 0), radius_top=0.003, segments=10, bevel=0)
    if glow is not None:
        sphere('mace_glow', 0.05, (0.55, -0.06, 0), glow, root, segments=14, rings=10)
    return root


def wizard_hat(head, radius, mat, band=None, name='hat'):
    root = empty(name, location=(0, 0, radius * 1.45), parent=head, rotation=(0, -12, 0))
    cylinder(name + '_brim', radius * 2.0, radius * 0.12, (0, 0, 0), mat, root, radius_top=radius * 1.9, segments=42, bevel=0.01)
    cylinder(name + '_cone', radius * 1.0, radius * 2.6, (0, 0, radius * 1.25), mat, root, radius_top=radius * 0.08, segments=28, bevel=0,
             rotation=(0, -8, 0))
    if band is not None:
        cylinder(name + '_band', radius * 1.02, radius * 0.22, (0, 0, radius * 0.2), band, root, segments=28, bevel=0)
    return root


def build_acolyte():
    team = aow.team_material('robe')
    mats = {
        'skin': aow.preset('skin'),
        'shirt': aow.preset('iron'),
        'pants': aow.preset('cloth_cream'),
        'boots': aow.preset('dark_iron'),
        'belt': aow.preset('leather_dark'),
        'tunic': aow.preset('cloth_cream'),
        'skirt': team,
        'gloves': aow.preset('iron'),
        'hair': aow.preset('hair_blond'),
    }
    h = hu.build_humanoid('Acolyte', {'skirt_len': 0.46, 'scale': 1.04}, mats)
    r = h.dims['head_radius']
    gear.breastplate(h.attach['chest'], h.dims['torso'], aow.preset('steel'), trim=aow.preset('gold'))
    gear.tabard(h.attach['spine'], h.dims['torso'], team, length=0.5, emblem_mat=aow.preset('arcane_cyan'))
    gear.pauldron(h.attach['shoulder_R'], 0.12, aow.preset('steel'), 'pauldron_R', trim=aow.preset('gold'))
    gear.pauldron(h.attach['shoulder_L'], 0.12, aow.preset('steel'), 'pauldron_L', trim=aow.preset('gold'))
    # Open-faced helm with a crest.
    helm = gear.nasal_helm(h.attach['head'], r, metal=aow.preset('steel'), trim=aow.preset('gold'))
    box('crest', (0.2, 0.03, 0.06), (-0.03, 0, r * 1.22), aow.preset('arcane_cyan'), helm, bevel=0.008, taper=(0.5, 1.0))
    mace(h.attach['hand_R'], glow=aow.preset('arcane_cyan'))
    shield = gear.kite_shield(h.attach['forearm_L'], height=0.7, width=0.44, face_mat=aow.preset('steel'), rim_mat=aow.preset('gold'),
                              location=(0.0, -0.1, -0.14), rotation=(112, 0, 0), emblem_mat=aow.preset('arcane_cyan'))
    # Luminous ward rune ring floating over the shield face.
    torus('ward_ring', 0.2, 0.018, (0, -0.05, 0), aow.preset('arcane_cyan'), shield, rotation=(90, 0, 0), major_segments=24, minor_segments=6)
    aow.ground_shadow(0.44, 0.24)
    return h


def anims_acolyte():
    return [
        hu.idle_anim('sword'),
        hu.walk_anim('sword', stride=28),
        hu.melee_swing_anim(frames=8, weapon='sword', impact_t=0.5),
        hu.hit_anim('sword'),
        hu.death_anim('sword'),
    ]


def build_battlemage():
    team = aow.team_material('sash')
    robe = aow.preset('cloth_violet')
    mats = {
        'skin': aow.preset('skin'),
        'shirt': robe,
        'pants': robe,
        'boots': aow.preset('leather_dark'),
        'belt': aow.preset('gold'),
        'tunic': robe,
        'skirt': robe,
        'gloves': aow.preset('leather'),
        'hair': aow.preset('hair_white'),
    }
    h = hu.build_humanoid('Battlemage', {'skirt_len': 0.62, 'torso': (0.36, 0.27, 0.44)}, mats)
    r = h.dims['head_radius']
    gear.beard(h.attach['head'], r, aow.preset('hair_white'), length=1.6)
    wizard_hat(h.attach['head'], r, robe, band=team)
    aow.box('sash', (0.42, 0.33, 0.1), (0, 0, 0.0), team, h.attach['spine'], rotation=(0, 0, 0), bevel=0.03)
    aow.box('mantle', (0.44, 0.36, 0.14), (-0.02, 0, 0.17), aow.preset('cloth_navy'), h.attach['chest'], bevel=0.05, taper=(0.7, 0.8))
    gear.staff(h.attach['hand_R'], length=1.65, crystal_mat=aow.preset('arcane_glow'), head='crystal', back=0.55)
    # Floating spellbook at the hip.
    aow.box('tome', (0.2, 0.07, 0.26), (0.05, -0.2, -0.05), aow.preset('leather_dark'), h.attach['hips'], rotation=(0, 0, -10), bevel=0.02)
    aow.ground_shadow(0.4, 0.22)
    return h


def anims_battlemage():
    return [
        hu.idle_anim('staff'),
        hu.walk_anim('staff', stride=24, bounce=0.02),
        hu.cast_anim(frames=8, impact_t=0.55),
        hu.hit_anim('staff'),
        hu.death_anim('staff'),
    ]


def build_hexer():
    team = aow.team_material('trim')
    robe = aow.preset('cloth_dark')
    mats = {
        'skin': aow.preset('skin_dark'),
        'shirt': robe,
        'pants': robe,
        'boots': aow.preset('leather_dark'),
        'belt': aow.preset('bone'),
        'tunic': robe,
        'skirt': robe,
        'gloves': aow.preset('skin_dark'),
        'hair': None,
    }
    h = hu.build_humanoid('Hexer', {'skirt_len': 0.66, 'torso': (0.34, 0.26, 0.46), 'scale': 1.02}, mats)
    r = h.dims['head_radius']
    hood = gear.hood(h.attach['head'], r * 1.05, cloth=robe, trim=team)
    # Shadowed face with glowing eyes.
    sphere('veil', r * 0.9, (r * 0.35, 0, r * 0.9), aow.preset('void'), h.attach['head'], scale=(0.7, 0.95, 1.0), segments=24, rings=13)
    for side in (-1, 1):
        sphere(f'hex_eye{side}', r * 0.12, (r * 0.92, side * r * 0.32, r * 1.0), aow.preset('fel_glow'), h.attach['head'], segments=14, rings=10)
    del hood
    aow.box('mantle', (0.46, 0.38, 0.16), (-0.03, 0, 0.16), team, h.attach['chest'], bevel=0.05, taper=(0.7, 0.8))
    gear.staff(h.attach['hand_R'], length=1.6, crystal_mat=aow.preset('fel_glow'), head='crook', back=0.5)
    # Floating talismans orbiting the off hand.
    for k in range(3):
        a = k * 2 * math.pi / 3
        box(f'talisman{k}', (0.06, 0.01, 0.1), (math.cos(a) * 0.16, math.sin(a) * 0.16, 0.05), aow.preset('bone'), h.attach['hand_L'],
            rotation=(0, 0, math.degrees(a)), bevel=0.005)
        sphere(f'talisman_glow{k}', 0.02, (math.cos(a) * 0.16, math.sin(a) * 0.16 - 0.01, 0.05), aow.preset('fel_glow'), h.attach['hand_L'],
               segments=10, rings=6)
    aow.ground_shadow(0.4, 0.22)
    return h


def anims_hexer():
    return [
        hu.idle_anim('staff', breath=1.3),
        hu.walk_anim('staff', stride=22, bounce=0.018),
        hu.cast_anim(frames=8, impact_t=0.58, two_handed=True),
        hu.hit_anim('staff'),
        hu.death_anim('staff'),
    ]


UNITS = {
    'ward_acolyte': {
        'build': build_acolyte, 'anims': anims_acolyte, 'age': 'arcane',
        'frame': (250, 184), 'anchor': (140, 168),
        'portrait': {'center_z': 1.36, 'scale': 1.2, 'turn': -52, 'center_x': 0.12},
    },
    'battlemage': {
        'build': build_battlemage, 'anims': anims_battlemage, 'age': 'arcane',
        'frame': (270, 210), 'anchor': (150, 194),
        'portrait': {'center_z': 1.42, 'scale': 1.35, 'turn': -52, 'center_x': 0.12},
    },
    'hexer': {
        'build': build_hexer, 'anims': anims_hexer, 'age': 'arcane',
        'frame': (270, 196), 'anchor': (150, 180),
        'portrait': {'center_z': 1.36, 'scale': 1.2, 'turn': -52, 'center_x': 0.1},
    },
}
