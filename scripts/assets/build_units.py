"""
Build animated unit sprite atlases + portraits from procedural Blender scenes.

Usage (from the repository root):
  blender -b --factory-startup -P scripts/assets/build_units.py -- --unit militia_swordsman
  blender -b --factory-startup -P scripts/assets/build_units.py -- --all
  blender -b --factory-startup -P scripts/assets/build_units.py -- --unit hedge_archer --preview

Outputs:
  public/assets/atlases/units/<unit>.webp + .json   (Phaser JSON-hash atlas, frames '<anim>_<nn>' + '<anim>_<nn>_team')
  public/assets/ui/portraits/<unit>.webp            (card / codex portrait)
  assets-source/blender/units/<unit>.blend           (source scene, animation baked on the timeline)
"""

import os
import sys
import math
import shutil
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import bpy  # noqa: E402
from lib import aow  # noqa: E402


def load_registry():
    registry = {}
    import importlib
    for module_name in ('units.hearth', 'units.arcane', 'units.beast', 'units.runeforge', 'units.astral', 'units.vanguard'):
        try:
            module = importlib.import_module(module_name)
        except ModuleNotFoundError:
            continue
        registry.update(module.UNITS)
    return registry


def build_unit(unit_id, spec, preview=False, skip_portrait=False):
    root = aow.repo_root()
    tmp = os.path.join(root, 'assets-build', 'tmp', unit_id)
    if os.path.isdir(tmp):
        shutil.rmtree(tmp)
    os.makedirs(tmp, exist_ok=True)

    started = time.time()
    aow.reset_scene()
    width, height = spec['frame']
    anchor = spec['anchor']
    aow.setup_render(width, height, samples=spec.get('samples', 20))
    aow.setup_world(spec.get('world', (0.5, 0.55, 0.65)), spec.get('world_strength', 0.6))
    aow.setup_studio_lights()
    aow.setup_camera(width, height, anchor_px=anchor)

    character = spec['build']()
    animations = spec['anims']()
    frame_map, meta = aow.bake_animations(character.rig, animations, spec.get('frame_hook'))

    frames = [f for (f, _, _) in frame_map]
    if preview:
        wanted = []
        seen = set()
        for (f, name, i) in frame_map:
            if name not in seen or (name == 'attack' and meta['attack'].get('impact') == i):
                wanted.append(f)
                seen.add(name)
        frames = wanted

    base_paths = aow.render_frames(tmp, 'base', frames)
    team_paths = []
    if aow.scene_has_team_material():
        aow.set_team_pass(True)
        team_paths = aow.render_frames(tmp, 'team', frames)
        aow.set_team_pass(False)

    names = []
    lookup = {f: (name, i) for (f, name, i) in frame_map}
    for f in frames:
        name, i = lookup[f]
        names.append(f'{name}_{i:02d}')

    out_dir = os.path.join(root, 'public', 'assets', 'atlases', 'units')
    suffix = '_preview' if preview else ''
    atlas_shape = aow.build_sprite_atlas(
        base_paths, team_paths, names,
        os.path.join(out_dir, unit_id + suffix + '.webp'),
        os.path.join(out_dir, unit_id + suffix + '.json'),
        (width, height), anchor,
        extra_meta={'unit': unit_id, 'anims': meta, 'pxPerMetre': aow.PX_PER_M, 'hasTeam': bool(team_paths)},
    )

    if not skip_portrait and not preview:
        render_portrait(unit_id, spec, character, os.path.join(root, 'public', 'assets', 'ui', 'portraits', unit_id + '.webp'))

    if not preview:
        aow.save_blend(os.path.join(root, 'assets-source', 'blender', 'units', unit_id + '.blend'))
    print(f'[build_units] {unit_id}: {len(frames)} frames, atlas {atlas_shape[1]}x{atlas_shape[0]} in {time.time() - started:.1f}s')


def render_portrait(unit_id, spec, character, out_path):
    p = spec.get('portrait', {})
    scene = bpy.context.scene
    scene.frame_set(1)
    root = character.rig.root
    root.rotation_euler = (0, 0, math.radians(p.get('turn', -40)))
    size = 256
    aow.setup_render(size, size, samples=32)
    cam = scene.camera
    cam.data.ortho_scale = p.get('scale', 1.2)
    cam.data.shift_x = 0
    cam.data.shift_y = 0
    elev = math.radians(8)
    distance = 60.0
    cz = p.get('center_z', 1.4)
    cx = p.get('center_x', 0.05)
    cam.rotation_euler = (math.pi / 2 - elev, 0, 0)
    cam.location = (cx, -distance * math.cos(elev), cz + distance * math.sin(elev))
    for obj in bpy.data.objects:
        if obj.name.startswith('ContactShadow'):
            obj.hide_render = True
    tmp_path = os.path.join(aow.repo_root(), 'assets-build', 'tmp', unit_id, 'portrait.png')
    aow.render_still(tmp_path)
    arr = aow.load_rgba(tmp_path)
    arr = aow.add_outline(arr, radius=1.5)
    aow.save_rgba(arr, out_path, 'WEBP', 90)
    # Team-colour layer for the portrait (lets the UI tint banners/tabards).
    if aow.scene_has_team_material():
        aow.set_team_pass(True)
        team_tmp = tmp_path.replace('portrait.png', 'portrait_team.png')
        aow.render_still(team_tmp)
        aow.set_team_pass(False)
        aow.save_rgba(aow.load_rgba(team_tmp), out_path.replace('.webp', '_team.webp'), 'WEBP', 90)
    root.rotation_euler = (0, 0, math.radians(-26))


def main():
    args = aow.parse_args(sys.argv)
    registry = load_registry()
    if args.get('all'):
        targets = list(registry.keys())
    elif args.get('age'):
        targets = [k for k in registry if registry[k].get('age') == args['age']] or list(registry.keys())
    else:
        targets = [u for u in str(args.get('unit', '')).split(',') if u]
    if not targets:
        print('No unit selected. Use --unit <id>[,<id>] or --all. Known:', ', '.join(registry))
        return
    for unit_id in targets:
        if unit_id not in registry:
            print('Unknown unit', unit_id)
            continue
        build_unit(unit_id, registry[unit_id], preview=bool(args.get('preview')), skip_portrait=bool(args.get('skip-portrait')))


if __name__ == '__main__':
    main()
