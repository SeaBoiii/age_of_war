"""
Import the formation emblems, elite icons and ground effects painted by scripts/assets/codex_gameplay_icons.sh.

  python scripts/assets/import_gameplay_icons.py

assets-build/codex/gameplay/<name>.png (flat chroma-key background):
  icons    -> public/assets/ui/art/<name>.webp   cut out, trimmed, padded square, 256 px
  fx_<n>   -> public/assets/fx/<n>.webp          cut out, trimmed to the effect, 320 px wide
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib.chroma import alpha_bbox, cut_out, trim_square  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
SRC = os.path.join(ROOT, 'assets-build', 'codex', 'gameplay')
ART = os.path.join(ROOT, 'public', 'assets', 'ui', 'art')
FX = os.path.join(ROOT, 'public', 'assets', 'fx')
ICONS = (
    'formation_shield_wall', 'formation_volley_line', 'formation_spearhead',
    'elite_wildfire', 'elite_withering_hex', 'elite_rootbind', 'elite_twin_totems', 'elite_shadowstep',
    'elite_crest', 'elite_lock',
)
EFFECTS = ('fx_burning_ground', 'fx_roots')


def main():
    os.makedirs(FX, exist_ok=True)
    done, missing = 0, []
    for name in ICONS:
        path = os.path.join(SRC, name + '.png')
        if not os.path.exists(path):
            missing.append(name)
            continue
        trim_square(cut_out(path)).save(os.path.join(ART, name + '.webp'), 'WEBP', quality=90, method=6)
        done += 1
    for name in EFFECTS:
        path = os.path.join(SRC, name + '.png')
        if not os.path.exists(path):
            missing.append(name)
            continue
        img = cut_out(path)
        img = img.crop(alpha_bbox(img))
        width = 320
        img = img.resize((width, max(1, round(img.height * width / img.width))))
        img.save(os.path.join(FX, name[3:] + '.webp'), 'WEBP', quality=88, method=6)
        done += 1
    print(f'[import_gameplay_icons] {done} imported' + (f', missing: {", ".join(missing)}' if missing else ''))


main()
