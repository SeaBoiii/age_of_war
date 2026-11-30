"""Runeforge Age roster: Runic Golem, Rune Gunner, Siege Artificer, Sentry Totem."""

import math
from lib import aow, gear
from lib import humanoid as hu
from lib.aow import box, sphere, cylinder, empty, torus, Rig, key_sequence, ease_in_out, ease_out, ease_in


def build_golem():
    stone = aow.preset('stone_dark')
    iron = aow.preset('dark_iron')
    rune = aow.preset('rune_orange')
    team = aow.team_material('plate', kind='metal')
    mats = {'skin': stone, 'shirt': stone, 'pants': stone, 'boots': iron, 'belt': iron, 'tunic': stone, 'gloves': iron, 'hair': None}
    dims = {'scale': 1.6, 'torso': (0.56, 0.42, 0.5), 'torso_taper': (1.3, 1.1), 'arm_radius': 0.09, 'leg_radius': 0.12, 'head_radius': 0.12,
            'upper_arm': 0.3, 'forearm': 0.3, 'hand_radius': 0.12, 'shoulder_width': 0.36, 'hip_height': 0.7, 'thigh': 0.32, 'shin': 0.32,
            'boot': (0.3, 0.2, 0.14)}
    h = hu.build_humanoid('Golem', dims, mats, turn=-24)
    chest = h.attach['chest']
    box('g_chest', (0.64, 0.48, 0.42), (0.02, 0, 0.0), stone, chest, bevel=0.05, taper=(1.12, 1.05))
    box('g_core_frame', (0.06, 0.24, 0.24), (0.34, 0, 0.02), iron, chest, bevel=0.02)
    sphere('g_core', 0.1, (0.36, 0, 0.02), rune, chest, segments=21, rings=13)
    box('g_plate', (0.05, 0.44, 0.12), (0.33, 0, 0.2), team, chest, bevel=0.015)
    for k, z in enumerate((-0.12, 0.12)):
        box(f'g_rune{k}', (0.02, 0.3, 0.025), (0.33, 0, z), rune, chest, bevel=0.004)
    # Head: a small block with a glowing visor slit.
    head = h.attach['head']
    box('g_head', (0.26, 0.24, 0.22), (0.02, 0, 0.12), iron, head, bevel=0.03)
    box('g_visor', (0.03, 0.18, 0.04), (0.15, 0, 0.13), rune, head, bevel=0.005)
    for side in ('L', 'R'):
        sphere(f'g_boulder_{side}', 0.2, (0, 0, 0.05), stone, h.attach['shoulder_' + side], scale=(1.1, 1.0, 0.9), segments=18, rings=13)
        box(f'g_gauntlet_{side}', (0.24, 0.22, 0.3), (0, 0, -0.16), iron, h.attach['forearm_' + side], bevel=0.04)
        box(f'g_fist_{side}', (0.24, 0.22, 0.22), (0.02, 0, -0.02), stone, h.attach['hand_' + side], bevel=0.04)
        box(f'g_greave_{side}', (0.22, 0.22, 0.3), (0.02, 0, -0.16), iron, h.rig.joints['shin_' + side], bevel=0.04)
        box(f'g_rune_arm_{side}', (0.02, 0.025, 0.2), (0.12, 0, -0.16), rune, h.attach['forearm_' + side], bevel=0.004)
    cylinder('g_vent_l', 0.05, 0.18, (-0.2, 0.15, 0.25), iron, chest, segments=14, bevel=0)
    cylinder('g_vent_r', 0.05, 0.18, (-0.2, -0.15, 0.25), iron, chest, segments=14, bevel=0)
    aow.ground_shadow(0.7, 0.34)
    return h


def anims_golem():
    return [
        hu.idle_anim('twohand', breath=0.7),
        hu.heavy_walk_anim(stride=18, sway=6, fps=8),
        hu.slam_anim(frames=9, impact_t=0.58, power=0.9),
        hu.hit_anim('twohand'),
        hu.death_anim('twohand', frames=10),
    ]


def rune_rifle(parent, name='rifle'):
    root = empty(name, location=(0.2, -0.2, 0.02), parent=parent)
    iron = aow.preset('dark_iron')
    box(name + '_stock', (0.36, 0.08, 0.12), (-0.1, 0, -0.03), aow.preset('wood_dark'), root, bevel=0.02, taper=(0.8, 1.0))
    box(name + '_body', (0.34, 0.09, 0.1), (0.18, 0, 0), iron, root, bevel=0.02)
    cylinder(name + '_barrel', 0.03, 0.7, (0.6, 0, 0.02), aow.preset('steel'), root, rotation=(0, 90, 0), segments=18, bevel=0)
    for k in range(3):
        torus(f'{name}_band{k}', 0.04, 0.012, (0.4 + k * 0.17, 0, 0.02), aow.preset('rune_blue'), root, rotation=(0, 90, 0), major_segments=12,
              minor_segments=4)
    cylinder(name + '_cell', 0.045, 0.16, (0.14, -0.06, 0.08), aow.preset('rune_blue'), root, rotation=(0, 90, 0), segments=18, bevel=0)
    sphere(name + '_muzzle', 0.04, (0.96, 0, 0.02), aow.preset('rune_blue'), root, segments=14, rings=10)
    return root


def goggles(head, radius, strap=None, lens=None, up=False):
    strap = strap or aow.preset('leather_dark')
    lens = lens or aow.preset('rune_blue')
    z = radius * (1.3 if up else 1.05)
    for side in (-1, 1):
        cylinder(f'goggle{side}', radius * 0.2, radius * 0.18, (radius * 0.85, side * radius * 0.33, z), aow.preset('bronze'), head,
                 rotation=(0, 90, 0), segments=21, bevel=0)
        cylinder(f'lens{side}', radius * 0.15, radius * 0.05, (radius * 0.95, side * radius * 0.33, z), lens, head, rotation=(0, 90, 0), segments=21,
                 bevel=0)
    cylinder('goggle_strap', radius * 1.07, radius * 0.12, (0, 0, z), strap, head, segments=28, bevel=0)


def build_gunner():
    team = aow.team_material('coat')
    mats = {'skin': aow.preset('skin'), 'shirt': aow.preset('cloth_navy'), 'pants': aow.preset('cloth_dark'), 'boots': aow.preset('dark_iron'),
            'belt': aow.preset('leather_dark'), 'tunic': team, 'skirt': team, 'gloves': aow.preset('leather_dark'), 'hair': aow.preset('hair_brown')}
    h = hu.build_humanoid('Gunner', {'skirt_len': 0.36}, mats)
    r = h.dims['head_radius']
    gear.breastplate(h.attach['chest'], h.dims['torso'], aow.preset('dark_iron'), trim=aow.preset('bronze'))
    helm = empty('helm', location=(0, 0, r * 0.95), parent=h.attach['head'])
    sphere('helm_dome', r * 1.12, (0, 0, r * 0.15), aow.preset('dark_iron'), helm, scale=(1.05, 1.0, 0.8), segments=32, rings=16)
    cylinder('helm_brim', r * 1.3, r * 0.08, (0, 0, r * 0.02), aow.preset('dark_iron'), helm, segments=32, bevel=0.01)
    goggles(h.attach['head'], r)
    gear.pauldron(h.attach['shoulder_R'], 0.11, aow.preset('dark_iron'), 'pauldron_R', trim=aow.preset('bronze'))
    gear.pauldron(h.attach['shoulder_L'], 0.11, aow.preset('dark_iron'), 'pauldron_L', trim=aow.preset('bronze'))
    rune_rifle(h.attach['chest'])
    # Rune canister backpack.
    box('pack', (0.18, 0.3, 0.36), (-0.24, 0, 0.0), aow.preset('dark_iron'), h.attach['chest'], bevel=0.03)
    cylinder('pack_cell', 0.06, 0.3, (-0.3, 0, 0.02), aow.preset('rune_blue'), h.attach['chest'], segments=18, bevel=0)
    aow.ground_shadow(0.42, 0.22)
    return h


def anims_gunner():
    return [
        hu.idle_anim('gun'),
        hu.walk_anim('gun', stride=28),
        hu.gun_anim(frames=7, impact_t=0.4),
        hu.hit_anim('gun'),
        hu.death_anim('gun'),
    ]


def build_artificer():
    team = aow.team_material('apron')
    mats = {'skin': aow.preset('skin'), 'shirt': aow.preset('cloth_cream'), 'pants': aow.preset('cloth_brown'), 'boots': aow.preset('leather_dark'),
            'belt': aow.preset('leather_dark'), 'tunic': aow.preset('cloth_cream'), 'skirt': team, 'gloves': aow.preset('leather'),
            'hair': aow.preset('hair_blond')}
    h = hu.build_humanoid('Artificer', {'skirt_len': 0.4}, mats)
    r = h.dims['head_radius']
    box('apron', (0.05, 0.3, 0.5), (0.2, 0, 0.18), team, h.attach['spine'], bevel=0.02, taper=(1.0, 0.85))
    goggles(h.attach['head'], r, up=True, lens=aow.preset('rune_orange'))
    gear.beard(h.attach['head'], r, aow.preset('hair_blond'), length=0.9)
    # Wrench strapped across the back, bomb satchel on the hip.
    wrench = empty('wrench', location=(-0.18, 0, 0.0), parent=h.attach['chest'], rotation=(0, -35, 0))
    cylinder('wrench_shaft', 0.03, 0.7, (0, 0, 0), aow.preset('iron'), wrench, segments=14, bevel=0)
    torus('wrench_head', 0.08, 0.025, (0, 0, 0.38), aow.preset('iron'), wrench, rotation=(90, 0, 0), major_segments=14, minor_segments=5)
    box('satchel', (0.16, 0.12, 0.18), (0.02, -0.2, -0.06), aow.preset('leather'), h.attach['hips'], bevel=0.03)
    for k in range(2):
        sphere(f'satchel_bomb{k}', 0.05, (0.02 + k * 0.05, -0.27, 0.04), aow.preset('dark_iron'), h.attach['hips'], segments=18, rings=10)
    bomb = sphere('held_bomb', 0.09, (0.04, 0, -0.02), aow.preset('dark_iron'), h.attach['hand_R'], segments=21, rings=13)
    del bomb
    cylinder('held_fuse', 0.012, 0.08, (0.04, 0, 0.1), aow.preset('rope'), h.attach['hand_R'], segments=9, bevel=0)
    sphere('held_spark', 0.025, (0.04, 0, 0.15), aow.preset('ember'), h.attach['hand_R'], segments=10, rings=6)
    aow.ground_shadow(0.42, 0.22)
    return h


def anims_artificer():
    return [
        hu.idle_anim('sword'),
        hu.walk_anim('sword', stride=26),
        hu.throw_anim(frames=8, impact_t=0.55),
        hu.hit_anim('sword'),
        hu.death_anim('sword'),
    ]


class _Static:
    def __init__(self, rig):
        self.rig = rig


def build_totem():
    team = aow.team_material('banner', kind='metal')
    iron = aow.preset('dark_iron')
    root = empty('Totem_root', rotation=(0, 0, -20))
    rig = Rig(root)
    base = rig.add('t_base', empty('t_base', parent=root))
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.3
        box(f't_leg{k}', (0.08, 0.08, 0.55), (math.cos(a) * 0.22, math.sin(a) * 0.22, 0.24), iron, base,
            rotation=(math.degrees(math.sin(a)) * 0.35, -math.degrees(math.cos(a)) * 0.35, 0), bevel=0.015)
    cylinder('t_pillar', 0.13, 0.7, (0, 0, 0.75), aow.preset('stone_dark'), base, radius_top=0.1, segments=18, bevel=0.01)
    for k, z in enumerate((0.55, 0.85)):
        torus(f't_band{k}', 0.13, 0.025, (0, 0, z), aow.preset('rune_orange'), base, major_segments=16, minor_segments=5)
    box('t_flag', (0.18, 0.02, 0.22), (-0.05, -0.12, 0.8), team, base, bevel=0.01)
    head = rig.add('t_head', empty('t_head', location=(0, 0, 1.15), parent=base))
    box('t_head_m', (0.34, 0.22, 0.2), (0.02, 0, 0), iron, head, bevel=0.03)
    cylinder('t_barrel', 0.05, 0.32, (0.3, 0, 0.0), aow.preset('steel'), head, rotation=(0, 90, 0), segments=18, bevel=0)
    crystal = rig.add('t_crystal', empty('t_crystal', location=(-0.02, 0, 0.18), parent=head))
    sphere('t_crystal_m', 0.09, (0, 0, 0), aow.preset('rune_orange'), crystal, scale=(0.8, 0.8, 1.4), segments=10, rings=6)
    aow.ground_shadow(0.36, 0.2)
    return _Static(rig)


def anims_totem():
    def idle(t, i):
        p = 2 * math.pi * t
        return {'t_head': {'rz': 8 * math.sin(p)}, 't_crystal': {'rz': 360 * t / 2, 'z': 0.02 * math.sin(p)}}

    keys = [(0.0, {}, None), (0.35, {'t_head': {'x': -0.05}, 't_crystal': {'z': 0.05}}, ease_out),
            (0.5, {'t_head': {'x': -0.1, 'ry': -6}, 't_crystal': {'z': 0.08}}, ease_in), (1.0, {}, ease_in_out)]

    def attack(t, i):
        return key_sequence(keys, t)

    def hit(t, i):
        return {'t_head': {'ry': 8 * (1 - t)}}

    death_keys = [(0.0, {}, None), (0.5, {'t_base': {'ry': -10, 'z': -0.05}, 't_head': {'ry': 20}}, ease_out),
                  (1.0, {'t_base': {'ry': -70, 'z': -0.3, 'x': -0.2}, 't_head': {'ry': 40, 'z': -0.1}}, ease_in)]

    def death(t, i):
        return key_sequence(death_keys, t)

    return [
        {'name': 'idle', 'frames': 6, 'fn': idle, 'loop': True, 'fps': 8},
        {'name': 'walk', 'frames': 6, 'fn': idle, 'loop': True, 'fps': 8},
        {'name': 'attack', 'frames': 5, 'fn': attack, 'loop': False, 'impact': 2, 'fps': 16},
        {'name': 'hit', 'frames': 3, 'fn': hit, 'loop': False, 'fps': 14},
        {'name': 'death', 'frames': 8, 'fn': death, 'loop': False, 'fps': 12},
    ]


UNITS = {
    'runic_golem': {
        'build': build_golem, 'anims': anims_golem, 'age': 'runeforge',
        'frame': (330, 290), 'anchor': (175, 272),
        'portrait': {'center_z': 2.05, 'scale': 1.6, 'turn': -50, 'center_x': 0.15},
    },
    'rune_gunner': {
        'build': build_gunner, 'anims': anims_gunner, 'age': 'runeforge',
        'frame': (270, 184), 'anchor': (140, 168),
        'portrait': {'center_z': 1.34, 'scale': 1.25, 'turn': -50, 'center_x': 0.2},
    },
    'siege_artificer': {
        'build': build_artificer, 'anims': anims_artificer, 'age': 'runeforge',
        'frame': (250, 196), 'anchor': (140, 180),
        'portrait': {'center_z': 1.32, 'scale': 1.2, 'turn': -50, 'center_x': 0.1},
    },
    'sentry_totem': {
        'build': build_totem, 'anims': anims_totem, 'age': 'runeforge',
        'frame': (170, 150), 'anchor': (80, 134),
        'portrait': {'center_z': 0.85, 'scale': 1.4, 'turn': -30, 'center_x': 0.05},
    },
}
