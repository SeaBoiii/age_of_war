"""
Render the 3D resource icons used across the UI (gold, Echo crystal, Echo shards, trophy).

  blender -b --factory-startup -P scripts/assets/build_icons.py
  blender -b --factory-startup -P scripts/assets/build_icons.py -- --icon gold

Output: public/assets/ui/icons/<name>.webp (128 x 128, transparent, with a dark outline).
"""
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import numpy as np  # noqa: E402
from lib import aow  # noqa: E402

RENDER_PX = 256
OUT_PX = 128
ELEVATION = 24.0


def coin(name, location, rotation=(0, 0, 0), radius=0.42, depth=0.11):
    gold = aow.make_material('icon_gold', '#ffc22e', rough=0.26, metal=1.0, kind='metal', variation=0.05, bump=0.08)
    rim = aow.make_material('icon_gold_rim', '#e09a16', rough=0.32, metal=1.0, kind='metal', variation=0.05, bump=0.1)
    body = aow.cylinder(name, radius, depth, location=location, rotation=rotation, material=rim, segments=48, bevel=0.025)
    face_z = depth / 2 + 0.004
    aow.cylinder(name + '_face', radius * 0.84, 0.012, location=(0, 0, face_z), material=gold, parent=body, segments=48, bevel=0.004)
    aow.cylinder(name + '_face_b', radius * 0.84, 0.012, location=(0, 0, -face_z), material=gold, parent=body, segments=48, bevel=0.004)
    aow.torus(name + '_ring', radius * 0.7, 0.018, location=(0, 0, face_z + 0.006), material=rim, parent=body, major_segments=48)
    # A raised four-point star stamped on the face.
    star = [(0, 0.2), (0.055, 0.055), (0.2, 0), (0.055, -0.055), (0, -0.2), (-0.055, -0.055), (-0.2, 0), (-0.055, 0.055)]
    s = aow.extrude_profile(name + '_star', star, 0.03, material=gold, parent=body, rotation=(math.pi / 2, 0, 0), bevel=0.006)
    s.location = (0, 0, face_z + 0.012)
    return body


def build_gold():
    for i in range(4):
        coin(f'stack_{i}', (-0.2, 0.12, -0.3 + i * 0.112), rotation=(0, 0, i * 0.4))
    for i in range(2):
        coin(f'stack2_{i}', (0.28, 0.22, -0.3 + i * 0.112), rotation=(0, 0, 0.8 + i * 0.5))
    coin('front', (0.1, -0.32, -0.08), rotation=(math.radians(62), 0, math.radians(-14)))


def build_echo():
    crystal = aow.make_material('icon_echo', '#1f9fe6', rough=0.12, metal=0.0, kind='magic', emission='#36c4ff',
                                emission_strength=0.55, variation=0.0, bump=0.0, coat=0.6)
    base = aow.make_material('icon_echo_base', '#3a4f7a', rough=0.55, kind='stone', variation=0.1, bump=0.2)

    def prism(name, h, r, loc, rot):
        obj = aow.cylinder(name, r, h, location=loc, rotation=rot, material=crystal, segments=6, bevel=0.0, smooth=False)
        tip = aow.cylinder(name + '_tip', r, h * 0.35, location=(0, 0, h / 2 + h * 0.175), radius_top=0.0, material=crystal,
                           parent=obj, segments=6, bevel=0.0, smooth=False)
        tip.rotation_euler = (0, 0, 0)
        return obj

    prism('main', 0.8, 0.17, (0, 0, -0.02), (0, 0, 0.3))
    prism('left', 0.5, 0.12, (-0.2, 0.04, -0.15), (0, math.radians(-26), 0.1))
    prism('right', 0.56, 0.12, (0.21, 0.02, -0.13), (0, math.radians(24), -0.2))
    prism('back', 0.42, 0.1, (0.06, 0.18, -0.2), (math.radians(-18), math.radians(8), 0.5))
    aow.lathe('rock', [(0.0, -0.48), (0.36, -0.46), (0.42, -0.4), (0.34, -0.33), (0.0, -0.3)], material=base, segments=9, smooth=False)


def build_shard():
    gem = aow.make_material('icon_shard', '#7d3cff', rough=0.1, metal=0.0, kind='magic', emission='#8a4dff',
                            emission_strength=0.35, variation=0.0, bump=0.0, coat=0.8)
    facet = aow.make_material('icon_shard_hi', '#d9c4ff', rough=0.08, emission='#b996ff', emission_strength=0.7, variation=0, bump=0)
    body = aow.lathe('gem', [(0.0, -0.5), (0.34, 0.02), (0.3, 0.14), (0.17, 0.24), (0.0, 0.25)], material=gem, segments=8, smooth=False)
    body.rotation_euler = (math.radians(12), 0, math.radians(22.5))
    aow.lathe('table', [(0.0, 0.249), (0.17, 0.249), (0.0, 0.25)], material=facet, parent=body, segments=8, smooth=False)
    small = aow.lathe('gem_small', [(0.0, -0.22), (0.15, 0.0), (0.13, 0.06), (0.0, 0.1)], material=gem, segments=6, smooth=False,
                      location=(0.33, -0.05, -0.22))
    small.rotation_euler = (0, math.radians(-30), 0.3)


def build_trophy():
    gold = aow.make_material('icon_trophy', '#ffc22e', rough=0.24, metal=1.0, kind='metal', variation=0.05, bump=0.06)
    dark = aow.make_material('icon_trophy_base', '#5b3a1f', rough=0.5, kind='wood', variation=0.12, bump=0.2)
    gem = aow.make_material('icon_trophy_gem', '#ff4f6a', rough=0.1, emission='#ff4f6a', emission_strength=0.6, variation=0, bump=0)
    aow.lathe('cup', [(0.0, -0.06), (0.1, -0.06), (0.2, 0.0), (0.3, 0.14), (0.34, 0.32), (0.36, 0.42), (0.33, 0.43),
                      (0.3, 0.33), (0.26, 0.16), (0.0, 0.08)], material=gold, segments=40)
    aow.lathe('stem', [(0.0, -0.3), (0.06, -0.3), (0.05, -0.18), (0.09, -0.12), (0.05, -0.06), (0.0, -0.06)], material=gold, segments=32)
    aow.lathe('foot', [(0.0, -0.36), (0.22, -0.36), (0.2, -0.3), (0.08, -0.28), (0.0, -0.28)], material=gold, segments=40)
    aow.box('plinth', (0.5, 0.36, 0.14), location=(0, 0, -0.44), material=dark, bevel=0.03)
    for side in (-1, 1):
        aow.torus(f'handle_{side}', 0.12, 0.028, location=(side * 0.36, 0, 0.24), rotation=(math.pi / 2, 0, 0), material=gold,
                  major_segments=32)
    aow.sphere('gem', 0.06, location=(0, -0.3, 0.24), material=gem, scale=(1, 0.6, 1))


# name -> (builder, camera elevation in degrees, metres visible across the frame)
ICONS = {
    'gold': (build_gold, 40.0, 1.55),
    'echo': (build_echo, ELEVATION, 1.25),
    'shard': (build_shard, ELEVATION, 1.25),
    'trophy': (build_trophy, ELEVATION, 1.25),
}


def render_icon(name, spec, out_dir, tmp_dir):
    builder, elevation, span = spec
    aow.reset_scene()
    aow.setup_render(RENDER_PX, RENDER_PX, samples=48)
    aow.setup_world((0.62, 0.66, 0.78), 0.8)
    aow.setup_studio_lights(key=4.2, fill=1.2, rim=3.0)
    aow.setup_camera(RENDER_PX, RENDER_PX, anchor_px=(RENDER_PX / 2, RENDER_PX / 2), elevation_deg=elevation, px_per_m=RENDER_PX / span)
    builder()
    raw = aow.render_still(os.path.join(tmp_dir, f'{name}.png'))
    arr = aow.load_rgba(raw)
    arr = aow.add_outline(arr, radius=4.0, color=(0.03, 0.025, 0.05), opacity=0.95)
    # Box-downsample to the delivery size (keeps edges crisp and the outline even).
    f = RENDER_PX // OUT_PX
    small = arr.reshape(OUT_PX, f, OUT_PX, f, 4)
    alpha = small[:, :, :, :, 3:4]
    premul = (small[:, :, :, :, :3] * alpha).mean(axis=(1, 3))
    a = alpha.mean(axis=(1, 3))
    rgb = premul / np.maximum(a, 1e-6)
    out = np.concatenate([rgb, a], axis=2)
    path = os.path.join(out_dir, f'{name}.webp')
    aow.save_rgba(out, path, quality=92)
    return path


def main():
    args = aow.parse_args(sys.argv)
    wanted = [args['icon']] if isinstance(args.get('icon'), str) else list(ICONS)
    root = aow.repo_root()
    out_dir = os.path.join(root, 'public', 'assets', 'ui', 'icons')
    tmp_dir = os.path.join(root, 'assets-build', 'icons')
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(tmp_dir, exist_ok=True)
    for name in wanted:
        start = time.time()
        path = render_icon(name, ICONS[name], out_dir, tmp_dir)
        print(f'[build_icons] {name}: {os.path.relpath(path, root)} in {time.time() - start:.1f}s')


main()
