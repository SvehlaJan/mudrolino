"""Studio-only 3D prop and facial rig loader backed by single-source bear-props.glb.

Called ONLY after export_model() in build_generated_bear_celebration.py so runtime GLB
bytes remain a pure single-mesh ('Bear_fixed_outfit') asset.
"""
import json
import math
from pathlib import Path

import bpy
from mathutils import Euler, Matrix

REPO_ROOT = Path(__file__).resolve().parents[3]
PROPS_SPEC_PATH = REPO_ROOT / 'src' / 'avatar' / 'companionPropsSpec.json'
PROPS_GLB_PATH = REPO_ROOT / 'src' / 'avatar' / 'companions' / 'bear-props.glb'

# Blender's glTF importer converts glTF Y-up -> Blender Z-up via R_x(+90 deg).
# Applying the inverse R_x(-90 deg) to imported meshes & child offsets restores
# bear bone-local Y-up cm coordinates (+X left, +Y up, +Z front) on every node.
BLENDER_TO_YUP = Euler((-math.pi / 2.0, 0.0, 0.0), 'XYZ').to_matrix().to_4x4()

SPEC = json.loads(PROPS_SPEC_PATH.read_text(encoding='utf-8'))
FACIAL_SPEC = SPEC['facialNodes']
SOCKETS_SPEC = SPEC['sockets']

BLINK_PERIOD_SECONDS = 3.4
BLINK_START_SECONDS = 1.68
BLINK_DURATION_SECONDS = 0.15
EYELID_OPEN_ROT_X = FACIAL_SPEC['eyelidOpenRotX']
EYELID_CLOSED_ROT_X = FACIAL_SPEC['eyelidClosedRotX']
EYELID_LEFT_YAW_RAD = FACIAL_SPEC['eyelidLeftYawRad']
EYELID_RIGHT_YAW_RAD = FACIAL_SPEC['eyelidRightYawRad']
BROW_BASE_ROT_Z = FACIAL_SPEC['browBaseRotZ']
BROW_REST_SLOPE_RAD = FACIAL_SPEC['browRestSlopeRad']
BROW_LEFT_YAW_RAD = FACIAL_SPEC['browLeftYawRad']
BROW_RIGHT_YAW_RAD = FACIAL_SPEC['browRightYawRad']
BROW_LEFT_OFFSET = tuple(FACIAL_SPEC['browLeftOffset'])
BROW_RIGHT_OFFSET = tuple(FACIAL_SPEC['browRightOffset'])
MOUTH_PIVOT_Y = FACIAL_SPEC['mouthPivotY']
BOW_HAT_REST_POS = tuple(SOCKETS_SPEC['Socket_HeadHat']['position'])
BOW_HAT_REST_ROT_X = SOCKETS_SPEC['Socket_HeadHat']['rotationEulerXYZ'][0]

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


def compute_fist_pose(active_clip_name, normalized_progress=0.5):
    if not active_clip_name:
        return {'left': 0.0, 'right': 0.0}
    grip = compute_prop_scale(normalized_progress)
    if grip <= 0.0:
        return {'left': 0.0, 'right': 0.0}
    if active_clip_name == 'march':
        return {'left': 0.0, 'right': grip}
    if active_clip_name == 'wiggle':
        return {'left': grip, 'right': grip}
    return {'left': 0.0, 'right': 0.0}


def _set_obj_visible(obj, visible):
    obj.hide_render = not visible
    obj.hide_viewport = not visible
    for child in obj.children_recursive:
        child.hide_render = not visible
        child.hide_viewport = not visible


def _mount_on_socket(obj, socket_obj, location=(0.0, 0.0, 0.0), scale=(1.0, 1.0, 1.0), rotation_mode='XYZ'):
    obj.parent = socket_obj
    obj.matrix_parent_inverse = Matrix.Identity(4)
    obj.location = location
    obj.rotation_mode = rotation_mode
    obj.rotation_euler = Euler((0.0, 0.0, 0.0), rotation_mode)
    obj.scale = scale
    _set_obj_visible(obj, False)


def _resolve_imported(imported_by_name, node_name):
    if node_name in imported_by_name:
        return imported_by_name[node_name]
    prefix = f'{node_name}.'
    for name, obj in imported_by_name.items():
        if name.startswith(prefix):
            return obj
    raise RuntimeError(f'Missing expected node {node_name!r} in {PROPS_GLB_PATH}')


def attach_bear_accessories(arm, include_facial=True):
    """Mount virtual sockets from companionPropsSpec.json and import bear-props.glb."""
    sockets = {}
    for socket_name, cfg in SOCKETS_SPEC.items():
        bone_name = cfg['parentBone']
        if bone_name not in arm.data.bones:
            continue
        sock = bpy.data.objects.new(socket_name, None)
        sock.empty_display_type = 'PLAIN_AXES'
        sock.empty_display_size = 5.0
        bpy.context.collection.objects.link(sock)
        sock.parent = arm
        sock.parent_type = 'BONE'
        sock.parent_bone = bone_name
        sock.matrix_parent_inverse = Matrix.Identity(4)
        bone_len = arm.data.bones[bone_name].length
        px, py, pz = cfg['position']
        rx, ry, rz = cfg['rotationEulerXYZ']
        sock.location = (px, -bone_len + py, pz)
        sock.rotation_mode = 'XYZ'
        sock.rotation_euler = Euler((rx, ry, rz), 'XYZ')
        sock.scale = (1.0, 1.0, 1.0)
        sockets[socket_name] = sock

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(PROPS_GLB_PATH))
    imported = [obj for obj in bpy.data.objects if obj not in before]

    transformed_meshes = set()
    for obj in imported:
        if obj.type == 'MESH' and obj.data is not None and obj.data not in transformed_meshes:
            obj.data.transform(BLENDER_TO_YUP)
            obj.data.update()
            transformed_meshes.add(obj.data)
        if obj.parent is not None:
            obj.location = BLENDER_TO_YUP @ obj.location
            obj.matrix_parent_inverse = Matrix.Identity(4)

    imported_by_name = {obj.name: obj for obj in imported}
    props = {'__sockets__': sockets, '__entries__': []}

    for prop_cfg in SPEC['props']:
        socket_obj = sockets.get(prop_cfg['socket'])
        if socket_obj is None:
            continue
        root_obj = _resolve_imported(imported_by_name, prop_cfg['nodeName'])
        _mount_on_socket(root_obj, socket_obj)
        children = [_resolve_imported(imported_by_name, cname) for cname in prop_cfg.get('childNodeNames', ())]
        props['__entries__'].append({
            'cfg': prop_cfg,
            'socket_cfg': SOCKETS_SPEC[prop_cfg['socket']],
            'obj': root_obj,
            'children': children,
        })
        for clip in prop_cfg['clips']:
            props.setdefault(clip, []).append(root_obj)

    facial_nodes = FACIAL_SPEC['nodes']
    face_socket = sockets.get(FACIAL_SPEC['socket'])
    if include_facial and face_socket is not None:
        left_eyelid = _resolve_imported(imported_by_name, facial_nodes['eyelidLeft'])
        right_eyelid = _resolve_imported(imported_by_name, facial_nodes['eyelidRight'])
        eyelid_scale = tuple(FACIAL_SPEC['eyelidScale'])
        _mount_on_socket(left_eyelid, face_socket, tuple(FACIAL_SPEC['eyelidLeftOffset']), eyelid_scale, 'ZXY')
        _mount_on_socket(right_eyelid, face_socket, tuple(FACIAL_SPEC['eyelidRightOffset']), eyelid_scale, 'ZXY')
        props['__eyelids__'] = [left_eyelid, right_eyelid]

        left_brow = _resolve_imported(imported_by_name, facial_nodes['browLeft'])
        right_brow = _resolve_imported(imported_by_name, facial_nodes['browRight'])
        brow_scale = tuple(FACIAL_SPEC['browScale'])
        _mount_on_socket(left_brow, face_socket, BROW_LEFT_OFFSET, brow_scale, 'ZYX')
        _mount_on_socket(right_brow, face_socket, BROW_RIGHT_OFFSET, brow_scale, 'ZYX')
        props['__brows__'] = [left_brow, right_brow]

        mouth_smile = _resolve_imported(imported_by_name, facial_nodes['mouthSmile'])
        mouth_o = _resolve_imported(imported_by_name, facial_nodes['mouthO'])
        _mount_on_socket(mouth_smile, face_socket, (0.0, MOUTH_PIVOT_Y, 0.0))
        _mount_on_socket(mouth_o, face_socket, (0.0, MOUTH_PIVOT_Y, 0.0))
        props['__mouth__'] = [mouth_smile, mouth_o]
    else:
        for node_name in facial_nodes.values():
            bpy.data.objects.remove(_resolve_imported(imported_by_name, node_name), do_unlink=True)

    sync_bear_accessories(props, None)
    return props


def sync_bear_accessories(props, clip_name, normalized_progress=None, elapsed_seconds=0.0):
    progress = 0.5 if normalized_progress is None else float(normalized_progress)

    for entry in props.get('__entries__', ()):
        cfg = entry['cfg']
        obj = entry['obj']
        behavior = cfg['behavior']
        active = clip_name in cfg['clips']

        if behavior == 'think_bulb':
            w0 = cfg.get('windowStart', 0.48)
            w1 = cfg.get('windowEnd', 0.94)
            bulb_scale = (
                compute_prop_scale((progress - w0) / (w1 - w0), cfg.get('fadeIn', 0.24), cfg.get('fadeOut', 0.20))
                if active and w0 <= progress <= w1
                else 0.0
            )
            show = bulb_scale > 0.01
            _set_obj_visible(obj, show)
            if show:
                s = max(0.01, bulb_scale)
                bob = math.sin(progress * math.pi * 2.0 + elapsed_seconds * 3.5) * 1.2
                pulse = 1.0 + 0.16 * math.sin(progress * math.pi * 4.0 + elapsed_seconds * 5.0)
                obj.location = (0.0, bob, 0.0)
                obj.scale = (s, s, s)
                for rays_obj in entry['children']:
                    rays_obj.scale = (pulse, pulse, 1.0)
            continue

        if behavior == 'bow_hat':
            hat_pose = compute_bow_hat_pose(progress) if active else {'scale': 0.0}
            show = hat_pose['scale'] > 0.01
            _set_obj_visible(obj, show)
            if show:
                s = max(0.01, hat_pose['scale'])
                p = hat_pose['position']
                r = hat_pose['rotation']
                rp = entry['socket_cfg']['position']
                rr = entry['socket_cfg']['rotationEulerXYZ']
                obj.location = (p[0] - rp[0], p[1] - rp[1], p[2] - rp[2])
                obj.rotation_euler = Euler((r[0] - rr[0], r[1] - rr[1], r[2] - rr[2]), 'XYZ')
                obj.scale = (s, s, s)
            continue

        p_scale = compute_prop_scale(progress, cfg.get('fadeIn', 0.14), cfg.get('fadeOut', 0.14)) if active else 0.0
        show = p_scale > 0.01
        _set_obj_visible(obj, show)
        if show:
            s = max(0.01, p_scale)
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
        pose = compute_brow_pose(clip_name, progress)
        brows_visible = bool(clip_name and clip_name != 'flex' and progress > 0.0 and (
            abs(pose['liftY']) > 1e-4 or abs(pose['leftTiltRad']) > 1e-4 or abs(pose['rightTiltRad']) > 1e-4
        ))
        _set_obj_visible(left_brow, brows_visible)
        _set_obj_visible(right_brow, brows_visible)
        if brows_visible:
            left_brow.location = (BROW_LEFT_OFFSET[0], BROW_LEFT_OFFSET[1] + pose['liftY'], BROW_LEFT_OFFSET[2])
            right_brow.location = (BROW_RIGHT_OFFSET[0], BROW_RIGHT_OFFSET[1] + pose['liftY'], BROW_RIGHT_OFFSET[2])
            left_brow.rotation_euler = Euler((0.0, BROW_LEFT_YAW_RAD, BROW_BASE_ROT_Z - BROW_REST_SLOPE_RAD + pose['leftTiltRad']), 'ZYX')
            right_brow.rotation_euler = Euler((0.0, BROW_RIGHT_YAW_RAD, BROW_BASE_ROT_Z + BROW_REST_SLOPE_RAD + pose['rightTiltRad']), 'ZYX')

    m_pose = compute_mouth_pose(clip_name, progress)
    fist_pose = compute_fist_pose(clip_name, progress)
    bear_obj = bpy.data.objects.get('Bear_fixed_outfit')
    sk = getattr(bear_obj.data, 'shape_keys', None) if bear_obj else None
    has_jaw_morph = bool(sk and 'jaw_open' in sk.key_blocks)
    if has_jaw_morph:
        sk.key_blocks['jaw_open'].value = m_pose['jawOpen']
    if sk:
        if 'fist_right' in sk.key_blocks:
            sk.key_blocks['fist_right'].value = fist_pose['right']
        if 'fist_left' in sk.key_blocks:
            sk.key_blocks['fist_left'].value = fist_pose['left']

    mouths = props.get('__mouth__', [])
    if len(mouths) == 2:
        mouth_smile, mouth_o = mouths
        m_show = m_pose['open'] > 0.04
        use_o = m_pose['shape'] == 'o'
        _set_obj_visible(mouth_smile, m_show and not use_o)
        _set_obj_visible(mouth_o, m_show and use_o)
        if m_show:
            active_mouth = mouth_o if use_o else mouth_smile
            jaw_drop = m_pose['jawOpen'] * (1.15 if use_o else 2.2)
            jaw_recess_z = 0.0 if use_o else (-m_pose['jawOpen'] * 0.45 if has_jaw_morph else 0.0)
            active_mouth.location = (0.0, MOUTH_PIVOT_Y - jaw_drop, jaw_recess_z)
            active_mouth.scale = (m_pose['wide'], m_pose['open'], 1.0)
        else:
            mouth_smile.location = (0.0, MOUTH_PIVOT_Y, 0.0)
            mouth_o.location = (0.0, MOUTH_PIVOT_Y, 0.0)


def create_studio_accessories(arm, include_facial=True):
    return attach_bear_accessories(arm, include_facial=include_facial)


def set_active_studio_accessory(props, clip_name, normalized_progress=None, elapsed_seconds=0.0):
    sync_bear_accessories(props, clip_name, normalized_progress=normalized_progress, elapsed_seconds=elapsed_seconds)
