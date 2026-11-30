"""
Fetch the CC0 KayKit character packs used by the unit pipeline (scripts/assets/units/kaykit_*.py).

  python scripts/assets/fetch_kaykit.py            # download + verify against kaykit_manifest.json
  python scripts/assets/fetch_kaykit.py --record   # (maintainers) re-record checksums after bumping a commit

Files are taken from Kay Lousberg's public GitHub repositories at pinned commits and saved under
assets-build/kaykit/<pack>/ (git-ignored). Both packs are CC0: https://creativecommons.org/publicdomain/zero/1.0/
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
}


def file_list(pack):
    files = list(pack['files'])
    for name in pack['weapons']:
        files.append(f"{pack['weapon_dir']}/{name}.gltf")
        files.append(f"{pack['weapon_dir']}/{name}.bin")
    files += [f"{pack['weapon_dir']}/{t}" for t in pack['weapon_textures']]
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
    if record or not manifest:
        with open(MANIFEST, 'w', encoding='utf-8') as fh:
            json.dump(fresh, fh, indent=1, sort_keys=True)
            fh.write('\n')
    print(f'[fetch_kaykit] {len(fresh)} files, {total / 1e6:.1f} MB in {os.path.relpath(OUT, ROOT)}')


main()
