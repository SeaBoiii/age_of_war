"""
Humanoid units built on KayKit's CC0 characters (Adventurers + Skeletons, by Kay Lousberg).

Each spec names a base character, the built-in weapons/gear to keep, extra KayKit weapons and a few
hand-built props, an age palette (hue shifts on the gradient atlas), and which of the pack's
keyframed actions drive our idle / walk / attack / hit / death clips. build_units.py renders them.
"""
import math

from lib import aow, kaykit

AGE_OF = {
    'militia_swordsman': 'hearth', 'hedge_archer': 'hearth', 'pike_guard': 'hearth', 'firepot_thrower': 'hearth',
    'ward_acolyte': 'arcane', 'battlemage': 'arcane', 'hexer': 'arcane', 'spellblade': 'arcane',
    'spirit_shaman': 'beast',
    'rune_gunner': 'runeforge', 'siege_artificer': 'runeforge',
    'portal_knight': 'astral', 'starcaller': 'astral', 'void_reaper': 'astral',
}

# Hue shifts on the KayKit atlas (hue in 0-1). Low-saturation greys (steel, bone) are left alone.

def _rule(hue, to_hue=None, tol=0.06, sat_min=0.15, sat_mul=1.0, val_mul=1.0, val_range=None):
    r = {'hue': hue, 'tol': tol, 'sat_min': sat_min, 'sat_mul': sat_mul, 'val_mul': val_mul}
    if to_hue is not None:
        r['to_hue'] = to_hue
    if val_range:
        r['val_range'] = val_range
    return r


# ---------------------------------------------------------------------------
# Hand-built props (KayKit units: grip at the origin, along +Z)
# ---------------------------------------------------------------------------

def _mat(name, color, rough=0.55, metal=0.0, kind='plain', emission=None, strength=0.0):
    return aow.make_material('kk_' + name, color, rough=rough, metal=metal, kind=kind, emission=emission,
                             emission_strength=strength, variation=0.06, bump=0.08)


def pike():
    wood = _mat('pike_wood', '#7a4a26', 0.7, kind='wood')
    steel = _mat('pike_steel', '#c8ccd2', 0.3, 0.9, kind='metal')
    root = aow.empty('Pike')
    aow.cylinder('PikeShaft', 0.045, 3.4, location=(0, 0, 0.75), material=wood, parent=root, segments=12)
    aow.cylinder('PikeHead', 0.075, 0.42, location=(0, 0, 2.62), radius_top=0.0, material=steel, parent=root, segments=4)
    aow.cylinder('PikeCollar', 0.07, 0.1, location=(0, 0, 2.4), material=steel, parent=root, segments=12)
    aow.box('PikeWing', (0.26, 0.04, 0.05), location=(0, 0, 2.38), material=steel, parent=root, bevel=0.01)
    return root


def firepot():
    clay = _mat('firepot_clay', '#a4542a', 0.8, kind='stone')
    rope = _mat('firepot_rope', '#d9b77a', 0.9, kind='cloth')
    flame = _mat('firepot_flame', '#ffb02e', 0.4, emission='#ff8a1c', strength=4.0)
    root = aow.empty('Firepot')
    aow.lathe('FirepotBody', [(0.0, 0.0), (0.16, 0.03), (0.22, 0.16), (0.2, 0.3), (0.1, 0.38), (0.08, 0.42), (0.0, 0.42)],
              location=(0, 0, 0.05), material=clay, parent=root, segments=20)
    aow.torus('FirepotRope', 0.205, 0.022, location=(0, 0, 0.24), material=rope, parent=root, major_segments=24)
    aow.sphere('FirepotFlame', 0.09, location=(0, 0, 0.53), material=flame, parent=root, scale=(0.8, 0.8, 1.5), segments=12, rings=8)
    return root


def _head_gear(char, inner, lift=0.86):
    import math as _m
    outer = aow.empty(inner.name + 'Mount')
    inner.parent = outer
    inner.rotation_euler = (_m.radians(-90), 0, 0)
    return kaykit.attach(char, outer, bone='head', offset=(0, lift, 0))


def antlers(char):
    bone = _mat('antler', '#e8dcc0', 0.6, kind='stone')
    root = aow.empty('Antlers')
    for side in (-1, 1):
        base = aow.cylinder(f'AntlerBase{side}', 0.05, 0.5, location=(side * 0.32, 0, 0.55), radius_top=0.035, material=bone,
                            parent=root, rotation=(0, side * -32, 0), segments=8)
        for k, (h, ang) in enumerate(((0.18, 40), (0.34, 55))):
            aow.cylinder(f'AntlerTine{side}{k}', 0.025, 0.24, location=(side * 0.08, 0, h), radius_top=0.008, material=bone,
                         parent=base, rotation=(0, side * -ang, 0), segments=6)
    return _head_gear(char, root, lift=0.7)


def scythe():
    haft = _mat('scythe_haft', '#2a2238', 0.6, kind='wood')
    blade = _mat('scythe_blade', '#b8a8ff', 0.25, 0.6, kind='metal', emission='#7b5cff', strength=0.6)
    root = aow.empty('Scythe')
    aow.cylinder('ScytheHaft', 0.045, 2.6, location=(0, 0, 0.7), material=haft, parent=root, segments=10)
    pts = [(0.0, 0.0), (0.9, -0.18), (1.25, -0.5), (0.85, -0.3), (0.0, -0.12)]
    b = aow.extrude_profile('ScytheBlade', pts, 0.04, material=blade, parent=root, bevel=0.01)
    b.location = (0.0, 0.0, 1.98)
    return root


def rune_rifle():
    wood = _mat('rifle_wood', '#5a3a22', 0.6, kind='wood')
    brass = _mat('rifle_brass', '#d6a24a', 0.3, 1.0, kind='metal')
    rune = _mat('rifle_rune', '#7fe4ff', 0.3, emission='#4fd2ff', strength=3.0)
    root = aow.empty('RuneRifle')
    body = aow.empty('RuneRifleBody', parent=root, rotation=(-90, 0, 0))
    aow.box('RifleStock', (0.14, 0.1, 0.6), location=(0, 0, -0.32), material=wood, parent=body, bevel=0.03)
    aow.cylinder('RifleBarrel', 0.05, 1.1, location=(0, 0, 0.5), material=brass, parent=body, segments=14)
    aow.cylinder('RifleMuzzle', 0.08, 0.14, location=(0, 0, 1.04), material=brass, parent=body, segments=14)
    aow.box('RifleRune', (0.1, 0.11, 0.2), location=(0, 0, 0.12), material=rune, parent=body, bevel=0.02)
    aow.box('RifleGrip', (0.08, 0.08, 0.22), location=(0, 0.1, -0.05), material=wood, parent=body, bevel=0.02, rotation=(70, 0, 0))
    return root


def rune_bomb():
    iron = _mat('bomb_iron', '#2c2f38', 0.4, 0.7, kind='metal')
    rune = _mat('bomb_rune', '#7fe4ff', 0.3, emission='#4fd2ff', strength=4.0)
    fuse = _mat('bomb_fuse', '#ffb02e', 0.4, emission='#ff8a1c', strength=5.0)
    root = aow.empty('RuneBomb')
    aow.sphere('BombBody', 0.24, location=(0, 0, 0.26), material=iron, parent=root, segments=20, rings=12)
    aow.torus('BombBand', 0.245, 0.03, location=(0, 0, 0.26), material=rune, parent=root, major_segments=24)
    aow.cylinder('BombCap', 0.07, 0.08, location=(0, 0, 0.5), material=iron, parent=root, segments=10)
    aow.sphere('BombSpark', 0.05, location=(0, 0, 0.58), material=fuse, parent=root, segments=10, rings=6)
    return root


def star_crown(char):
    gold = _mat('crown_gold', '#ffd56a', 0.3, 1.0, kind='metal')
    star = _mat('crown_star', '#e8f2ff', 0.2, emission='#bfe0ff', strength=3.0)
    root = aow.empty('StarCrown')
    aow.torus('CrownBand', 0.4, 0.04, location=(0, 0, 0), material=gold, parent=root, major_segments=32)
    for k in range(5):
        a = k / 5 * math.tau
        aow.cylinder(f'CrownSpike{k}', 0.06, 0.22, location=(0.4 * math.cos(a), 0.4 * math.sin(a), 0.11), radius_top=0.0,
                     material=gold, parent=root, segments=6)
    aow.sphere('CrownStar', 0.1, location=(0, -0.42, 0.12), material=star, parent=root, segments=12, rings=8)
    return _head_gear(char, root, lift=0.78)


# ---------------------------------------------------------------------------
# Unit table
# ---------------------------------------------------------------------------

def _spec(character, keep, clips, recolour=(), weapons=(), props=(), gear=None, frame=(250, 200), anchor=(118, 186),
          team=True, portrait=None, hide=(), team_parts=('Cape', 'Cloak'), pennant=None):
    # Faction colour: the whole cape/cloak (plus hats or hoods for casters), the cape's swatch elsewhere on
    # the atlas, and a back pennant for everyone not wearing a big team-coloured hat.
    if pennant is None:
        pennant = not any(part in ('Hat', 'Hood') for part in team_parts)
    return {
        'kaykit': True, 'character': character, 'keep': list(keep), 'hide': list(hide), 'clips': clips,
        'recolour': list(recolour), 'weapons': list(weapons), 'props': list(props), 'gear': gear,
        'frame': frame, 'anchor': anchor, 'team': team, 'portrait': portrait or {},
        'team_parts': tuple(team_parts), 'pennant': pennant,
    }


HEARTH_WARM = [_rule(0.08, None, tol=0.05, sat_mul=1.1)]
ARCANE = [_rule(0.4, 0.78, tol=0.1, sat_mul=1.1), _rule(0.55, 0.72, tol=0.06)]
BEAST = [_rule(0.75, 0.3, tol=0.08, sat_mul=0.9, val_mul=0.9), _rule(0.9, 0.08, tol=0.05)]
RUNEFORGE = [_rule(0.58, 0.09, tol=0.08, sat_mul=0.9), _rule(0.4, 0.07, tol=0.1)]
ASTRAL = [_rule(0.0, 0.62, tol=0.05, sat_mul=1.0), _rule(0.08, 0.13, tol=0.05, sat_mul=1.3, val_mul=1.15), _rule(0.4, 0.55, tol=0.1)]

UNITS = {
    'militia_swordsman': _spec(
        'Knight', ['1H_Sword', 'Round_Shield', 'Knight_Helmet', 'Knight_Cape'],
        {'idle': ('Idle', 12), 'walk': ('Walking_A', 18), 'attack': ('1H_Melee_Attack_Slice_Diagonal', 14), 'hit': ('Hit_A', 6),
         'death': ('Death_A', 14)},
        recolour=HEARTH_WARM),
    'hedge_archer': _spec(
        'Rogue_Hooded', ['2H_Crossbow', 'Rogue_Cape'],
        {'idle': ('2H_Ranged_Aiming', 12), 'walk': ('Walking_B', 18), 'attack': ('2H_Ranged_Shoot', 14), 'hit': ('Hit_B', 6),
         'death': ('Death_A', 14)},
        recolour=HEARTH_WARM),
    'pike_guard': _spec(
        'Knight', ['Rectangle_Shield', 'Knight_Helmet', 'Knight_Cape'],
        {'idle': ('Blocking', 12), 'walk': ('Walking_A', 18), 'attack': ('1H_Melee_Attack_Stab', 16), 'hit': ('Block_Hit', 6),
         'death': ('Death_A', 14)},
        props=[('pike', 'hand.r')], recolour=HEARTH_WARM, frame=(330, 210), anchor=(130, 194)),
    'firepot_thrower': _spec(
        'Barbarian', ['Barbarian_Hat', 'Barbarian_Cape'],
        {'idle': ('Unarmed_Idle', 12), 'walk': ('Walking_A', 18), 'attack': ('Throw', 16), 'hit': ('Hit_A', 6),
         'death': ('Death_A', 14)},
        props=[('firepot', 'hand.r')], recolour=HEARTH_WARM),
    'ward_acolyte': _spec(
        'Rogue_Hooded', ['Rogue_Cape'],
        {'idle': ('Blocking', 12), 'walk': ('Walking_A', 18), 'attack': ('1H_Melee_Attack_Chop', 14), 'hit': ('Block_Hit', 6),
         'death': ('Death_A', 14)},
        weapons=[('adventurers', 'sword_1handed', 'hand.r'), ('adventurers', 'shield_badge_color', 'shield.l')],
        recolour=ARCANE),
    'battlemage': _spec(
        'Mage', ['2H_Staff', 'Mage_Hat', 'Mage_Cape'],
        {'idle': ('Idle', 12), 'walk': ('Walking_B', 18), 'attack': ('Spellcast_Shoot', 14), 'hit': ('Hit_A', 6),
         'death': ('Death_A', 14)},
        recolour=[_rule(0.4, 0.55, tol=0.1)], frame=(260, 220), anchor=(122, 204), team_parts=('Cape', 'Hat')),
    'hexer': _spec(
        'Skeleton_Mage', ['Skeleton_Mage_Hat'],
        {'idle': ('Idle', 12), 'walk': ('Walking_C', 20), 'attack': ('Spellcast_Shoot', 14), 'hit': ('Hit_B', 6),
         'death': ('Death_A', 14)},
        weapons=[('skeletons', 'Skeleton_Staff', 'hand.r')], recolour=[_rule(0.0, 0.8, tol=0.06)],
        frame=(260, 220), anchor=(122, 204), team_parts=('Hat',)),
    'spellblade': _spec(
        'Rogue', ['Rogue_Cape', 'Knife_Offhand'],
        {'idle': ('Idle', 12), 'walk': ('Running_A', 16), 'attack': ('Dualwield_Melee_Attack_Slice', 14), 'hit': ('Hit_A', 6),
         'death': ('Death_A', 14)},
        weapons=[('adventurers', 'sword_1handed', 'hand.r')], recolour=ARCANE),
    'spirit_shaman': _spec(
        'Mage', ['2H_Staff', 'Mage_Cape'],
        {'idle': ('Idle', 12), 'walk': ('Walking_B', 18), 'attack': ('Spellcast_Raise', 16), 'hit': ('Hit_B', 6),
         'death': ('Death_A', 14)},
        gear=antlers, recolour=BEAST, frame=(260, 220), anchor=(122, 204), hide=['Mage_Hat']),
    'rune_gunner': _spec(
        'Barbarian', ['Barbarian_Hat', 'Barbarian_Cape'],
        {'idle': ('2H_Ranged_Aiming', 12), 'walk': ('Walking_A', 18), 'attack': ('2H_Ranged_Shoot', 14), 'hit': ('Hit_A', 6),
         'death': ('Death_A', 14)},
        props=[('rune_rifle', 'hand.r')], recolour=RUNEFORGE),
    'siege_artificer': _spec(
        'Knight', ['Knight_Cape', 'Knight_Helmet'],
        {'idle': ('Unarmed_Idle', 12), 'walk': ('Walking_A', 18), 'attack': ('Throw', 16), 'hit': ('Hit_A', 6),
         'death': ('Death_A', 14)},
        props=[('rune_bomb', 'hand.r')], recolour=RUNEFORGE),
    'portal_knight': _spec(
        'Knight', ['2H_Sword', 'Knight_Helmet', 'Knight_Cape'],
        {'idle': ('2H_Melee_Idle', 12), 'walk': ('Walking_A', 18), 'attack': ('2H_Melee_Attack_Slice', 14), 'hit': ('Hit_A', 6),
         'death': ('Death_A', 14)},
        recolour=ASTRAL, frame=(300, 230), anchor=(130, 212)),
    'starcaller': _spec(
        'Mage', ['2H_Staff', 'Mage_Cape'],
        {'idle': ('Idle', 12), 'walk': ('Walking_B', 18), 'attack': ('Spellcast_Raise', 16), 'hit': ('Hit_B', 6),
         'death': ('Death_A', 14)},
        gear=star_crown, recolour=ASTRAL, frame=(260, 230), anchor=(122, 212), hide=['Mage_Hat']),
    'void_reaper': _spec(
        'Skeleton_Rogue', ['Skeleton_Rogue_Hood', 'Skeleton_Rogue_Cape'],
        {'idle': ('2H_Melee_Idle', 12), 'walk': ('Running_A', 16), 'attack': ('2H_Melee_Attack_Slice', 14), 'hit': ('Hit_A', 6),
         'death': ('Death_A', 14)},
        props=[('scythe', 'hand.r')], recolour=[_rule(0.0, 0.76, tol=0.06, val_mul=0.8)], frame=(320, 240), anchor=(140, 222),
        team_parts=('Cape', 'Hood')),
}

PROPS = {'pike': pike, 'firepot': firepot, 'scythe': scythe, 'rune_rifle': rune_rifle, 'rune_bomb': rune_bomb}

for _uid, _spec_value in UNITS.items():
    _spec_value['age'] = AGE_OF[_uid]
