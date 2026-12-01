"""
Turret heads from meshes reconstructed from painted concepts (Codex concept art -> SAM 3 image-to-3D, see
scripts/assets/generated_manifest.json). The GLBs live in assets-build/gen/turrets/<turret>.glb (git-ignored).

A head keeps the build_structures contract: an empty 'Head' whose origin is the turret pivot (the turntable top), firing
along +X. The mesh is turned so its muzzle points +X, scaled to the turret's length, seated on the pivot, then:
  Mk I   the bare weapon (slightly smaller)
  Mk II  + a gold band around the collar
  Mk III + a second band, a glowing gem in the age's accent colour and a little more size
  fired  recoils back along the barrel and kicks up a few degrees.
Turrets without a mesh fall back to their procedural heads.
"""
import math
import os

import bpy
from mathutils import Matrix, Vector

from . import aow

# yaw: degrees about Z that turn the reconstructed mesh so its muzzle points +X (SAM 3 meshes face -Y, so mostly 90; a few
# come out reversed, and the volley rack is turned partly toward the camera so its crossbows read);
# length: metres along the barrel; lift: extra height of the mesh bottom above the default seat; accent: Mk III gem.
SPECS = {
    'ballista': {'yaw': 90, 'length': 2.0, 'accent': 'ember'},
    'stone_thrower': {'yaw': 270, 'length': 1.9, 'accent': 'ember'},
    'volley_loft': {'yaw': 50, 'length': 1.8, 'accent': 'ember'},
    'runed_ballista': {'yaw': 270, 'length': 2.1, 'accent': 'arcane_cyan'},
    'ember_font': {'yaw': 90, 'length': 1.8, 'accent': 'arcane_cyan'},
    'frost_spire': {'yaw': 90, 'length': 2.0, 'accent': 'arcane_cyan'},
    'thunder_harpoon': {'yaw': 90, 'length': 2.1, 'accent': 'nature_glow'},
    'boulder_sling': {'yaw': 270, 'length': 1.9, 'accent': 'nature_glow'},
    'thorn_spitter': {'yaw': 90, 'length': 1.8, 'accent': 'nature_glow'},
    'runecannon': {'yaw': 90, 'length': 2.2, 'accent': 'rune_orange'},
    'rocket_battery': {'yaw': 90, 'length': 1.9, 'accent': 'rune_orange'},
    'storm_coil': {'yaw': 90, 'length': 2.0, 'accent': 'rune_orange'},
    'starfall_prism': {'yaw': 90, 'length': 2.1, 'accent': 'star_glow'},
    'nova_mortar': {'yaw': 90, 'length': 1.8, 'accent': 'star_glow'},
    'void_lance': {'yaw': 90, 'length': 2.3, 'accent': 'star_glow'},
}
SEAT_Z = -0.32          # mesh bottom below the pivot: the collar sits in the mount's turntable
FORWARD_BIAS = 0.3      # the mesh centre sits this far forward of the pivot (the barrel overhangs the mount)
MAX_HEIGHT = 1.55       # metres: tall concepts are scaled down to fit the head frame
LEVEL_SCALE = (0.92, 1.0, 1.08)

_CACHE = {}


def path(turret_id):
    return os.path.join(aow.repo_root(), 'assets-build', 'gen', 'turrets', f'{turret_id}.glb')


def available(turret_id):
    return turret_id in SPECS and os.path.exists(path(turret_id))


def _meshes(turret_id):
    """Import once per scene; mesh data is baked to world space and normalised to unit length along X."""
    cached = _CACHE.get(turret_id)
    if cached:
        try:
            if all(bpy.data.meshes.get(m.name) == m for m in cached):
                return cached
        except ReferenceError:
            pass
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path(turret_id))
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    spec = SPECS[turret_id]
    turn = Matrix.Rotation(math.radians(spec['yaw']), 4, 'Z')
    meshes = []
    for o in new:
        if o.type == 'MESH':
            o.data.transform(turn @ o.matrix_world)
            meshes.append(o.data)
    verts = [v.co for m in meshes for v in m.vertices]
    lo = Vector((min(v.x for v in verts), min(v.y for v in verts), min(v.z for v in verts)))
    hi = Vector((max(v.x for v in verts), max(v.y for v in verts), max(v.z for v in verts)))
    size = hi - lo
    scale = 1.0 / max(1e-6, size.x)
    centre = (lo + hi) / 2
    fix = Matrix.Scale(scale, 4) @ Matrix.Translation((-centre.x, -centre.y, -lo.z))
    for m in meshes:
        m.transform(fix)
        m.use_fake_user = True
    for o in new:
        bpy.data.objects.remove(o, do_unlink=True)
    _CACHE[turret_id] = meshes
    return meshes


def head(turret_id, level, fired):
    spec = SPECS[turret_id]
    root = aow.empty('Head')
    body = aow.empty('mesh_head', parent=root)
    meshes = _meshes(turret_id)
    height = max(v.co.z for m in meshes for v in m.vertices)  # in unit-length space
    length = spec['length'] * LEVEL_SCALE[level]
    if height * length > MAX_HEIGHT:
        length = MAX_HEIGHT / height
    body.scale = (length, length, length)
    recoil = -0.18 if fired else 0.0
    body.location = (FORWARD_BIAS + recoil, 0.0, SEAT_Z + spec.get('lift', 0.0))
    if fired:
        body.rotation_euler = (0.0, math.radians(-4), 0.0)
    for k, data in enumerate(meshes):
        obj = bpy.data.objects.new(f'mesh_head_{k}', data)
        bpy.context.scene.collection.objects.link(obj)
        obj.parent = body
    gold = aow.preset('gold')
    if level >= 1:
        aow.torus('mk_band', 0.36, 0.045, (0.0, 0.0, SEAT_Z + 0.06), gold, root, major_segments=32, minor_segments=8)
    if level >= 2:
        aow.torus('mk_band2', 0.3, 0.04, (0.0, 0.0, SEAT_Z + 0.16), gold, root, major_segments=32, minor_segments=8)
        aow.sphere('mk_gem', 0.09, (-0.05, -0.36, SEAT_Z + 0.11), aow.preset(spec['accent']), root, scale=(0.8, 0.5, 1.2), segments=16, rings=10)
    return root


def head_fn(turret_id):
    """A build_structures head function for this turret, or None to keep its procedural head."""
    if not available(turret_id):
        return None
    return lambda level, fired: head(turret_id, level, fired)
