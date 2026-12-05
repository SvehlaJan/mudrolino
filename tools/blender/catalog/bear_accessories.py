"""Studio-only 3D prop and facial rig builder matching companionAccessories.ts 1:1.

Called ONLY after export_model() in build_generated_bear_celebration.py so runtime GLB
bytes remain a pure single-mesh ('Bear_fixed_outfit') asset.
"""
import math
import bmesh
import bpy
from mathutils import Euler, Matrix, Vector
from bear_companion_common import material

BLINK_PERIOD_SECONDS = 3.4
BLINK_START_SECONDS = 1.68
BLINK_DURATION_SECONDS = 0.15
EYELID_OPEN_ROT_X = -1.55
EYELID_CLOSED_ROT_X = 0.92
EYELID_LEFT_YAW_RAD = 0.30
EYELID_RIGHT_YAW_RAD = -0.28
BROW_ARC_RAD = math.pi * 0.68
BROW_BASE_ROT_Z = (math.pi - BROW_ARC_RAD) * 0.5
BROW_REST_SLOPE_RAD = 0.14
BROW_LEFT_YAW_RAD = 0.42
BROW_RIGHT_YAW_RAD = -0.38

BROW_LEFT_OFFSET = (17.3, 41.2, 36.2)
BROW_RIGHT_OFFSET = (-17.3, 40.4, 37.65)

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

STRAP_RING_Y355 = (
    (0.0, 47.23), (10.51, 39.24), (20.41, 35.36), (30.54, 30.54),
    (40.49, 23.37), (45.17, 12.10), (45.76, 0.0), (43.73, -11.72),
    (38.77, -22.39), (30.92, -30.92), (21.25, -36.81), (10.69, -39.91),
    (0.0, -41.03), (-10.77, -40.19), (-21.42, -37.10), (-31.55, -31.55),
    (-39.80, -22.98), (-45.10, -12.08), (-47.02, 0.0), (-45.83, 12.28),
    (-41.23, 23.81), (-31.63, 31.63), (-20.78, 35.99), (-10.64, 39.69),
)

MASK_PIVOT = (0.0, 36.2, 36.0)
THINK_BULB_POS = (0.0, 84.5, 4.0)
BOW_HAT_REST_POS = (0.0, 72.8, 0.4)
BOW_HAT_REST_ROT_X = -0.05
PERFECT_CROWN_POS = (0.0, 72.2, 0.8)
PERFECT_CROWN_ROT_X = -0.04
MOUTH_PIVOT_Y = 18.0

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

EXPRESSIVE_BLINK_CLIPS = {
    'wave', 'encourage', 'shrug', 'think', 'listen', 'gentle_try_again',
    'talk_explain', 'hint_spotlight', 'compare_tilt', 'sort_sequence', 'warm_hug',
}

NEUTRAL_BROW_POSE = {'liftY': 0.0, 'leftTiltRad': 0.0, 'rightTiltRad': 0.0}

BROW_POSE_BY_CLIP = {
    'celebrate': {'liftY': 1.5, 'leftTiltRad': 0.09, 'rightTiltRad': -0.09},
    'jump': {'liftY': 1.5, 'leftTiltRad': 0.09, 'rightTiltRad': -0.09},
    'finale': {'liftY': 1.5, 'leftTiltRad': 0.09, 'rightTiltRad': -0.09},
    'perfect_crown': {'liftY': 1.6, 'leftTiltRad': 0.10, 'rightTiltRad': -0.10},
    'happy_spin': {'liftY': 1.5, 'leftTiltRad': 0.09, 'rightTiltRad': -0.09},
    'high_five': {'liftY': 1.45, 'leftTiltRad': 0.08, 'rightTiltRad': -0.08},
    'tickle_giggle': {'liftY': 1.55, 'leftTiltRad': 0.11, 'rightTiltRad': -0.11},
    'peekaboo': {'liftY': 1.4, 'leftTiltRad': 0.08, 'rightTiltRad': -0.08},
    'clap': {'liftY': 1.1, 'leftTiltRad': 0.06, 'rightTiltRad': -0.06},
    'wave': {'liftY': 1.1, 'leftTiltRad': 0.06, 'rightTiltRad': -0.06},
    'wiggle': {'liftY': 1.1, 'leftTiltRad': 0.06, 'rightTiltRad': -0.06},
    'bow': {'liftY': 1.0, 'leftTiltRad': 0.06, 'rightTiltRad': -0.06},
    'march': {'liftY': 1.0, 'leftTiltRad': 0.06, 'rightTiltRad': -0.06},
    'walk': {'liftY': 0.65, 'leftTiltRad': 0.04, 'rightTiltRad': -0.04},
    'stretch': {'liftY': 1.0, 'leftTiltRad': 0.05, 'rightTiltRad': -0.05},
    'warm_hug': {'liftY': 0.9, 'leftTiltRad': -0.06, 'rightTiltRad': 0.06},
    'encourage': {'liftY': 0.85, 'leftTiltRad': -0.10, 'rightTiltRad': 0.10},
    'gentle_try_again': {'liftY': 0.75, 'leftTiltRad': -0.09, 'rightTiltRad': 0.09},
    'shrug': {'liftY': 0.85, 'leftTiltRad': -0.10, 'rightTiltRad': 0.10},
    'think': {'liftY': 1.0, 'leftTiltRad': -0.04, 'rightTiltRad': 0.10},
    'search': {'liftY': 1.0, 'leftTiltRad': -0.04, 'rightTiltRad': 0.10},
    'listen': {'liftY': 1.0, 'leftTiltRad': -0.04, 'rightTiltRad': 0.10},
    'hint_spotlight': {'liftY': 1.15, 'leftTiltRad': -0.03, 'rightTiltRad': 0.11},
    'compare_tilt': {'liftY': 0.95, 'leftTiltRad': -0.06, 'rightTiltRad': 0.10},
    'navigate_step': {'liftY': 0.9, 'leftTiltRad': 0.04, 'rightTiltRad': -0.04},
    'rule_surprise': {'liftY': 1.75, 'leftTiltRad': 0.12, 'rightTiltRad': -0.12},
    'sort_sequence': {'liftY': 0.9, 'leftTiltRad': 0.04, 'rightTiltRad': -0.04},
    'mini_nod': {'liftY': 0.65, 'leftTiltRad': 0.05, 'rightTiltRad': -0.05},
    'point_down': {'liftY': 0.85, 'leftTiltRad': -0.02, 'rightTiltRad': 0.09},
    'talk_explain': {'liftY': 0.95, 'leftTiltRad': 0.05, 'rightTiltRad': -0.05},
    'count_one_two_three': {'liftY': 1.15, 'leftTiltRad': 0.06, 'rightTiltRad': -0.06},
    'sleepy_yawn': {'liftY': -0.35, 'leftTiltRad': -0.08, 'rightTiltRad': 0.08},
    'idle': {'liftY': 0.35, 'leftTiltRad': 0.03, 'rightTiltRad': -0.03},
    'idle_breathe': {'liftY': 0.30, 'leftTiltRad': 0.02, 'rightTiltRad': -0.02},
}


def _clamp01(v):
    return max(0.0, min(1.0, v))


def compute_prop_scale(progress, fade_in=0.14, fade_out=0.14):
    if not math.isfinite(progress) or progress <= 0.0 or progress >= 1.0:
        return 0.0
    if fade_in > 0.0 and progress < fade_in:
        return math.sin(0.5 * math.pi * (progress / fade_in))
    if fade_out > 0.0 and progress > 1.0 - fade_out:
        return math.sin(0.5 * math.pi * ((1.0 - progress) / fade_out))
    return 1.0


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


mask_point = mask_surface_point
_mask_point = mask_surface_point


def compute_bow_hat_pose(normalized_progress):
    p = _clamp01(normalized_progress)
    scale = compute_prop_scale(p, 0.10, 0.10)
    return {
        'position': list(BOW_HAT_REST_POS),
        'rotation': [BOW_HAT_REST_ROT_X, 0.0, 0.0],
        'scale': scale,
    }


def _mouth_pose(open_amt, wide, jaw_open, shape):
    return {'open': open_amt, 'wide': wide, 'jawOpen': jaw_open, 'shape': shape}


def compute_mouth_pose(active_clip_name, normalized_progress):
    if not active_clip_name:
        return _mouth_pose(0.0, 1.0, 0.0, 'smile')
    p = _clamp01(normalized_progress)
    if p <= 0.08 or p >= 0.92:
        return _mouth_pose(0.0, 1.0, 0.0, 'smile')
    env = compute_prop_scale(p, 0.14, 0.14)
    if active_clip_name == 'sleepy_yawn':
        if p < 0.20 or p > 0.82:
            return _mouth_pose(0.0, 1.0, 0.0, 'smile')
        u = (p - 0.20) / 0.62
        yawn = _clamp01(math.sin(math.pi * u) ** 1.15)
        return _mouth_pose(yawn, 0.78, _clamp01(0.95 * yawn), 'o')
    if active_clip_name in ('celebrate', 'finale', 'jump', 'perfect_crown', 'happy_spin', 'high_five'):
        return _mouth_pose(0.78 * env, 1.12, 0.50 * env, 'smile')
    if active_clip_name in ('wiggle', 'warm_hug'):
        return _mouth_pose(0.54 * env, 1.08, 0.35 * env, 'smile')
    if active_clip_name == 'tickle_giggle':
        giggle = 0.42 + 0.52 * abs(math.sin(p * math.pi * 3.0))
        return _mouth_pose(_clamp01(giggle * env), 1.16, _clamp01(giggle * 0.62 * env), 'smile')
    if active_clip_name == 'rule_surprise':
        return _mouth_pose(0.92 * env, 0.94, 0.95 * env, 'o')
    if active_clip_name in ('talk_explain', 'count_one_two_three', 'encourage', 'compare_tilt', 'sort_sequence'):
        talk = 0.22 + 0.42 * (0.5 - 0.5 * math.cos(p * math.pi * 4.0))
        return _mouth_pose(_clamp01(talk * env), 0.96, _clamp01(talk * 0.42 * env), 'smile')
    return _mouth_pose(0.0, 1.0, 0.0, 'smile')


def compute_blink_amount(active_clip_name, normalized_progress=0.5, elapsed_seconds=0.0):
    if not active_clip_name or active_clip_name == 'flex':
        return 0.0
    if active_clip_name == 'sleepy_yawn' and 0.18 <= normalized_progress <= 0.80:
        u = (normalized_progress - 0.18) / 0.62
        drowsy = 0.78 * (math.sin(math.pi * u) ** 1.3)
        if not math.isfinite(elapsed_seconds) or elapsed_seconds <= 0.05:
            return _clamp01(drowsy)
    else:
        drowsy = 0.0
    if not math.isfinite(elapsed_seconds) or elapsed_seconds <= 0.05:
        return 0.0
    if active_clip_name == 'peekaboo' and 0.22 <= normalized_progress <= 0.78:
        return 0.0

    periodic_blink = 0.0
    cycle_time = ((elapsed_seconds % BLINK_PERIOD_SECONDS) + BLINK_PERIOD_SECONDS) % BLINK_PERIOD_SECONDS
    if BLINK_START_SECONDS <= cycle_time <= BLINK_START_SECONDS + BLINK_DURATION_SECONDS:
        u = (cycle_time - BLINK_START_SECONDS) / BLINK_DURATION_SECONDS
        periodic_blink = math.sin(math.pi * u)

    mid_clip_blink = 0.0
    if active_clip_name in EXPRESSIVE_BLINK_CLIPS and 0.46 <= normalized_progress <= 0.56:
        u = (normalized_progress - 0.46) / 0.10
        mid_clip_blink = math.sin(math.pi * u)

    return _clamp01(max(periodic_blink, mid_clip_blink, drowsy))


def compute_brow_pose(active_clip_name, normalized_progress=None, always_show_brows=False):
    if not active_clip_name or active_clip_name == 'flex':
        return dict(NEUTRAL_BROW_POSE)
    base = BROW_POSE_BY_CLIP.get(active_clip_name)
    if not base:
        return dict(NEUTRAL_BROW_POSE)
    if always_show_brows and active_clip_name in ('idle', 'idle_breathe'):
        return dict(base)
    if normalized_progress is None:
        return dict(base)
    env = compute_prop_scale(normalized_progress, 0.12, 0.12)
    return {
        'liftY': base['liftY'] * env,
        'leftTiltRad': base['leftTiltRad'] * env,
        'rightTiltRad': base['rightTiltRad'] * env,
    }


def _bone_child_mesh(name, mesh_data, mat, arm, bone_name, local_offset=(0.0, 0.0, 0.0)):
    obj = bpy.data.objects.new(name, mesh_data)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mat)
    obj.parent = arm
    obj.parent_type = 'BONE'
    obj.parent_bone = bone_name
    bone_len = arm.data.bones[bone_name].length
    obj.location = (
        local_offset[0],
        -bone_len + local_offset[1],
        local_offset[2],
    )
    return obj


def _orient_y_matrix(origin, y_dir):
    y_vec = Vector(y_dir).normalized()
    q = Vector((0.0, 1.0, 0.0)).rotation_difference(y_vec)
    return Matrix.Translation(origin) @ q.to_matrix().to_4x4()


def _add_part(bm, geom_fn, matrix, mat_index=0):
    temp = bmesh.new()
    geom_fn(temp)
    bmesh.ops.transform(temp, matrix=matrix, verts=temp.verts)
    temp.faces.ensure_lookup_table()
    for f in temp.faces:
        f.material_index = mat_index
    vert_map = {}
    for v in temp.verts:
        vert_map[v] = bm.verts.new(v.co)
    for f in temp.faces:
        try:
            nf = bm.faces.new([vert_map[v] for v in f.verts])
            nf.material_index = f.material_index
            nf.smooth = True
        except ValueError:
            pass
    temp.free()


def _build_eyelid_mesh(name, radius=6.4, width_segs=20, height_segs=14, theta_length=math.pi * 0.52):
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
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def _build_brow_mesh(name, radius=4.6, tube=1.05, radial_segs=8, tubular_segs=16, arc=BROW_ARC_RAD):
    bm = bmesh.new()
    rings = []
    for j in range(tubular_segs + 1):
        u = (j / tubular_segs) * arc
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
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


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


def _add_torus(bm, major_r, minor_r, maj_segs=32, min_segs=14, matrix=Matrix.Identity(4), mat_index=0):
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


def _build_curved_mouth_shell(bm, rx, top_offset, bot_offset, z_offset, mat_index, smile_lift=0.0):
    rings = 5
    segs = 28
    center_y = (top_offset + bot_offset) * 0.5
    ry = (top_offset - bot_offset) * 0.5
    center = bm.verts.new((0.0, center_y, _sample_muzzle_z(0.0, MOUTH_PIVOT_Y + center_y) + z_offset))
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
            z = _sample_muzzle_z(x, MOUTH_PIVOT_Y + y_off) + z_offset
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


def attach_bear_accessories(arm, include_facial=True):
    """Create studio review accessory & 3D facial objects parented to Head, RightHand, and LeftHand."""
    mat_wood = material('Prop_Wood', '#5C3A21', 0.55)
    mat_brass = material('Prop_Brass', '#F59E0B', 0.30)
    mat_lens = material('Prop_Lens', '#BAE6FD', 0.08)
    lens_bsdf = mat_lens.node_tree.nodes.get('Principled BSDF')
    if lens_bsdf is not None:
        if 'Alpha' in lens_bsdf.inputs:
            lens_bsdf.inputs['Alpha'].default_value = 0.42
        if 'Transmission Weight' in lens_bsdf.inputs:
            lens_bsdf.inputs['Transmission Weight'].default_value = 0.85
        if 'IOR' in lens_bsdf.inputs:
            lens_bsdf.inputs['IOR'].default_value = 1.12
    if hasattr(mat_lens, 'blend_method'):
        mat_lens.blend_method = 'BLEND'

    mat_bulb = material('Prop_Bulb', '#FDE047', 0.20)
    bulb_bsdf = mat_bulb.node_tree.nodes.get('Principled BSDF')
    if bulb_bsdf is not None and 'Emission Color' in bulb_bsdf.inputs:
        bulb_bsdf.inputs['Emission Color'].default_value = (0.98, 0.8, 0.08, 1.0)
        bulb_bsdf.inputs['Emission Strength'].default_value = 0.65
    mat_silver = material('Prop_Silver', '#94A3B8', 0.35)
    mat_dark = material('Prop_Dark', '#1E293B', 0.45)
    mat_red = material('Prop_Red', '#E11D48', 0.38)
    mat_strap = material('Prop_Mask_Strap', '#9F1239', 0.55)
    mat_flag_cloth = material('Prop_Flag_Cloth', '#EF4444', 0.40)
    mat_flag_wood = material('Prop_Flag_Wood', '#92400E', 0.55)
    mat_maraca_wood = material('Prop_Maraca_Wood', '#B45309', 0.50)
    mat_orange = material('Prop_Orange', '#F97316', 0.35)
    mat_teal = material('Prop_Teal', '#14B8A6', 0.35)
    mat_crown_gold = material('Prop_Crown_Gold', '#FACC15', 0.22)
    crown_bsdf = mat_crown_gold.node_tree.nodes.get('Principled BSDF')
    if crown_bsdf is not None:
        crown_bsdf.inputs['Metallic'].default_value = 0.78
    mat_sapphire = material('Prop_Jewel_Sapphire', '#2563EB', 0.18)
    mat_emerald = material('Prop_Jewel_Emerald', '#10B981', 0.18)
    mat_amethyst = material('Prop_Jewel_Amethyst', '#9333EA', 0.18)
    mat_eyelid = material('Prop_Eyelid_Fur', '#C9823B', 0.72)
    mat_brow = material('Prop_Brow_Dark', '#4A2811', 0.75)
    mat_mouth_dark = material('Prop_Mouth_Cavity', '#3B1710', 0.85)
    mat_tongue = material('Prop_Mouth_Tongue', '#FB7185', 0.45)

    cyl_y = Euler((-math.pi / 2, 0.0, 0.0)).to_matrix().to_4x4()
    props = {}

    # 1. Magnifying Glass (RightHand) — palm-centered grip & hollow brass torus rim + translucent lens
    bm = bmesh.new()
    holder = _orient_y_matrix((-2.2, 12.0, -2.0), (0.38, 0.52, 0.765))
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=16, radius1=2.1, radius2=1.8, depth=22.0), holder @ Matrix.Translation((0.0, 8.0, 0.0)) @ cyl_y, 0)
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=16, radius1=2.4, radius2=2.4, depth=3.6), holder @ Matrix.Translation((0.0, 20.0, 0.0)) @ cyl_y, 1)
    head_mat = holder @ Matrix.Translation((0.0, 35.5, 0.0)) @ Euler((0.3678, -2.5779, -1.1420)).to_matrix().to_4x4()
    _add_torus(bm, 14.2, 2.1, maj_segs=32, min_segs=14, matrix=head_mat, mat_index=1)
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=28, radius1=13.0, radius2=13.0, depth=1.4), head_mat, 2)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m_search = bpy.data.meshes.new('Prop_Search_Glass')
    bm.to_mesh(m_search)
    bm.free()
    obj_search = _bone_child_mesh('Prop_Search_Glass', m_search, mat_wood, arm, 'RightHand')
    obj_search.data.materials.append(mat_brass)
    obj_search.data.materials.append(mat_lens)
    props['search'] = [obj_search]

    # 2. Pop-up Lightbulb (Head) — centered upright above top of skull dome inside portrait framing
    bm = bmesh.new()
    _add_part(bm, lambda t: bmesh.ops.create_uvsphere(t, u_segments=24, v_segments=18, radius=9.2), Matrix.Translation((0.0, 5.6, 0.0)), 0)
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=20, radius1=4.6, radius2=7.4, depth=5.4), cyl_y, 0)
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=20, radius1=4.0, radius2=4.6, depth=4.4), Matrix.Translation((0.0, -3.8, 0.0)) @ cyl_y, 1)
    _add_part(bm, lambda t: bmesh.ops.create_uvsphere(t, u_segments=16, v_segments=12, radius=2.5), Matrix.Translation((0.0, -6.4, 0.0)), 2)
    for i in range(5):
        angle = -math.pi * 0.38 + (i / 4.0) * math.pi * 0.76
        ray_mat = Matrix.Translation((math.sin(angle) * 12.6, 5.6 + math.cos(angle) * 12.6, 0.0)) @ Euler((0.0, 0.0, -angle)).to_matrix().to_4x4() @ cyl_y
        _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=10, radius1=1.05, radius2=1.05, depth=4.0), ray_mat, 0)
    m_bulb = bpy.data.meshes.new('Prop_Think_Bulb')
    bm.to_mesh(m_bulb)
    bm.free()
    obj_bulb = _bone_child_mesh('Prop_Think_Bulb', m_bulb, mat_bulb, arm, 'Head', local_offset=THINK_BULB_POS)
    obj_bulb.rotation_euler = Euler((0.0, 0.0, 0.0))
    obj_bulb.data.materials.append(mat_silver)
    obj_bulb.data.materials.append(mat_dark)
    props['think'] = [obj_bulb]

    # 3. Solid Beveled Superhero Mask + Wrap-Around Elastic Strap (Head)
    bm = bmesh.new()
    profile = ((0.04, 2.0), (0.50, 2.1), (0.95, 2.0), (1.00, 1.45), (1.00, 0.45), (0.96, 0.0), (0.50, 0.0), (0.04, 0.0), (0.00, 0.45), (0.00, 1.45))
    segs = 56
    p_len = len(profile)
    for side_sign in (-1.0, 1.0):
        grid = []
        for v, dz in profile:
            row = []
            for s in range(segs):
                theta = (2.0 * math.pi * s) / segs
                row.append(bm.verts.new(mask_surface_point(side_sign, theta, v, dz)))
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
    # Wrap-around strap at y ~ 35.5..36.9 beneath ears
    deg_steps = 32
    strap_cross = ((-1.35, -0.15), (1.35, -0.15), (1.35, 1.05), (-1.35, 1.05))
    rings_s = []
    for i in range(deg_steps + 1):
        u = i / deg_steps
        deg = 42.0 + (318.0 - 42.0) * u
        sx, sz = sample_strap_ring(deg)
        l = math.hypot(sx, sz) or 1.0
        nx, nz = sx / l, sz / l
        y_mid = 35.5 + 1.2 * ((abs(u - 0.5) * 2.0) ** 2)
        rings_s.append([bm.verts.new((sx + nx * (1.2 + dr), y_mid + dy, sz + nz * (1.2 + dr))) for dy, dr in strap_cross])
    for i in range(deg_steps):
        for c in range(4):
            cn = (c + 1) % 4
            try:
                f = bm.faces.new((rings_s[i][c], rings_s[i + 1][c], rings_s[i + 1][cn], rings_s[i][cn]))
                f.material_index = 1
                f.smooth = True
            except ValueError:
                pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m_mask = bpy.data.meshes.new('Prop_Flex_Mask')
    bm.to_mesh(m_mask)
    bm.free()
    obj_mask = _bone_child_mesh('Prop_Flex_Mask', m_mask, mat_red, arm, 'Head')
    obj_mask.data.materials.append(mat_strap)
    props['flex'] = [obj_mask]

    # 4. Magician's Top Hat (Head) — sits snugly between ears on the skull dome throughout bow
    bm = bmesh.new()
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=32, radius1=20.8, radius2=20.6, depth=2.2), Matrix.Translation((0.0, 1.1, 0.0)) @ cyl_y, 0)
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=32, radius1=14.6, radius2=14.6, depth=4.2), Matrix.Translation((0.0, 3.8, 0.0)) @ cyl_y, 1)
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=32, radius1=14.1, radius2=16.2, depth=20.8), Matrix.Translation((0.0, 12.6, 0.0)) @ cyl_y, 0)
    m_hat = bpy.data.meshes.new('Prop_Bow_Hat')
    bm.to_mesh(m_hat)
    bm.free()
    obj_hat = _bone_child_mesh('Prop_Bow_Hat', m_hat, mat_dark, arm, 'Head', local_offset=BOW_HAT_REST_POS)
    obj_hat.rotation_mode = 'XYZ'
    obj_hat.rotation_euler = Euler((BOW_HAT_REST_ROT_X, 0.0, 0.0), 'XYZ')
    obj_hat.data.materials.append(mat_red)
    props['bow'] = [obj_hat]

    # 5. Wavy 3D Pennant Flag (RightHand) — 66 cm staff gripped inside closed fist along +local Z
    bm = bmesh.new()
    holder = _orient_y_matrix((-5.2, 13.5, -14.0), (0.0, 0.14, 0.99))
    _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=14, radius1=2.0, radius2=2.0, depth=66.0), holder @ Matrix.Translation((0.0, 33.0, 0.0)) @ cyl_y, 0)
    _add_part(bm, lambda t: bmesh.ops.create_uvsphere(t, u_segments=16, v_segments=12, radius=3.8), holder @ Matrix.Translation((0.0, 67.0, 0.0)), 1)
    segs_x = 16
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
        f_top.smooth = False
        f_bot = bm.faces.new((front_cols[i][1], back_cols[i][1], back_cols[i + 1][1], front_cols[i + 1][1]))
        f_bot.material_index = 2
        f_bot.smooth = False
    f_hoist = bm.faces.new((front_cols[0][0], back_cols[0][0], back_cols[0][1], front_cols[0][1]))
    f_hoist.material_index = 2
    f_hoist.smooth = False
    f_tip = bm.faces.new((front_cols[-1][0], front_cols[-1][1], back_cols[-1][1], back_cols[-1][0]))
    f_tip.material_index = 2
    f_tip.smooth = False
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m_flag = bpy.data.meshes.new('Prop_March_Flag')
    bm.to_mesh(m_flag)
    bm.free()
    obj_flag = _bone_child_mesh('Prop_March_Flag', m_flag, mat_flag_wood, arm, 'RightHand')
    obj_flag.data.materials.append(mat_bulb)
    obj_flag.data.materials.append(mat_flag_cloth)
    props['march'] = [obj_flag]

    # 6. Symmetric Upright Fiesta Maracas (LeftHand + RightHand) gripped inside closed fists along +local Z
    wiggle_objs = []
    for side_bone, origin, dir_vec in [
        ('LeftHand', (5.2, 13.5, -10.0), (-0.08, 0.18, 0.98)),
        ('RightHand', (-5.2, 13.5, -10.0), (0.08, 0.18, 0.98)),
    ]:
        bm = bmesh.new()
        holder = _orient_y_matrix(origin, dir_vec)
        _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=14, radius1=2.8, radius2=2.3, depth=30.0), holder @ Matrix.Translation((0.0, 16.0, 0.0)) @ cyl_y, 0)
        _add_part(bm, lambda t: bmesh.ops.create_uvsphere(t, u_segments=22, v_segments=16, radius=14.5), holder @ Matrix.Translation((0.0, 42.0, 0.0)) @ Matrix.Diagonal((1.0, 1.24, 1.0, 1.0)), 1)
        _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=22, radius1=14.8, radius2=14.8, depth=3.2), holder @ Matrix.Translation((0.0, 42.0, 0.0)) @ cyl_y, 2)
        _add_part(bm, lambda t: bmesh.ops.create_cone(t, cap_ends=True, segments=22, radius1=14.2, radius2=14.2, depth=2.6), holder @ Matrix.Translation((0.0, 48.0, 0.0)) @ cyl_y, 3)
        m_mar = bpy.data.meshes.new(f'Prop_Maraca_{side_bone}')
        bm.to_mesh(m_mar)
        bm.free()
        obj_mar = _bone_child_mesh(f'Prop_Maraca_{side_bone}', m_mar, mat_maraca_wood, arm, side_bone)
        obj_mar.data.materials.append(mat_orange)
        obj_mar.data.materials.append(mat_bulb)
        obj_mar.data.materials.append(mat_teal)
        wiggle_objs.append(obj_mar)
    props['wiggle'] = wiggle_objs

    # 7. Golden 5-Point Scalloped Crown + Base Collar + Jewels (Head) for perfect_crown
    bm = bmesh.new()
    segs_c = 60
    r_in, r_out_b = 15.0, 17.2
    h_base, h_lobe, flare_max = 6.2, 9.6, 2.2
    rings_c = []
    for i in range(segs_c):
        theta = (2.0 * math.pi * i) / segs_c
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
        maj_segs=48,
        min_segs=16,
        matrix=Matrix.Translation((0.0, 0.8, 0.0)) @ Euler((math.pi / 2.0, 0.0, 0.0)).to_matrix().to_4x4(),
        mat_index=0,
    )
    jewel_order = (1, 2, 3, 4, 1)  # mats appended: 1=red, 2=sapphire, 3=emerald, 4=amethyst
    tip_r = r_out_b + flare_max - 0.5
    tip_y = h_base + h_lobe + 0.4
    band_r = r_out_b + 0.1
    for i in range(5):
        theta = (2.0 * math.pi * i) / 5.0 + math.pi * 0.5
        _add_part(bm, lambda t: bmesh.ops.create_icosphere(t, subdivisions=1, radius=2.3), Matrix.Translation((tip_r * math.cos(theta), tip_y, tip_r * math.sin(theta))), jewel_order[i])
        mtheta = theta + math.pi / 5.0
        _add_part(bm, lambda t: bmesh.ops.create_icosphere(t, subdivisions=1, radius=1.65), Matrix.Translation((band_r * math.cos(mtheta), 3.2, band_r * math.sin(mtheta))), jewel_order[(i + 2) % 5])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    m_crown = bpy.data.meshes.new('Prop_Perfect_Crown')
    bm.to_mesh(m_crown)
    bm.free()
    obj_crown = _bone_child_mesh('Prop_Perfect_Crown', m_crown, mat_crown_gold, arm, 'Head', local_offset=PERFECT_CROWN_POS)
    obj_crown.rotation_mode = 'XYZ'
    obj_crown.rotation_euler = Euler((PERFECT_CROWN_ROT_X, 0.0, 0.0), 'XYZ')
    for jm in (mat_red, mat_sapphire, mat_emerald, mat_amethyst):
        obj_crown.data.materials.append(jm)
    props['perfect_crown'] = [obj_crown]

    # 8. Optional 3D Eyelids, Brows & Open Mouth Group (Head)
    if include_facial and 'Head' in arm.data.bones:
        eyelid_mesh = _build_eyelid_mesh('Prop_Bear_Eyelid')
        left_eyelid = _bone_child_mesh('leftEyelid', eyelid_mesh, mat_eyelid, arm, 'Head', local_offset=(17.3, 36.5, 32.9))
        right_eyelid = _bone_child_mesh('rightEyelid', eyelid_mesh, mat_eyelid, arm, 'Head', local_offset=(-17.3, 35.6, 33.95))
        for eyelid in (left_eyelid, right_eyelid):
            eyelid.scale = (0.95, 0.88, 0.80)
            eyelid.rotation_mode = 'ZXY'
        props['__eyelids__'] = [left_eyelid, right_eyelid]

        brow_mesh = _build_brow_mesh('Prop_Bear_Brow')
        left_brow = _bone_child_mesh('leftBrow', brow_mesh, mat_brow, arm, 'Head', local_offset=BROW_LEFT_OFFSET)
        right_brow = _bone_child_mesh('rightBrow', brow_mesh, mat_brow, arm, 'Head', local_offset=BROW_RIGHT_OFFSET)
        for brow in (left_brow, right_brow):
            brow.scale = (1.0, 1.0, 0.58)
            brow.rotation_mode = 'ZYX'
        props['__brows__'] = [left_brow, right_brow]

        bm_m = bmesh.new()
        _build_curved_mouth_shell(bm_m, 7.4, 1.2, -5.6, 0.35, 0, smile_lift=1.4)
        _build_curved_mouth_shell(bm_m, 3.8, -2.0, -5.0, 0.48, 1, smile_lift=0.4)
        m_mouth_smile = bpy.data.meshes.new('Prop_Bear_Mouth')
        bm_m.to_mesh(m_mouth_smile)
        bm_m.free()

        bm_mo = bmesh.new()
        _build_curved_mouth_shell(bm_mo, 5.2, -0.3, -6.5, 0.78, 0, smile_lift=0.25)
        _build_curved_mouth_shell(bm_mo, 3.0, -3.4, -5.9, 0.90, 1, smile_lift=0.1)
        m_mouth_o = bpy.data.meshes.new('Prop_Bear_Mouth_O')
        bm_mo.to_mesh(m_mouth_o)
        bm_mo.free()
        m_mouth_o.materials.append(mat_mouth_dark)
        m_mouth_o.materials.append(mat_tongue)

        obj_mouth = _bone_child_mesh('mouthGroup', m_mouth_smile, mat_mouth_dark, arm, 'Head', local_offset=(0.0, MOUTH_PIVOT_Y, 0.0))
        obj_mouth.data.materials.append(mat_tongue)
        obj_mouth['__mouth_smile_mesh'] = m_mouth_smile.name
        obj_mouth['__mouth_o_mesh'] = m_mouth_o.name
        props['__mouth__'] = [obj_mouth]

    sync_bear_accessories(props, None)
    return props


def _set_obj_visible(obj, visible):
    obj.hide_render = not visible
    obj.hide_viewport = not visible


def sync_bear_accessories(props, clip_name, normalized_progress=None, elapsed_seconds=0.0):
    progress = 0.5 if normalized_progress is None else float(normalized_progress)
    head_bone_len = None
    prop_scale = compute_prop_scale(progress)

    def get_head_len(obj):
        nonlocal head_bone_len
        if head_bone_len is None and obj.parent and 'Head' in obj.parent.data.bones:
            head_bone_len = obj.parent.data.bones['Head'].length
        return head_bone_len or 0.0

    for key, obj_list in props.items():
        if key in ('__eyelids__', '__brows__', '__mouth__'):
            continue
        if key == 'think':
            bulb_scale = compute_prop_scale((progress - 0.48) / 0.46, 0.24, 0.20) if clip_name == 'think' and 0.48 <= progress <= 0.94 else 0.0
            show = bulb_scale > 0.01
            s = max(0.01, bulb_scale)
            bob = math.sin(progress * math.pi * 2.0 + elapsed_seconds * 3.5) * 1.2 if show else 0.0
            for obj in obj_list:
                _set_obj_visible(obj, show)
                if show:
                    bl = get_head_len(obj)
                    obj.location = (THINK_BULB_POS[0], -bl + THINK_BULB_POS[1] + bob, THINK_BULB_POS[2])
                    obj.scale = (s, s, s)
            continue
        if key == 'bow':
            hat_pose = compute_bow_hat_pose(progress) if clip_name == 'bow' else {'scale': 0.0}
            show = hat_pose['scale'] > 0.01
            for obj in obj_list:
                _set_obj_visible(obj, show)
                if show:
                    bl = get_head_len(obj)
                    s = max(0.01, hat_pose['scale'])
                    p = hat_pose['position']
                    r = hat_pose['rotation']
                    obj.location = (p[0], -bl + p[1], p[2])
                    obj.rotation_euler = Euler((r[0], r[1], r[2]), 'XYZ')
                    obj.scale = (s, s, s)
            continue

        show = key == clip_name and prop_scale > 0.01
        s = max(0.01, prop_scale)
        for obj in obj_list:
            _set_obj_visible(obj, show)
            if show:
                obj.scale = (s, s, s)

    eyelids = props.get('__eyelids__', [])
    if len(eyelids) == 2:
        hide_eyelids = not clip_name or clip_name == 'flex' or (clip_name == 'peekaboo' and 0.22 <= progress <= 0.78)
        blink = 0.0 if hide_eyelids else compute_blink_amount(clip_name, progress, elapsed_seconds)
        eyelids_visible = (not hide_eyelids) and blink > 0.02
        rot_x = EYELID_OPEN_ROT_X + (EYELID_CLOSED_ROT_X - EYELID_OPEN_ROT_X) * blink
        eyelids[0].rotation_euler = Euler((rot_x, EYELID_LEFT_YAW_RAD, 0.0), 'ZXY')
        eyelids[1].rotation_euler = Euler((rot_x, EYELID_RIGHT_YAW_RAD, 0.0), 'ZXY')
        for eyelid in eyelids:
            _set_obj_visible(eyelid, eyelids_visible)

    brows = props.get('__brows__', [])
    if len(brows) == 2:
        left_brow, right_brow = brows
        bl = get_head_len(left_brow)
        pose = compute_brow_pose(clip_name, progress)
        brows_visible = bool(clip_name and clip_name != 'flex' and progress > 0.0 and (
            abs(pose['liftY']) > 1e-4 or abs(pose['leftTiltRad']) > 1e-4 or abs(pose['rightTiltRad']) > 1e-4
        ))
        _set_obj_visible(left_brow, brows_visible)
        _set_obj_visible(right_brow, brows_visible)
        if brows_visible:
            left_brow.location = (BROW_LEFT_OFFSET[0], -bl + BROW_LEFT_OFFSET[1] + pose['liftY'], BROW_LEFT_OFFSET[2])
            right_brow.location = (BROW_RIGHT_OFFSET[0], -bl + BROW_RIGHT_OFFSET[1] + pose['liftY'], BROW_RIGHT_OFFSET[2])
            left_brow.rotation_euler = Euler((0.0, BROW_LEFT_YAW_RAD, BROW_BASE_ROT_Z - BROW_REST_SLOPE_RAD + pose['leftTiltRad']), 'ZYX')
            right_brow.rotation_euler = Euler((0.0, BROW_RIGHT_YAW_RAD, BROW_BASE_ROT_Z + BROW_REST_SLOPE_RAD + pose['rightTiltRad']), 'ZYX')

    m_pose = compute_mouth_pose(clip_name, progress)
    bear_obj = bpy.data.objects.get('Bear_fixed_outfit')
    sk = getattr(bear_obj.data, 'shape_keys', None) if bear_obj else None
    has_jaw_morph = bool(sk and 'jaw_open' in sk.key_blocks)
    if has_jaw_morph:
        sk.key_blocks['jaw_open'].value = m_pose['jawOpen']
    if sk:
        if 'fist_right' in sk.key_blocks:
            sk.key_blocks['fist_right'].value = prop_scale if clip_name in ('march', 'wiggle') else 0.0
        if 'fist_left' in sk.key_blocks:
            sk.key_blocks['fist_left'].value = prop_scale if clip_name == 'wiggle' else 0.0

    mouths = props.get('__mouth__', [])
    if mouths:
        mouth_obj = mouths[0]
        m_show = m_pose['open'] > 0.04
        _set_obj_visible(mouth_obj, m_show)
        bl = get_head_len(mouth_obj)
        if m_show:
            mesh_key = '__mouth_o_mesh' if m_pose['shape'] == 'o' else '__mouth_smile_mesh'
            target_mesh_name = mouth_obj.get(mesh_key)
            if target_mesh_name and target_mesh_name in bpy.data.meshes:
                mouth_obj.data = bpy.data.meshes[target_mesh_name]
            jaw_drop = m_pose['jawOpen'] * (1.15 if m_pose['shape'] == 'o' else 2.2)
            jaw_recess_z = 0.0 if m_pose['shape'] == 'o' else (-m_pose['jawOpen'] * 0.45 if has_jaw_morph else 0.0)
            mouth_obj.location = (
                0.0,
                -bl + MOUTH_PIVOT_Y - jaw_drop,
                jaw_recess_z,
            )
            mouth_obj.scale = (m_pose['wide'], m_pose['open'], 1.0)
        else:
            mouth_obj.location = (0.0, -bl + MOUTH_PIVOT_Y, 0.0)


def create_studio_accessories(arm, include_facial=True):
    return attach_bear_accessories(arm, include_facial=include_facial)


def set_active_studio_accessory(props, clip_name, normalized_progress=None, elapsed_seconds=0.0):
    sync_bear_accessories(props, clip_name, normalized_progress=normalized_progress, elapsed_seconds=elapsed_seconds)
