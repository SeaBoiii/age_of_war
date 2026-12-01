"""
Build fortress (5 damage stages), turrets (three types per age, Mk I-III mount/head/fire),
turret platform towers for the extra fortress slots, relic sprites and turret portraits for each age.

  blender -b --factory-startup -P scripts/assets/build_structures.py -- --age hearth
  blender -b --factory-startup -P scripts/assets/build_structures.py -- --all

Output: public/assets/atlases/structures/<age>.webp/.json and assets-source/blender/structures/<age>_*.blend
"""
import os
import sys
import time
import importlib

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import json  # noqa: E402
import math  # noqa: E402
import numpy as np  # noqa: E402
from lib import aow  # noqa: E402
from lib import turret_kits as tk  # noqa: E402

AGES = ['hearth', 'arcane', 'beast', 'runeforge', 'astral']

# The three turret types of every age (ids match src/game/config/gameConfig.json). None = the
# age module's own marksman head (TURRET['head']).
AGE_TURRETS = {
    'hearth': [('ballista', None), ('stone_thrower', tk.stone_thrower), ('volley_loft', tk.volley_loft)],
    'arcane': [('runed_ballista', None), ('ember_font', tk.ember_font), ('frost_spire', tk.frost_spire)],
    'beast': [('thunder_harpoon', None), ('boulder_sling', tk.boulder_sling), ('thorn_spitter', tk.thorn_spitter)],
    'runeforge': [('runecannon', None), ('rocket_battery', tk.rocket_battery), ('storm_coil', tk.storm_coil)],
    'astral': [('starfall_prism', None), ('nova_mortar', tk.nova_mortar), ('void_lance', tk.void_lance)],
}

MOUNT_DROP_PX = 30  # the mount pedestal reaches this far below the turret pivot


def slot_layout(age):
    path = os.path.join(aow.repo_root(), 'src', 'game', 'config', 'fortressSlots.json')
    with open(path, encoding='utf-8') as fh:
        return json.load(fh)[age]


def turret_portrait(tmp, mount_item, head_item, out_path, size=160):
    """Composite the Mk III mount and head renders around their shared pivot into a UI portrait."""
    mount = aow.load_rgba(mount_item['path'])
    head = aow.load_rgba(head_item['path'])
    canvas = np.zeros((400, 400, 4), dtype=np.float32)
    pivot = (180, 220)

    def paste(arr, anchor):
        h, w = arr.shape[:2]
        x0 = int(pivot[0] - anchor[0])
        y0 = int(pivot[1] - anchor[1])
        region = canvas[y0:y0 + h, x0:x0 + w]
        a = arr[:, :, 3:4]
        region[:, :, :3] = arr[:, :, :3] * a + region[:, :, :3] * (1 - a)
        region[:, :, 3:4] = a + region[:, :, 3:4] * (1 - a)

    paste(mount, mount_item['anchor'])
    paste(head, head_item['anchor'])
    x0, y0, x1, y1 = aow.trim_box(canvas)
    crop = canvas[y0:y1, x0:x1]
    h, w = crop.shape[:2]
    side = max(h, w) + 16
    square = np.zeros((side, side, 4), dtype=np.float32)
    oy, ox = (side - h) // 2, (side - w) // 2
    square[oy:oy + h, ox:ox + w] = crop
    # Nearest-neighbour-free resize via simple box sampling.
    idx = (np.arange(size) * side / size).astype(int)
    small = square[idx][:, idx]
    small = aow.add_outline(small, radius=1.2)
    aow.save_rgba(small, out_path, 'WEBP', 90)


def setup(width, height, anchor, samples=24, world=(0.55, 0.6, 0.7)):
    aow.reset_scene()
    aow.setup_render(width, height, samples=samples)
    aow.setup_world(world, 0.6)
    aow.setup_studio_lights(key=3.4, fill=0.9, rim=1.8)
    aow.setup_camera(width, height, anchor_px=anchor)


def render_item(tmp, name, size, anchor, build, outline=True, team=True, save_blend=None):
    setup(size[0], size[1], anchor)
    build()
    path = aow.render_still(os.path.join(tmp, name + '.png'))
    team_path = None
    if team and aow.scene_has_team_material():
        aow.set_team_pass(True)
        team_path = aow.render_still(os.path.join(tmp, name + '_team.png'))
        aow.set_team_pass(False)
    if save_blend:
        aow.save_blend(save_blend)
    return {'name': name, 'path': path, 'team_path': team_path, 'size': size, 'anchor': anchor, 'outline': outline}


def build_age(age):
    module = importlib.import_module('structures.' + age)
    root = aow.repo_root()
    tmp = os.path.join(root, 'assets-build', 'tmp', 'structures', age)
    os.makedirs(tmp, exist_ok=True)
    blend_dir = os.path.join(root, 'assets-source', 'blender', 'structures')
    started = time.time()
    items = []

    fort = module.FORTRESS
    for stage in range(5):
        items.append(render_item(tmp, f'fortress_{stage}', fort['frame'], fort['anchor'], lambda s=stage: fort['build'](s),
                                 save_blend=os.path.join(blend_dir, f'{age}_fortress_stage{stage}.blend') if stage in (0, 4) else None))

    turret = module.TURRET
    mounts = []
    for level in range(3):
        mounts.append(render_item(tmp, f'mount_{level}', turret['mount_frame'], turret['mount_anchor'], lambda lv=level: turret['mount'](lv)))
    items.extend(mounts)
    portrait_dir = os.path.join(root, 'public', 'assets', 'ui', 'turrets')
    os.makedirs(portrait_dir, exist_ok=True)
    from lib import turretmesh
    for turret_id, head_fn in AGE_TURRETS[age]:
        # Mesh heads reconstructed from painted concepts when downloaded, else the procedural heads.
        head = turretmesh.head_fn(turret_id) or head_fn or turret['head']
        heads = []
        for level in range(3):
            heads.append(render_item(tmp, f'{turret_id}_head_{level}', turret['head_frame'], turret['head_anchor'], lambda lv=level, fn=head: fn(lv, False),
                                     save_blend=os.path.join(blend_dir, f'{age}_{turret_id}_mk{level + 1}.blend') if level == 2 else None))
            items.append(render_item(tmp, f'{turret_id}_head_{level}_fire', turret['head_frame'], turret['head_anchor'],
                                     lambda lv=level, fn=head: fn(lv, True)))
        items.extend(heads)
        turret_portrait(tmp, mounts[2], heads[2], os.path.join(portrait_dir, turret_id + '.webp'))

    # Platform towers for fortress slots 2-5 (slot 1 sits on the fortress itself).
    cos_e = math.cos(math.radians(aow.CAMERA_ELEVATION_DEG))
    for slot, pos in enumerate(slot_layout(age)):
        if slot == 0:
            continue
        deck_px = max(40, pos['h'] - MOUNT_DROP_PX)
        deck_m = deck_px / (aow.PX_PER_M * cos_e)
        frame = (170, int(deck_px + 90))
        anchor = (85, int(deck_px + 52))
        items.append(render_item(tmp, f'platform_{slot}', frame, anchor, lambda d=deck_m, k=slot: tk.platform_tower(age, d, seed=k)))

    relic = module.RELIC
    items.append(render_item(tmp, 'relic', relic['frame'], relic['anchor'], relic['build'],
                             save_blend=os.path.join(blend_dir, f'{age}_relic.blend')))
    items.append(render_item(tmp, 'relic_crystal', relic['crystal_frame'], relic['crystal_anchor'], relic['crystal'], outline=False))

    for extra in getattr(module, 'EXTRAS', []):
        items.append(render_item(tmp, extra['name'], extra['frame'], extra['anchor'], extra['build'], outline=extra.get('outline', True)))

    out_dir = os.path.join(root, 'public', 'assets', 'atlases', 'structures')
    shape = aow.build_multi_atlas(items, os.path.join(out_dir, age + '.webp'), os.path.join(out_dir, age + '.json'), extra_meta={'age': age})
    print(f'[build_structures] {age}: {len(items)} sprites, atlas {shape[1]}x{shape[0]} in {time.time() - started:.1f}s')


def main():
    args = aow.parse_args(sys.argv)
    ages = AGES if args.get('all') else [a for a in str(args.get('age', 'hearth')).split(',') if a]
    for age in ages:
        try:
            importlib.import_module('structures.' + age)
        except ModuleNotFoundError:
            print('No structures module for', age)
            continue
        build_age(age)


if __name__ == '__main__':
    main()
