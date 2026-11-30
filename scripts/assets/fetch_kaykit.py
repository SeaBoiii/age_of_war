"""
Fetch the CC0 KayKit packs: the character packs used by the unit pipeline (scripts/assets/units/kaykit_*.py) and the
Medieval Hexagon pack (castle, village, nature and prop models) used for fortresses, turret platforms and battlefields.

  python scripts/assets/fetch_kaykit.py            # download + verify against kaykit_manifest.json
  python scripts/assets/fetch_kaykit.py --record   # (maintainers) re-record checksums after bumping a commit

Files are taken from Kay Lousberg's public GitHub repositories at pinned commits and saved under
assets-build/kaykit/<pack>/ (git-ignored). All packs are CC0: https://creativecommons.org/publicdomain/zero/1.0/
Credit (not required, but given in the README): Kay Lousberg, www.kaylousberg.com
"""
import hashlib
import json
import os
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'assets-build', 'kaykit')
MANIFEST = os.path.join(HERE, 'kaykit_manifest.json')

PACKS = {
    'adventurers': {
        'repo': 'KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0',
        'commit': '672074b73ba276876a19e8816ecdc5241817ab47',
        'base': 'addons/kaykit_character_pack_adventures',
        'files': [
            'LICENSE.txt',
            'Characters/gltf/Knight.glb',
            'Characters/gltf/Barbarian.glb',
            'Characters/gltf/Mage.glb',
            'Characters/gltf/Rogue.glb',
            'Characters/gltf/Rogue_Hooded.glb',
            'Characters/gltf/knight_texture.png',
            'Characters/gltf/barbarian_texture.png',
            'Characters/gltf/mage_texture.png',
            'Characters/gltf/rogue_texture.png',
        ],
        # Every weapon/accessory ships as a .gltf + .bin pair next to the shared textures.
        'weapons': [
            'arrow', 'arrow_bundle', 'axe_1handed', 'axe_2handed', 'crossbow_1handed', 'crossbow_2handed', 'dagger',
            'mug_empty', 'mug_full', 'quiver', 'shield_badge', 'shield_badge_color', 'shield_round', 'shield_round_barbarian',
            'shield_round_color', 'shield_spikes', 'shield_spikes_color', 'shield_square', 'shield_square_color', 'smokebomb',
            'spellbook_closed', 'spellbook_open', 'staff', 'sword_1handed', 'sword_2handed', 'sword_2handed_color', 'wand',
        ],
        'weapon_dir': 'Assets/gltf',
        'weapon_textures': ['barbarian_texture.png', 'knight_texture.png', 'mage_texture.png', 'rogue_texture.png'],
    },
    'skeletons': {
        'repo': 'KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0',
        'commit': '15b62b9bad122f72926c10fb14d622c73819fa54',
        'base': 'addons/kaykit_character_pack_skeletons',
        'files': [
            'LICENSE.txt',
            'Characters/gltf/Skeleton_Warrior.glb',
            'Characters/gltf/Skeleton_Mage.glb',
            'Characters/gltf/Skeleton_Rogue.glb',
            'Characters/gltf/Skeleton_Minion.glb',
            'Characters/gltf/skeleton_texture.png',
        ],
        'weapons': [
            'Skeleton_Arrow', 'Skeleton_Arrow_Broken', 'Skeleton_Arrow_Broken_Half', 'Skeleton_Arrow_Half', 'Skeleton_Axe',
            'Skeleton_Blade', 'Skeleton_Crossbow', 'Skeleton_Quiver', 'Skeleton_Shield_Large_A', 'Skeleton_Shield_Large_B',
            'Skeleton_Shield_Small_A', 'Skeleton_Shield_Small_B', 'Skeleton_Staff',
        ],
        'weapon_dir': 'Assets/gltf',
        'weapon_textures': ['skeleton_texture.png'],
    },
    'medieval': {
        'repo': 'KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0',
        'commit': '84fa4e91af6a88989be7c99e0891cede11f2ca38',
        'base': 'addons/kaykit_medieval_hexagon_pack',
        'files': [],
        'weapons': [],
        'weapon_dir': 'Assets/gltf',
        'weapon_textures': [],
        # Castle, village, nature and prop models for fortresses, turret platforms and battlefields.
        'model_folders': {
            'buildings/blue': [
                'building_archeryrange_blue', 'building_barracks_blue', 'building_blacksmith_blue', 'building_castle_blue',
                'building_church_blue', 'building_home_A_blue', 'building_home_B_blue', 'building_lumbermill_blue',
                'building_market_blue', 'building_mine_blue', 'building_tavern_blue', 'building_tower_A_blue',
                'building_tower_B_blue', 'building_tower_base_blue', 'building_tower_catapult_blue', 'building_watermill_blue',
                'building_well_blue', 'building_windmill_blue',
            ],
            'buildings/neutral': [
                'building_bridge_A', 'building_bridge_B', 'building_destroyed', 'building_dirt', 'building_grain',
                'building_scaffolding', 'building_stage_A', 'building_stage_B', 'building_stage_C', 'fence_stone_straight',
                'fence_stone_straight_gate', 'fence_wood_straight', 'fence_wood_straight_gate', 'projectile_catapult',
                'wall_corner_A_gate', 'wall_corner_A_inside', 'wall_corner_A_outside', 'wall_corner_B_inside',
                'wall_corner_B_outside', 'wall_straight', 'wall_straight_gate',
            ],
            'decoration/nature': [
                'cloud_big', 'cloud_small', 'hill_single_A', 'hill_single_B', 'hill_single_C', 'hills_A', 'hills_A_trees',
                'hills_B', 'hills_B_trees', 'hills_C', 'hills_C_trees', 'mountain_A', 'mountain_A_grass',
                'mountain_A_grass_trees', 'mountain_B', 'mountain_B_grass', 'mountain_B_grass_trees', 'mountain_C',
                'mountain_C_grass', 'mountain_C_grass_trees', 'rock_single_A', 'rock_single_B', 'rock_single_C',
                'rock_single_D', 'rock_single_E', 'tree_single_A', 'tree_single_A_cut', 'tree_single_B', 'tree_single_B_cut',
                'trees_A_cut', 'trees_A_large', 'trees_A_medium', 'trees_A_small', 'trees_B_cut', 'trees_B_large',
                'trees_B_medium', 'trees_B_small', 'waterlily_A', 'waterlily_B', 'waterplant_A', 'waterplant_B',
                'waterplant_C',
            ],
            'decoration/props': [
                'barrel', 'bucket_arrows', 'bucket_empty', 'bucket_water', 'crate_A_big', 'crate_A_small', 'crate_B_big',
                'crate_B_small', 'crate_long_A', 'crate_long_B', 'crate_long_C', 'crate_long_empty', 'crate_open', 'flag_blue',
                'flag_green', 'flag_red', 'flag_yellow', 'ladder', 'pallet', 'resource_lumber', 'resource_stone', 'sack',
                'target', 'tent', 'weaponrack', 'wheelbarrow',
            ],
        },
    },
}


def file_list(pack):
    files = list(pack['files'])
    for name in pack['weapons']:
        files.append(f"{pack['weapon_dir']}/{name}.gltf")
        files.append(f"{pack['weapon_dir']}/{name}.bin")
    files += [f"{pack['weapon_dir']}/{t}" for t in pack['weapon_textures']]
    for folder, names in pack.get('model_folders', {}).items():
        for name in names:
            files.append(f"Assets/gltf/{folder}/{name}.gltf")
            files.append(f"Assets/gltf/{folder}/{name}.bin")
        files.append(f"Assets/gltf/{folder}/hexagons_medieval.png")
    return files


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b''):
            h.update(chunk)
    return h.hexdigest()


def main():
    record = '--record' in sys.argv
    manifest = {}
    if os.path.exists(MANIFEST):
        with open(MANIFEST, encoding='utf-8') as fh:
            manifest = json.load(fh)
    fresh = {}
    total = 0
    for pack_id, pack in PACKS.items():
        for rel in file_list(pack):
            url = f"https://raw.githubusercontent.com/{pack['repo']}/{pack['commit']}/{pack['base']}/{rel}"
            dest = os.path.join(OUT, pack_id, rel.replace('/', os.sep))
            key = f'{pack_id}/{rel}'
            if not os.path.exists(dest) or record or manifest.get(key) != sha256(dest):
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                with urllib.request.urlopen(url, timeout=60) as resp, open(dest + '.part', 'wb') as out:
                    out.write(resp.read())
                os.replace(dest + '.part', dest)
            digest = sha256(dest)
            if not record and key in manifest and manifest[key] != digest:
                raise SystemExit(f'checksum mismatch for {key}')
            fresh[key] = digest
            total += os.path.getsize(dest)
    if record or not manifest or set(fresh) - set(manifest):  # new packs or files are recorded on first fetch
        with open(MANIFEST, 'w', encoding='utf-8') as fh:
            json.dump(fresh, fh, indent=1, sort_keys=True)
            fh.write('\n')
    print(f'[fetch_kaykit] {len(fresh)} files, {total / 1e6:.1f} MB in {os.path.relpath(OUT, ROOT)}')


main()
