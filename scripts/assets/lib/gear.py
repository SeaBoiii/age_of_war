"""Reusable weapons, armour and accessories for the humanoid builder."""

import math
from . import aow
from .aow import box, sphere, cylinder, empty, extrude_profile, lathe, torus


def sword(parent, length=0.82, width=0.075, blade_mat=None, guard_mat=None, grip_mat=None, name='sword', curved=False,
          location=(0.0, 0, 0.0)):
    """Blade along local +X from the fist."""
    blade_mat = blade_mat or aow.preset('steel')
    guard_mat = guard_mat or aow.preset('bronze')
    grip_mat = grip_mat or aow.preset('leather_dark')
    root = empty(name, location=location, parent=parent)
    cylinder(name + '_grip', 0.028, 0.2, (0.0, 0, 0), grip_mat, root, rotation=(0, 90, 0), segments=14, bevel=0)
    sphere(name + '_pommel', 0.042, (-0.11, 0, 0), guard_mat, root, segments=18, rings=13)
    box(name + '_guard', (0.05, 0.26, 0.05), (0.11, 0, 0), guard_mat, root, bevel=0.012)
    tip = length
    if curved:
        pts = [(0.12, -width / 2), (tip * 0.75, -width * 0.6), (tip, width * 0.4), (tip * 0.8, width * 0.7), (0.12, width / 2)]
    else:
        pts = [(0.12, -width / 2), (tip * 0.86, -width / 2), (tip, 0.0), (tip * 0.86, width / 2), (0.12, width / 2)]
    # Profile lies in XZ and is extruded along Y, so the flat of the blade faces the camera.
    extrude_profile(name + '_blade', [(x, z) for x, z in pts], 0.022, (0, 0, 0), blade_mat, root, bevel=0.006)
    box(name + '_fuller', (tip * 0.6, 0.026, 0.012), (0.12 + tip * 0.32, 0, 0), aow.preset('iron'), root, bevel=0.002)
    return root


def round_shield(parent, radius=0.27, face_mat=None, rim_mat=None, boss_mat=None, team_mat=None, location=(0, 0, 0),
                 rotation=(150, 0, 0), name='shield', planks=True):
    face_mat = face_mat or aow.preset('wood')
    rim_mat = rim_mat or aow.preset('iron')
    boss_mat = boss_mat or aow.preset('iron')
    root = empty(name, location=location, parent=parent, rotation=rotation)
    cylinder(name + '_face', radius, 0.045, (0, 0, 0), face_mat, root, segments=48, bevel=0.01, smooth=False)
    torus(name + '_rim', radius, 0.022, (0, 0, 0.0), rim_mat, root, major_segments=32, minor_segments=8)
    sphere(name + '_boss', radius * 0.28, (0, 0, 0.03), boss_mat, root, scale=(1, 1, 0.55), segments=28, rings=16)
    if team_mat is not None:
        # Painted heraldic band across the face (faction colour).
        box(name + '_band', (radius * 0.5, radius * 1.86, 0.012), (0, 0, 0.026), team_mat, root, bevel=0.004)
        cylinder(name + '_ring', radius * 0.84, 0.012, (0, 0, 0.024), team_mat, root, radius_top=radius * 0.84, segments=48, bevel=0)
        cylinder(name + '_ring_in', radius * 0.7, 0.014, (0, 0, 0.025), face_mat, root, segments=48, bevel=0)
    if planks:
        for k in (-1, 0, 1):
            box(name + f'_plank{k}', (0.006, radius * 1.7, 0.008), (k * radius * 0.33, 0, 0.0245), aow.preset('wood_dark'), root, bevel=0)
    return root


def kite_shield(parent, height=0.62, width=0.38, face_mat=None, rim_mat=None, team_mat=None, location=(0, 0, 0),
                rotation=(150, 0, 0), name='kite', emblem_mat=None):
    face_mat = face_mat or aow.preset('wood')
    rim_mat = rim_mat or aow.preset('iron')
    root = empty(name, location=location, parent=parent, rotation=rotation)
    pts = [(-width / 2, height * 0.35), (0, height * 0.45), (width / 2, height * 0.35), (width * 0.42, -height * 0.05), (0, -height * 0.55),
           (-width * 0.42, -height * 0.05)]
    extrude_profile(name + '_face', pts, 0.05, (0, 0, 0), team_mat or face_mat, root, bevel=0.012)
    rim_pts = [(x * 1.08, z * 1.06) for (x, z) in pts]
    extrude_profile(name + '_rim', rim_pts, 0.03, (0, 0.012, 0), rim_mat, root, bevel=0.008)
    if emblem_mat is not None:
        sphere(name + '_emblem', width * 0.18, (0, -0.035, 0), emblem_mat, root, scale=(1, 0.35, 1.3), segments=24, rings=13)
    return root


def nasal_helm(head, radius, metal=None, trim=None, name='helm', plume_mat=None):
    metal = metal or aow.preset('iron')
    trim = trim or aow.preset('bronze')
    root = empty(name, location=(0, 0, radius * 0.95), parent=head)
    sphere(name + '_dome', radius * 1.12, (0, 0, radius * 0.12), metal, root, scale=(1.05, 1.0, 0.95), segments=35, rings=19)
    cylinder(name + '_band', radius * 1.13, radius * 0.22, (0, 0, radius * 0.02), trim, root, segments=35, bevel=0.005)
    box(name + '_nasal', (radius * 0.12, radius * 0.18, radius * 0.75), (radius * 1.08, 0, -radius * 0.22), metal, root, bevel=0.01)
    sphere(name + '_knob', radius * 0.16, (0, 0, radius * 1.18), trim, root, segments=18, rings=10)
    if plume_mat is not None:
        for k in range(5):
            sphere(name + f'_plume{k}', radius * (0.32 - k * 0.035), (-radius * 0.15 * k, 0, radius * (1.25 + 0.12 * k)), plume_mat, root,
                   scale=(1.4, 0.6, 1.0), segments=18, rings=10)
    return root


def kettle_hat(head, radius, metal=None, name='kettle', plume_mat=None):
    metal = metal or aow.preset('iron')
    root = empty(name, location=(0, 0, radius * 0.95), parent=head)
    sphere(name + '_dome', radius * 1.1, (0, 0, radius * 0.2), metal, root, scale=(1, 1, 0.85), segments=35, rings=19)
    cylinder(name + '_brim', radius * 1.75, radius * 0.08, (0, 0, radius * 0.05), metal, root, radius_top=radius * 1.55,
             segments=42, bevel=0.01, smooth=False)
    if plume_mat is not None:
        for k in range(4):
            sphere(name + f'_plume{k}', radius * (0.3 - k * 0.04), (-radius * (0.2 + 0.25 * k), radius * 0.4, radius * (1.0 + 0.05 * k)),
                   plume_mat, root, scale=(1.5, 0.7, 0.9), segments=18, rings=10)
    return root


def hood(head, radius, cloth=None, trim=None, name='hood'):
    cloth = cloth or aow.preset('cloth_green')
    root = empty(name, location=(0, 0, radius * 0.95), parent=head)
    sphere(name + '_shell', radius * 1.16, (-radius * 0.42, 0, radius * 0.14), cloth, root, scale=(1.0, 1.06, 1.06), segments=35, rings=19)
    sphere(name + '_cowl', radius * 1.05, (-radius * 0.18, 0, radius * 0.55), cloth, root, scale=(1.05, 1.08, 0.7), segments=32, rings=16)
    # Pointed tail of the hood.
    cylinder(name + '_tail', radius * 0.5, radius * 1.2, (-radius * 0.95, 0, radius * 0.25), cloth, root, radius_top=0.01,
             rotation=(0, -70, 0), segments=18, bevel=0)
    if trim is not None:
        torus(name + '_trim', radius * 0.98, radius * 0.1, (radius * 0.18, 0, 0.0), trim, root, rotation=(0, 75, 0),
              major_segments=24, minor_segments=6, scale=(1, 1.05, 1.12))
    return root


def cape(chest, width=0.36, length=0.7, mat=None, name='cape', flare=1.25):
    mat = mat or aow.preset('cloth_dark')
    root = empty(name, location=(-0.13, 0, 0.18), parent=chest, rotation=(0, 8, 0))
    pts = [(-0.0, 0.0), (-0.06, -length * 0.5), (-0.1, -length)]
    del pts
    box(name + '_cloth', (0.035, width, length), (0, 0, -length / 2), mat, root, bevel=0.012, taper=(1.0, 1 / flare))
    return root


def quiver(chest, mat=None, arrow_mat=None, fletch_mat=None, name='quiver'):
    mat = mat or aow.preset('leather')
    root = empty(name, location=(-0.16, 0.05, 0.05), parent=chest, rotation=(0, -24, 0))
    cylinder(name + '_body', 0.07, 0.48, (0, 0, 0), mat, root, radius_top=0.08, segments=21, bevel=0.005)
    for k in range(4):
        y = (k - 1.5) * 0.03
        cylinder(name + f'_shaft{k}', 0.009, 0.2, (0.01 * k, y, 0.32), aow.preset('wood_light'), root, segments=10, bevel=0)
        box(name + f'_fletch{k}', (0.05, 0.008, 0.08), (0.01 * k, y, 0.42), fletch_mat or aow.preset('cloth_cream'), root, bevel=0)
    return root


def longbow(parent, length=1.25, mat=None, name='bow', string_mat=None):
    """Bow held in the left fist; limbs extend along hand local +X/-X (vertical when the arm is raised forward)."""
    mat = mat or aow.preset('wood')
    root = empty(name, parent=parent)
    segments = 12
    half = length / 2
    for k in range(segments):
        t0 = -1 + 2 * k / segments
        t1 = -1 + 2 * (k + 1) / segments
        x0, x1 = t0 * half, t1 * half
        z0 = 0.12 * (1 - t0 * t0)
        z1 = 0.12 * (1 - t1 * t1)
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        seg_len = math.hypot(x1 - x0, z1 - z0)
        angle = math.degrees(math.atan2(z1 - z0, x1 - x0))
        r = 0.022 * (1.15 - abs((t0 + t1) / 2) * 0.55)
        cylinder(name + f'_seg{k}', r, seg_len * 1.08, (cx, 0, cz), mat, root, rotation=(0, 90 - angle, 0), segments=14, bevel=0)
    box(name + '_grip', (0.12, 0.04, 0.05), (0, 0, 0.12), aow.preset('leather_dark'), root, bevel=0.01)
    cylinder(name + '_string', 0.004, length * 0.99, (0, 0, -0.005), string_mat or aow.preset('cloth_cream'), root, rotation=(0, 90, 0),
             segments=7, bevel=0)
    return root


def pike(parent, length=2.7, shaft_mat=None, head_mat=None, name='pike', pennant_mat=None, back=0.9):
    """Long polearm along local +X with the butt extending back by `back` metres."""
    shaft_mat = shaft_mat or aow.preset('wood')
    head_mat = head_mat or aow.preset('steel')
    root = empty(name, parent=parent)
    front = length - back
    cylinder(name + '_shaft', 0.026, length, ((front - back) / 2, 0, 0), shaft_mat, root, rotation=(0, 90, 0), segments=18, bevel=0)
    pts = [(front, -0.05), (front + 0.34, 0.0), (front, 0.05), (front - 0.06, 0.0)]
    extrude_profile(name + '_head', pts, 0.03, (0, 0, 0), head_mat, root, bevel=0.006)
    cylinder(name + '_collar', 0.04, 0.1, (front - 0.05, 0, 0), aow.preset('iron'), root, rotation=(0, 90, 0), segments=18, bevel=0.005)
    cylinder(name + '_butt', 0.034, 0.07, (-back, 0, 0), aow.preset('iron'), root, rotation=(0, 90, 0), segments=18, bevel=0.005)
    if pennant_mat is not None:
        pts = [(front - 0.12, 0.02), (front - 0.6, 0.02), (front - 0.52, -0.16), (front - 0.6, -0.32), (front - 0.12, -0.24)]
        extrude_profile(name + '_pennant', pts, 0.012, (0, 0, 0), pennant_mat, root, bevel=0.003)
    return root


def staff(parent, length=1.6, shaft_mat=None, crystal_mat=None, name='staff', head='crystal', back=0.5, ornament_mat=None):
    shaft_mat = shaft_mat or aow.preset('wood_dark')
    root = empty(name, parent=parent)
    front = length - back
    cylinder(name + '_shaft', 0.028, length, ((front - back) / 2, 0, 0), shaft_mat, root, rotation=(0, 90, 0), segments=18, bevel=0)
    orn = ornament_mat or aow.preset('gold')
    if head == 'crystal':
        torus(name + '_cradle', 0.09, 0.016, (front + 0.02, 0, 0), orn, root, rotation=(0, 90, 0), major_segments=18, minor_segments=6)
        crystal = sphere(name + '_crystal', 0.085, (front + 0.12, 0, 0), crystal_mat or aow.preset('arcane_glow'), root,
                         scale=(1.5, 0.8, 0.8), segments=14, rings=6)
        for k in range(3):
            a = k * 2 * math.pi / 3
            cylinder(name + f'_prong{k}', 0.012, 0.18, (front + 0.06, math.cos(a) * 0.08, math.sin(a) * 0.08), orn, root,
                     rotation=(0, 90, 0), radius_top=0.004, segments=10, bevel=0)
        return root, crystal
    if head == 'orb':
        crystal = sphere(name + '_orb', 0.1, (front + 0.1, 0, 0), crystal_mat or aow.preset('arcane_cyan'), root, segments=28, rings=16)
        torus(name + '_ring', 0.12, 0.014, (front + 0.1, 0, 0), orn, root, rotation=(90, 0, 0), major_segments=20, minor_segments=6)
        return root, crystal
    # crook / gnarled head
    crystal = sphere(name + '_gem', 0.06, (front + 0.08, 0, 0.06), crystal_mat or aow.preset('fel_glow'), root, segments=18, rings=13)
    torus(name + '_crook', 0.11, 0.024, (front + 0.02, 0, 0.1), shaft_mat, root, rotation=(90, 0, 0), major_segments=18, minor_segments=6)
    return root, crystal


def pauldron(shoulder, radius, mat, name, trim=None):
    p = sphere(name, radius, (0, 0, 0.01), mat, shoulder, scale=(1.15, 1.0, 0.8), segments=24, rings=13)
    if trim is not None:
        torus(name + '_trim', radius * 1.0, radius * 0.12, (0, 0, -radius * 0.1), trim, shoulder, major_segments=18, minor_segments=6,
              scale=(1.15, 1.0, 1.0))
    return p


def tabard(spine, torso, mat, name='tabard', length=0.44, emblem_mat=None):
    tx, ty, tz = torso
    front = box(name + '_front', (0.03, ty * 0.74, length), (tx * 0.5 + 0.012, 0, tz * 0.4 - length * 0.35), mat, spine, bevel=0.01,
                taper=(1.0, 1.15))
    back = box(name + '_back', (0.03, ty * 0.74, length), (-tx * 0.5 - 0.012, 0, tz * 0.4 - length * 0.35), mat, spine, bevel=0.01,
               taper=(1.0, 1.15))
    if emblem_mat is not None:
        sphere(name + '_emblem', 0.055, (tx * 0.5 + 0.03, 0, tz * 0.55), emblem_mat, spine, scale=(0.4, 1, 1.2), segments=18, rings=10)
    return front, back


def breastplate(chest, torso, mat, name='cuirass', trim=None):
    tx, ty, tz = torso
    plate = box(name, (tx * 1.06, ty * 1.1, tz * 0.62), (0, 0, -tz * 0.18), mat, chest, bevel=0.05, taper=(1.12, 1.05))
    if trim is not None:
        box(name + '_ridge', (0.03, 0.03, tz * 0.5), (tx * 0.55, 0, -tz * 0.2), trim, chest, bevel=0.01)
    return plate


def beard(head, radius, mat, name='beard', length=1.0):
    sphere(name, radius * 0.62, (radius * 0.6, 0, radius * 0.28), mat, head, scale=(0.9, 1.15, 1.0 * length), segments=21, rings=13)
    sphere(name + '_mous', radius * 0.3, (radius * 0.98, 0, radius * 0.62), mat, head, scale=(0.6, 1.6, 0.5), segments=18, rings=10)
