"""Chroma-key cut-out for generated art painted on a flat green or magenta background (no Blender needed)."""
import numpy as np
from PIL import Image


def cut_out(path, lo=60.0, hi=150.0):
    """RGBA image with the border's flat key colour removed: alpha from the distance to the key, partly transparent edge
    pixels un-mixed from the key (no fringe) and leftover green or magenta spill clamped on the edges."""
    rgb = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    border = np.concatenate([rgb[:6].reshape(-1, 3), rgb[-6:].reshape(-1, 3), rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)])
    # The subject may run off the edge (wings, crops): pick whichever key colour most border pixels are close to, and
    # measure the key from those pixels only.
    best = None
    for pure in ((0.0, 255.0, 0.0), (255.0, 0.0, 255.0)):
        close = border[np.sqrt(((border - np.array(pure)) ** 2).sum(axis=1)) < 140]
        if best is None or len(close) > len(best):
            best = close
    key = np.median(best, axis=0) if len(best) >= 50 else np.median(border, axis=0)
    dist = np.sqrt(((rgb - key) ** 2).sum(axis=2))
    alpha = np.clip((dist - lo) / (hi - lo), 0.0, 1.0)
    alpha = alpha * alpha * (3 - 2 * alpha)
    a = alpha[..., None]
    mixed = (alpha > 0.02) & (alpha < 0.98)
    unmixed = np.clip((rgb - (1 - a) * key) / np.maximum(a, 1e-3), 0, 255)
    rgb = np.where(mixed[..., None], unmixed, rgb)
    edge = alpha < 0.98
    if key[1] > key[0] and key[1] > key[2]:     # green key: edge green may not exceed the other channels by much
        cap = np.maximum(rgb[..., 0], rgb[..., 2]) + 30
        rgb[..., 1] = np.where(edge, np.minimum(rgb[..., 1], cap), rgb[..., 1])
    elif key[0] > key[1] and key[2] > key[1]:   # magenta key: same for red and blue against green
        cap = rgb[..., 1] + 40
        rgb[..., 0] = np.where(edge, np.minimum(rgb[..., 0], cap), rgb[..., 0])
        rgb[..., 2] = np.where(edge, np.minimum(rgb[..., 2], cap), rgb[..., 2])
    return Image.fromarray(np.dstack([rgb, alpha * 255]).astype(np.uint8), 'RGBA')


def alpha_bbox(img, threshold=12):
    return img.getchannel('A').point(lambda v: 255 if v > threshold else 0).getbbox()


def trim_square(img, size=256, pad=0.04):
    bbox = alpha_bbox(img)
    if bbox:
        img = img.crop(bbox)
    side = int(max(img.width, img.height) * (1 + pad * 2))
    canvas = Image.new('RGBA', (side, side), (0, 0, 0, 0))
    canvas.alpha_composite(img, ((side - img.width) // 2, (side - img.height) // 2))
    return canvas.resize((size, size), Image.LANCZOS)
