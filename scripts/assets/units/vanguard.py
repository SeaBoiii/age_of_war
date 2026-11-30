"""
The fourth unit of every age:
  Hearth    - Firepot Thrower (siege: lobs blazing pots)
  Arcane    - Spellblade (fast rune-sword duellist)
  Beast     - Spirit Shaman (antler-crowned caster)
  Runeforge - Gyrocopter (flying rotor gunship)
  Astral    - Comet Lancer (lance knight on a floating star-sled)
"""

import math
from lib import aow, gear
from lib import genmesh  # noqa: E402
from lib import humanoid as hu
from lib.aow import box, sphere, cylinder, empty, torus, extrude_profile, lathe, ease_in, ease_out, ease_in_out, key_sequence
from lib.humanoid import fwd, lean, merge


# ---------------------------------------------------------------------------
# Hearth: Firepot Thrower
# ---------------------------------------------------------------------------

def build_firepot_thrower():
    team = aow.team_material('bandana')
    mats = {
        'skin': aow.preset('skin'), 'shirt': aow.preset('cloth_cream'), 'pants': aow.preset('cloth_brown'),
        'boots': aow.preset('leather_dark'), 'belt': aow.preset('leather_dark'), 'tunic': aow.preset('cloth_brown'),
        'gloves': aow.preset('leather'), 'hair': aow.preset('hair_black'),
    }
    h = hu.build_humanoid('Firepot', {'scale': 0.98, 'torso': (0.38, 0.28, 0.43)}, mats)
    r = h.dims['head_radius']
    # Bandana and soot-stained leather apron.
    sphere('bandana', r * 1.06, (-r * 0.08, 0, r * 1.2), team, h.attach['head'], scale=(1.0, 1.0, 0.62))
    box('bandana_tail', (0.04, 0.12, 0.22), (-r * 1.0, 0, r * 0.9), team, h.attach['head'], rotation=(0, 20, 0), bevel=0.01)
    box('apron', (0.08, 0.32, 0.55), (0.2, 0, -0.02), aow.preset('leather'), h.attach['chest'], bevel=0.02, taper=(1.0, 1.15))
    gear.beard(h.attach['head'], r, aow.preset('hair_black'), length=0.7)
    # Bandolier of clay pots.
    box('bandolier', (0.42, 0.06, 0.06), (0, 0, 0.0), aow.preset('leather_dark'), h.attach['chest'], rotation=(40, 0, 0), bevel=0.01)
    clay = aow.make_material('clay', '#a35a33', rough=0.8, kind='stone', variation=0.2, bump=0.3)
    for k in range(3):
        sphere(f'pot{k}', 0.06, (-0.12 + k * 0.12, -0.18, -0.06 + k * 0.08), clay, h.attach['chest'])
    # The firepot in the throwing hand: clay belly, wax seal and a burning wick.
    pot = empty('firepot', location=(0.04, 0, -0.02), parent=h.attach['hand_R'])
    sphere('firepot_body', 0.085, (0, 0, 0), clay, pot)
    cylinder('firepot_neck', 0.04, 0.06, (0, 0, 0.08), clay, pot, bevel=0.005)
    sphere('firepot_flame', 0.05, (0, 0, 0.14), aow.preset('ember'), pot, scale=(0.8, 0.8, 1.4))
    aow.ground_shadow(0.4, 0.22)
    return h


def anims_firepot_thrower():
    return [
        hu.idle_anim('staff', breath=1.1),
        hu.walk_anim('staff', stride=30),
        hu.throw_anim(frames=8, impact_t=0.55),
        hu.hit_anim('staff'),
        hu.death_anim('staff'),
    ]


# ---------------------------------------------------------------------------
# Arcane: Spellblade
# ---------------------------------------------------------------------------

def build_spellblade():
    team = aow.team_material('sash')
    mats = {
        'skin': aow.preset('skin'), 'shirt': aow.preset('cloth_violet'), 'pants': aow.preset('cloth_navy'),
        'boots': aow.preset('leather_dark'), 'belt': aow.preset('gold'), 'tunic': aow.preset('cloth_violet'),
        'skirt': team, 'gloves': aow.preset('dark_iron'), 'hair': aow.preset('hair_white'),
    }
    h = hu.build_humanoid('Spellblade', {'scale': 1.0, 'torso': (0.36, 0.27, 0.45), 'torso_taper': (1.25, 1.1), 'skirt_len': 0.34}, mats)
    r = h.dims['head_radius']
    gear.breastplate(h.attach['chest'], h.dims['torso'], aow.preset('steel'), trim=aow.preset('gold'))
    gear.pauldron(h.attach['shoulder_R'], 0.1, aow.preset('steel'), 'pauldron_R', trim=aow.preset('arcane_cyan'))
    gear.pauldron(h.attach['shoulder_L'], 0.1, aow.preset('steel'), 'pauldron_L', trim=aow.preset('arcane_cyan'))
    # Swept-back hair and a circlet set with a rune stone.
    sphere('hair_back', r * 1.02, (-r * 0.25, 0, r * 1.1), aow.preset('hair_white'), h.attach['head'], scale=(1.2, 0.95, 0.8))
    torus('circlet', r * 0.98, 0.012, (0.0, 0, r * 1.25), aow.preset('gold'), h.attach['head'], rotation=(0, 8, 0))
    sphere('circlet_gem', 0.025, (r * 0.95, 0, r * 1.32), aow.preset('arcane_cyan'), h.attach['head'])
    gear.cape(h.attach['chest'], width=0.32, length=0.62, mat=team, flare=1.2)
    # Runed longsword with a glowing fuller.
    blade = empty('runeblade', parent=h.attach['hand_R'])
    gear.sword(blade, length=0.92, width=0.07, blade_mat=aow.preset('steel'), guard_mat=aow.preset('gold'))
    box('fuller_glow', (0.6, 0.012, 0.018), (0.5, 0, 0.0), aow.preset('arcane_glow'), blade, bevel=0.003)
    aow.ground_shadow(0.42, 0.23)
    return h


def anims_spellblade():
    return [
        hu.idle_anim('sword', breath=1.2),
        hu.walk_anim('sword', stride=36, bounce=0.04, fps=14),
        hu.melee_swing_anim(frames=8, weapon='sword', impact_t=0.45, power=1.2),
        hu.hit_anim('sword'),
        hu.death_anim('sword'),
    ]


# ---------------------------------------------------------------------------
# Beast: Spirit Shaman
# ---------------------------------------------------------------------------

def build_spirit_shaman():
    team = aow.team_material('cloak')
    mats = {
        'skin': aow.preset('skin_dark'), 'shirt': aow.preset('leather'), 'pants': aow.preset('fur_dark'),
        'boots': aow.preset('fur_dark'), 'belt': aow.preset('rope'), 'tunic': aow.preset('leather'),
        'skirt': aow.preset('fur_grey'), 'gloves': aow.preset('skin_dark'), 'hair': aow.preset('hair_black'),
    }
    h = hu.build_humanoid('Shaman', {'scale': 1.02, 'torso': (0.38, 0.29, 0.45), 'skirt_len': 0.36}, mats)
    r = h.dims['head_radius']
    gear.cape(h.attach['chest'], width=0.42, length=0.78, mat=team, flare=1.35)
    sphere('pelt_mantle', 0.24, (-0.02, 0, 0.18), aow.preset('fur_grey'), h.attach['chest'], scale=(1.0, 1.45, 0.55))
    # Antler headdress and bone beads.
    sphere('skull_mask', r * 0.7, (r * 0.55, 0, r * 1.35), aow.preset('bone'), h.attach['head'], scale=(1.0, 1.0, 0.55))
    for side in (-1, 1):
        ant = empty(f'antler{side}', location=(0, side * r * 0.55, r * 1.55), parent=h.attach['head'], rotation=(side * 25, -20, 0))
        cylinder(f'antler_main{side}', 0.022, 0.42, (0, 0, 0.21), aow.preset('bone'), ant, radius_top=0.008, bevel=0)
        for k in range(2):
            tine = empty(f'tine{side}{k}', location=(0, 0, 0.14 + k * 0.12), parent=ant, rotation=(0, 45, 0))
            cylinder(f'tine_m{side}{k}', 0.014, 0.14, (0, 0, 0.07), aow.preset('bone'), tine, radius_top=0.004, bevel=0)
    for k in range(5):
        a = (k - 2) * 0.35
        sphere(f'bead{k}', 0.025, (0.15 * math.cos(a), 0.15 * math.sin(a), 0.32), aow.preset('bone') if k % 2 else aow.preset('nature_glow'), h.attach['chest'])
    gear.staff(h.attach['hand_R'], length=1.7, shaft_mat=aow.preset('bark'), crystal_mat=aow.preset('nature_glow'), head='crystal',
               ornament_mat=aow.preset('bone'))
    aow.ground_shadow(0.44, 0.24)
    return h


def anims_spirit_shaman():
    return [
        hu.idle_anim('staff', breath=1.3),
        hu.walk_anim('staff', stride=28),
        hu.cast_anim(frames=8, impact_t=0.58, two_handed=False),
        hu.hit_anim('staff'),
        hu.death_anim('staff'),
    ]


# ---------------------------------------------------------------------------
# Runeforge: Gyrocopter
# ---------------------------------------------------------------------------

def build_gyrocopter():
    team = aow.team_material('livery', rough=0.5, kind='metal')
    brass = aow.preset('bronze')
    iron = aow.preset('dark_iron')
    steel = aow.preset('steel')
    rune = aow.preset('rune_orange')
    root = empty('Gyro_root')
    root.rotation_euler = (0, 0, math.radians(-18))
    rig = aow.Rig(root)
    body = empty('body', location=(0, 0, 0.0), parent=root)
    rig.add('body', body)
    # Fuselage: brass tub with an iron keel and a riveted livery band.
    lathe('tub', [(0.0, -0.32), (0.3, -0.3), (0.42, -0.08), (0.44, 0.12), (0.36, 0.26), (0.0, 0.28)], (0, 0, 0), brass, body,
          scale=(1.35, 1.0, 1.0))
    torus('livery', 0.43, 0.04, (0, 0, 0.06), team, body, scale=(1.35, 1.0, 1.0))
    box('keel', (1.3, 0.08, 0.1), (0.0, 0, -0.32), iron, body, bevel=0.02)
    for k in range(6):
        a = k * math.pi / 3
        sphere(f'rivet{k}', 0.02, (math.cos(a) * 0.58, math.sin(a) * 0.43, 0.06), steel, body)
    # Tail boom with fin and a small stabiliser rotor.
    cylinder('boom', 0.05, 0.95, (-0.85, 0, 0.12), iron, body, rotation=(0, 90, 0), radius_top=0.035, bevel=0)
    box('fin', (0.28, 0.03, 0.3), (-1.28, 0, 0.26), team, body, bevel=0.01, taper=(0.6, 1.0))
    tail_rotor = empty('tail_rotor', location=(-1.3, -0.05, 0.12), parent=body)
    rig.add('tail_rotor', tail_rotor)
    for k in range(2):
        box(f'tail_blade{k}', (0.03, 0.02, 0.32), (0, 0, 0), steel, tail_rotor, rotation=(k * 90, 0, 0), bevel=0.003)
    # Pilot: head with goggles and scarf, peering over the rim.
    pilot = empty('pilot', location=(-0.05, 0, 0.32), parent=body)
    rig.add('pilot', pilot)
    sphere('pilot_head', 0.14, (0, 0, 0.1), aow.preset('skin'), pilot)
    sphere('pilot_cap', 0.15, (-0.02, 0, 0.16), aow.preset('leather_dark'), pilot, scale=(1.0, 1.0, 0.7))
    for side in (-1, 1):
        torus(f'goggle{side}', 0.04, 0.012, (0.12, side * 0.055, 0.13), brass, pilot, rotation=(0, 90, 0))
        sphere(f'lens{side}', 0.032, (0.13, side * 0.055, 0.13), aow.preset('rune_blue'), pilot, scale=(0.4, 1, 1))
    box('scarf', (0.1, 0.06, 0.3), (-0.12, 0, 0.02), team, pilot, rotation=(0, 55, 0), bevel=0.01)
    # Mast and main rotor.
    cylinder('mast', 0.04, 0.42, (0.0, 0, 0.5), iron, body, bevel=0)
    rotor = empty('rotor', location=(0, 0, 0.72), parent=body)
    rig.add('rotor', rotor)
    cylinder('hub', 0.08, 0.06, (0, 0, 0), brass, rotor, bevel=0.01)
    for k in range(3):
        blade = empty(f'blade{k}', parent=rotor, rotation=(0, 0, k * 120))
        box(f'blade_m{k}', (0.95, 0.09, 0.02), (0.5, 0, 0), steel, blade, rotation=(6, 0, 0), bevel=0.005, taper=(0.7, 0.8))
    # Twin rune guns under the nose.
    guns = empty('guns', location=(0.5, 0, -0.14), parent=body)
    rig.add('guns', guns)
    for side in (-1, 1):
        cylinder(f'gun{side}', 0.04, 0.5, (0.22, side * 0.12, 0), steel, guns, rotation=(0, 90, 0), bevel=0)
        torus(f'gun_band{side}', 0.045, 0.012, (0.1, side * 0.12, 0), rune, guns, rotation=(0, 90, 0))
    flash = sphere('muzzle_flash', 0.11, (0.52, 0, 0), aow.preset('ember'), guns, scale=(1.6, 1.4, 1.0))
    rig.add('flash', flash)
    flash.scale = (0.001, 0.001, 0.001)
    sphere('nose_lamp', 0.05, (0.6, 0, 0.05), rune, body)

    # Generated, PBR-textured brass hull (Higgsfield image-to-3D) replaces the procedural fuselage.
    if genmesh.available('gyro_model.glb'):
        hull, info = genmesh.import_body('gyro_model.glb', body, length_m=2.1, location=(0.0, 0.0, 0.05))
        genmesh.hide('tub', 'livery', 'keel', 'boom', 'fin', 'mast', 'nose_lamp', 'pilot_head', 'pilot_cap', 'scarf',
                     *[f'rivet{k}' for k in range(6)], *[f'goggle{s}' for s in (-1, 1)], *[f'lens{s}' for s in (-1, 1)],
                     *[f'gun{s}' for s in (-1, 1)], *[f'gun_band{s}' for s in (-1, 1)], 'tail_blade0', 'tail_blade1')
        top = info['top']
        rotor.location = (top.x, top.y, top.z + 0.07 + 0.05)
        guns.location = (info['half'].x * 0.82, 0, -info['half'].z * 0.35)
        genmesh.team_flag(body, (-info['half'].x * 0.7, 0, info['half'].z * 0.55))

    class Craft:
        pass

    craft = Craft()
    craft.rig = rig
    return craft


def anims_gyrocopter():
    def hover(t, spin=1.0):
        p = 2 * math.pi * t
        return {
            'body': {'z': 0.06 * math.sin(p), 'ry': 4 * math.sin(p + 0.5)},
            'rotor': {'rz': 360 * t * 3 * spin},
            'tail_rotor': {'ry': 360 * t * 4 * spin},
            'pilot': {'ry': 3 * math.sin(p + 1.0)},
        }

    def idle(t, i):
        return hover(t)

    def walk(t, i):
        pose = hover(t, 1.2)
        pose['body']['ry'] = pose['body']['ry'] + 9
        return pose

    def attack(t, i):
        pose = hover(t * 0.5)
        kick = max(0.0, 1 - abs(t - 0.4) / 0.2)
        pose['body']['x'] = -0.05 * kick
        pose['body']['ry'] = pose['body']['ry'] + 6 - 5 * kick
        pose['flash'] = {'x': 0.0}
        return pose

    def attack_flash(name, t, i, frame):
        return None

    def hit(t, i):
        k = 1 - t
        pose = hover(t * 0.3)
        pose['body']['rx'] = 14 * k
        pose['body']['x'] = -0.06 * k
        return pose

    death_keys = [
        (0.0, {}, None),
        (0.3, {'body': {'rx': 25, 'ry': -10, 'z': -0.1}}, ease_out),
        (0.75, {'body': {'rx': 70, 'ry': -35, 'z': -0.9, 'x': -0.3}}, ease_in),
        (1.0, {'body': {'rx': 95, 'ry': -40, 'z': -1.25, 'x': -0.45}}, ease_out),
    ]

    def death(t, i):
        pose = key_sequence(death_keys, t)
        pose['rotor'] = {'rz': 200 * (1 - t)}
        return pose

    return [
        {'name': 'idle', 'frames': 8, 'fn': idle, 'loop': True, 'fps': 14},
        {'name': 'walk', 'frames': 8, 'fn': walk, 'loop': True, 'fps': 14},
        {'name': 'attack', 'frames': 7, 'fn': attack, 'loop': False, 'impact': 3, 'fps': 14},
        {'name': 'hit', 'frames': 3, 'fn': hit, 'loop': False, 'fps': 14},
        {'name': 'death', 'frames': 9, 'fn': death, 'loop': False, 'fps': 12},
    ]


def gyro_frame_hook(name, t, i, frame):
    """Show the twin muzzle flash only on the firing frames of the attack."""
    import bpy
    flash = bpy.data.objects.get('muzzle_flash')
    if flash is None:
        return
    on = name == 'attack' and 0.3 <= t <= 0.5
    flash.scale = (1.0, 1.0, 1.0) if on else (0.001, 0.001, 0.001)
    flash.keyframe_insert('scale', frame=frame)


# ---------------------------------------------------------------------------
# Astral: Comet Lancer
# ---------------------------------------------------------------------------

def build_comet_lancer():
    team = aow.team_material('pennon')
    plate = aow.preset('astral_plate')
    dark = aow.preset('astral_dark')
    star = aow.preset('star_glow')
    crystal = aow.preset('crystal')
    sled_root = empty('Sled_root')
    sled_root.rotation_euler = (0, 0, math.radians(-22))
    rig = aow.Rig(sled_root)
    sled = empty('sled', location=(0, 0, 0.42), parent=sled_root)
    rig.add('sled', sled)
    # Floating star-sled: a crescent hull with a glowing keel and comet trail fins.
    lathe('hull', [(0.0, -0.12), (0.4, -0.1), (0.55, 0.0), (0.5, 0.1), (0.0, 0.12)], (0, 0, 0), plate, sled, scale=(2.0, 1.0, 1.0))
    box('keel', (1.6, 0.06, 0.06), (0, 0, -0.14), star, sled, bevel=0.01)
    torus('hull_ring', 0.52, 0.03, (0, 0, 0.0), dark, sled, scale=(2.0, 1.0, 1.0))
    for side in (-1, 1):
        box(f'fin{side}', (0.5, 0.03, 0.18), (-0.9, side * 0.3, 0.05), team, sled, rotation=(side * 20, 0, 0), bevel=0.01, taper=(0.4, 1.0))
    sphere('prow_gem', 0.09, (1.05, 0, 0.04), crystal, sled, scale=(1.6, 1, 1))
    # Generated star-sled hull (Higgsfield image-to-3D) replaces the procedural crescent.
    gen_hull = None
    if genmesh.available('sled_model.glb'):
        gen_hull, sled_info = genmesh.import_body('sled_model.glb', sled, length_m=2.5, location=(0.1, 0.0, 0.0))
        genmesh.hide('hull', 'keel', 'hull_ring', 'fin-1', 'fin1', 'prow_gem')
    # Rider seated on the sled.
    mats = {
        'skin': aow.preset('skin'), 'shirt': dark, 'pants': dark, 'boots': plate, 'belt': aow.preset('gold'),
        'tunic': plate, 'gloves': plate, 'hair': aow.preset('hair_white'),
    }
    rider = hu.build_humanoid('Lancer', {'scale': 0.95}, mats, turn=0)
    rider.rig.root.parent = sled
    rider.rig.root.location = (-0.05, 0, -0.55) if gen_hull is None else (-0.15, 0, -0.42)
    r = rider.dims['head_radius']
    gear.breastplate(rider.attach['chest'], rider.dims['torso'], plate, trim=aow.preset('gold'))
    sphere('helm', r * 1.12, (0.0, 0, r * 1.05), plate, rider.attach['head'], scale=(1.0, 0.95, 1.1))
    box('visor', (0.05, r * 1.3, r * 0.3), (r * 0.95, 0, r * 1.0), dark, rider.attach['head'], bevel=0.01)
    cylinder('crest', 0.02, 0.3, (-r * 0.2, 0, r * 2.05), star, rider.attach['head'], rotation=(0, -25, 0), radius_top=0.005, bevel=0)
    gear.pauldron(rider.attach['shoulder_R'], 0.12, plate, 'lp_R', trim=star)
    gear.pauldron(rider.attach['shoulder_L'], 0.12, plate, 'lp_L', trim=star)
    gear.cape(rider.attach['chest'], width=0.34, length=0.6, mat=team, flare=1.3)
    lance = empty('lance', parent=rider.attach['hand_R'])
    cylinder('lance_shaft', 0.03, 2.1, (0.75, 0, 0), plate, lance, rotation=(0, 90, 0), bevel=0)
    cylinder('lance_vamplate', 0.11, 0.18, (0.05, 0, 0), dark, lance, rotation=(0, 90, 0), radius_top=0.03, bevel=0.01)
    cylinder('lance_tip', 0.06, 0.5, (2.05, 0, 0), star, lance, rotation=(0, 90, 0), radius_top=0.004, bevel=0)
    box('lance_pennon', (0.3, 0.02, 0.16), (1.6, 0, 0.1), team, lance, bevel=0.005, taper=(0.3, 1.0))
    for name, joint in rider.rig.joints.items():
        rig.add(name, joint)
    aow.ground_shadow(0.8, 0.26)
    if gen_hull is not None:
        genmesh.team_flag(sled, (-1.05, 0, 0.12), height=0.6)

    class Mounted:
        pass

    mounted = Mounted()
    mounted.rig = rig
    mounted.attach = rider.attach
    return mounted


LANCER_SEAT = {
    'thigh_L': {'ry': fwd(80), 'rx': -16}, 'thigh_R': {'ry': fwd(80), 'rx': 16},
    'shin_L': {'ry': 90}, 'shin_R': {'ry': 90},
    'spine': {'ry': lean(8)},
    'upperarm_R': {'ry': fwd(26), 'rx': 8}, 'forearm_R': {'ry': fwd(62)}, 'hand_R': {'ry': fwd(-104)},
    'upperarm_L': {'ry': fwd(40), 'rx': -6}, 'forearm_L': {'ry': fwd(48)},
}


def anims_comet_lancer():
    def float_pose(t, amount=1.0, tilt=0.0):
        p = 2 * math.pi * t
        return {'sled': {'z': 0.05 * math.sin(p) * amount, 'ry': tilt + 2 * math.sin(p + 0.4)}, 'spine': {'ry': lean(8 + 2 * math.sin(p))}}

    def idle(t, i):
        return merge(LANCER_SEAT, float_pose(t))

    def walk(t, i):
        return merge(LANCER_SEAT, float_pose(t, 1.4, tilt=6))

    keys = [
        (0.0, {}, None),
        (0.35, {'sled': {'x': -0.12, 'ry': -6}, 'spine': {'ry': lean(-8)}, 'upperarm_R': {'ry': fwd(10)}, 'forearm_R': {'ry': fwd(70)}}, ease_out),
        (0.5, {'sled': {'x': 0.35, 'ry': 10}, 'spine': {'ry': lean(24)}, 'upperarm_R': {'ry': fwd(48)}, 'forearm_R': {'ry': fwd(40)},
               'hand_R': {'ry': fwd(-88)}}, ease_in),
        (0.75, {'sled': {'x': 0.15, 'ry': 4}, 'spine': {'ry': lean(14)}}, ease_out),
        (1.0, {}, ease_in_out),
    ]

    def attack(t, i):
        return merge(LANCER_SEAT, float_pose(0.0), key_sequence(keys, t))

    def hit(t, i):
        k = 1 - t
        return merge(LANCER_SEAT, float_pose(0.0), {'sled': {'ry': -10 * k, 'x': -0.08 * k}, 'spine': {'ry': lean(-14 * k)}})

    death_keys = [
        (0.0, {}, None),
        (0.35, {'sled': {'ry': -18, 'z': -0.1}, 'spine': {'ry': lean(-25)}}, ease_out),
        (0.8, {'sled': {'rx': -60, 'z': -0.4, 'ry': -25}, 'spine': {'ry': lean(-40)}, 'upperarm_R': {'ry': fwd(120)}}, ease_in),
        (1.0, {'sled': {'rx': -85, 'z': -0.5, 'ry': -25}, 'spine': {'ry': lean(-45)}, 'upperarm_R': {'ry': fwd(150)}}, ease_out),
    ]

    def death(t, i):
        return merge(LANCER_SEAT, key_sequence(death_keys, t))

    return [
        {'name': 'idle', 'frames': 6, 'fn': idle, 'loop': True, 'fps': 8},
        {'name': 'walk', 'frames': 8, 'fn': walk, 'loop': True, 'fps': 12},
        {'name': 'attack', 'frames': 8, 'fn': attack, 'loop': False, 'impact': 4, 'fps': 14},
        {'name': 'hit', 'frames': 3, 'fn': hit, 'loop': False, 'fps': 14},
        {'name': 'death', 'frames': 9, 'fn': death, 'loop': False, 'fps': 12},
    ]


UNITS = {
    'firepot_thrower': {
        'build': build_firepot_thrower, 'anims': anims_firepot_thrower, 'age': 'hearth',
        'frame': (250, 180), 'anchor': (140, 164),
        'portrait': {'center_z': 1.3, 'scale': 1.12, 'turn': -52, 'center_x': 0.1},
    },
    'spellblade': {
        'build': build_spellblade, 'anims': anims_spellblade, 'age': 'arcane',
        'frame': (270, 190), 'anchor': (140, 172),
        'portrait': {'center_z': 1.36, 'scale': 1.15, 'turn': -52, 'center_x': 0.12},
    },
    'spirit_shaman': {
        'build': build_spirit_shaman, 'anims': anims_spirit_shaman, 'age': 'beast',
        'frame': (270, 220), 'anchor': (140, 200),
        'portrait': {'center_z': 1.45, 'scale': 1.3, 'turn': -52, 'center_x': 0.1},
    },
    'gyrocopter': {
        'build': build_gyrocopter, 'anims': anims_gyrocopter, 'age': 'runeforge', 'frame_hook': gyro_frame_hook,
        'frame': (330, 320), 'anchor': (170, 150),
        'portrait': {'center_z': 0.25, 'scale': 1.8, 'turn': -40, 'center_x': 0.0},
    },
    'comet_lancer': {
        'build': build_comet_lancer, 'anims': anims_comet_lancer, 'age': 'astral',
        'frame': (400, 270), 'anchor': (170, 212),
        'portrait': {'center_z': 1.25, 'scale': 1.8, 'turn': -40, 'center_x': 0.2},
    },
}
