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
from mathutils import Vector  # noqa: E402
from lib import aow  # noqa: E402


def load_registry():
    registry = {}
    import importlib
    for module_name in ('units.hearth', 'units.arcane', 'units.beast', 'units.runeforge', 'units.astral', 'units.vanguard',
                        'units.kaykit_units', 'units.generated_units'):
        try:
            module = importlib.import_module(module_name)
        except ModuleNotFoundError:
            continue
        registry.update(module.UNITS)
    return registry


KAYKIT_RENDER_SCALE = 1.5  # KayKit units render at 1.5x pixels per metre and draw at 2/3 size (crisper)
CLIP_ORDER = ('idle', 'walk', 'attack', 'hit', 'death')


def kaykit_look():
    """AgX with a medium-high contrast look gives KayKit's soft gradients more depth than 'Standard'."""
    vs = bpy.context.scene.view_settings
    try:
        vs.view_transform = 'AgX'
        vs.look = 'AgX - Medium High Contrast'
    except TypeError:
        pass


def unit_config(unit_id):
    import json
    path = os.path.join(aow.repo_root(), 'src', 'game', 'config', 'gameConfig.json')
    with open(path, encoding='utf-8') as fh:
        config = json.load(fh)
    for age in config['ages']:
        for unit in age['units']:
            if unit['id'] == unit_id:
                return unit
    raise KeyError(unit_id)


def build_kaykit_unit(unit_id, spec, preview=False, skip_portrait=False):
    from lib import kaykit, paintedunit
    from units import kaykit_units

    root = aow.repo_root()
    tmp = os.path.join(root, 'assets-build', 'tmp', unit_id)
    if os.path.isdir(tmp):
        shutil.rmtree(tmp)
    os.makedirs(tmp, exist_ok=True)
    started = time.time()
    cfg = unit_config(unit_id)
    rs = KAYKIT_RENDER_SCALE
    aow.reset_scene()
    width, height = (int(round(v * rs)) for v in spec['frame'])
    anchor = tuple(int(round(v * rs)) for v in spec['anchor'])
    aow.setup_render(width, height, samples=spec.get('samples', 24))
    kaykit_look()
    aow.setup_world(spec.get('world', (0.5, 0.55, 0.65)), spec.get('world_strength', 0.45))
    key, fill, rim = spec.get('lights', (3.0, 0.6, 2.0))
    aow.setup_studio_lights(key=key, fill=fill, rim=rim)
    aow.setup_camera(width, height, anchor_px=anchor, px_per_m=aow.PX_PER_M * rs)

    height_m = cfg['heightPx'] / aow.PX_PER_M * spec.get('height_scale', 1.0)
    rider = None
    if spec.get('generated'):
        gen_spec = spec['generated']
        gen = os.path.join(root, 'assets-build', gen_spec.get('dir', 'gen'))
        body_m = height_m * spec.get('rider', {}).get('mount_height', 1.0)
        char = kaykit.load_generated(os.path.join(gen, gen_spec['base']), [os.path.join(gen, f) for f in gen_spec['clips']], body_m,
                                     bones=gen_spec.get('bones', 'generated'))
        if spec.get('fit_length'):
            # Size by the longest horizontal extent (spread wings or tail), not by height.
            kaykit.set_action(char, spec['clips']['idle'][0], 0)
            bpy.context.view_layer.update()
            pts = [o.matrix_world @ Vector(c) for o in char.meshes for c in o.bound_box]
            extent = max(max(p.x for p in pts) - min(p.x for p in pts), max(p.y for p in pts) - min(p.y for p in pts))
            char.holder.scale = char.holder.scale * (spec['fit_length'] * height_m / max(1e-6, extent))
        if spec.get('lift'):
            # Flyers are anchored at their airborne position: raise the body so its middle sits on the anchor.
            char.holder.location.z += spec['lift'] * height_m
        if spec.get('rider'):
            rider = mount_rider(kaykit, char, spec['rider'], unit_id, height_m)
        elif spec.get('pennant', True):
            kaykit.back_pennant(char, unit_id, height_m * spec.get('pennant_scale', 1.0))
    elif paintedunit.available(unit_id):
        # Body reconstructed from a Codex-painted T-pose concept, skinned on the unit's KayKit skeleton; its blue cloth
        # is the faction-colour layer.
        char = paintedunit.load(unit_id, spec, height_m)
        spec = dict(spec, source=f'Painted {unit_id} (Codex concept, SAM 3 mesh) on the KayKit {spec["character"]} skeleton (CC0)')
    else:
        char = kaykit.load(spec['character'], keep=spec['keep'], hide=spec['hide'], height_m=height_m)
        for pack, weapon, socket in spec['weapons']:
            kaykit.attach_weapon(char, pack, weapon, socket)
        for prop, socket in spec['props']:
            kaykit.attach(char, kaykit_units.PROPS[prop](), socket)
        if spec.get('gear'):
            spec['gear'](char)
        if spec.get('pennant'):
            kaykit.pennant(char, unit_id)
        team_rule = kaykit.cape_team_rule(char) if spec.get('team') else None
        kaykit.recolour(char, spec['recolour'], team_rule=team_rule, tag=unit_id, team_parts=spec.get('team_parts', ('Cape', 'Cloak')))
    width_m = cfg.get('bodyWidth', 40) / aow.PX_PER_M
    aow.ground_shadow(max(0.3, width_m * 0.6), max(0.16, width_m * 0.32))

    clips = {}
    for name in CLIP_ORDER:
        entry = spec['clips'][name]
        action, frames = entry[0], entry[1]
        start = entry[2] if len(entry) > 2 else 0.0
        end = entry[3] if len(entry) > 3 else 1.0
        if name == 'walk':
            fps = spec.get('walk_fps') or kaykit.walk_fps(char, action, frames, cfg['speed'] or 60)
            clips[name] = kaykit.clip(char, action, frames, loop=True, start=start, end=end, fps=fps)
        elif name == 'attack':
            impact = spec.get('impact') or kaykit.auto_impact(char, action, start, end)
            clips[name] = kaykit.clip(char, action, frames, start=start, end=end, impact=impact)
        elif name == 'idle':
            seconds = kaykit.action_length(char, action) / kaykit.SOURCE_FPS * (end - start)
            clips[name] = kaykit.clip(char, action, frames, loop=True, start=start, end=end, fps=frames / max(0.6, seconds))
        else:
            clips[name] = kaykit.clip(char, action, frames, start=start, end=end)

    sequence = []
    for name in CLIP_ORDER:
        c = clips[name]
        for i, sample in enumerate(c['samples']):
            sequence.append((name, i, c['action'], sample))
    if preview:
        sequence = [s for s in sequence if s[1] == 0 or (s[0] == 'attack' and s[1] == clips['attack']['impact'])]

    def pose_rider(name, action, sample):
        if rider is None:
            return
        entry = spec['clips'][name]
        start = entry[2] if len(entry) > 2 else 0.0
        end = entry[3] if len(entry) > 3 else 1.0
        length = kaykit.action_length(char, action)
        t = (sample - start * length) / max(1e-6, (end - start) * length)
        r_action, r_start, r_end = spec['rider']['clips'][name]
        r_len = kaykit.action_length(rider, r_action)
        kaykit.freeze_rider(rider, r_action, r_len * (r_start + (r_end - r_start) * min(1.0, max(0.0, t))), rider.seated)

    base_loc = char.holder.location.copy()
    base_rot = char.holder.rotation_euler.copy()

    pin_bone = spec.get('pin')
    pin_target = Vector((0.0, 0.0, spec.get('pin_z', 0.0) * height_m))

    def apply_overlay(name, i):
        """Place the body for the current frame (call after set_action). With 'pin', the named bone is held on the anchor,
        cancelling root motion baked into the clip. 'overlays' layer whole-body motion (lunges, knock-backs, falls) for rigs
        that lack those clips: keys (t, forward, up, pitch deg nose-down, roll deg), distances in unit heights, eased."""
        fwd = up = pitch = roll = 0.0
        keys = spec.get('overlays', {}).get(name) if name else None
        if keys:
            n = len(clips[name]['samples'])
            t = i / max(1, n - 1)
            a = max((key for key in keys if key[0] <= t), key=lambda key: key[0])
            b = min((key for key in keys if key[0] >= t), key=lambda key: key[0])
            f = 0.0 if b[0] == a[0] else (t - a[0]) / (b[0] - a[0])
            f = f * f * (3 - 2 * f)
            fwd, up, pitch, roll = (a[j] + (b[j] - a[j]) * f for j in range(1, 5))
        yaw = base_rot[2]
        char.holder.rotation_euler = (base_rot[0] + math.radians(pitch), base_rot[1] + math.radians(roll), yaw)
        char.holder.location = base_loc
        if pin_bone:
            bpy.context.view_layer.update()
            char.holder.location = base_loc + (pin_target - char.bone_world(char.bones[pin_bone]))
        forward = Vector((math.sin(yaw), -math.cos(yaw), 0.0))
        char.holder.location = char.holder.location + forward * fwd * height_m + Vector((0, 0, up * height_m))

    def render_pass(prefix):
        paths = []
        for k, (name, i, action, sample) in enumerate(sequence):
            pose_rider(name, action, sample)
            kaykit.set_action(char, action, sample)
            apply_overlay(name, i)
            path = os.path.join(tmp, f'{prefix}_{k:04d}.png')
            aow.render_still(path)
            paths.append(path)
        return paths

    base_paths = render_pass('base')
    char.holder.location = base_loc
    char.holder.rotation_euler = base_rot
    team_paths = []
    if aow.scene_has_team_material():
        aow.set_team_pass(True)
        team_paths = render_pass('team')
        aow.set_team_pass(False)
        char.holder.location = base_loc
        char.holder.rotation_euler = base_rot
    names = [f'{name}_{i:02d}' for (name, i, _, _) in sequence]
    meta = {name: {'frames': len(clips[name]['samples']), 'fps': clips[name]['fps'], 'loop': clips[name]['loop'],
                   'impact': clips[name]['impact']} for name in CLIP_ORDER}

    out_dir = os.path.join(root, 'public', 'assets', 'atlases', 'units')
    suffix = '_preview' if preview else ''
    atlas_shape = aow.build_sprite_atlas(
        base_paths, team_paths, names,
        os.path.join(out_dir, unit_id + suffix + '.webp'),
        os.path.join(out_dir, unit_id + suffix + '.json'),
        (width, height), anchor,
        extra_meta={'unit': unit_id, 'anims': meta, 'pxPerMetre': aow.PX_PER_M * rs, 'renderScale': rs,
                    'hasTeam': bool(team_paths),
                    'source': spec.get('source') or ('KayKit ' + spec['character'] + ' (CC0, Kay Lousberg)')},
    )
    if not skip_portrait and not preview:
        kaykit.set_action(char, spec['clips']['idle'][0], 0)
        apply_overlay(None, 0)
        render_kaykit_portrait(unit_id, char, height_m, os.path.join(root, 'public', 'assets', 'ui', 'portraits', unit_id + '.webp'), spec)
    if not preview:
        aow.save_blend(os.path.join(root, 'assets-source', 'blender', 'units', unit_id + '.blend'))
    print(f'[build_units] {unit_id}: {spec.get("source") or "KayKit " + spec["character"]}, {len(sequence)} frames, atlas {atlas_shape[1]}x{atlas_shape[0]} in {time.time() - started:.1f}s')


def mount_rider(kaykit, mount, r, unit_id, height_m):
    """Seat a KayKit character on a creature's back bone: a fixed seated lower body, upper-body clips per animation."""
    from units import kaykit_units
    rider = kaykit.load(r['character'], keep=r['keep'], hide=r.get('hide', ()), height_m=height_m * r['height'])
    for pack, weapon, socket in r.get('weapons', ()):
        kaykit.attach_weapon(rider, pack, weapon, socket)
    team_rule = kaykit.cape_team_rule(rider)
    kaykit.recolour(rider, r.get('recolour', ()), team_rule=team_rule, tag=unit_id + '_rider', team_parts=('Cape', 'Cloak'))
    kaykit.set_action(rider, r['seat'], r.get('seat_frame', 0))
    bpy.context.view_layer.update()
    rider.seated = kaykit.capture_pose(rider)
    # Put the rider's hips on the saddle point above the mount's back bone.
    idle = mount.actions[next(k for k in mount.actions if 'Idle' in k)].name
    kaykit.set_action(mount, next(k for k in mount.actions if mount.actions[k].name == idle), 0)
    bpy.context.view_layer.update()
    back = mount.bone_world(mount.bones['back'])
    hips = rider.bone_world(rider.bones['hips'])
    rider.holder.location += back - hips + Vector(r.get('seat_offset', (0.0, 0.0, 0.18))) * height_m
    kaykit.attach_world(mount, rider.holder, 'back')
    for o in rider.meshes:
        if o not in mount.meshes:
            mount.meshes.append(o)
    return rider


def render_kaykit_portrait(unit_id, char, height_m, out_path, spec):
    from lib import kaykit
    p = spec.get('portrait', {})
    scene = bpy.context.scene
    kaykit.set_action(char, spec['clips']['idle'][0], 0)
    char.holder.rotation_euler = (0, 0, math.radians(kaykit.FACING_DEG - p.get('extra_turn', 22)))
    size = 256
    aow.setup_render(size, size, samples=40)
    kaykit_look()
    cam = scene.camera
    cam.data.ortho_scale = p.get('scale', height_m * 0.82)
    cam.data.shift_x = 0
    cam.data.shift_y = 0
    elev = math.radians(8)
    distance = 60.0
    cz = p.get('center_z', height_m * 0.66)
    cam.rotation_euler = (math.pi / 2 - elev, 0, 0)
    cam.location = (p.get('center_x', 0.0), -distance * math.cos(elev), cz + distance * math.sin(elev))
    for obj in bpy.data.objects:
        if obj.name.startswith('ContactShadow') or obj.name.startswith('Pennant'):
            obj.hide_render = True
    # Card portraits show the player's colours: tint the neutral team parts royal blue for this render.
    tinted = []
    for mat in bpy.data.materials:
        if mat.get('aow_team') and mat.use_nodes:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bsdf is None:
                continue
            links = [l for l in mat.node_tree.links if l.to_socket == bsdf.inputs['Base Color']]
            src = links[0].from_socket if links else None
            for l in links:
                mat.node_tree.links.remove(l)
            old_color = tuple(bsdf.inputs['Base Color'].default_value)
            bsdf.inputs['Base Color'].default_value = (0.07, 0.2, 0.7, 1.0)
            tinted.append((mat, bsdf, src, old_color))
    tmp_path = os.path.join(aow.repo_root(), 'assets-build', 'tmp', unit_id, 'portrait.png')
    aow.render_still(tmp_path)
    for mat, bsdf, src, old_color in tinted:
        bsdf.inputs['Base Color'].default_value = old_color
        if src is not None:
            mat.node_tree.links.new(src, bsdf.inputs['Base Color'])
    arr = aow.add_outline(aow.load_rgba(tmp_path), radius=1.5)
    aow.save_rgba(arr, out_path, 'WEBP', 90)
    if aow.scene_has_team_material():
        aow.set_team_pass(True)
        team_tmp = tmp_path.replace('portrait.png', 'portrait_team.png')
        aow.render_still(team_tmp)
        aow.set_team_pass(False)
        aow.save_rgba(aow.load_rgba(team_tmp), out_path.replace('.webp', '_team.webp'), 'WEBP', 90)
    char.holder.rotation_euler = (0, 0, math.radians(kaykit.FACING_DEG))


def build_unit(unit_id, spec, preview=False, skip_portrait=False):
    if spec.get('kaykit'):
        return build_kaykit_unit(unit_id, spec, preview, skip_portrait)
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
