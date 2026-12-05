"""High-level Blender armature IK posing API for the bear companion rig.

Wires Blender pose-bone world-space transforms cleanly to pure analytical math in `bear_ik_math.py`.
Hand bone local axes in the bear rig (`celebration.blend`):
  - `LeftHand`:  +X = palm normal, +Y = fingers, +Z = thumb
  - `RightHand`: -X = palm normal, +Y = fingers, +Z = thumb
Head bone local axes:
  - `Head`:      +Z = face forward (-Y world in rest), +Y = up (+Z world in rest), +X = left (+X world)
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path
import sys
from typing import Sequence

import bpy
from mathutils import Quaternion, Vector

_HERE = Path(__file__).resolve().parent
if str(_HERE) not in sys.path:
    sys.path.insert(0, str(_HERE))

from bear_companion_common import digest, world_mesh
from bear_ik_math import (
    Quat,
    Vec3,
    clamp,
    quat_angle_rad,
    quat_from_two_vectors,
    quat_identity,
    quat_slerp,
    shortest_arc_quat,
    solve_limb_frame_rotations,
    solve_look_at_delta,
    solve_palm_alignment_with_twist_split,
    solve_two_bone_ik,
    vec3,
    vec_dist,
    vec_dot,
    vec_len,
    vec_norm,
    vec_scale,
    vec_sub,
)

_MAX_SHOULDER_FOLLOW_DEG = 15.0


def _validate_side(side: str) -> str:
    if side not in ('Left', 'Right'):
        raise ValueError(f"Expected side 'Left' or 'Right', got {side!r}")
    return side


def _bone_head_world(arm, bone_name: str) -> Vec3:
    pb = arm.pose.bones[bone_name]
    v = arm.matrix_world @ pb.head
    return (float(v.x), float(v.y), float(v.z))


def _bone_world_quat(arm, bone_name: str) -> Quaternion:
    pb = arm.pose.bones[bone_name]
    return (arm.matrix_world @ pb.matrix).to_quaternion()


def _bone_world_axis(arm, bone_name: str, local_axis: Sequence[float]) -> Vec3:
    q = _bone_world_quat(arm, bone_name)
    v = (q @ Vector(local_axis)).normalized()
    return (float(v.x), float(v.y), float(v.z))


def _hand_palm_local_axis(side: str) -> Vec3:
    return (1.0, 0.0, 0.0) if side == 'Left' else (-1.0, 0.0, 0.0)


def _apply_world_delta(
    arm,
    bone_name: str,
    q_delta_world: Quat,
    weight: float = 1.0,
    prev_quat: Quat | None = None,
) -> None:
    """Apply a world-space delta quaternion to `bone_name`, blended by `weight` with sign continuity."""
    w = clamp(float(weight), 0.0, 1.0)
    if w <= 1e-9:
        return
    q_blended = quat_slerp(quat_identity(), q_delta_world, w)
    if quat_angle_rad(q_blended) <= 1e-12:
        return

    pb = arm.pose.bones[bone_name]
    pb.rotation_mode = 'QUATERNION'
    before_q = (
        float(pb.rotation_quaternion.w),
        float(pb.rotation_quaternion.x),
        float(pb.rotation_quaternion.y),
        float(pb.rotation_quaternion.z),
    )
    q_cur = _bone_world_quat(arm, bone_name)
    q_local_delta = q_cur.inverted() @ Quaternion(q_blended) @ q_cur
    q_new = pb.rotation_quaternion @ q_local_delta
    q_new.normalize()

    ref_q = prev_quat if prev_quat is not None else before_q
    q_cont = shortest_arc_quat(
        (float(q_new.w), float(q_new.x), float(q_new.y), float(q_new.z)),
        ref_q,
    )
    pb.rotation_quaternion = Quaternion(q_cont)
    bpy.context.view_layer.update()


def _bend_deg(root: Vec3, mid: Vec3, end: Vec3) -> float:
    u = vec_norm(vec_sub(mid, root))
    l = vec_norm(vec_sub(end, mid))
    return math.degrees(math.acos(clamp(vec_dot(u, l), -1.0, 1.0)))


def pose_hand_target(
    arm,
    side: str,
    target_world: Sequence[float],
    elbow_pole_hint: Sequence[float],
    palm_normal_world: Sequence[float] | None = None,
    finger_dir_world: Sequence[float] | None = None,
    weight: float = 1.0,
    shoulder_follow: float = 0.25,
    twist_ratio: float = 0.45,
    min_bend_deg: float = 5.0,
    max_bend_deg: float = 135.0,
) -> dict:
    """Pose `{side}Shoulder` -> `{side}Arm` -> `{side}ForeArm` -> `{side}Hand` toward `target_world`.

    Applies parent-to-child world delta quaternions with `bpy.context.view_layer.update()` after
    each bone so downstream world bases are exact.
    """
    side = _validate_side(side)
    target = vec3(target_world)
    pole = vec3(elbow_pole_hint)
    w = clamp(float(weight), 0.0, 1.0)

    shoulder_name = f'{side}Shoulder'
    arm_name = f'{side}Arm'
    forearm_name = f'{side}ForeArm'
    hand_name = f'{side}Hand'

    bpy.context.view_layer.update()

    # 1. Subtle clavicle / shoulder follow toward target before solving the 2-bone arm IK.
    sf = clamp(float(shoulder_follow), 0.0, 1.0)
    if w > 1e-9 and sf > 1e-6 and shoulder_name in arm.pose.bones:
        shoulder_head = _bone_head_world(arm, shoulder_name)
        hand_head = _bone_head_world(arm, hand_name)
        cur_reach = vec_sub(hand_head, shoulder_head)
        des_reach = vec_sub(target, shoulder_head)
        if vec_len(cur_reach) > 1e-6 and vec_len(des_reach) > 1e-6:
            q_sh_full = quat_from_two_vectors(cur_reach, des_reach)
            full_angle = quat_angle_rad(q_sh_full)
            follow_angle = min(math.radians(_MAX_SHOULDER_FOLLOW_DEG), full_angle * sf)
            if full_angle > 1e-6 and follow_angle > 1e-6:
                q_sh = quat_slerp(quat_identity(), q_sh_full, follow_angle / full_angle)
                _apply_world_delta(arm, shoulder_name, q_sh, weight=w)

    # 2. Analytical 2-bone arm IK (`Arm` -> `ForeArm`).
    root_pos = _bone_head_world(arm, arm_name)
    mid_pos = _bone_head_world(arm, forearm_name)
    end_pos = _bone_head_world(arm, hand_name)

    mid_new, end_new = solve_two_bone_ik(
        root_pos,
        mid_pos,
        end_pos,
        target,
        pole,
        min_bend_deg=min_bend_deg,
        max_bend_deg=max_bend_deg,
    )
    q_upper, q_lower = solve_limb_frame_rotations(
        vec_sub(mid_pos, root_pos),
        vec_sub(end_pos, mid_pos),
        vec_sub(mid_new, root_pos),
        vec_sub(end_new, mid_new),
    )
    _apply_world_delta(arm, arm_name, q_upper, weight=w)
    _apply_world_delta(arm, forearm_name, q_lower, weight=w)

    # 3. Palm & finger orientation with forearm/hand roll twist split.
    palm_local = _hand_palm_local_axis(side)
    finger_local = (0.0, 1.0, 0.0)
    if w > 1e-9 and (palm_normal_world is not None or finger_dir_world is not None):
        cur_palm = _bone_world_axis(arm, hand_name, palm_local)
        cur_finger = _bone_world_axis(arm, hand_name, finger_local)
        fa_head = _bone_head_world(arm, forearm_name)
        hd_head = _bone_head_world(arm, hand_name)
        forearm_axis = vec_norm(vec_sub(hd_head, fa_head))

        if palm_normal_world is not None:
            des_palm = vec_norm(palm_normal_world)
        else:
            des_f_unit = vec_norm(finger_dir_world)
            proj = vec_sub(cur_palm, vec_scale(des_f_unit, vec_dot(cur_palm, des_f_unit)))
            des_palm = vec_norm(proj, fallback=cur_palm)

        if finger_dir_world is not None:
            des_finger = vec_norm(finger_dir_world)
        else:
            proj = vec_sub(cur_finger, vec_scale(des_palm, vec_dot(cur_finger, des_palm)))
            if vec_len(proj) < 1e-6:
                proj = vec_sub(forearm_axis, vec_scale(des_palm, vec_dot(forearm_axis, des_palm)))
            des_finger = vec_norm(proj, fallback=cur_finger)

        q_forearm_twist, q_hand_residual = solve_palm_alignment_with_twist_split(
            cur_palm,
            cur_finger,
            des_palm,
            des_finger,
            forearm_axis,
            twist_ratio=twist_ratio,
        )
        _apply_world_delta(arm, forearm_name, q_forearm_twist, weight=w)
        _apply_world_delta(arm, hand_name, q_hand_residual, weight=w)

    # 4. Read back actual evaluated Blender pose state for accuracy metrics.
    root_final = _bone_head_world(arm, arm_name)
    mid_final = _bone_head_world(arm, forearm_name)
    achieved_pos = _bone_head_world(arm, hand_name)
    target_error_m = vec_dist(achieved_pos, target)

    actual_palm = _bone_world_axis(arm, hand_name, palm_local)
    actual_finger = _bone_world_axis(arm, hand_name, finger_local)
    palm_dot = (
        clamp(vec_dot(actual_palm, vec_norm(palm_normal_world)), -1.0, 1.0)
        if palm_normal_world is not None
        else None
    )
    finger_dot = (
        clamp(vec_dot(actual_finger, vec_norm(finger_dir_world)), -1.0, 1.0)
        if finger_dir_world is not None
        else None
    )
    elbow_angle_deg = _bend_deg(root_final, mid_final, achieved_pos)

    return {
        'achieved_pos': list(achieved_pos),
        'target_error_m': target_error_m,
        'palm_dot': palm_dot,
        'finger_dot': finger_dot,
        'elbow_angle_deg': elbow_angle_deg,
    }


def pose_foot_target(
    arm,
    side: str,
    target_world: Sequence[float],
    knee_pole_hint: Sequence[float],
    weight: float = 1.0,
    min_bend_deg: float = 5.0,
    max_bend_deg: float = 135.0,
) -> dict:
    """Pose `{side}UpLeg` -> `{side}Leg` so `{side}Foot.head` tracks `target_world`."""
    side = _validate_side(side)
    target = vec3(target_world)
    pole = vec3(knee_pole_hint)
    w = clamp(float(weight), 0.0, 1.0)

    upleg_name = f'{side}UpLeg'
    leg_name = f'{side}Leg'
    foot_name = f'{side}Foot'

    bpy.context.view_layer.update()
    root_pos = _bone_head_world(arm, upleg_name)
    mid_pos = _bone_head_world(arm, leg_name)
    end_pos = _bone_head_world(arm, foot_name)

    mid_new, end_new = solve_two_bone_ik(
        root_pos,
        mid_pos,
        end_pos,
        target,
        pole,
        min_bend_deg=min_bend_deg,
        max_bend_deg=max_bend_deg,
    )
    q_upper, q_lower = solve_limb_frame_rotations(
        vec_sub(mid_pos, root_pos),
        vec_sub(end_pos, mid_pos),
        vec_sub(mid_new, root_pos),
        vec_sub(end_new, mid_new),
    )
    _apply_world_delta(arm, upleg_name, q_upper, weight=w)
    _apply_world_delta(arm, leg_name, q_lower, weight=w)

    root_final = _bone_head_world(arm, upleg_name)
    mid_final = _bone_head_world(arm, leg_name)
    achieved_pos = _bone_head_world(arm, foot_name)

    return {
        'achieved_pos': list(achieved_pos),
        'target_error_m': vec_dist(achieved_pos, target),
        'knee_angle_deg': _bend_deg(root_final, mid_final, achieved_pos),
    }


def pose_head_look_at(
    arm,
    target_world: Sequence[float],
    weight: float = 1.0,
    max_yaw_deg: float = 40.0,
    max_pitch_deg: float = 25.0,
) -> dict:
    """Rotate `Head` toward `target_world` with clamped yaw/pitch and zero roll."""
    bpy.context.view_layer.update()
    head_pos = _bone_head_world(arm, 'Head')
    desired_forward = vec_sub(vec3(target_world), head_pos)
    if vec_len(desired_forward) < 1e-6:
        cur_fwd = _bone_world_axis(arm, 'Head', (0.0, 0.0, 1.0))
        return {'achieved_forward': list(cur_fwd), 'gaze_dot': 1.0}

    cur_forward = _bone_world_axis(arm, 'Head', (0.0, 0.0, 1.0))
    cur_up = _bone_world_axis(arm, 'Head', (0.0, 1.0, 0.0))
    q_delta = solve_look_at_delta(
        cur_forward,
        cur_up,
        desired_forward,
        max_yaw_deg=max_yaw_deg,
        max_pitch_deg=max_pitch_deg,
    )
    _apply_world_delta(arm, 'Head', q_delta, weight=weight)
    achieved_forward = _bone_world_axis(arm, 'Head', (0.0, 0.0, 1.0))
    return {
        'achieved_forward': list(achieved_forward),
        'gaze_dot': clamp(vec_dot(achieved_forward, vec_norm(desired_forward)), -1.0, 1.0),
    }


def measure_pose_summary(arm, mesh=None) -> dict:
    """Measure key world-space pose landmarks, palm normals, head forward, chin/chest distances, and floor."""
    bpy.context.view_layer.update()
    left_hand_pos = _bone_head_world(arm, 'LeftHand')
    right_hand_pos = _bone_head_world(arm, 'RightHand')
    left_palm = _bone_world_axis(arm, 'LeftHand', _hand_palm_local_axis('Left'))
    right_palm = _bone_world_axis(arm, 'RightHand', _hand_palm_local_axis('Right'))
    left_finger = _bone_world_axis(arm, 'LeftHand', (0.0, 1.0, 0.0))
    right_finger = _bone_world_axis(arm, 'RightHand', (0.0, 1.0, 0.0))

    head_pos = _bone_head_world(arm, 'Head')
    head_forward = _bone_world_axis(arm, 'Head', (0.0, 0.0, 1.0))
    head_mtx = arm.matrix_world @ arm.pose.bones['Head'].matrix
    # Bear chin landmark in Head-local cm space (see `add_jaw_open_shape_key` in bear_companion_common.py)
    chin_vec = head_mtx @ Vector((0.0, 10.0, 46.0))
    chin_pos = (float(chin_vec.x), float(chin_vec.y), float(chin_vec.z))

    chest_bone = 'Spine' if 'Spine' in arm.pose.bones else 'Spine01'
    chest_pos = _bone_head_world(arm, chest_bone)

    floor_m = None
    if mesh is not None:
        verts, _ = world_mesh(mesh)
        if verts:
            floor_m = float(min(p.z for p in verts))

    return {
        'left_hand_pos': list(left_hand_pos),
        'right_hand_pos': list(right_hand_pos),
        'left_palm_normal': list(left_palm),
        'right_palm_normal': list(right_palm),
        'left_finger_dir': list(left_finger),
        'right_finger_dir': list(right_finger),
        'hands_distance_m': vec_dist(left_hand_pos, right_hand_pos),
        'head_pos': list(head_pos),
        'head_forward': list(head_forward),
        'chin_pos': list(chin_pos),
        'chest_pos': list(chest_pos),
        'left_hand_to_chin_m': vec_dist(left_hand_pos, chin_pos),
        'right_hand_to_chin_m': vec_dist(right_hand_pos, chin_pos),
        'left_hand_to_chest_m': vec_dist(left_hand_pos, chest_pos),
        'right_hand_to_chest_m': vec_dist(right_hand_pos, chest_pos),
        'floor_m': floor_m,
    }


def _reset_armature_pose(arm) -> None:
    if arm.animation_data is not None:
        arm.animation_data.action = None
    for pb in arm.pose.bones:
        pb.rotation_mode = 'QUATERNION'
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
        pb.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()


def verify_blend(blend_path: Path) -> dict:
    """Run canonical clap, listen, high_five, foot, and look-at checks read-only on `blend_path`."""
    resolved = blend_path.resolve()
    sha_before = digest(resolved)
    bpy.ops.wm.open_mainfile(filepath=str(resolved))

    arm = next(obj for obj in bpy.data.objects if obj.type == 'ARMATURE')
    mesh = bpy.data.objects.get('Bear_fixed_outfit') or next(
        (obj for obj in bpy.data.objects if obj.type == 'MESH'),
        None,
    )

    results: dict[str, dict] = {}

    # 1. Chest-center palm-to-palm clap (Left + Right)
    _reset_armature_pose(arm)
    clap_left = pose_hand_target(
        arm,
        'Left',
        target_world=(0.04, -0.26, 1.14),
        elbow_pole_hint=(0.8, 0.4, -0.5),
        palm_normal_world=(-1.0, 0.0, 0.0),
        finger_dir_world=(0.0, -0.3, 0.95),
    )
    clap_right = pose_hand_target(
        arm,
        'Right',
        target_world=(-0.04, -0.26, 1.14),
        elbow_pole_hint=(-0.8, 0.4, -0.5),
        palm_normal_world=(1.0, 0.0, 0.0),
        finger_dir_world=(0.0, -0.3, 0.95),
    )
    clap_summary = measure_pose_summary(arm, mesh)
    results['clap'] = {
        'left': clap_left,
        'right': clap_right,
        'target_error_m': max(clap_left['target_error_m'], clap_right['target_error_m']),
        'palm_dot': min(clap_left['palm_dot'], clap_right['palm_dot']),
        'hands_distance_m': clap_summary['hands_distance_m'],
        'floor_m': clap_summary['floor_m'],
    }

    # 2. Right-ear perpendicular cup (listen)
    _reset_armature_pose(arm)
    listen = pose_hand_target(
        arm,
        'Right',
        target_world=(-0.36, -0.02, 1.62),
        elbow_pole_hint=(-0.7, 0.5, -0.6),
        palm_normal_world=(0.2, -0.95, 0.2),
        finger_dir_world=(0.0, 0.1, 1.0),
    )
    results['listen'] = listen

    # 3. Forward high-five
    _reset_armature_pose(arm)
    high_five = pose_hand_target(
        arm,
        'Right',
        target_world=(-0.30, -0.34, 1.50),
        elbow_pole_hint=(-0.5, 0.4, -0.8),
        palm_normal_world=(0.0, -1.0, 0.0),
        finger_dir_world=(0.0, 0.0, 1.0),
    )
    results['high_five'] = high_five

    # 4. Smoke-check foot IK + head look-at + pose summary
    _reset_armature_pose(arm)
    foot_check = pose_foot_target(
        arm,
        'Left',
        target_world=(0.26, -0.18, 0.24),
        knee_pole_hint=(0.15, -1.0, 0.1),
    )
    look_check = pose_head_look_at(arm, target_world=(-0.4, -1.5, 1.65))
    summary_check = measure_pose_summary(arm, mesh)

    sha_after = digest(resolved)
    canonical_ok = all(
        results[key]['target_error_m'] < 0.002 and results[key]['palm_dot'] > 0.98
        for key in ('clap', 'listen', 'high_five')
    )
    elbow_ok = all(
        5.0 - 1e-3 <= ang <= 135.0 + 1e-3
        for ang in (
            clap_left['elbow_angle_deg'],
            clap_right['elbow_angle_deg'],
            listen['elbow_angle_deg'],
            high_five['elbow_angle_deg'],
        )
    )
    ok = canonical_ok and elbow_ok and foot_check['target_error_m'] < 0.002 and sha_before == sha_after

    return {
        'ok': ok,
        'blend': str(blend_path),
        'blend_unmodified': sha_before == sha_after,
        'targets': results,
        'foot_check': foot_check,
        'look_check': look_check,
        'pose_summary': summary_check,
    }


def main(argv: Sequence[str] | None = None) -> int:
    if argv is None:
        raw = sys.argv
        argv = raw[raw.index('--') + 1:] if '--' in raw else raw[1:]
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--verify-blend', type=Path, required=True, help='Path to celebration.blend to verify read-only')
    args = parser.parse_args(argv)

    report = verify_blend(args.verify_blend)
    print(json.dumps(report, indent=2))
    return 0 if report['ok'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
