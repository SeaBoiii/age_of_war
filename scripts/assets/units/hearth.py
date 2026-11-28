"""Hearth Age roster: Militia Swordsman, Hedge Archer, Pike Guard."""

from lib import aow, gear
from lib import humanoid as hu
from lib.humanoid import fwd, lean, merge


def build_swordsman():
    team = aow.team_material('tunic')
    mats = {
        'skin': aow.preset('skin'),
        'shirt': aow.preset('cloth_cream'),
        'pants': aow.preset('cloth_brown'),
        'boots': aow.preset('leather_dark'),
        'belt': aow.preset('leather_dark'),
        'tunic': team,
        'skirt': team,
        'gloves': aow.preset('leather'),
        'hair': aow.preset('hair_brown'),
    }
    h = hu.build_humanoid('Swordsman', {}, mats)
    r = h.dims['head_radius']
    # Leather jerkin over the tunic: shoulders + chest straps.
    aow.box('jerkin', (0.42, 0.31, 0.2), (0, 0, 0.1), aow.preset('leather'), h.attach['chest'], bevel=0.05, taper=(1.05, 1.02))
    aow.box('strap', (0.44, 0.05, 0.06), (0, 0, -0.05), aow.preset('leather_dark'), h.attach['chest'], rotation=(0, 0, 0), bevel=0.01)
    gear.nasal_helm(h.attach['head'], r, metal=aow.preset('iron'), trim=aow.preset('leather_dark'))
    gear.beard(h.attach['head'], r, aow.preset('hair_brown'), length=0.85)
    gear.pauldron(h.attach['shoulder_R'], 0.11, aow.preset('leather'), 'pauldron_R', trim=aow.preset('iron'))
    gear.pauldron(h.attach['shoulder_L'], 0.11, aow.preset('leather'), 'pauldron_L', trim=aow.preset('iron'))
    gear.sword(h.attach['hand_R'], length=0.8, width=0.085)
    gear.round_shield(h.attach['forearm_L'], radius=0.29, team_mat=team, location=(0.0, -0.09, -0.15), rotation=(112, 0, 0))
    aow.ground_shadow(0.44, 0.23)
    return h


def anims_swordsman():
    return [
        hu.idle_anim('sword'),
        hu.walk_anim('sword', stride=32),
        hu.melee_swing_anim(frames=8, weapon='sword', impact_t=0.5),
        hu.hit_anim('sword'),
        hu.death_anim('sword'),
    ]


def build_archer():
    team = aow.team_material('scarf')
    mats = {
        'skin': aow.preset('skin'),
        'shirt': aow.preset('cloth_cream'),
        'pants': aow.preset('cloth_brown'),
        'boots': aow.preset('leather_dark'),
        'belt': aow.preset('leather_dark'),
        'tunic': aow.preset('cloth_green'),
        'skirt': aow.preset('cloth_green'),
        'gloves': aow.preset('leather'),
        'hair': aow.preset('hair_blond'),
    }
    h = hu.build_humanoid('Archer', {'scale': 0.97, 'torso': (0.32, 0.23, 0.43), 'torso_taper': (1.12, 1.05)}, mats)
    r = h.dims['head_radius']
    gear.hood(h.attach['head'], r, cloth=aow.preset('cloth_green'), trim=team)
    gear.quiver(h.attach['chest'], fletch_mat=team)
    gear.longbow(h.attach['hand_L'], length=1.3)
    # Short cloak over the shoulders.
    aow.box('vest', (0.36, 0.3, 0.26), (0, 0, 0.0), aow.preset('leather'), h.attach['chest'], bevel=0.05, taper=(1.1, 1.0))
    aow.box('mantle', (0.42, 0.36, 0.14), (-0.03, 0, 0.17), team, h.attach['chest'], bevel=0.05, taper=(0.7, 0.8))
    aow.box('bracer', (0.12, 0.1, 0.16), (0, 0, -0.14), aow.preset('leather_dark'), h.attach['forearm_L'], bevel=0.03)
    aow.ground_shadow(0.36, 0.2)
    return h


def anims_archer():
    return [
        hu.idle_anim('bow'),
        hu.walk_anim('bow', stride=30),
        hu.bow_anim(frames=8, impact_t=0.57),
        hu.hit_anim('bow'),
        hu.death_anim('bow'),
    ]


def build_pikeguard():
    team = aow.team_material('surcoat')
    mats = {
        'skin': aow.preset('skin'),
        'shirt': aow.preset('dark_iron'),
        'pants': aow.preset('cloth_brown'),
        'boots': aow.preset('dark_iron'),
        'belt': aow.preset('leather_dark'),
        'tunic': team,
        'gloves': aow.preset('dark_iron'),
        'hair': aow.preset('hair_brown'),
    }
    h = hu.build_humanoid('PikeGuard', {'scale': 1.08, 'torso': (0.4, 0.29, 0.46), 'shoulder_width': 0.235,
                                        'leg_radius': 0.095, 'arm_radius': 0.07}, mats)
    r = h.dims['head_radius']
    gear.breastplate(h.attach['chest'], h.dims['torso'], aow.preset('iron'), trim=aow.preset('bronze'))
    gear.kettle_hat(h.attach['head'], r, metal=aow.preset('iron'), plume_mat=team)
    gear.pauldron(h.attach['shoulder_R'], 0.13, aow.preset('iron'), 'pauldron_R', trim=aow.preset('bronze'))
    gear.pauldron(h.attach['shoulder_L'], 0.13, aow.preset('iron'), 'pauldron_L', trim=aow.preset('bronze'))
    gear.beard(h.attach['head'], r * 0.85, aow.preset('hair_brown'), length=0.8)
    gear.pike(h.attach['hand_R'], length=2.75, back=0.95)
    # Faulds (armoured skirt) over the hips.
    aow.box('faulds', (0.42, 0.32, 0.18), (0, 0, -0.06), aow.preset('iron'), h.attach['hips'], bevel=0.04, taper=(0.85, 0.9))
    aow.ground_shadow(0.46, 0.24)
    return h


def anims_pikeguard():
    return [
        hu.idle_anim('spear', breath=0.8),
        hu.walk_anim('spear', stride=26, bounce=0.028, fps=11),
        hu.thrust_anim(frames=8, impact_t=0.5),
        hu.hit_anim('spear'),
        hu.death_anim('spear'),
    ]


UNITS = {
    'militia_swordsman': {
        'build': build_swordsman, 'anims': anims_swordsman,
        'frame': (250, 180), 'anchor': (140, 164),
        'portrait': {'center_z': 1.32, 'scale': 1.15, 'turn': -52, 'center_x': 0.12},
    },
    'hedge_archer': {
        'build': build_archer, 'anims': anims_archer,
        'frame': (250, 180), 'anchor': (140, 164),
        'portrait': {'center_z': 1.3, 'scale': 1.1, 'turn': -52, 'center_x': 0.1},
    },
    'pike_guard': {
        'build': build_pikeguard, 'anims': anims_pikeguard,
        'frame': (360, 196), 'anchor': (150, 180),
        'portrait': {'center_z': 1.42, 'scale': 1.25, 'turn': -52, 'center_x': 0.12},
    },
}
