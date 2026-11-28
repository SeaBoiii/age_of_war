"""
Render layered parallax battlefields + animatable environment props for each age.

  blender -b --factory-startup -P scripts/assets/build_environments.py -- --age hearth
  blender -b --factory-startup -P scripts/assets/build_environments.py -- --all

Each age module (scripts/assets/environments/<age>.py) exposes LAYERS and PROPS:
  LAYERS: list of {name, size:(w,h), anchor:(x,y), px_per_m, build(), opaque?, world_y, scroll, lights?, world?}
          world_y = game-world y of the anchor row (the layer's ground line); scroll = parallax scroll factor
  PROPS:  list of {name, size, anchor, px_per_m, build()}
Output: public/assets/environments/<age>/<layer>.webp, props atlas <age>/props.webp/json, and layers.json
"""
import os
import sys
import json
import time
import importlib

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from lib import aow  # noqa: E402

AGES = ['hearth', 'arcane', 'beast', 'runeforge', 'astral']


def setup(spec, defaults):
    aow.reset_scene()
    w, h = spec['size']
    opaque = spec.get('opaque', False)
    aow.setup_render(w, h, samples=spec.get('samples', 24), transparent=not opaque)
    world = spec.get('world', defaults.get('world', (0.6, 0.68, 0.8)))
    aow.setup_world(world, spec.get('world_strength', defaults.get('world_strength', 0.7)))
    lights = spec.get('lights', defaults.get('lights'))
    if lights:
        lights()
    else:
        aow.setup_studio_lights(key=3.2, fill=0.8, rim=1.2)
    aow.setup_camera(w, h, anchor_px=spec['anchor'], px_per_m=spec.get('px_per_m', aow.PX_PER_M),
                     elevation_deg=spec.get('elevation', aow.CAMERA_ELEVATION_DEG))


def build_age(age):
    module = importlib.import_module('environments.' + age)
    root = aow.repo_root()
    tmp = os.path.join(root, 'assets-build', 'tmp', 'env', age)
    out_dir = os.path.join(root, 'public', 'assets', 'environments', age)
    os.makedirs(tmp, exist_ok=True)
    os.makedirs(out_dir, exist_ok=True)
    started = time.time()
    defaults = getattr(module, 'DEFAULTS', {})
    manifest = {'age': age, 'layers': [], 'props': {}, 'points': {}, 'palette': getattr(module, 'PALETTE', {})}

    for spec in module.LAYERS:
        setup(spec, defaults)
        points = spec['build']() or {}
        path = aow.render_still(os.path.join(tmp, spec['name'] + '.png'))
        w, h = spec['size']
        for key, world_point in points.items():
            px = aow.project_to_frame(world_point, w, h)
            manifest['points'][f"{spec['name']}.{key}"] = {'x': px[0], 'y': px[1]}
        arr = aow.load_rgba(path)
        if spec.get('opaque'):
            arr[:, :, 3] = 1.0
        fmt_quality = spec.get('quality', 86)
        aow.save_rgba(arr, os.path.join(out_dir, spec['name'] + '.webp'), 'WEBP', fmt_quality)
        manifest['layers'].append({
            'name': spec['name'],
            'file': f"{spec['name']}.webp",
            'width': w,
            'height': h,
            'anchorX': spec['anchor'][0],
            'anchorY': spec['anchor'][1],
            'worldY': spec['world_y'],
            'scroll': spec.get('scroll', 1.0),
            'displayScale': spec.get('display_scale', 1.0),
            'depth': spec.get('depth', 0),
        })
        if spec.get('save_blend'):
            aow.save_blend(os.path.join(root, 'assets-source', 'blender', 'environments', f"{age}_{spec['name']}.blend"))

    items = []
    for spec in getattr(module, 'PROPS', []):
        setup(spec, defaults)
        spec['build']()
        path = aow.render_still(os.path.join(tmp, 'prop_' + spec['name'] + '.png'))
        items.append({'name': spec['name'], 'path': path, 'team_path': None, 'size': spec['size'], 'anchor': spec['anchor'],
                      'outline': spec.get('outline', False)})
        manifest['props'][spec['name']] = {'kind': spec.get('kind', 'static')}
    if items:
        aow.build_multi_atlas(items, os.path.join(out_dir, 'props.webp'), os.path.join(out_dir, 'props.json'), extra_meta={'age': age})

    with open(os.path.join(out_dir, 'layers.json'), 'w', encoding='utf-8') as fh:
        json.dump(manifest, fh, indent=1)
    print(f'[build_environments] {age}: {len(module.LAYERS)} layers, {len(items)} props in {time.time() - started:.1f}s')


def main():
    args = aow.parse_args(sys.argv)
    ages = AGES if args.get('all') else [a for a in str(args.get('age', 'hearth')).split(',') if a]
    for age in ages:
        try:
            importlib.import_module('environments.' + age)
        except ModuleNotFoundError:
            print('No environment module for', age)
            continue
        build_age(age)


if __name__ == '__main__':
    main()
