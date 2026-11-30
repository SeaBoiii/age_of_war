"""
Units built from AI-generated, auto-rigged 3D models (Higgsfield / Meshy image-to-3D with humanoid rigging).

The textured, rigged GLBs and their animation clips are downloaded to assets-build/gen/ (see
scripts/assets/generated_manifest.json for provenance and URLs). build_units.py renders them through the
same pipeline as the KayKit units: sampled clips, a team pennant, a 1.5x render scale and portraits.
"""

from units.kaykit_units import BEAST

UNITS = {
    # Quaternius wolf (CC0, Poly Pizza) ridden by a KayKit Barbarian (CC0): the wolf runs the clips; the rider stays
    # seated (Sit_Chair_Pose legs) and plays upper-body clips in step with it.
    'wolf_rider': {
        'kaykit': True, 'age': 'beast', 'source': 'Quaternius wolf (CC0, Poly Pizza) ridden by a KayKit Barbarian (CC0)',
        'generated': {'dir': 'polypizza', 'base': 'wolf.glb', 'clips': [], 'bones': 'wolf'},
        'rider': {'character': 'Barbarian', 'keep': ['Barbarian_Hat', 'Barbarian_Cape', '1H_Axe'], 'height': 0.72, 'mount_height': 0.72,
                  'seat': 'Sit_Chair_Pose', 'seat_offset': (0.0, 0.0, 0.05), 'recolour': BEAST,
                  'clips': {'idle': ('Sit_Chair_Idle', 0.0, 1.0), 'walk': ('Sit_Chair_Idle', 0.0, 0.4),
                            'attack': ('1H_Melee_Attack_Chop', 0.0, 1.0), 'hit': ('Hit_A', 0.0, 1.0), 'death': ('Hit_B', 0.0, 1.0)}},
        'clips': {'idle': ('Idle', 14, 0.0, 0.5), 'walk': ('Gallop', 12), 'attack': ('Attack', 14), 'hit': ('Idle_HitReact_Left', 6),
                  'death': ('Death', 16)},
        'height_scale': 1.15,
        'frame': (380, 270), 'anchor': (190, 250), 'team': True, 'portrait': {},
    },
    # "Animated Dragon Three Motion Loops" by LasquetiSpice (CC-BY 4.0, Sketchfab): a textured two-legged wyvern with one
    # slow flap loop (~80 frames). Attack, hit and death are whole-body overlays on that loop: a rearing dive-bite, a
    # knock-back and a tumbling fall. It is sized by length (its spread wings would otherwise set the height).
    'wyvern_skirmisher': {
        'kaykit': True, 'age': 'beast', 'source': '"Animated Dragon Three Motion Loops" by LasquetiSpice (CC-BY 4.0, Sketchfab)',
        'generated': {'dir': 'sketchfab', 'base': 'wyvern.glb', 'clips': [], 'bones': 'wyvern'},
        'fit_length': 2.4, 'pin': 'hips', 'pin_z': 0.0, 'pennant': False, 'lights': (4.6, 1.5, 2.8), 'world_strength': 0.75,
        'clips': {'idle': ('Flying', 14, 0.0, 0.254), 'walk': ('Flying', 14, 0.0, 0.254), 'attack': ('Flying', 14, 0.254, 0.508),
                  'hit': ('Flying', 6, 0.0, 0.08), 'death': ('Flying', 16, 0.0, 0.14)},
        'impact': 0.254 + 0.6 * 0.254,
        'walk_fps': 12,
        'overlays': {
            'attack': [(0.0, 0, 0, 0, 0), (0.35, -0.18, 0.2, -18, 0), (0.6, 0.55, -0.35, 26, 0), (1.0, 0, 0, 0, 0)],
            'hit': [(0.0, 0, 0, 0, 0), (0.35, -0.25, 0.06, -14, 10), (1.0, 0, 0, 0, 0)],
            'death': [(0.0, 0, 0, 0, 0), (0.25, -0.05, 0.1, -22, 25), (0.6, 0.15, -0.45, 50, 80), (1.0, 0.3, -0.85, 80, 110)],
        },
        'frame': (520, 460), 'anchor': (260, 260), 'team': False, 'portrait': {'center_z': 0.2, 'scale': 4.2, 'extra_turn': 0},
    },
    # Tripo H3.1 image-to-3D mesh (decimated to 40k faces and turned to face forward), rigged with Meshy clips. There is no
    # separate idle clip: idle is the guard beat at the start of the fighting walk, and the hit flinch is the first
    # recoil of the fall.
    'militia_swordsman': {
        'kaykit': True, 'age': 'hearth', 'source': 'Generated militia swordsman (Higgsfield: Tripo image-to-3D, Meshy rig)',
        'generated': {'base': 'swordsman_model.glb', 'clips': ['swordsman_attack.glb', 'swordsman_death.glb']},
        'clips': {'idle': ('Walk_Fight_Forward', 10, 0.0, 0.08), 'walk': ('Walk_Fight_Forward', 18),
                  'attack': ('Right_Hand_Sword_Slash', 14), 'hit': ('dying_backwards', 6, 0.0, 0.1),
                  'death': ('dying_backwards', 16)},
        'frame': (270, 215), 'anchor': (145, 196), 'team': False, 'portrait': {},
    },
    'treant': {
        'kaykit': True, 'age': 'beast', 'source': 'Generated treant (Higgsfield image-to-3D, Meshy rig)',
        'generated': {'base': 'treant_model.glb', 'clips': ['treant_attack.glb', 'treant_death.glb', 'treant_idle.glb']},
        'clips': {'idle': ('Idle', 14, 0.0, 0.5), 'walk': ('Walk_Fight_Forward', 18), 'attack': ('Heavy_Hammer_Swing', 16),
                  'hit': ('Idle', 6, 0.0, 0.08), 'death': ('Shot_and_Fall_Forward', 16)},
        'frame': (340, 300), 'anchor': (150, 252), 'team': False, 'portrait': {},
    },
    'runic_golem': {
        'kaykit': True, 'age': 'runeforge', 'source': 'Generated runic golem (Higgsfield image-to-3D, Meshy rig)',
        'generated': {'base': 'golem_model.glb', 'clips': ['golem_attack.glb', 'golem_death.glb', 'golem_idle.glb']},
        'clips': {'idle': ('Idle', 14, 0.0, 0.5), 'walk': ('Walk_Fight_Forward', 18), 'attack': ('Right_Uppercut_from_Guard', 14),
                  'hit': ('Idle', 6, 0.0, 0.08), 'death': ('Shot_and_Fall_Forward', 16)},
        'frame': (340, 290), 'anchor': (150, 242), 'team': False, 'portrait': {},
    },
}
