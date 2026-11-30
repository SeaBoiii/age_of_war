"""
Units built from AI-generated, auto-rigged 3D models (Higgsfield / Meshy image-to-3D with humanoid rigging).

The textured, rigged GLBs and their animation clips are downloaded to assets-build/gen/ (see
scripts/assets/generated_manifest.json for provenance and URLs). build_units.py renders them through the
same pipeline as the KayKit units: sampled clips, a team pennant, a 1.5x render scale and portraits.
"""

UNITS = {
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
