"""Helpers for fortresses, turrets and props (damage staging, palisades, crenellations, banners)."""

import math
import random
from . import aow
from .aow import box, sphere, cylinder, empty, extrude_profile, lathe, torus


class Damage:
    """Deterministic damage helper: decides which pieces survive at a given damage stage (0 healthy .. 4 destroyed)."""

    def __init__(self, stage, seed=7):
        self.stage = stage
        self.rng = random.Random(seed * 31 + stage)

    def keep(self, fragility=1.0):
        """True if a piece with the given fragility survives at this stage."""
        threshold = [0.0, 0.12, 0.3, 0.5, 0.82][self.stage] * fragility
        return self.rng.random() >= threshold

    def tilt(self, amount=1.0):
        mag = [0, 4, 9, 15, 30][self.stage] * amount
        return (self.rng.uniform(-mag, mag) * 0.5, self.rng.uniform(-mag, mag), self.rng.uniform(-mag, mag) * 0.3)

    def sink(self, amount=1.0):
        return -[0, 0.0, 0.05, 0.15, 0.4][self.stage] * amount * self.rng.random()

    def char(self):
        """Probability-weighted charring for materials at higher stages."""
        return self.rng.random() < [0, 0.1, 0.3, 0.55, 0.8][self.stage]


def charred_mat():
    return aow.make_material('charred', '#2b2420', rough=0.95, kind='wood', variation=0.25, bump=0.6)


def pick(dmg, mat):
    return charred_mat() if dmg.char() else mat


def log_palisade(parent, x0, x1, y, height, dmg, wood=None, radius=0.13, name='palisade', lean_deg=0.0):
    """Row of sharpened logs along X."""
    wood = wood or aow.preset('wood')
    count = max(2, int((x1 - x0) / (radius * 1.85)))
    for i in range(count):
        if not dmg.keep(1.0):
            if dmg.stage >= 2 and dmg.rng.random() < 0.6:
                # Fallen log stump.
                cylinder(f'{name}_stump{i}', radius, height * dmg.rng.uniform(0.15, 0.45), (x0 + i * (x1 - x0) / count, y, 0.1),
                         pick(dmg, wood), parent, segments=14, bevel=0.01, smooth=False)
            continue
        x = x0 + (i + 0.5) * (x1 - x0) / count
        h = height * (0.92 + 0.12 * math.sin(i * 1.7))
        if dmg.stage >= 3 and dmg.rng.random() < 0.4:
            h *= dmg.rng.uniform(0.4, 0.75)
        tilt = dmg.tilt(0.8)
        log = empty(f'{name}_log{i}', location=(x, y, 0), parent=parent, rotation=(tilt[0], tilt[1] + lean_deg, tilt[2]))
        mat = pick(dmg, wood)
        cylinder(f'{name}_shaft{i}', radius, h, (0, 0, h / 2), mat, log, segments=14, bevel=0.01, smooth=False)
        cylinder(f'{name}_tip{i}', radius, radius * 2.4, (0, 0, h + radius * 1.2), mat, log, radius_top=0.005, segments=14, bevel=0.0,
                 smooth=False)
    # Horizontal binding beams.
    for k, z in enumerate((height * 0.25, height * 0.62)):
        if dmg.keep(0.6):
            box(f'{name}_beam{k}', (x1 - x0, 0.08, 0.1), ((x0 + x1) / 2, y - radius - 0.02, z), pick(dmg, aow.preset('wood_dark')), parent,
                rotation=dmg.tilt(0.3), bevel=0.015)


def stone_block_wall(parent, x0, x1, y, z0, height, dmg, stone=None, block=0.42, depth=0.6, name='wall', jitter=0.03):
    stone = stone or aow.preset('stone')
    rows = max(1, int(height / (block * 0.55)))
    bh = height / rows
    for r in range(rows):
        offset = (block * 0.5) if r % 2 else 0
        x = x0 - offset
        c = 0
        while x < x1 - 0.01:
            w = min(block, x1 - x)
            if x < x0:
                w = block - offset
                xs = x0
            else:
                xs = x
            fragility = 0.4 + 1.6 * (r / max(1, rows - 1))
            if dmg.keep(fragility):
                sink = dmg.sink(r / rows)
                box(f'{name}_b{r}_{c}', (w - 0.03, depth, bh - 0.03), (xs + w / 2, y + dmg.rng.uniform(-jitter, jitter), z0 + r * bh + bh / 2 + sink),
                    stone, parent, rotation=dmg.tilt(0.15), bevel=0.035)
            x = xs + w
            c += 1


def crenellations(parent, x0, x1, y, z, dmg, stone=None, merlon=0.36, gap=0.24, height=0.42, depth=0.5, name='cren'):
    stone = stone or aow.preset('stone')
    x = x0
    i = 0
    while x + merlon <= x1 + 0.01:
        if dmg.keep(1.6):
            box(f'{name}_{i}', (merlon, depth, height), (x + merlon / 2, y, z + height / 2), stone, parent, rotation=dmg.tilt(0.4), bevel=0.03)
        x += merlon + gap
        i += 1


def banner(parent, location, height=2.4, width=0.7, length=0.95, team=None, pole_mat=None, dmg=None, name='banner', rotation=(0, 0, 0),
           emblem_mat=None):
    """Hanging vertical banner on a pole (faction colour)."""
    team = team or aow.team_material('banner')
    pole_mat = pole_mat or aow.preset('wood_dark')
    root = empty(name, location=location, parent=parent, rotation=rotation)
    cylinder(name + '_pole', 0.035, height, (0, 0, height / 2), pole_mat, root, segments=14, bevel=0)
    sphere(name + '_finial', 0.06, (0, 0, height + 0.04), aow.preset('gold'), root, segments=18, rings=10)
    box(name + '_bar', (width + 0.1, 0.05, 0.05), (0.0, -0.04, height - 0.12), pole_mat, root, bevel=0.01)
    torn = dmg is not None and dmg.stage >= 2
    tail = 0.18 if not torn else 0.45
    pts = [(-width / 2, 0), (width / 2, 0), (width / 2, -length), (0, -length + tail), (-width / 2, -length)]
    if torn:
        pts = [(-width / 2, 0), (width / 2, 0), (width * 0.3, -length * 0.55), (width * 0.05, -length * 0.4), (-width / 2, -length * 0.7)]
    # Profile in XZ, extruded along Y: the cloth faces the camera.
    extrude_profile(name + '_cloth', pts, 0.025, (0.0, -0.06, height - 0.15), team, root, bevel=0.004)
    if emblem_mat is not None:
        sphere(name + '_emblem', width * 0.2, (0.0, -0.09, height - 0.15 - length * 0.4), emblem_mat, root, scale=(1, 0.25, 1), segments=21, rings=13)
    return root


def torch(parent, location, name='torch', flame=True):
    root = empty(name, location=location, parent=parent)
    cylinder(name + '_stick', 0.035, 0.5, (0, 0, 0.25), aow.preset('wood_dark'), root, segments=14, bevel=0)
    cylinder(name + '_bowl', 0.09, 0.1, (0, 0, 0.52), aow.preset('dark_iron'), root, radius_top=0.12, segments=18, bevel=0.01)
    if flame:
        sphere(name + '_flame', 0.08, (0, 0, 0.63), aow.preset('ember'), root, scale=(1, 1, 1.6), segments=18, rings=10)
    return root


def rubble(parent, center, spread, count, dmg, mat, name='rubble', size=(0.25, 0.5)):
    for i in range(count):
        s = dmg.rng.uniform(*size)
        x = center[0] + dmg.rng.uniform(-spread[0], spread[0])
        y = center[1] + dmg.rng.uniform(-spread[1], spread[1])
        box(f'{name}_{i}', (s, s * dmg.rng.uniform(0.7, 1.2), s * dmg.rng.uniform(0.5, 0.9)), (x, y, s * 0.3), mat, parent,
            rotation=(dmg.rng.uniform(-30, 30), dmg.rng.uniform(-30, 30), dmg.rng.uniform(0, 90)), bevel=0.04)


def thatch_roof(parent, location, width, depth, height, mat=None, name='roof', dmg=None):
    mat = mat or aow.preset('thatch')
    if dmg is not None and dmg.stage >= 3 and not dmg.keep(1.0):
        return None
    root = empty(name, location=location, parent=parent, rotation=dmg.tilt(0.5) if dmg else (0, 0, 0))
    pts = [(-width / 2 - 0.15, 0), (width / 2 + 0.15, 0), (0, height)]
    extrude_profile(name + '_body', pts, depth + 0.3, (0, 0, 0), mat if not (dmg and dmg.char()) else charred_mat(), root, bevel=0.04)
    return root
