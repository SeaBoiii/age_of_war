"""
Build fortress (5 damage stages), turret (Mk I-III mount/head/fire) and relic sprites for each age.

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

from lib import aow  # noqa: E402

AGES = ['hearth', 'arcane', 'beast', 'runeforge', 'astral']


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
    for level in range(3):
        items.append(render_item(tmp, f'mount_{level}', turret['mount_frame'], turret['mount_anchor'], lambda lv=level: turret['mount'](lv)))
        items.append(render_item(tmp, f'head_{level}', turret['head_frame'], turret['head_anchor'], lambda lv=level: turret['head'](lv, False),
                                 save_blend=os.path.join(blend_dir, f'{age}_turret_mk{level + 1}.blend')))
        items.append(render_item(tmp, f'head_{level}_fire', turret['head_frame'], turret['head_anchor'],
                                 lambda lv=level: turret['head'](lv, True)))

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
