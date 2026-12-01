"""
Painted units: KayKit-skeleton characters whose body is a mesh reconstructed from a Codex-painted T-pose concept.

Pipeline (scripts/assets/codex_units.sh paints the concepts, SAM 3 image-to-3D turns them into textured meshes, see
scripts/assets/generated_manifest.json; the GLBs live in assets-build/gen/units/<unit>.glb, git-ignored):
  1. The unit's KayKit character is loaded for its skeleton, scale and animation clips; its meshes are dropped.
  2. The painted mesh is turned to face -Y with the arms along X, set on the ground and scaled so its arms sit at the
     KayKit shoulder line. The concepts repaint a clay render of the KayKit T-pose, so the proportions already match.
  3. The skeleton is refitted in edit mode: arm joints follow the measured arm line and reach, legs and spine move to
     the mesh's legs and centre. Bone directions and rolls stay KayKit's, so every KayKit clip plays unchanged.
  4. Hand-held items: SAM 3 lifts the character and leaves out what it holds, so each item is built from the painting
     itself. Its flat-on silhouette is cut from the concept at the hand, inflated into a rounded solid (a sphere-like
     cross-section, flattened per item) and textured with the painted pixels. With the 3D fist it is turned about the
     arm into KayKit's grip (blades forward, shields facing out) and parented rigidly to the hand.
  5. The body is skinned with bone-heat weights computed on a watertight voxel proxy and copied across.
  6. Saturated blue cloth in the painted texture becomes the faction-colour layer, like the KayKit capes.
"""
import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.kdtree import KDTree

from . import aow, kaykit

# Hand items per unit and side: 'turn' degrees about the arm axis takes the item (painted pointing up, +Z) into the KayKit
# grip, which points weapons forward (-Y): +90. Shields are painted facing the viewer (-Y) and KayKit's face away from the
# forearm's back (+Z): -90. 0 keeps a round item (firepot, bomb) as painted. 'flat' is the depth of the inflated item
# relative to a round cross-section (blades thin, shafts and pots round). 'card': False keeps what SAM 3 reconstructed.
def _item(turn=90, flat=0.35, card=True):
    return {'turn': turn, 'flat': flat, 'card': card}


STEEL_TEAM = {'hue': 0.62, 'tol': 0.06, 'sat_min': 0.8, 'val_min': 0.1}

PAINTED = {
    'hedge_archer': {'hold': {'r': _item(flat=0.45)}},
    'pike_guard': {'hold': {'r': _item(flat=0.6), 'l': _item(-90, card=False)}},
    'firepot_thrower': {'hold': {'r': _item(0, flat=1.0)}},
    'ward_acolyte': {'hold': {'r': _item(flat=0.3), 'l': _item(-90, flat=0.3)}},
    'battlemage': {'hold': {'r': _item(flat=0.8)}},
    'hexer': {'hold': {'r': _item(flat=0.9)}},
    'spellblade': {'hold': {'r': _item(flat=0.3), 'l': _item(flat=0.3)}},
    # The shaman's cape is teal.
    'spirit_shaman': {'hold': {'r': _item(flat=0.7)},
                      'team': {'hue': 0.52, 'tol': 0.08, 'sat_min': 0.5, 'val_min': 0.06, 'mid_sat': 0.35, 'mid_val': 0.25}},
    'rune_gunner': {'hold': {'r': _item(flat=0.7)}},
    # Bluish steel: only the deep royal-blue cape is team cloth.
    'siege_artificer': {'hold': {'r': _item(0, flat=1.0)}, 'team': STEEL_TEAM},
    'portal_knight': {'hold': {'r': _item(flat=0.3)}, 'team': STEEL_TEAM},
    'starcaller': {'hold': {'r': _item(flat=0.7)}},
    # The reaper's hood is lit toward cyan: a wider team hue and a lower saturation floor in light.
    'void_reaper': {'hold': {'r': _item(flat=0.4)},
                    'team': {'hue': 0.58, 'tol': 0.1, 'sat_min': 0.6, 'val_min': 0.06, 'mid_sat': 0.4, 'mid_val': 0.3}},
}

DEFORM = ('hips', 'spine', 'chest', 'head', 'upperarm', 'lowerarm', 'wrist', 'hand', 'upperleg', 'lowerleg', 'foot', 'toes')
ARM_CHAIN = ('upperarm', 'lowerarm', 'wrist', 'hand', 'handslot')
LEG_CHAIN = ('upperleg', 'lowerleg', 'foot', 'toes')
WEAPON_WORDS = ('Sword', 'Shield', 'Staff', 'Crossbow', 'Knife', 'Axe', 'Wand', 'Spellbook', 'Throwable')
TEAM_RULE = {'hue': 0.62, 'tol': 0.07, 'sat_min': 0.72, 'val_min': 0.06, 'mid_sat': 0.55, 'mid_val': 0.3}


def mesh_path(unit_id):
    return os.path.join(aow.repo_root(), 'assets-build', 'gen', 'units', f'{unit_id}.glb')


def concept_path(unit_id):
    """The keyed concept (flat chroma background) the mesh was reconstructed from: the items are cut from it."""
    return os.path.join(aow.repo_root(), 'assets-build', 'gen', 'units', f'keyed_{unit_id}.png')


def available(unit_id):
    return unit_id in PAINTED and os.path.exists(mesh_path(unit_id))


# ---------------------------------------------------------------------------
# Measuring a T-pose body (rig space: facing -Y, arms along X, feet on z = 0, KayKit units)
# ---------------------------------------------------------------------------

def _measure(p, sides=(-1, 1)):
    """Arm line, reach, leg and torso centres of a T-pose point cloud (N x 3, rig space)."""
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ax = np.abs(x)
    top = float(z[ax < 0.3].max())  # the body column: held items stand out at the hands
    m = {'top': top}
    torso = (ax < 0.2) & (z > 0.25 * top) & (z < 0.6 * top)
    m['torso_y'] = float(np.median(y[torso])) if torso.any() else 0.0
    for s in sides:
        side = 'l' if s > 0 else 'r'
        # The fists are the widest thing on each side (SAM 3 bodies hold nothing; hat brims are narrower), so the arm
        # row is where the body reaches furthest out. Fit the arm line near that row, close to horizontal (T-pose).
        side_pts = (x * s > 0) & (ax > 0.3) & (z > 0.25 * top)
        if side_pts.sum() > 20:
            bins = np.floor(z[side_pts] / 0.03).astype(int)
            widest = {}
            for b_, a_ in zip(bins, ax[side_pts]):
                if a_ > widest.get(b_, 0.0):
                    widest[b_] = a_
            far = max(widest.values())
            rows = [b_ for b_, a_ in widest.items() if a_ >= far * 0.97]
            z_est = (float(np.median(rows)) + 0.5) * 0.03
        else:
            z_est = 0.5 * top
        band = (x * s > 0) & (ax > 0.42) & (ax < 0.75)
        sel = band & (np.abs(z - z_est) < 0.14)
        if sel.sum() > 8:
            # Arm line z = a + b * |x| through the upper arm and forearm.
            b, a = np.polyfit(ax[sel], z[sel], 1)
            if abs(b) > 0.35:
                a, b = float(np.median(z[sel])), 0.0
            y_arm = float(np.median(y[sel]))
            line = a + b * ax
            radius = float(np.percentile(np.hypot(z[sel] - line[sel], y[sel] - y_arm), 85))
        else:
            a, b, y_arm, radius = z_est, 0.0, m['torso_y'], 0.08
            line = a + b * ax
        tube = (x * s > 0) & (ax > 0.5) & (np.abs(z - line) < max(0.1, radius * 1.3)) & (np.abs(y - y_arm) < max(0.12, radius * 1.6))
        reach = float(np.percentile(ax[tube], 99.5)) if tube.sum() > 4 else 0.9
        legs = (x * s > 0.02) & (z > 0.02 * top) & (z < 0.12 * top) & (ax < 0.45)
        m[side] = {
            'arm_a': float(a), 'arm_b': float(b), 'arm_y': y_arm, 'arm_r': max(0.05, radius), 'reach': reach,
            'leg_x': float(np.median(x[legs])) if legs.sum() > 8 else 0.171 * s,
            'leg_y': float(np.median(y[legs])) if legs.sum() > 8 else 0.0,
        }
    return m


def _column(p, centre_x, half):
    return p[np.abs(p[:, 0] - centre_x) < half]


def _rig_points(objs, rig):
    """Evaluated vertex positions of `objs` in the rig's space (as a point cloud)."""
    dg = bpy.context.evaluated_depsgraph_get()
    inv = rig.matrix_world.inverted()
    pts = []
    for o in objs:
        ev = o.evaluated_get(dg)
        mesh = ev.to_mesh()
        mw = inv @ ev.matrix_world
        co = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
        mesh.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        rot = np.array(mw.to_3x3())
        pts.append(co @ rot.T + np.array(mw.translation))
        ev.to_mesh_clear()
    return np.concatenate(pts) if pts else np.zeros((0, 3))


# ---------------------------------------------------------------------------
# Loading
# ---------------------------------------------------------------------------

def _import_body(path):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    meshes = [o for o in new if o.type == 'MESH']
    data = []
    for o in meshes:
        o.data.transform(o.matrix_world)
        data.append(o.data)
    # One mesh from every part (SAM 3 returns a single geometry, but be safe).
    bm = bmesh.new()
    mats = []
    for d in data:
        offset = len(mats)
        mats.extend(d.materials)
        tmp = bmesh.new()
        tmp.from_mesh(d)
        for f in tmp.faces:
            f.material_index += offset
        part = bpy.data.meshes.new('tmp_part')
        tmp.to_mesh(part)
        tmp.free()
        bm.from_mesh(part)
        bpy.data.meshes.remove(part)
    # SAM 3 splits vertices along UV seams: weld them so the surface is connected (UVs live on loops and survive).
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    mesh = bpy.data.meshes.new('painted_body')
    bm.to_mesh(mesh)
    bm.free()
    for mat in mats:
        mesh.materials.append(mat)
    body = bpy.data.objects.new('painted_body', mesh)
    bpy.context.scene.collection.objects.link(body)
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    return body


def _verts(mesh):
    co = np.empty(len(mesh.vertices) * 3, dtype=np.float64)
    mesh.vertices.foreach_get('co', co)
    return co.reshape(-1, 3)


def _set_verts(mesh, co):
    mesh.vertices.foreach_set('co', co.astype(np.float32).reshape(-1))
    mesh.update()


def _orient_and_fit(body, ref, ref_height, hold, turn=None):
    """Turn the painted mesh to face -Y with arms along X, feet on the ground and arms on the KayKit shoulder line."""
    co = _verts(body.data)
    ext = co.max(axis=0) - co.min(axis=0)
    if turn is None:
        turn = 0.0
        if ext[1] > ext[0] * 1.05:  # arms along Y
            turn = 90.0
    if turn:
        r = np.array(Matrix.Rotation(math.radians(turn), 3, 'Z'))
        co = co @ r.T
    # Centre on the body column (hand-held items sit far out at the hands).
    cx = float(np.median(co[:, 0]))
    height = co[:, 2].max() - co[:, 2].min()
    col = _column(co, cx, 0.22 * height)
    cx = float(np.median(col[:, 0]))
    col = _column(co, cx, 0.22 * height)
    floor = float(col[:, 2].min())
    top = float(col[:, 2].max())
    scale = ref_height / max(1e-6, top - floor)
    co = (co - np.array([cx, 0.0, floor])) * scale
    # SAM 3 keeps the painting's camera on -Y, so the painted front already faces -Y (override with 'turn').
    # Refine the scale so the arm line meets KayKit's, then centre the torso in depth.
    m = _measure(co)
    arm_z = np.mean([m[s]['arm_a'] + m[s]['arm_b'] * 0.45 for s in ('l', 'r')])
    ref_z = np.mean([ref[s]['arm_a'] + ref[s]['arm_b'] * 0.45 for s in ('l', 'r')])
    k = ref_z / max(1e-6, arm_z)
    if 0.8 < k < 1.25:
        co *= k
    m = _measure(co)
    co[:, 1] -= m['torso_y'] - ref['torso_y']
    _set_verts(body.data, co)
    return turn


# ---------------------------------------------------------------------------
# Skeleton refit
# ---------------------------------------------------------------------------

def _refit_skeleton(rig, ref, ours):
    bpy.context.view_layer.objects.active = rig
    for o in bpy.context.view_layer.objects:
        o.select_set(o is rig)
    bpy.ops.object.mode_set(mode='EDIT')
    eb = rig.data.edit_bones
    saved = {b.name: (b.head.copy(), b.tail.copy(), b.z_axis.copy()) for b in eb}
    for b in eb:
        name = b.name
        side = 'l' if name.endswith('.l') else 'r' if name.endswith('.r') else None
        base = name.split('.')[0]
        head, tail, zax = saved[name]
        if side and base in ARM_CHAIN:
            s = 1.0 if side == 'l' else -1.0
            r_ref, r_our = ref[side], ours[side]
            k = (r_our['reach'] - 0.212) / max(1e-6, r_ref['reach'] - 0.212)

            def place(v):
                ax = 0.212 + (abs(v.x) - 0.212) * k
                dz = v.z - (r_ref['arm_a'] + r_ref['arm_b'] * abs(v.x))
                dy = v.y - r_ref['arm_y']
                return Vector((s * ax, r_our['arm_y'] + dy, r_our['arm_a'] + r_our['arm_b'] * ax + dz))
            b.head, b.tail = place(head), place(tail)
            b.align_roll(zax)
        elif side and base in LEG_CHAIN:
            d = Vector((ours[side]['leg_x'] - ref[side]['leg_x'], ours[side]['leg_y'] - ref[side]['leg_y'], 0.0))
            b.head, b.tail = head + d, tail + d
            b.align_roll(zax)
    bpy.ops.object.mode_set(mode='OBJECT')


# ---------------------------------------------------------------------------
# Hand-held items
# ---------------------------------------------------------------------------

def _arm_frame(rig, side):
    bones = rig.data.bones
    shoulder = bones[f'upperarm.{side}'].head_local
    wrist = bones[f'wrist.{side}'].head_local
    hand = bones[f'hand.{side}']
    axis = (hand.head_local - shoulder).normalized()
    fist = (hand.head_local + hand.tail_local) / 2
    return shoulder, wrist, fist, axis


def _item_region(pts, rig, side, shield, arm_r=None):
    """Seeds and allowed points (N x 3, rig space) for the hand and what it holds: everything past the wrist, grown
    along the surface but never back up the arm, past the shoulder or out of a slab around the hand."""
    s = 1.0 if side == 'l' else -1.0
    shoulder, wrist, fist, axis = _arm_frame(rig, side)
    sh, ax = np.array(shoulder), np.array(axis)
    rel = pts - sh
    along = rel @ ax
    radial = np.linalg.norm(rel - np.outer(along, ax), axis=1)
    wrist_t = float((np.array(wrist) - sh) @ ax)
    if arm_r is None:
        fore = (along > wrist_t * 0.5) & (along < wrist_t) & (radial < 0.25)
        arm_r = float(np.percentile(radial[fore], 80)) * 1.2 if fore.any() else 0.09
    # Seeds: the hand past the wrist (near the arm row: a hat brim may reach out past the wrist too); the item grows
    # from there along the surface.
    seeds = (pts[:, 0] * s > 0) & (along >= wrist_t) & (np.abs(pts[:, 2] - fist.z) < max(0.16, arm_r * 2.0))
    if shield:
        # Shields sit over the forearm: everything out there that is not the forearm itself.
        seeds |= ((pts[:, 0] * s > abs(shoulder.x) + 0.12) & (along < wrist_t) & (radial > arm_r * 1.15)
                  & (np.abs(pts[:, 2] - fist.z) < 0.35))
    # Items stay within a slab around the hand: wide above the arm (scythe blades, crossbow bows, staff heads), narrow
    # below it, where a staff or pike reaching the floor runs past the cape and legs.
    below = pts[:, 2] < fist.z - arm_r * 1.5
    slab = np.full(len(pts), 0.26) if shield else np.where(below, 0.16, 0.42)  # shields sit centred on the hand
    blocked = (pts[:, 0] * s < abs(shoulder.x) + 0.05) | ((along < wrist_t) & (radial <= arm_r)) | (np.abs(pts[:, 0] - fist.x) > slab)
    return seeds & ~blocked, ~blocked, arm_r


def _grow(seeds, allowed, adjacency):
    region = seeds.copy()
    stack = list(np.nonzero(region)[0])
    while stack:
        i = stack.pop()
        for j in adjacency[i]:
            if not region[j] and allowed[j]:
                region[j] = True
                stack.append(j)
    return region


def _load_concept(unit_id):
    img = bpy.data.images.load(concept_path(unit_id), check_existing=True)
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    rgb = px.reshape(h, w, 4)[::-1, :, :3]  # row 0 at the top
    corner = rgb[:4, :4].reshape(-1, 3).mean(axis=0)
    fg = np.abs(rgb - corner).max(axis=2) > 0.16
    return img, fg


def _concept_frame(fg, ours):
    """Scale (rig units per pixel) and origin that put the painted body column on the mesh's body column."""
    rows, cols = np.nonzero(fg)
    cx = float(np.median(cols))
    height = rows.max() - rows.min()
    band = np.ones(len(cols), dtype=bool)
    for _ in range(2):
        band = np.abs(cols - cx) < 0.22 * height
        cx = float(np.median(cols[band]))
    top, bottom = rows[band].min(), rows[band].max()
    k = ours['top'] / max(1, bottom - top)
    return k, cx, float(bottom)


def _cover(tris, k, cx, bottom, ds, shape):
    """Grid cells covered by the front projection of the body triangles (T x 3 x 3, rig space)."""
    gh, gw = shape
    covered = np.zeros(shape, dtype=bool)
    gx = (tris[..., 0] / k + cx) / ds - 0.5
    gy = (bottom - tris[..., 2] / k) / ds - 0.5
    span = np.maximum(np.ptp(gx, axis=1), np.ptp(gy, axis=1))
    for n in np.unique(np.clip(np.ceil(span).astype(int) + 1, 1, 64)):
        sel = np.nonzero(np.clip(np.ceil(span).astype(int) + 1, 1, 64) == n)[0]
        u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(0, 1, n + 1))
        keep = (u + v) <= 1.0
        u, v = u[keep], v[keep]
        w = 1.0 - u - v
        px = gx[sel, 0:1] * w + gx[sel, 1:2] * u + gx[sel, 2:3] * v
        py = gy[sel, 0:1] * w + gy[sel, 1:2] * u + gy[sel, 2:3] * v
        ix = np.clip(np.rint(px).astype(int), 0, gw - 1)
        iy = np.clip(np.rint(py).astype(int), 0, gh - 1)
        covered[iy.ravel(), ix.ravel()] = True
    return covered


def _card_item(unit_id, side, rig, ours, flat, y_centre, shield, arm_r, body_tris=None):
    """Build the held item from the painting: its silhouette at the hand, inflated and textured with the concept.
    SAM 3 lifted the character without what it holds, so painted pixels the reconstructed body does not cover are the
    item: that keeps hat brims and capes that touch a staff out of it."""
    img, fg = _load_concept(unit_id)
    k, cx, bottom = _concept_frame(fg, ours)
    ds = max(1, int(round(0.009 / k)))  # grid cell ~9 mm
    h, w = fg.shape
    gh, gw = h // ds, w // ds
    cells = fg[:gh * ds, :gw * ds].reshape(gh, ds, gw, ds).mean(axis=(1, 3)) > 0.5
    gy, gx = np.mgrid[0:gh, 0:gw]
    px = (gx + 0.5) * ds
    py = (gy + 0.5) * ds
    X = (px - cx) * k
    Z = (bottom - py) * k
    pts = np.stack([X.ravel(), np.zeros(X.size), Z.ravel()], axis=1)
    seeds, allowed, _ = _item_region(pts, rig, side, shield, arm_r)
    seeds = (seeds & cells.ravel()).reshape(gh, gw)
    allowed = (allowed & cells.ravel()).reshape(gh, gw)
    if body_tris is not None and len(body_tris) and not shield:
        covered = _cover(body_tris, k, cx, bottom, ds, (gh, gw))
        # Close pinholes in the projected body and allow for a little misregistration, then keep the painted fist
        # region free (it is the grip).
        grown = covered.copy()
        for _ in range(2):
            g = grown.copy()
            g[1:] |= grown[:-1]
            g[:-1] |= grown[1:]
            g[:, 1:] |= grown[:, :-1]
            g[:, :-1] |= grown[:, 1:]
            grown = g
        _, _, fist, _ = _arm_frame(rig, side)
        near_fist = (np.hypot(X - fist.x, Z - fist.z) < max(0.12, arm_r * 1.4))
        allowed &= ~grown | near_fist
        seeds &= allowed
    region = seeds.copy()
    while True:
        grown = region.copy()
        grown[1:] |= region[:-1]
        grown[:-1] |= region[1:]
        grown[:, 1:] |= region[:, :-1]
        grown[:, :-1] |= region[:, 1:]
        grown &= allowed
        if grown.sum() == region.sum():
            break
        region = grown
    if os.environ.get('PAINTED_DEBUG'):  # a folder: dump the item masks for inspection
        dbg = {'cells': cells, 'region': region, 'allowed': allowed, 'seeds': seeds}
        if body_tris is not None and len(body_tris):
            dbg['covered'] = _cover(body_tris, k, cx, bottom, ds, (gh, gw))
        np.savez(os.path.join(os.environ['PAINTED_DEBUG'], f'card_{unit_id}_{side}.npz'), **dbg)
        print('[painted] card debug', unit_id, side, 'tris', 0 if body_tris is None else len(body_tris), 'k', k, 'ds', ds)
    if region.sum() < 6:
        return None
    # Inside distance (cells, 1 on the rim) and the local half-width around each cell.
    dt = np.zeros(region.shape, dtype=np.float64)
    cur = region.copy()
    while cur.any():
        dt += cur
        er = cur.copy()
        er[1:] &= cur[:-1]
        er[:-1] &= cur[1:]
        er[:, 1:] &= cur[:, :-1]
        er[:, :-1] &= cur[:, 1:]
        er[0, :] = False
        er[-1, :] = False
        er[:, 0] = False
        er[:, -1] = False
        cur = er
    local = dt.copy()
    for _ in range(4):
        m = local.copy()
        m[1:] = np.maximum(m[1:], local[:-1])
        m[:-1] = np.maximum(m[:-1], local[1:])
        m[:, 1:] = np.maximum(m[:, 1:], local[:, :-1])
        m[:, :-1] = np.maximum(m[:, :-1], local[:, 1:])
        local = np.where(region, m, 0.0)
    t = np.maximum(dt - 1.0, 0.0)
    r = np.maximum(local - 0.5, 0.5)
    depth = flat * k * ds * np.sqrt(np.maximum(0.0, t * (2.0 * r - t)))
    rim = region & (dt <= 1.0)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new('UVMap')
    front = -np.ones(region.shape, dtype=np.int64)
    back = -np.ones(region.shape, dtype=np.int64)
    verts = []
    uvs = []
    for yy, xx in zip(*np.nonzero(region)):
        bx, bz = float(X[yy, xx]), float(Z[yy, xx])
        uv = (float(px[yy, xx]) / w, 1.0 - float(py[yy, xx]) / h)
        d = float(depth[yy, xx])
        front[yy, xx] = len(verts)
        verts.append(bm.verts.new((bx, y_centre - d, bz)))
        uvs.append(uv)
        if rim[yy, xx]:
            back[yy, xx] = front[yy, xx]
        else:
            back[yy, xx] = len(verts)
            verts.append(bm.verts.new((bx, y_centre + d, bz)))
            uvs.append(uv)
    quad = region[:-1, :-1] & region[1:, :-1] & region[:-1, 1:] & region[1:, 1:]
    for yy, xx in zip(*np.nonzero(quad)):
        cyc = [(yy, xx), (yy, xx + 1), (yy + 1, xx + 1), (yy + 1, xx)]
        for ids, flip in ((front, False), (back, True)):
            idx = [int(ids[c]) for c in cyc]
            if flip:
                idx.reverse()
            if len(set(idx)) < 3:
                continue
            try:
                f = bm.faces.new([verts[i] for i in idx])
            except ValueError:
                continue
            for loop, i in zip(f.loops, idx):
                loop[uv_layer].uv = uvs[i]
            f.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(f'painted_card_{side}')
    bm.to_mesh(mesh)
    bm.free()
    mat = bpy.data.materials.new(f'painted_card_{unit_id}')
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.5
    mat['aow_painted_card'] = True
    mesh.materials.append(mat)
    return mesh


def _split_items(unit_id, body, rig, hold, ours):
    """Cut each hand (and anything SAM 3 kept in it) off at the wrist, add the painted item, turn both into the KayKit
    grip and parent them rigidly to the hand."""
    items = []
    if not hold:
        return items
    mesh = body.data
    co = _verts(mesh)
    n = len(co)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()
    # Growth follows short edges only: SAM 3 meshes have the odd long sliver bridging a gap (a hat brim and an arm).
    adjacency = [[] for _ in range(n)]
    for e in bm.edges:
        if e.calc_length() > 0.06:
            continue
        a, b = e.verts[0].index, e.verts[1].index
        adjacency[a].append(b)
        adjacency[b].append(a)
    owner = np.full(n, '', dtype=object)
    plans = []
    for side, item in hold.items():
        s = 1.0 if side == 'l' else -1.0
        shield = item['turn'] < 0
        seeds, allowed, arm_r = _item_region(co, rig, side, shield)
        _, _, fist, _ = _arm_frame(rig, side)
        # The reconstructed body holds nothing, so the hand region is the fist plus at most a stub or a shield.
        allowed &= np.linalg.norm(co - np.array(fist), axis=1) < 0.5
        region = _grow(seeds & allowed, allowed, adjacency) & (co[:, 0] * s > 0)
        if item['card']:
            # Keep only the fist: stubs of the item SAM 3 half-kept would clash with the painted one.
            _, _, fist, _ = _arm_frame(rig, side)
            far = np.linalg.norm(co - np.array(fist), axis=1) > max(0.11, arm_r * 1.25)
            owner[region & far & (owner == '')] = 'drop'
        owner[region & (owner == '')] = side
        plans.append((side, item, arm_r))
    if os.environ.get('PAINTED_DEBUG'):
        np.savez(os.path.join(os.environ['PAINTED_DEBUG'], f'owner_{unit_id}.npz'), co=co, owner=owner.astype(str))
    face_owner = {}
    for f in bm.faces:
        sides = {owner[v.index] for v in f.verts}
        face_owner[f.index] = sides.pop() if len(sides) == 1 else 'straddle'
    for side, item, arm_r in plans:
        sub = bm.copy()
        sub.faces.ensure_lookup_table()
        keep = {i for i, o in face_owner.items() if o == side}
        bmesh.ops.delete(sub, geom=[f for f in sub.faces if f.index not in keep], context='FACES')
        bmesh.ops.delete(sub, geom=[v for v in sub.verts if not v.link_faces], context='VERTS')
        piece = bpy.data.meshes.new(f'painted_item_{side}')
        sub.to_mesh(piece)
        sub.free()
        for mat in mesh.materials:
            piece.materials.append(mat)
        hand = rig.data.bones[f'hand.{side}']
        shoulder, wrist, fist, axis = _arm_frame(rig, side)
        if item['card']:
            fist_co = _verts(piece)
            y_centre = float(np.median(fist_co[:, 1])) if len(fist_co) else float(fist.y)
            body_set = {i for i, o in face_owner.items() if o == ''}
            tris = np.array([[tuple(l.vert.co) for l in tri] for tri in bm.calc_loop_triangles() if tri[0].face.index in body_set])
            card = _card_item(unit_id, side, rig, ours, item['flat'], y_centre, item['turn'] < 0, arm_r, tris)
            if card is not None:
                offset = len(piece.materials)
                tmp = bmesh.new()
                tmp.from_mesh(card)
                for f in tmp.faces:
                    f.material_index += offset
                tmp.to_mesh(card)
                tmp.free()
                merged = bmesh.new()
                merged.from_mesh(piece)
                merged.from_mesh(card)
                merged.to_mesh(piece)
                merged.free()
                for mat in card.materials:
                    piece.materials.append(mat)
                bpy.data.meshes.remove(card)
        # Turn about the arm axis through the hand (the fist twists in place, the item swings into the grip).
        rot = Matrix.Translation(hand.head_local) @ Matrix.Rotation(math.radians(item['turn']), 4, axis) @ Matrix.Translation(-hand.head_local)
        piece.transform(rot)
        piece.update()
        obj = bpy.data.objects.new(f'painted_item_{side}', piece)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = rig
        obj.parent_type = 'BONE'
        obj.parent_bone = hand.name
        obj.matrix_parent_inverse = (hand.matrix_local @ Matrix.Translation((0, hand.length, 0))).inverted()
        obj.matrix_basis = Matrix.Identity(4)
        items.append(obj)
    gone = [f for f in bm.faces if face_owner[f.index] != '']
    bmesh.ops.delete(bm, geom=gone, context='FACES')
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return items


# ---------------------------------------------------------------------------
# Skinning
# ---------------------------------------------------------------------------

def _deform_bones(rig):
    return [b.name for b in rig.data.bones if b.name.split('.')[0] in DEFORM]


def _skin(body, rig):
    names = _deform_bones(rig)
    for b in rig.data.bones:
        b.use_deform = b.name in names
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    # Watertight proxy: bone heat needs a closed surface; the painted mesh is welded but may still have holes. Heat can
    # still fail on some shapes (wide hat brims), so try a few voxel sizes and keep the first that weights every bone.
    src = None
    for voxel in (0.022, 0.03, 0.016, 0.04, 0.012):
        proxy = bpy.data.objects.new('painted_proxy', body.data.copy())
        bpy.context.scene.collection.objects.link(proxy)
        proxy.matrix_world = body.matrix_world
        mod = proxy.modifiers.new('remesh', 'REMESH')
        mod.mode = 'VOXEL'
        mod.voxel_size = voxel
        dg = bpy.context.evaluated_depsgraph_get()
        remeshed = bpy.data.meshes.new_from_object(proxy.evaluated_get(dg))
        proxy.modifiers.clear()
        old = proxy.data
        proxy.data = remeshed
        bpy.data.meshes.remove(old)
        for o in bpy.context.view_layer.objects:
            o.select_set(False)
        proxy.select_set(True)
        rig.select_set(True)
        bpy.context.view_layer.objects.active = rig
        bpy.ops.object.parent_set(type='ARMATURE_AUTO')
        counts = {name: 0 for name in names}
        gname = {g.index: g.name for g in proxy.vertex_groups}
        for v in proxy.data.vertices:
            for g in v.groups:
                if g.weight > 0.01 and gname[g.group] in counts:
                    counts[gname[g.group]] += 1
        empty = [k for k, c in counts.items() if c == 0]
        print(f'[painted] proxy voxel {voxel}: {len(proxy.data.vertices)} verts, unweighted bones: {empty or "none"}')
        if not empty:
            src = proxy
            break
        bpy.data.objects.remove(proxy, do_unlink=True)
    if src is None:
        missing = _fallback_weights(body, rig, names)
        world = body.matrix_world.copy()
        body.parent = rig
        body.matrix_parent_inverse = rig.matrix_world.inverted()
        body.matrix_world = world
        arm = body.modifiers.new('Armature', 'ARMATURE')
        arm.object = rig
        rig.data.pose_position = 'POSE'
        return missing
    # Copy the weights onto the painted mesh from the nearest proxy vertex (in the shared rig space).
    src_co = np.array([src.matrix_world @ v.co for v in src.data.vertices])
    tree = KDTree(len(src_co))
    for i, c in enumerate(src_co):
        tree.insert(c, i)
    tree.balance()
    group_names = {g.index: g.name for g in src.vertex_groups}
    weights = [{} for _ in src.data.vertices]
    for v in src.data.vertices:
        for g in v.groups:
            if g.weight > 0.001 and group_names[g.group] in names:
                weights[v.index][group_names[g.group]] = g.weight
    groups = {name: body.vertex_groups.new(name=name) for name in names}
    heads = {b.name: np.array(rig.matrix_world @ b.head_local) for b in rig.data.bones if b.name in names}
    tails = {b.name: np.array(rig.matrix_world @ b.tail_local) for b in rig.data.bones if b.name in names}
    missing = 0
    for v in body.data.vertices:
        p = body.matrix_world @ v.co
        found = tree.find_n(p, 3)
        acc = {}
        for co, idx, dist in found:
            w = 1.0 / max(1e-4, dist)
            for name, wt in weights[idx].items():
                acc[name] = acc.get(name, 0.0) + wt * w
        if not acc:
            # Bone heat left this spot empty: use the nearest bone segment.
            missing += 1
            pv = np.array(p)
            best = min(names, key=lambda n: _seg_dist(pv, heads[n], tails[n]))
            acc = {best: 1.0}
        total = sum(acc.values())
        top = sorted(acc.items(), key=lambda kv: -kv[1])[:4]
        total = sum(w for _, w in top)
        for name, w in top:
            groups[name].add([v.index], w / total, 'REPLACE')
    bpy.data.objects.remove(src, do_unlink=True)
    world = body.matrix_world.copy()
    body.parent = rig
    body.matrix_parent_inverse = rig.matrix_world.inverted()
    body.matrix_world = world
    arm = body.modifiers.new('Armature', 'ARMATURE')
    arm.object = rig
    rig.data.pose_position = 'POSE'
    return missing


def _fallback_weights(body, rig, names):
    """When bone heat fails on every proxy: inverse-distance weights to the bone segments, limited by body region (arm
    bones only out past the shoulders, leg bones only below the hips, the head only above the neck), then smoothed
    over the mesh so joints bend softly."""
    print('[painted] bone heat failed: using region-limited distance weights')
    bones = rig.data.bones
    co = _verts(body.data)
    heads = np.array([bones[n].head_local for n in names])
    tails = np.array([bones[n].tail_local for n in names])
    ab = tails - heads
    rel = co[:, None, :] - heads[None, :, :]
    t = np.clip((rel * ab[None]).sum(axis=2) / np.maximum(1e-9, (ab * ab).sum(axis=1))[None], 0.0, 1.0)
    dist = np.linalg.norm(rel - t[..., None] * ab[None], axis=2)
    x, z = co[:, 0], co[:, 2]
    shoulder_x = abs(bones['upperarm.l'].head_local.x)
    hip_z = bones['upperleg.l'].head_local.z + 0.06
    neck_z = bones['head'].head_local.z - 0.06
    allowed = np.ones(dist.shape, dtype=bool)
    for j, name in enumerate(names):
        base, _, side = name.partition('.')
        s = 1.0 if side == 'l' else -1.0
        if base in ('upperarm', 'lowerarm', 'wrist', 'hand'):
            allowed[:, j] = x * s > shoulder_x - 0.03
        elif base in ('upperleg', 'lowerleg', 'foot', 'toes'):
            allowed[:, j] = (z < hip_z) & (x * s > -0.04)
        elif base == 'head':
            allowed[:, j] = z > neck_z
        else:
            allowed[:, j] = np.abs(x) < shoulder_x + 0.15
    w = np.where(allowed, 1.0 / (dist ** 4 + 1e-6), 0.0)
    none = w.sum(axis=1) == 0
    w[none] = 1.0 / (dist[none] ** 4 + 1e-6)
    w /= w.sum(axis=1, keepdims=True)
    adjacency = [[] for _ in range(len(co))]
    for e in body.data.edges:
        a, b = e.vertices
        adjacency[a].append(b)
        adjacency[b].append(a)
    for _ in range(4):
        avg = np.array([w[nb].mean(axis=0) if nb else w[i] for i, nb in enumerate(adjacency)])
        w = 0.5 * w + 0.5 * avg
    groups = {n: body.vertex_groups.new(name=n) for n in names}
    for i in range(len(co)):
        top = np.argsort(-w[i])[:4]
        total = w[i, top].sum()
        for j in top:
            if w[i, j] > 1e-4:
                groups[names[j]].add([i], float(w[i, j] / total), 'REPLACE')
    return len(co)


def _seg_dist(p, a, b):
    ab = b - a
    t = np.clip(np.dot(p - a, ab) / max(1e-9, np.dot(ab, ab)), 0.0, 1.0)
    return float(np.linalg.norm(p - (a + ab * t)))


# ---------------------------------------------------------------------------
# Materials: painted texture with gloss, and the faction-colour layer
# ---------------------------------------------------------------------------

def _texture(mat):
    if mat is None or not mat.use_nodes:
        return None
    bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf and bsdf.inputs['Base Color'].is_linked:
        node = bsdf.inputs['Base Color'].links[0].from_node
        if node.type == 'TEX_IMAGE':
            return node
    return next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image and n.image.size[0] > 0), None)


def _tune_material(mat, brightness):
    """SAM 3 bakes the painting's soft light into its texture and imports glossless: lift it a little and add sheen."""
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
    tex = _texture(mat)
    for name in ('Metallic',):
        if bsdf.inputs[name].is_linked:
            nt.links.remove(bsdf.inputs[name].links[0])
        bsdf.inputs[name].default_value = 0.0
    if bsdf.inputs['Roughness'].is_linked:
        nt.links.remove(bsdf.inputs['Roughness'].links[0])
    bsdf.inputs['Roughness'].default_value = 0.55
    if tex is not None and brightness != 1.0:
        hsv = nt.nodes.new('ShaderNodeHueSaturation')
        hsv.inputs['Value'].default_value = brightness
        hsv.inputs['Saturation'].default_value = 1.05
        nt.links.new(tex.outputs['Color'], hsv.inputs['Color'])
        nt.links.new(hsv.outputs['Color'], bsdf.inputs['Base Color'])


def _team_split(objs, tag, rule=TEAM_RULE):
    """Faces whose painted colour is saturated team blue move to a neutral TEAM_ material (tinted at runtime). Each face
    is judged on its own material's texture (the reconstructed body's, or the concept for painted items)."""
    masks = {}
    team_mats = {}
    count = 0
    for o in objs:
        mesh = o.data
        uv = mesh.uv_layers.active
        if uv is None:
            continue
        uvs = np.empty(len(mesh.loops) * 2, dtype=np.float64)
        uv.data.foreach_get('uv', uvs)
        uvs = uvs.reshape(-1, 2)
        slots = list(mesh.materials)
        flags = np.zeros(len(mesh.polygons), dtype=bool)
        target = [''] * len(mesh.polygons)
        for poly in mesh.polygons:
            mat = slots[poly.material_index] if poly.material_index < len(slots) else None
            node = _texture(mat)
            if node is None or mat.get('aow_painted_card'):
                continue
            image = node.image
            if image.name not in masks:
                w, h = image.size
                px = np.empty(w * h * 4, dtype=np.float32)
                image.pixels.foreach_get(px)
                px = px.reshape(h, w, 4)
                hsv = kaykit._rgb_to_hsv(px[..., :3].astype(np.float64))
                # Strongly saturated blue at any brightness, or fairly saturated blue in light (steel shadows are
                # bluish but dark).
                hue_ok = kaykit._hue_distance(hsv[..., 0], rule['hue']) <= rule['tol']
                sel = hue_ok & (((hsv[..., 1] >= rule['sat_min']) & (hsv[..., 2] >= rule['val_min']))
                                | ((hsv[..., 1] >= rule.get('mid_sat', 1.1)) & (hsv[..., 2] >= rule.get('mid_val', 1.1))))
                masks[image.name] = sel
                team_mats[image.name] = kaykit._team_material(f'{tag}_{len(team_mats)}', px, sel, w, h)
            sel = masks[image.name]
            h, w = sel.shape
            li = list(poly.loop_indices)
            pts = list(uvs[li]) + [uvs[li].mean(axis=0)]
            votes = 0
            for u, v in pts:
                xx = min(w - 1, max(0, int((u % 1.0) * w)))
                yy = min(h - 1, max(0, int((v % 1.0) * h)))
                votes += bool(sel[yy, xx])
            flags[poly.index] = votes * 2 > len(pts)
            target[poly.index] = image.name
        # Clean speckle: a face follows the majority of its edge neighbours (twice).
        edge_faces = {}
        for poly in mesh.polygons:
            for key in poly.edge_keys:
                edge_faces.setdefault(key, []).append(poly.index)
        neighbours = [[] for _ in mesh.polygons]
        for faces in edge_faces.values():
            for a in faces:
                neighbours[a].extend(b for b in faces if b != a)
        for _ in range(2):
            new_flags = flags.copy()
            for i, nb in enumerate(neighbours):
                if len(nb) >= 2:
                    share = flags[nb].mean()
                    if share > 0.66:
                        new_flags[i] = True
                    elif share < 0.34:
                        new_flags[i] = False
            flags = new_flags
        slot_of = {}
        for poly in mesh.polygons:
            name = target[poly.index]
            if not flags[poly.index] or not name:
                continue
            if name not in slot_of:
                mesh.materials.append(team_mats[name])
                slot_of[name] = len(mesh.materials) - 1
            poly.material_index = slot_of[name]
            count += 1
    return count


# ---------------------------------------------------------------------------
# Entry point
# ---------------------------------------------------------------------------

def load(unit_id, spec, height_m):
    """Build the painted unit on its KayKit skeleton. Returns a kaykit.Character ready for the clip sampler."""
    cfg = PAINTED[unit_id]
    hold = cfg.get('hold', {})
    keep = [k for k in spec['keep'] if not any(w in k for w in WEAPON_WORDS)]
    char = kaykit.load(spec['character'], keep=keep, hide=spec['hide'], height_m=height_m)
    rig = char.rig
    # Reference measurements on the KayKit body in its rest T-pose (what the concept repainted).
    rig.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    kk_points = _rig_points(char.meshes, rig)
    # Arms and legs are measured on the bare body: KayKit hats (the Mage's) reach further out than the fists.
    headwear = ('Hat', 'Helmet', 'Hood', 'Cape', 'Cloak')
    bare = [o for o in char.meshes if not o.name.split('.')[0].endswith(headwear) and o.parent_type != 'BONE']
    ref = _measure(_rig_points(bare or char.meshes, rig))
    col = _column(kk_points, 0.0, 0.42)
    ref_height = float(col[:, 2].max() - max(0.0, col[:, 2].min()))
    for o in list(char.meshes):
        bpy.data.objects.remove(o, do_unlink=True)
    char.meshes = []
    for o in [c for c in rig.children if c.type == 'MESH']:
        bpy.data.objects.remove(o, do_unlink=True)

    body = _import_body(mesh_path(unit_id))
    turn = _orient_and_fit(body, ref, ref_height, hold, cfg.get('turn'))
    ours = _measure(_verts(body.data))
    print(f'[painted] {unit_id}: turned {turn:.0f} deg, reach r {ours["r"]["reach"]:.3f}/{ref["r"]["reach"]:.3f} '
          f'l {ours["l"]["reach"]:.3f}/{ref["l"]["reach"]:.3f}, arm z {ours["r"]["arm_a"]:.3f}/{ref["r"]["arm_a"]:.3f}')
    # Mesh coordinates are rig-space: parent with an identity offset.
    body.parent = rig
    body.matrix_parent_inverse = Matrix.Identity(4)
    body.matrix_basis = Matrix.Identity(4)
    _refit_skeleton(rig, ref, ours)
    items = _split_items(unit_id, body, rig, hold, ours)
    body.parent = None
    body.matrix_world = rig.matrix_world.copy()
    missing = _skin(body, rig)
    print(f'[painted] {unit_id}: {len(body.data.vertices)} body verts, {len(items)} held items, {missing} verts weighted by distance')
    for mat in {m for o in [body] + items for m in o.data.materials if m and not m.get('aow_painted_card')}:
        _tune_material(mat, cfg.get('brightness', 1.12))
    team = _team_split([body] + items, unit_id, cfg.get('team', TEAM_RULE))
    print(f'[painted] {unit_id}: {team} team faces')
    char.meshes = [body] + items
    char.extras = list(items)
    bpy.context.view_layer.update()
    return char
