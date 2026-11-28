"""Helper executed inside a live Blender (via MCP) to build a unit for visual inspection.

exec(open(r'<repo>/scripts/assets/preview_live.py').read(), {'UNIT': 'militia_swordsman', 'ZOOM': 2.2})
"""
import sys
import importlib
import bpy

ROOT = r'C:\Users\seabo\Documents\GitHub\age_of_war\scripts\assets'
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)
for name in [m for m in list(sys.modules) if m == 'lib' or m.startswith('lib.') or m == 'units' or m.startswith('units.')]:
    del sys.modules[name]
from lib import aow  # noqa: E402

registry = {}
for module_name in ('units.hearth', 'units.arcane', 'units.beast', 'units.runeforge', 'units.astral'):
    try:
        registry.update(importlib.import_module(module_name).UNITS)
    except ModuleNotFoundError:
        pass

unit = globals().get('UNIT', 'militia_swordsman')
zoom = globals().get('ZOOM', 2.0)
spec = registry[unit]
aow.reset_scene()
w, h = spec['frame']
aow.setup_render(w * zoom, h * zoom, samples=12)
aow.setup_world(spec.get('world', (0.5, 0.55, 0.65)), spec.get('world_strength', 0.6))
aow.setup_studio_lights()
aow.setup_camera(w * zoom, h * zoom, anchor_px=(spec['anchor'][0] * zoom, spec['anchor'][1] * zoom), px_per_m=aow.PX_PER_M * zoom)
character = spec['build']()
frame_map, meta = aow.bake_animations(character.rig, spec['anims']())
PREVIEW = {'frames': frame_map, 'meta': meta}
starts = {}
for f, name, i in frame_map:
    starts.setdefault(name, f)
print('anim starts', starts, 'impact', meta.get('attack', {}).get('impact'))
