"""
Import AI-generated art (Higgsfield) into the game's asset folders.

  python scripts/assets/import_generated.py

Sources are the PNGs downloaded to assets-build/gen/ (git-ignored); outputs are committed WebPs:
  * icon_<name>.png   -> public/assets/ui/art/<name>.webp      (trimmed, square, 256px)
  * crest_<age>.png   -> public/assets/ui/art/crest_<age>.webp (trimmed, square, 256px)
  * sky_<age>.png     -> public/assets/environments/<age>/sky.webp + layers.json 'sky' entry
  * keyart.png, splash.png -> public/assets/ui/art/<name>.webp (1920px wide backdrops)
  * logo.png          -> public/assets/ui/art/logo.webp (transparent, trimmed, 1200px wide)
Provenance (model, prompt summary, job id) lives in scripts/assets/generated_manifest.json.
"""
import json
import os
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
GEN = os.path.join(ROOT, 'assets-build', 'gen')
UI_ART = os.path.join(ROOT, 'public', 'assets', 'ui', 'art')
ENV = os.path.join(ROOT, 'public', 'assets', 'environments')

# The sky panorama is laid behind each half of the lane at scroll 0.05; 2304px covers the view at every
# camera position. Its horizon (~70% down the painting) sits at world y ~520, behind the far hills.
SKY_WIDTH = 2304
SKY_HORIZON_WORLD_Y = 520
SKY_HORIZON_FRACTION = 0.7


def trim_square(img, size=256, pad=0.04):
    img = img.convert('RGBA')
    bbox = img.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox:
        img = img.crop(bbox)
    side = int(max(img.width, img.height) * (1 + pad * 2))
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.alpha_composite(img, ((side - img.width) // 2, (side - img.height) // 2))
    return canvas.resize((size, size), Image.LANCZOS)


def import_icons():
    os.makedirs(UI_ART, exist_ok=True)
    count = 0
    for name in sorted(os.listdir(GEN)):
        if not name.endswith('.png'):
            continue
        stem = name[:-4]
        if stem.startswith('icon_'):
            out = os.path.join(UI_ART, stem[5:] + '.webp')
        elif stem.startswith('crest_') or stem.startswith('ornament_'):
            out = os.path.join(UI_ART, stem + '.webp')
        else:
            continue
        size = 512 if stem.startswith('ornament_') else 256
        trim_square(Image.open(os.path.join(GEN, name)), size=size, pad=0.0 if stem.startswith('ornament_') else 0.04).save(
            out, 'WEBP', quality=90, method=6)
        count += 1
    return count


def import_skies():
    count = 0
    for age in ('hearth', 'arcane', 'beast', 'runeforge', 'astral'):
        src = os.path.join(GEN, f'sky_{age}.png')
        if not os.path.exists(src):
            continue
        img = Image.open(src).convert('RGB')
        height = round(img.height * SKY_WIDTH / img.width)
        img = img.resize((SKY_WIDTH, height), Image.LANCZOS)
        img.save(os.path.join(ENV, age, 'sky.webp'), 'WEBP', quality=86, method=6)
        manifest_path = os.path.join(ENV, age, 'layers.json')
        with open(manifest_path, encoding='utf-8') as fh:
            manifest = json.load(fh)
        for layer in manifest['layers']:
            if layer['name'] == 'sky':
                layer.update({
                    'width': SKY_WIDTH, 'height': height, 'anchorX': SKY_WIDTH // 2, 'anchorY': height,
                    'worldY': round(SKY_HORIZON_WORLD_Y + height * (1 - SKY_HORIZON_FRACTION)),
                    'displayScale': 1.0, 'scroll': 0.05, 'painted': True,
                })
        with open(manifest_path, 'w', encoding='utf-8') as fh:
            json.dump(manifest, fh, indent=1)
        count += 1
    return count


def import_keyart():
    count = 0
    for name in ('keyart', 'splash'):
        src = os.path.join(GEN, f'{name}.png')
        if not os.path.exists(src):
            continue
        img = Image.open(src).convert('RGB')
        width = 1920
        img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
        img.save(os.path.join(UI_ART, f'{name}.webp'), 'WEBP', quality=84, method=6)
        count += 1
    return count


def import_logo():
    src = os.path.join(GEN, 'logo.png')
    if not os.path.exists(src):
        return 0
    img = Image.open(src).convert('RGBA')
    bbox = img.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox:
        img = img.crop(bbox)
    width = 1200
    img = img.resize((width, round(img.height * width / img.width)), Image.LANCZOS)
    img.save(os.path.join(UI_ART, 'logo.webp'), 'WEBP', quality=90, method=6)
    return 1


def main():
    if not os.path.isdir(GEN):
        sys.exit(f'{GEN} not found: download the generated PNGs first')
    print(f'[import_generated] icons/crests {import_icons()}, skies {import_skies()}, key art {import_keyart()}, logo {import_logo()}')


main()
