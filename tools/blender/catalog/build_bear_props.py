"""Single-source Blender builder for the Mudrolíno bear companion prop pack (`bear-props.glb`).

Reads `src/avatar/companionPropsSpec.json`, constructs all 8 prop root nodes (plus
child `Prop_ThinkBulb_Rays`) and all 6 facial nodes in bear bone-local Y-up centimetre
coordinates (`+X` left, `+Y` up, `+Z` forward; 1.0 unit = 1 cm matching Bear_fixed_outfit
armature scale 0.01), rotates geometry and child local offsets into Blender Z-up via
R_x(+90 deg), exports a compact Y-up glTF 2.0 GLB, and writes a JSON build report.
"""
import argparse
import gzip
import hashlib
import json
import math
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

# Standard Y-up -> Blender Z-up mapping: (x, y, z) -> (x, -z, y).
# Blender's glTF exporter with export_yup=True applies the exact inverse R_x(-90 deg),
# preserving exact glTF Y-up centimetre coordinates and outward face winding.
YUP_TO_BLENDER = Euler((math.pi / 2.0, 0.0, 0.0), 'XYZ').to_matrix().to_4x4()
CYL_Y = Euler((-math.pi / 2.0, 0.0, 0.0), 'XYZ').to_matrix().to_4x4()

# Measured Head-local cm face Z(y, x) on Bear_fixed_outfit:
# y rows: 28.0..48.0 step 2.5 (9 rows); x cols: -32..32 step 4 (17 cols)
FACE_Y_MIN = 28.0
FACE_Y_STEP = 2.5
FACE_X_MIN = -32.0
FACE_X_STEP = 4.0
FACE_Z_GRID = (
    (35.75, 37.35, 38.56, 39.39, 46.14, 51.87, 55.18, 59.56, 60.39, 60.00, 58.26, 53.68, 49.05, 39.68, 38.49, 37.24, 34.98),
    (33.69, 35.30, 36.13, 36.21, 37.37, 49.62, 53.30, 59.22, 59.95, 59.73, 57.88, 51.65, 45.35, 36.49, 36.07, 35.33, 33.38),
    (32.29, 33.89, 34.99, 36.69, 38.27, 39.02, 49.56, 51.74, 56.38, 55.97, 50.92, 46.91, 36.78, 35.07, 33.75, 33.19, 31.72),
    (31.47, 33.24, 34.60, 36.72, 38.20, 38.90, 40.77, 41.78, 47.23, 46.42, 40.45, 38.34, 37.16, 35.68, 33.07, 31.72, 30.05),
    (30.61, 32.59, 34.21, 35.25, 37.15, 39.06, 40.68, 41.62, 41.90, 41.44, 40.28, 38.34, 36.67, 34.99, 32.90, 31.04, 28.64),
    (29.12, 31.91, 33.75, 35.19, 36.72, 39.08, 40.56, 41.41, 41.63, 41.20, 40.07, 38.28, 34.22, 33.33, 32.29, 30.31, 27.28),
    (28.12, 30.92, 33.31, 35.49, 36.95, 39.02, 40.39, 41.16, 41.35, 40.97, 39.90, 38.01, 35.77, 33.66, 31.54, 29.11, 25.91),
    (27.15, 30.38, 33.21, 35.44, 36.83, 38.87, 40.09, 40.82, 40.97, 40.50, 39.47, 37.55, 35.39, 33.59, 31.11, 28.10, 24.83),
    (25.81, 29.40, 32.56, 35.02, 36.72, 38.53, 39.48, 40.29, 40.40, 39.98, 39.00, 37.09, 34.95, 33.00, 30.57, 27.46, 23.40),
)

# Measured skull perimeter ring (x, z) at y = 35.5 cm every 15 deg from front (+Z toward +X)
STRAP_RING_Y355 = (
    (0.0, 47.23), (10.51, 39.24), (20.41, 35.36), (30.54, 30.54),
    (40.49, 23.37), (45.17, 12.10), (45.76, 0.0), (43.73, -11.72),
    (38.77, -22.39), (30.92, -30.92), (21.25, -36.81), (10.69, -39.91),
    (0.0, -41.03), (-10.77, -40.19), (-21.42, -37.10), (-31.55, -31.55),
    (-39.80, -22.98), (-45.10, -12.08), (-47.02, 0.0), (-45.83, 12.28),
    (-41.23, 23.81), (-31.63, 31.63), (-20.78, 35.99), (-10.64, 39.69),
)

# Measured Head-local cm muzzle Z(y, x) on Bear_fixed_outfit:
# y rows: 10.0..22.0 step 1.5 (9 rows); x cols: -12..12 step 4 (7 cols)
MUZZLE_Y_MIN = 10.0
MUZZLE_Y_STEP = 1.5
MUZZLE_X_MIN = -12.0
MUZZLE_X_STEP = 4.0
MUZZLE_Z_GRID = (
    (48.29, 50.22, 51.68, 52.33, 51.72, 50.71, 48.45),
    (49.13, 51.05, 52.55, 53.25, 52.98, 51.48, 49.38),
    (49.96, 51.75, 53.24, 53.82, 53.54, 52.01, 50.09),
    (50.76, 52.36, 53.50, 54.24, 53.87, 52.53, 50.78),
    (51.43, 52.66, 55.83, 56.56, 56.08, 54.35, 51.29),
    (52.17, 54.29, 57.09, 57.37, 57.04, 55.60, 51.76),
    (52.74, 55.18, 57.51, 57.77, 57.59, 56.35, 52.53),
    (53.50, 55.88, 57.46, 57.64, 57.62, 56.81, 53.82),
    (53.81, 56.20, 57.36, 57.51, 57.29, 56.66, 54.54),
)


def _hex_to_linear(hex_color):
    channels = [int(hex_color[i:i + 2], 16) / 255.0 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channels]


def _make_material(
    name,
    hex_color,
    roughness=0.5,
    metallic=0.0,
    emissive_hex=None,
    emissive_strength=0.0,
    alpha=1.0,
    double_sided=False,
):
    mat = bpy.data.materials.new(name)
    if mat.node_tree is None:
        mat.use_nodes = True
    linear = _hex_to_linear(hex_color)
    mat.diffuse_color = (*linear, alpha)
    mat.use_backface_culling = not double_sided
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if bsdf is not None:
        bsdf.inputs['Base Color'].default_value = (*linear, 1.0)
        bsdf.inputs['Roughness'].default_value = roughness
        bsdf.inputs['Metallic'].default_value = metallic
        if emissive_hex is not None and emissive_strength > 0.0:
            em_lin = _hex_to_linear(emissive_hex)
            bsdf.inputs['Emission Color'].default_value = (*em_lin, 1.0)
            bsdf.inputs['Emission Strength'].default_value = min(1.0, emissive_strength)
        if alpha < 1.0:
            bsdf.inputs['Alpha'].default_value = alpha
    if alpha < 1.0:
        if hasattr(mat, 'blend_method'):
            mat.blend_method = 'BLEND'
        if hasattr(mat, 'surface_render_method'):
            mat.surface_render_method = 'BLENDED'
    return mat


def _build_materials():
    return {
        'wood': _make_material('Prop_Wood', '#5C3A21', roughness=0.55, metallic=0.10),
        'brass': _make_material('Prop_Brass', '#F59E0B', roughness=0.30, metallic=0.65),
        'lens': _make_material('Prop_Lens', '#7DD3FC', roughness=0.15, metallic=0.05, alpha=0.45),
        'bulb': _make_material(
            'Prop_Bulb', '#FDE047', roughness=0.20, metallic=0.0, emissive_hex='#FACC15', emissive_strength=0.65
        ),
        'silver': _make_material('Prop_Silver', '#94A3B8', roughness=0.35, metallic=0.70),
        'dark': _make_material('Prop_Dark', '#1E293B', roughness=0.45, metallic=0.10),
        'red': _make_material('Prop_Red', '#E11D48', roughness=0.38, metallic=0.08),
        'strap': _make_material('Prop_Mask_Strap', '#9F1239', roughness=0.55, metallic=0.05),
        'flag_wood': _make_material('Prop_Flag_Wood', '#92400E', roughness=0.55, metallic=0.0),
        'flag_gold': _make_material('Prop_Flag_Gold', '#FACC15', roughness=0.30, metallic=0.50),
        'flag_cloth': _make_material('Prop_Flag_Cloth', '#EF4444', roughness=0.40, metallic=0.0, double_sided=True),
        'maraca_wood': _make_material('Prop_Maraca_Wood', '#B45309', roughness=0.50, metallic=0.0),
        'orange': _make_material('Prop_Orange', '#F97316', roughness=0.35, metallic=0.0),
        'yellow': _make_material('Prop_Yellow', '#FACC15', roughness=0.35, metallic=0.0),
        'teal': _make_material('Prop_Teal', '#14B8A6', roughness=0.35, metallic=0.0),
        'crown_gold': _make_material(
            'Prop_Crown_Gold', '#FACC15', roughness=0.22, metallic=0.78, emissive_hex='#D97706', emissive_strength=0.25
        ),
        'jewel_ruby': _make_material('Prop_Jewel_Ruby', '#E11D48', roughness=0.18, metallic=0.15),
        'jewel_sapphire': _make_material('Prop_Jewel_Sapphire', '#2563EB', roughness=0.18, metallic=0.15),
        'jewel_emerald': _make_material('Prop_Jewel_Emerald', '#10B981', roughness=0.18, metallic=0.15),
        'jewel_amethyst': _make_material('Prop_Jewel_Amethyst', '#9333EA', roughness=0.18, metallic=0.15),
        'eyelid': _make_material('Prop_Eyelid_Fur', '#C9823B', roughness=0.72, metallic=0.0, double_sided=True),
        'brow': _make_material('Prop_Brow_Dark', '#4A2811', roughness=0.75, metallic=0.0),
        'mouth_dark': _make_material('Prop_Mouth_Cavity', '#3B1710', roughness=0.85, metallic=0.0, double_sided=True),
        'tongue': _make_material('Prop_Mouth_Tongue', '#FB7185', roughness=0.45, metallic=0.0, double_sided=True),
    }


def _orient_y_matrix(origin, y_dir):
    y_vec = Vector(y_dir).normalized()
    q = Vector((0.0, 1.0, 0.0)).rotation_difference(y_vec)
    return Matrix.Translation(origin) @ q.to_matrix().to_4x4()


def _add_part(bm, geom_fn, matrix, mat_index=0, smooth=True):
    temp = bmesh.new()
    geom_fn(temp)
    bmesh.ops.transform(temp, matrix=matrix, verts=temp.verts)
    temp.faces.ensure_lookup_table()
    for f in temp.faces:
        f.material_index = mat_index
    vert_map = {v: bm.verts.new(v.co) for v in temp.verts}
    for f in temp.faces:
        try:
            nf = bm.faces.new([vert_map[v] for v in f.verts])
            nf.material_index = f.material_index
            nf.smooth = smooth
        except ValueError:
            pass
    temp.free()


def _add_torus(bm, major_r, minor_r, maj_segs=20, min_segs=8, matrix=Matrix.Identity(4), mat_index=0):
    rings = []
    for i in range(maj_segs):
        u = (2.0 * math.pi * i) / maj_segs
        cu, su = math.cos(u), math.sin(u)
        row = []
        for j in range(min_segs):
            v = (2.0 * math.pi * j) / min_segs
            r = major_r + minor_r * math.cos(v)
            pt = matrix @ Vector((r * cu, r * su, minor_r * math.sin(v)))
            row.append(bm.verts.new(pt))
        rings.append(row)
    for i in range(maj_segs):
        inx = (i + 1) % maj_segs
        for j in range(min_segs):
            jn = (j + 1) % min_segs
            try:
                f = bm.faces.new((rings[i][j], rings[inx][j], rings[inx][jn], rings[i][jn]))
                f.material_index = mat_index
                f.smooth = True
            except ValueError:
                pass


def _add_octahedron(bm, radius, matrix=Matrix.Identity(4), mat_index=0):
    pts = (
        (radius, 0.0, 0.0),
        (-radius, 0.0, 0.0),
        (0.0, radius, 0.0),
        (0.0, -radius, 0.0),
        (0.0, 0.0, radius),
        (0.0, 0.0, -radius),
    )
    verts = [bm.verts.new(matrix @ Vector(p)) for p in pts]
    faces = (
        (0, 2, 4), (4, 2, 1), (1, 2, 5), (5, 2, 0),
        (4, 3, 0), (1, 3, 4), (5, 3, 1), (0, 3, 5),
    )
    for tri in faces:
        try:
            f = bm.faces.new((verts[tri[0]], verts[tri[1]], verts[tri[2]]))
            f.material_index = mat_index
            f.smooth = True
        except ValueError:
            pass


def _finalize_mesh(name, bm, materials, recalc_normals=True):
    if recalc_normals:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.transform(bm, matrix=YUP_TO_BLENDER, verts=bm.verts)
    # Snap coordinates to 1/64 cm (0.156 mm world) binary fractions for cleaner gzip entropy
    for v in bm.verts:
        v.co.x = round(v.co.x * 64.0) / 64.0
        v.co.y = round(v.co.y * 64.0) / 64.0
        v.co.z = round(v.co.z * 64.0) / 64.0
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for mat in materials:
        mesh.materials.append(mat)
    mesh.update()
    return mesh


def _create_mesh_object(name, mesh, parent=None, yup_location=(0.0, 0.0, 0.0)):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    loc = YUP_TO_BLENDER @ Vector(yup_location)
    obj.location = (loc.x, loc.y, loc.z)
    obj.rotation_mode = 'XYZ'
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    return obj


def sample_face_z(x, y):
    clamped_x = max(-32.0, min(32.0, x))
    fx = (clamped_x - FACE_X_MIN) / FACE_X_STEP
    fy = max(0.0, min(8.0, (y - FACE_Y_MIN) / FACE_Y_STEP))
    ix0 = min(15, max(0, int(math.floor(fx))))
    iy0 = min(7, max(0, int(math.floor(fy))))
    tx = fx - ix0
    ty = fy - iy0
    z00 = FACE_Z_GRID[iy0][ix0]
    z10 = FACE_Z_GRID[iy0][ix0 + 1]
    z01 = FACE_Z_GRID[iy0 + 1][ix0]
    z11 = FACE_Z_GRID[iy0 + 1][ix0 + 1]
    z_edge = (z00 * (1.0 - tx) + z10 * tx) * (1.0 - ty) + (z01 * (1.0 - tx) + z11 * tx) * ty
    extra_x = max(0.0, abs(x) - 32.0)
    return z_edge - 0.58 * extra_x


def sample_strap_ring(deg):
    wrapped = deg % 360.0
    step = 15.0
    idx = int(wrapped // step) % 24
    nxt = (idx + 1) % 24
    t = (wrapped - idx * step) / step
    x0, z0 = STRAP_RING_Y355[idx]
    x1, z1 = STRAP_RING_Y355[nxt]
    return x0 * (1.0 - t) + x1 * t, z0 * (1.0 - t) + z1 * t


def mask_surface_point(side_sign, theta, v, dz=0.0):
    eye_cx = -17.4 if side_sign < 0 else 17.6
    eye_cy = 35.5 if side_sign < 0 else 36.7
    cx = eye_cx * (1.0 - 0.1 * v) + side_sign * 18.0 * (0.1 * v)
    cy = eye_cy * (1.0 - v) + 37.6 * v
    rx = 5.4 + v * 12.8
    ry = 4.9 + v * 3.8
    sin_t = math.sin(theta)
    cos_t = math.cos(theta)
    raw_x = cx + rx * cos_t
    raw_y = cy + ry * sin_t
    x = min(0.0, raw_x) if side_sign < 0 else max(0.0, raw_x)
    outer_dist = max(0.0, abs(x) - 19.0) / 14.0
    wing_lift = 2.6 * v * (outer_dist ** 1.35) * (1.0 if sin_t > -0.25 else 0.25)
    min_y_floor = 31.8 + 5.8 * math.exp(-(x * x) / 155.0)
    y = max(min_y_floor, raw_y + wing_lift)
    face_z = sample_face_z(x, y)
    snout_clear = 1.65 * math.exp(-(x * x) / 180.0) * math.exp(-(((y - 33.5) / 3.8) ** 2))
    left_snout_shoulder = 1.55 * math.exp(-(((x - 8.5) / 3.8) ** 2)) * math.exp(-(((y - 34.8) / 2.4) ** 2))
    z = face_z + 2.1 + snout_clear + left_snout_shoulder + dz
    return (x, y, z)


def _sample_muzzle_z(x, y_head):
    clamped_x = max(-12.0, min(12.0, x))
    fx = (clamped_x - MUZZLE_X_MIN) / MUZZLE_X_STEP
    fy = max(0.0, min(8.0, (y_head - MUZZLE_Y_MIN) / MUZZLE_Y_STEP))
    ix0 = min(5, max(0, int(math.floor(fx))))
    iy0 = min(7, max(0, int(math.floor(fy))))
    tx, ty = fx - ix0, fy - iy0
    z00, z10 = MUZZLE_Z_GRID[iy0][ix0], MUZZLE_Z_GRID[iy0][ix0 + 1]
    z01, z11 = MUZZLE_Z_GRID[iy0 + 1][ix0], MUZZLE_Z_GRID[iy0 + 1][ix0 + 1]
    return (z00 * (1.0 - tx) + z10 * tx) * (1.0 - ty) + (z01 * (1.0 - tx) + z11 * tx) * ty


def _build_curved_mouth_shell(bm, rx, top_offset, bot_offset, z_offset, mat_index, mouth_pivot_y, smile_lift=0.0, rings=3, segs=18):
    center_y = (top_offset + bot_offset) * 0.5
    ry = (top_offset - bot_offset) * 0.5
    center = bm.verts.new((0.0, center_y, _sample_muzzle_z(0.0, mouth_pivot_y + center_y) + z_offset))
    ring_verts = []
    for r in range(1, rings + 1):
        t = r / rings
        row = []
        for s in range(segs):
            a = (2.0 * math.pi * s) / segs
            ca = math.cos(a)
            sa = math.sin(a)
            x = rx * t * ca
            y_off = center_y + ry * t * sa + smile_lift * (ca * ca) * t
            z = _sample_muzzle_z(x, mouth_pivot_y + y_off) + z_offset
            row.append(bm.verts.new((x, y_off, z)))
        ring_verts.append(row)
    for s in range(segs):
        sn = (s + 1) % segs
        try:
            f = bm.faces.new((center, ring_verts[0][s], ring_verts[0][sn]))
            f.material_index = mat_index
            f.smooth = True
        except ValueError:
            pass
    for r in range(rings - 1):
        for s in range(segs):
            sn = (s + 1) % segs
            try:
                f = bm.faces.new((ring_verts[r][s], ring_verts[r + 1][s], ring_verts[r + 1][sn], ring_verts[r][sn]))
                f.material_index = mat_index
                f.smooth = True
            except ValueError:
                pass
    bm.normal_update()
    for f in bm.faces:
        if f.normal.z < 0.0:
            f.normal_flip()


def build_magnifying_glass(node_name, mats):
    """Build Prop_SearchGlass in Socket_RightSearch local cm space."""
    bm = bmesh.new()
    holder = _orient_y_matrix((0.0, 0.0, 0.0), (0.38, 0.52, 0.765))
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=10, radius1=2.1, radius2=1.8, depth=22.0),
        holder @ Matrix.Translation((0.0, 8.0, 0.0)) @ CYL_Y,
        0,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=10, radius1=2.4, radius2=2.4, depth=3.6),
        holder @ Matrix.Translation((0.0, 20.0, 0.0)) @ CYL_Y,
        1,
    )
    head_mat = holder @ Matrix.Translation((0.0, 35.5, 0.0)) @ Euler((0.3678, -2.5779, -1.1420), 'XYZ').to_matrix().to_4x4()
    _add_torus(bm, 14.2, 2.1, maj_segs=18, min_segs=6, matrix=head_mat, mat_index=1)
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=16, radius1=13.0, radius2=13.0, depth=1.4),
        head_mat,
        2,
    )
    mesh = _finalize_mesh(node_name, bm, [mats['wood'], mats['brass'], mats['lens']])
    return _create_mesh_object(node_name, mesh)


def build_lightbulb(node_name, rays_node_name, mats):
    """Build Prop_ThinkBulb and child Prop_ThinkBulb_Rays in Socket_HeadBulb local cm space."""
    bm = bmesh.new()
    _add_part(
        bm,
        lambda t: bmesh.ops.create_uvsphere(t, u_segments=14, v_segments=8, radius=9.2),
        Matrix.Translation((0.0, 5.6, 0.0)),
        0,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=12, radius1=4.6, radius2=7.4, depth=5.4),
        CYL_Y,
        0,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=12, radius1=4.0, radius2=4.6, depth=4.4),
        Matrix.Translation((0.0, -3.8, 0.0)) @ CYL_Y,
        1,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_uvsphere(t, u_segments=8, v_segments=5, radius=2.5),
        Matrix.Translation((0.0, -6.4, 0.0)),
        2,
    )
    bulb_mesh = _finalize_mesh(node_name, bm, [mats['bulb'], mats['silver'], mats['dark']])
    bulb_obj = _create_mesh_object(node_name, bulb_mesh)

    # Rays live as a distinct child node centered at the globe (0, 5.6, 0) so runtime can pulse/spin them
    bm_rays = bmesh.new()
    for i in range(5):
        angle = -math.pi * 0.38 + (i / 4.0) * math.pi * 0.76
        ray_mat = (
            Matrix.Translation((math.sin(angle) * 12.6, math.cos(angle) * 12.6, 0.0))
            @ Euler((0.0, 0.0, -angle), 'XYZ').to_matrix().to_4x4()
            @ CYL_Y
        )
        _add_part(
            bm_rays,
            lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=6, radius1=1.05, radius2=1.05, depth=4.0),
            ray_mat,
            0,
        )
    rays_mesh = _finalize_mesh(rays_node_name, bm_rays, [mats['bulb']])
    rays_obj = _create_mesh_object(rays_node_name, rays_mesh, parent=bulb_obj, yup_location=(0.0, 5.6, 0.0))
    return bulb_obj, rays_obj


def build_superhero_mask(node_name, socket_origin, mats):
    """Build Prop_FlexMask (beveled mask + wrap-around strap) shifted into Socket_HeadMask local cm space."""
    ox, oy, oz = socket_origin
    bm = bmesh.new()
    profile = (
        (0.04, 2.0), (0.50, 2.1), (0.96, 2.0),
        (0.96, 0.0), (0.50, 0.0), (0.04, 0.0),
    )
    segs = 20
    p_len = len(profile)
    for side_sign in (-1.0, 1.0):
        grid = []
        for v, dz in profile:
            row = []
            for s in range(segs):
                theta = (2.0 * math.pi * s) / segs
                px, py, pz = mask_surface_point(side_sign, theta, v, dz)
                row.append(bm.verts.new((px - ox, py - oy, pz - oz)))
            grid.append(row)
        for k in range(p_len):
            kn = (k + 1) % p_len
            for s in range(segs):
                sn = (s + 1) % segs
                try:
                    f = bm.faces.new((grid[k][s], grid[k][sn], grid[kn][sn], grid[kn][s]))
                    f.material_index = 0
                    f.smooth = True
                except ValueError:
                    pass

    deg_steps = 14
    strap_cross = ((-1.35, -0.15), (1.35, -0.15), (1.35, 1.05), (-1.35, 1.05))
    rings_s = []
    for i in range(deg_steps + 1):
        u = i / deg_steps
        deg = 42.0 + (318.0 - 42.0) * u
        sx, sz = sample_strap_ring(deg)
        length = math.hypot(sx, sz) or 1.0
        nx, nz = sx / length, sz / length
        y_mid = 35.5 + 1.2 * ((abs(u - 0.5) * 2.0) ** 2)
        rings_s.append([
            bm.verts.new((sx + nx * (1.2 + dr) - ox, y_mid + dy - oy, sz + nz * (1.2 + dr) - oz))
            for dy, dr in strap_cross
        ])
    for i in range(deg_steps):
        for c in range(4):
            cn = (c + 1) % 4
            try:
                f = bm.faces.new((rings_s[i][c], rings_s[i + 1][c], rings_s[i + 1][cn], rings_s[i][cn]))
                f.material_index = 1
                f.smooth = True
            except ValueError:
                pass
    mesh = _finalize_mesh(node_name, bm, [mats['red'], mats['strap']])
    return _create_mesh_object(node_name, mesh)


def build_top_hat(node_name, mats):
    """Build Prop_BowHat in Socket_HeadHat local cm space (upright along +Y)."""
    bm = bmesh.new()
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=16, radius1=20.8, radius2=20.6, depth=2.2),
        Matrix.Translation((0.0, 1.1, 0.0)) @ CYL_Y,
        0,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=16, radius1=14.6, radius2=14.6, depth=4.2),
        Matrix.Translation((0.0, 3.8, 0.0)) @ CYL_Y,
        1,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=16, radius1=14.1, radius2=16.2, depth=20.8),
        Matrix.Translation((0.0, 12.6, 0.0)) @ CYL_Y,
        0,
    )
    mesh = _finalize_mesh(node_name, bm, [mats['dark'], mats['red']])
    return _create_mesh_object(node_name, mesh)


def build_pennant_flag(node_name, mats):
    """Build Prop_MarchFlag in Socket_RightFlagGrip local cm space (pole along +Z grip tunnel)."""
    bm = bmesh.new()
    holder = _orient_y_matrix((0.0, 0.0, 0.0), (0.0, 0.14, 0.99))
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=8, radius1=2.0, radius2=2.0, depth=66.0),
        holder @ Matrix.Translation((0.0, 33.0, 0.0)) @ CYL_Y,
        0,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_uvsphere(t, u_segments=8, v_segments=5, radius=3.8),
        holder @ Matrix.Translation((0.0, 67.0, 0.0)),
        1,
    )
    segs_x = 8
    yaw = 0.25
    cos_y, sin_y = math.cos(yaw), math.sin(yaw)
    half_thick = 0.7
    front_cols = []
    back_cols = []
    for z_side, cols in ((1.0, front_cols), (-1.0, back_cols)):
        for i in range(segs_x + 1):
            u = i / segs_x
            x_raw = u * 34.0
            y_top = 65.0 - 5.0 * u + 1.6 * math.sin(u * math.pi * 1.8)
            y_bot = 37.0 + 7.5 * u + 1.6 * math.sin(u * math.pi * 1.8)
            wave = 4.2 * math.sin(u * math.pi * 2.1) * (u ** 0.85) + z_side * half_thick
            xr = x_raw * cos_y - wave * sin_y
            zr = x_raw * sin_y + wave * cos_y
            cols.append((bm.verts.new(holder @ Vector((xr, y_top, zr))), bm.verts.new(holder @ Vector((xr, y_bot, zr)))))
        for i in range(segs_x):
            v0, v1 = cols[i]
            v3, v2 = cols[i + 1]
            face_verts = (v0, v1, v2, v3) if z_side > 0 else (v0, v3, v2, v1)
            f = bm.faces.new(face_verts)
            f.material_index = 2
            f.smooth = True
    for i in range(segs_x):
        f_top = bm.faces.new((front_cols[i][0], front_cols[i + 1][0], back_cols[i + 1][0], back_cols[i][0]))
        f_top.material_index = 2
        f_top.smooth = True
        f_bot = bm.faces.new((front_cols[i][1], back_cols[i][1], back_cols[i + 1][1], front_cols[i + 1][1]))
        f_bot.material_index = 2
        f_bot.smooth = True
    f_hoist = bm.faces.new((front_cols[0][0], back_cols[0][0], back_cols[0][1], front_cols[0][1]))
    f_hoist.material_index = 2
    f_hoist.smooth = True
    f_tip = bm.faces.new((front_cols[-1][0], front_cols[-1][1], back_cols[-1][1], back_cols[-1][0]))
    f_tip.material_index = 2
    f_tip.smooth = True
    mesh = _finalize_mesh(node_name, bm, [mats['flag_wood'], mats['flag_gold'], mats['flag_cloth']])
    return _create_mesh_object(node_name, mesh)


def build_maraca(node_name, side, mats):
    """Build Prop_Maraca_L or Prop_Maraca_R in its hand-grip socket local cm space."""
    dir_vec = (-0.08, 0.18, 0.98) if side == 'left' else (0.08, 0.18, 0.98)
    bm = bmesh.new()
    holder = _orient_y_matrix((0.0, 0.0, 0.0), dir_vec)
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=8, radius1=2.8, radius2=2.3, depth=30.0),
        holder @ Matrix.Translation((0.0, 16.0, 0.0)) @ CYL_Y,
        0,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_uvsphere(t, u_segments=12, v_segments=7, radius=14.5),
        holder @ Matrix.Translation((0.0, 42.0, 0.0)) @ Matrix.Diagonal((1.0, 1.24, 1.0, 1.0)),
        1,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=12, radius1=14.8, radius2=14.8, depth=3.2),
        holder @ Matrix.Translation((0.0, 42.0, 0.0)) @ CYL_Y,
        2,
    )
    _add_part(
        bm,
        lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=12, radius1=14.2, radius2=14.2, depth=2.6),
        holder @ Matrix.Translation((0.0, 48.0, 0.0)) @ CYL_Y,
        3,
    )
    mesh = _finalize_mesh(node_name, bm, [mats['maraca_wood'], mats['orange'], mats['yellow'], mats['teal']])
    return _create_mesh_object(node_name, mesh)


def build_perfect_crown(node_name, mats):
    """Build Prop_PerfectCrown in Socket_HeadCrown local cm space (vertical along +Y)."""
    bm = bmesh.new()
    segs_c = 30  # 6 segments per lobe starting at +Z peak so all 5 peaks and valleys align exactly
    r_in, r_out_b = 15.0, 17.2
    h_base, h_lobe, flare_max = 6.2, 9.6, 2.2
    rings_c = []
    for i in range(segs_c):
        theta = math.pi * 0.5 + (2.0 * math.pi * i) / segs_c
        lobe = (0.5 + 0.5 * math.cos(5.0 * (theta - math.pi * 0.5))) ** 1.65
        h_c = h_base + h_lobe * lobe
        flare = flare_max * lobe
        c, s = math.cos(theta), math.sin(theta)
        rings_c.append([
            bm.verts.new((r_out_b * c, 0.0, r_out_b * s)),
            bm.verts.new(((r_out_b + flare) * c, h_c, (r_out_b + flare) * s)),
            bm.verts.new(((r_in + flare * 0.85) * c, h_c, (r_in + flare * 0.85) * s)),
            bm.verts.new((r_in * c, 0.0, r_in * s)),
        ])
    for i in range(segs_c):
        inx = (i + 1) % segs_c
        for k in range(4):
            kn = (k + 1) % 4
            try:
                f = bm.faces.new((rings_c[i][k], rings_c[inx][k], rings_c[inx][kn], rings_c[i][kn]))
                f.material_index = 0
                f.smooth = True
            except ValueError:
                pass
    _add_torus(
        bm,
        16.4,
        1.4,
        maj_segs=20,
        min_segs=6,
        matrix=Matrix.Translation((0.0, 0.8, 0.0)) @ Euler((math.pi / 2.0, 0.0, 0.0), 'XYZ').to_matrix().to_4x4(),
        mat_index=0,
    )
    jewel_order = (1, 2, 3, 4, 1)
    tip_r = r_out_b + flare_max - 0.5
    tip_y = h_base + h_lobe + 0.4
    band_r = r_out_b + 0.1
    for i in range(5):
        theta = (2.0 * math.pi * i) / 5.0 + math.pi * 0.5
        _add_octahedron(bm, 2.3, Matrix.Translation((tip_r * math.cos(theta), tip_y, tip_r * math.sin(theta))), jewel_order[i])
        mtheta = theta + math.pi / 5.0
        _add_octahedron(bm, 1.65, Matrix.Translation((band_r * math.cos(mtheta), 3.2, band_r * math.sin(mtheta))), jewel_order[(i + 2) % 5])
    mesh = _finalize_mesh(
        node_name,
        bm,
        [mats['crown_gold'], mats['jewel_ruby'], mats['jewel_sapphire'], mats['jewel_emerald'], mats['jewel_amethyst']],
    )
    return _create_mesh_object(node_name, mesh)


def build_eyelid(left_name, right_name, mats, radius=6.4, width_segs=12, height_segs=6, theta_length=math.pi * 0.52):
    """Build shared hemisphere eyelid cap centered at (0, 0, 0) for Prop_Eyelid_L and Prop_Eyelid_R."""
    bm = bmesh.new()
    pole = bm.verts.new((0.0, radius, 0.0))
    rows = []
    for r in range(1, height_segs + 1):
        theta = (r / height_segs) * theta_length
        sin_t, cos_t = math.sin(theta), math.cos(theta)
        row = []
        for s in range(width_segs):
            phi = (2.0 * math.pi * s) / width_segs
            row.append(bm.verts.new((-radius * math.cos(phi) * sin_t, radius * cos_t, radius * math.sin(phi) * sin_t)))
        rows.append(row)
    for s in range(width_segs):
        sn = (s + 1) % width_segs
        try:
            f = bm.faces.new((pole, rows[0][s], rows[0][sn]))
            f.smooth = True
        except ValueError:
            pass
    for r in range(len(rows) - 1):
        for s in range(width_segs):
            sn = (s + 1) % width_segs
            try:
                f = bm.faces.new((rows[r][s], rows[r + 1][s], rows[r + 1][sn], rows[r][sn]))
                f.smooth = True
            except ValueError:
                pass
    bm.normal_update()
    for f in bm.faces:
        if f.normal.dot(f.calc_center_median()) < 0.0:
            f.normal_flip()
    shared_mesh = _finalize_mesh('Prop_Eyelid_Mesh', bm, [mats['eyelid']], recalc_normals=False)
    left_obj = _create_mesh_object(left_name, shared_mesh)
    right_obj = _create_mesh_object(right_name, shared_mesh)
    return left_obj, right_obj


def build_brow(left_name, right_name, brow_arc_rad, mats, radius=4.6, tube=1.05, radial_segs=5, tubular_segs=10):
    """Build shared torus-arc eyebrow centered at (0, 0, 0) for Prop_Brow_L and Prop_Brow_R."""
    bm = bmesh.new()
    rings = []
    for j in range(tubular_segs + 1):
        u = (j / tubular_segs) * brow_arc_rad
        cos_u, sin_u = math.cos(u), math.sin(u)
        ring = []
        for i in range(radial_segs):
            v = (2.0 * math.pi * i) / radial_segs
            ring.append(bm.verts.new(((radius + tube * math.cos(v)) * cos_u, (radius + tube * math.cos(v)) * sin_u, tube * math.sin(v))))
        rings.append(ring)
    for j in range(tubular_segs):
        for i in range(radial_segs):
            inext = (i + 1) % radial_segs
            try:
                f = bm.faces.new((rings[j][i], rings[j + 1][i], rings[j + 1][inext], rings[j][inext]))
                f.smooth = True
            except ValueError:
                pass
    for end_ring, flip in ((rings[0], False), (rings[-1], True)):
        try:
            f = bm.faces.new(list(reversed(end_ring)) if flip else list(end_ring))
            f.smooth = True
        except ValueError:
            pass
    shared_mesh = _finalize_mesh('Prop_Brow_Mesh', bm, [mats['brow']])
    left_obj = _create_mesh_object(left_name, shared_mesh)
    right_obj = _create_mesh_object(right_name, shared_mesh)
    return left_obj, right_obj


def build_mouth_smile(node_name, mouth_pivot_y, mats):
    """Build Prop_Mouth_Smile curved cavity + tongue shell relative to mouthPivotY."""
    bm = bmesh.new()
    _build_curved_mouth_shell(bm, 7.4, 1.2, -5.6, 0.35, 0, mouth_pivot_y, smile_lift=1.4, rings=2, segs=14)
    _build_curved_mouth_shell(bm, 3.8, -2.0, -5.0, 0.48, 1, mouth_pivot_y, smile_lift=0.4, rings=1, segs=10)
    mesh = _finalize_mesh(node_name, bm, [mats['mouth_dark'], mats['tongue']], recalc_normals=False)
    return _create_mesh_object(node_name, mesh)


def build_mouth_o(node_name, mouth_pivot_y, mats):
    """Build Prop_Mouth_O curved cavity + tongue shell relative to mouthPivotY."""
    bm = bmesh.new()
    _build_curved_mouth_shell(bm, 5.2, -0.3, -6.5, 0.78, 0, mouth_pivot_y, smile_lift=0.25, rings=2, segs=12)
    _build_curved_mouth_shell(bm, 3.0, -3.4, -5.9, 0.90, 1, mouth_pivot_y, smile_lift=0.1, rings=1, segs=10)
    mesh = _finalize_mesh(node_name, bm, [mats['mouth_dark'], mats['tongue']], recalc_normals=False)
    return _create_mesh_object(node_name, mesh)


def _mesh_yup_bbox(obj):
    inv_yup = YUP_TO_BLENDER.inverted()
    xs, ys, zs = [], [], []
    for v in obj.data.vertices:
        p = inv_yup @ v.co
        xs.append(p.x)
        ys.append(p.y)
        zs.append(p.z)
    bmin = [round(min(xs), 3), round(min(ys), 3), round(min(zs), 3)]
    bmax = [round(max(xs), 3), round(max(ys), 3), round(max(zs), 3)]
    size = [round(bmax[i] - bmin[i], 3) for i in range(3)]
    return {'min': bmin, 'max': bmax, 'size': size}


def _quantize_unit_normal_i8(nx, ny, nz):
    """Quantize a unit normal into signed 8-bit normalized integer [-127, 127]^3
    guaranteed to satisfy glTF-Validator's unit-length check (|len - 1| < 0.004)."""
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    if length < 1e-8:
        return (0, 127, 0)
    sx = (nx / length) * 127.0
    sy = (ny / length) * 127.0
    sz = (nz / length) * 127.0
    bx = max(-127, min(127, int(math.floor(sx))))
    by = max(-127, min(127, int(math.floor(sy))))
    bz = max(-127, min(127, int(math.floor(sz))))
    best = (max(-127, min(127, int(round(sx)))), max(-127, min(127, int(round(sy)))), max(-127, min(127, int(round(sz)))))
    best_score = float('inf')
    ux, uy, uz = nx / length, ny / length, nz / length
    for dx in (0, 1):
        ix = max(-127, min(127, bx + dx))
        for dy in (0, 1):
            iy = max(-127, min(127, by + dy))
            for dz in (0, 1):
                iz = max(-127, min(127, bz + dz))
                mag = math.sqrt(ix * ix + iy * iy + iz * iz) / 127.0
                len_err = abs(mag - 1.0)
                if mag < 1e-6:
                    continue
                dot = (ix * ux + iy * uy + iz * uz) / (127.0 * mag)
                ang_err = max(0.0, 1.0 - dot)
                # Strongly prefer candidates within gltf-validator's 0.005 unit tolerance
                penalty = 100.0 * max(0.0, len_err - 0.004)
                score = penalty + len_err * 2.0 + ang_err * 5.0
                if score < best_score:
                    best_score = score
                    best = (ix, iy, iz)
    return best


def _quantize_glb_normals(glb_path):
    """Repack float32 NORMAL accessors in a GLB as KHR_mesh_quantization BYTE normalized
    VEC3 (byteStride=4) while keeping float32 POSITION and exact identity node transforms."""
    raw = Path(glb_path).read_bytes()
    magic, version, _total_len = struct.unpack_from('<4sII', raw, 0)
    if magic != b'glTF' or version != 2:
        raise ValueError(f'Not a glTF 2.0 GLB: {glb_path}')

    offset = 12
    json_len, json_type = struct.unpack_from('<I4s', raw, offset)
    offset += 8
    assert json_type == b'JSON'
    gltf = json.loads(raw[offset:offset + json_len].decode('utf-8'))
    offset += json_len

    bin_len, bin_type = struct.unpack_from('<I4s', raw, offset)
    offset += 8
    assert bin_type == b'BIN\x00'
    bin_data = raw[offset:offset + bin_len]

    normal_accessor_indices = set()
    for mesh in gltf.get('meshes', []):
        for prim in mesh.get('primitives', []):
            n_idx = prim.get('attributes', {}).get('NORMAL')
            if n_idx is not None:
                normal_accessor_indices.add(n_idx)

    if not normal_accessor_indices:
        return

    accessors = gltf.get('accessors', [])
    buffer_views = gltf.get('bufferViews', [])
    bv_is_normal = {}
    for acc_idx in normal_accessor_indices:
        acc = accessors[acc_idx]
        if acc.get('componentType') == 5126 and acc.get('type') == 'VEC3':
            bv_is_normal[acc['bufferView']] = acc_idx

    new_bin = bytearray()
    for bv_idx, bv in enumerate(buffer_views):
        src_start = bv.get('byteOffset', 0)
        src_len = bv['byteLength']
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        new_offset = len(new_bin)

        if bv_idx in bv_is_normal:
            acc = accessors[bv_is_normal[bv_idx]]
            count = acc['count']
            acc_offset = acc.get('byteOffset', 0)
            src_stride = bv.get('byteStride', 12)
            chunk = bytearray()
            for i in range(count):
                pos = src_start + acc_offset + i * src_stride
                nx, ny, nz = struct.unpack_from('<fff', bin_data, pos)
                qx, qy, qz = _quantize_unit_normal_i8(nx, ny, nz)
                chunk.extend(struct.pack('<bbbb', qx, qy, qz, 0))
            new_bin.extend(chunk)
            bv['byteOffset'] = new_offset
            bv['byteLength'] = len(chunk)
            bv['byteStride'] = 4
            bv['target'] = 34962
            acc['componentType'] = 5120
            acc['normalized'] = True
            acc.pop('min', None)
            acc.pop('max', None)
        else:
            new_bin.extend(bin_data[src_start:src_start + src_len])
            bv['byteOffset'] = new_offset

    while len(new_bin) % 4 != 0:
        new_bin.append(0)

    gltf['buffers'][0]['byteLength'] = len(new_bin)
    for key in ('extensionsUsed', 'extensionsRequired'):
        ext_list = gltf.setdefault(key, [])
        if 'KHR_mesh_quantization' not in ext_list:
            ext_list.append('KHR_mesh_quantization')

    json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    while len(json_bytes) % 4 != 0:
        json_bytes += b' '

    total_length = 12 + 8 + len(json_bytes) + 8 + len(new_bin)
    out = bytearray()
    out.extend(struct.pack('<4sII', b'glTF', 2, total_length))
    out.extend(struct.pack('<I4s', len(json_bytes), b'JSON'))
    out.extend(json_bytes)
    out.extend(struct.pack('<I4s', len(new_bin), b'BIN\x00'))
    out.extend(new_bin)
    Path(glb_path).write_bytes(bytes(out))


def build_all(spec_path, output_path, report_path=None):
    spec = json.loads(Path(spec_path).read_text(encoding='utf-8'))
    props_by_id = {p['id']: p for p in spec['props']}
    facial = spec['facialNodes']
    facial_names = facial['nodes']

    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = _build_materials()

    mask_origin = tuple(spec['sockets'][props_by_id['flexMask']['socket']]['position'])
    think_prop = props_by_id['thinkBulb']
    think_rays_name = think_prop['childNodeNames'][0]

    objs = []
    objs.append(build_magnifying_glass(props_by_id['searchGlass']['nodeName'], mats))
    bulb_obj, rays_obj = build_lightbulb(think_prop['nodeName'], think_rays_name, mats)
    objs.extend([bulb_obj, rays_obj])
    objs.append(build_superhero_mask(props_by_id['flexMask']['nodeName'], mask_origin, mats))
    objs.append(build_top_hat(props_by_id['bowHat']['nodeName'], mats))
    objs.append(build_pennant_flag(props_by_id['marchFlag']['nodeName'], mats))
    objs.append(build_maraca(props_by_id['wiggleLeftMaraca']['nodeName'], 'left', mats))
    objs.append(build_maraca(props_by_id['wiggleRightMaraca']['nodeName'], 'right', mats))
    objs.append(build_perfect_crown(props_by_id['perfectCrown']['nodeName'], mats))

    eyelid_l, eyelid_r = build_eyelid(facial_names['eyelidLeft'], facial_names['eyelidRight'], mats)
    brow_l, brow_r = build_brow(facial_names['browLeft'], facial_names['browRight'], facial['browArcRad'], mats)
    mouth_smile = build_mouth_smile(facial_names['mouthSmile'], facial['mouthPivotY'], mats)
    mouth_o = build_mouth_o(facial_names['mouthO'], facial['mouthPivotY'], mats)
    objs.extend([eyelid_l, eyelid_r, brow_l, brow_r, mouth_smile, mouth_o])

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objs:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]

    out_file = Path(output_path)
    out_file.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(out_file),
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_texcoords=False,
        export_normals=True,
        export_materials='EXPORT',
        export_animations=False,
        export_skins=False,
        export_morph=False,
    )
    _quantize_glb_normals(out_file)

    raw_bytes = out_file.read_bytes()
    gz_bytes = gzip.compress(raw_bytes, compresslevel=9)

    node_summary = {}
    unique_meshes = set()
    total_unique_verts = 0
    total_unique_tris = 0
    for obj in objs:
        mesh = obj.data
        mesh.calc_loop_triangles()
        tris = len(mesh.loop_triangles)
        verts = len(mesh.vertices)
        if mesh.name not in unique_meshes:
            unique_meshes.add(mesh.name)
            total_unique_verts += verts
            total_unique_tris += tris
        inv_yup = YUP_TO_BLENDER.inverted()
        yup_loc = inv_yup @ obj.location
        node_summary[obj.name] = {
            'parent': obj.parent.name if obj.parent else None,
            'meshName': mesh.name,
            'vertices': verts,
            'triangles': tris,
            'materials': [m.name for m in mesh.materials],
            'translationYupCm': [round(yup_loc.x, 3), round(yup_loc.y, 3), round(yup_loc.z, 3)],
            'bboxYupCm': _mesh_yup_bbox(obj),
        }

    report = {
        'schemaVersion': 1,
        'specPath': str(spec_path),
        'outputPath': str(out_file),
        'sha256': hashlib.sha256(raw_bytes).hexdigest(),
        'bytes': len(raw_bytes),
        'gzipBytes': len(gz_bytes),
        'scaleContract': {
            'unit': 'cm',
            'boneLocalUnitsPerMeter': 100,
            'armatureWorldScale': 0.01,
        },
        'nodeCount': len(objs),
        'uniqueMeshCount': len(unique_meshes),
        'totalUniqueVertices': total_unique_verts,
        'totalUniqueTriangles': total_unique_tris,
        'materialCount': len(bpy.data.materials),
        'nodes': node_summary,
    }

    if report_path:
        rep_file = Path(report_path)
        rep_file.parent.mkdir(parents=True, exist_ok=True)
        rep_file.write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')

    print(json.dumps({
        'output': str(out_file),
        'bytes': report['bytes'],
        'gzipBytes': report['gzipBytes'],
        'sha256': report['sha256'],
        'nodeCount': report['nodeCount'],
        'uniqueMeshCount': report['uniqueMeshCount'],
        'totalUniqueVertices': report['totalUniqueVertices'],
        'totalUniqueTriangles': report['totalUniqueTriangles'],
    }, indent=2))
    return report


def _parse_args():
    argv = sys.argv
    if '--' in argv:
        argv = argv[argv.index('--') + 1:]
    else:
        argv = []
    parser = argparse.ArgumentParser(description='Build single-source bear-props.glb from companionPropsSpec.json')
    parser.add_argument('--spec', default='src/avatar/companionPropsSpec.json')
    parser.add_argument('--output', default='src/avatar/companions/bear-props.glb')
    parser.add_argument('--report', default='assets/avatar/catalog-a/companions/bear-v2/props-report.json')
    return parser.parse_args(argv)


if __name__ == '__main__':
    args = _parse_args()
    build_all(args.spec, args.output, args.report)
