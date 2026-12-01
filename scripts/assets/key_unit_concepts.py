"""
Swap the flat grey background of the painted unit concepts (codex_units.sh) for a chroma colour before image-to-3D:
SAM 3 treats silver blades and armour that match the grey as background. A tight flood fill from the image border
stops at the painting's dark outlines, so blades keep their shape.

  python scripts/assets/key_unit_concepts.py [unit ...]

Output: assets-build/codex/units/keyed_<unit>.png
"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
DIR = os.path.join(ROOT, 'assets-build', 'codex', 'units')
GREEN, MAGENTA = (0, 255, 0), (255, 0, 255)
KEY = {'spirit_shaman': MAGENTA}  # green tunic


def key(unit):
    img = Image.open(os.path.join(DIR, f'concept_{unit}.png')).convert('RGB')
    w, h = img.size
    fill = KEY.get(unit, GREEN)
    step = max(1, w // 64)
    seeds = [(x, 0) for x in range(0, w, step)] + [(x, h - 1) for x in range(0, w, step)]
    seeds += [(0, y) for y in range(0, h, step)] + [(w - 1, y) for y in range(0, h, step)]
    for seed in seeds:
        if img.getpixel(seed) != fill:
            ImageDraw.floodfill(img, seed, fill, thresh=18)
    # Pockets of background enclosed by arms, staffs and capes: seed only inside perfectly flat grey patches (painted
    # steel always carries shading), then fill with the same tight tolerance.
    a = np.asarray(img).astype(np.int16)
    bg = np.median(np.asarray(Image.open(os.path.join(DIR, f'concept_{unit}.png')).convert('RGB'))[:4].reshape(-1, 3), axis=0)
    flat = (np.abs(a - bg).max(axis=2) <= 4).astype(np.int32)
    r = 9
    c = np.pad(flat, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    box = c[2 * r + 1:, 2 * r + 1:] - c[:-2 * r - 1, 2 * r + 1:] - c[2 * r + 1:, :-2 * r - 1] + c[:-2 * r - 1, :-2 * r - 1]
    core = np.zeros_like(flat, dtype=bool)
    core[r:h - r, r:w - r] = box == (2 * r + 1) ** 2
    ys, xs = np.nonzero(core)
    for y, x in zip(ys[::97], xs[::97]):
        if img.getpixel((int(x), int(y))) != fill:
            ImageDraw.floodfill(img, (int(x), int(y)), fill, thresh=18)
    img.save(os.path.join(DIR, f'keyed_{unit}.png'))
    return img


if __name__ == '__main__':
    units = sys.argv[1:] or [os.path.basename(p)[8:-4] for p in sorted(glob.glob(os.path.join(DIR, 'concept_*.png')))]
    for u in units:
        key(u)
        print('[key_unit_concepts]', u)
