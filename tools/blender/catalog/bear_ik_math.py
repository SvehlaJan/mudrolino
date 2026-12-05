"""Pure analytical 2-bone IK, forearm/hand twist-split palm alignment, and clamped look-at math.

Zero Blender (`bpy`) and zero NumPy dependencies so unit tests execute directly under stdlib Python.
Quaternions use scalar-first `(w, x, y, z)` convention matching Blender's `mathutils.Quaternion`.
"""
from __future__ import annotations

import argparse
import json
import math
import sys
from typing import Sequence

Vec3 = tuple[float, float, float]
Quat = tuple[float, float, float, float]

_EPS = 1e-12


def clamp(value: float, lo: float, hi: float) -> float:
    return lo if value < lo else hi if value > hi else value


def vec3(v: Sequence[float]) -> Vec3:
    return (float(v[0]), float(v[1]), float(v[2]))


def vec_add(a: Sequence[float], b: Sequence[float]) -> Vec3:
    return (a[0] + b[0], a[1] + b[1], a[2] + b[2])


def vec_sub(a: Sequence[float], b: Sequence[float]) -> Vec3:
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def vec_scale(a: Sequence[float], s: float) -> Vec3:
    return (a[0] * s, a[1] * s, a[2] * s)


def vec_dot(a: Sequence[float], b: Sequence[float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vec_cross(a: Sequence[float], b: Sequence[float]) -> Vec3:
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def vec_len(a: Sequence[float]) -> float:
    return math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2])


def vec_dist(a: Sequence[float], b: Sequence[float]) -> float:
    return vec_len(vec_sub(a, b))


def vec_norm(a: Sequence[float], fallback: Vec3 = (0.0, 0.0, 1.0)) -> Vec3:
    length = vec_len(a)
    if not math.isfinite(length) or length < _EPS:
        return fallback
    inv = 1.0 / length
    return (a[0] * inv, a[1] * inv, a[2] * inv)


def _any_orthogonal(unit_v: Vec3) -> Vec3:
    ref = (1.0, 0.0, 0.0) if abs(unit_v[0]) < 0.9 else (0.0, 1.0, 0.0)
    return vec_norm(vec_cross(unit_v, ref))


def quat_identity() -> Quat:
    return (1.0, 0.0, 0.0, 0.0)


def quat_norm(q: Sequence[float]) -> Quat:
    w, x, y, z = float(q[0]), float(q[1]), float(q[2]), float(q[3])
    n = math.sqrt(w * w + x * x + y * y + z * z)
    if not math.isfinite(n) or n < _EPS:
        return quat_identity()
    inv = 1.0 / n
    return (w * inv, x * inv, y * inv, z * inv)


def quat_conj(q: Sequence[float]) -> Quat:
    return (float(q[0]), -float(q[1]), -float(q[2]), -float(q[3]))


def quat_dot(a: Sequence[float], b: Sequence[float]) -> float:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]


def quat_mul(a: Sequence[float], b: Sequence[float]) -> Quat:
    aw, ax, ay, az = a
    bw, bx, by, bz = b
    return (
        aw * bw - ax * bx - ay * by - az * bz,
        aw * bx + ax * bw + ay * bz - az * by,
        aw * by - ax * bz + ay * bw + az * bx,
        aw * bz + ax * by - ay * bx + az * bw,
    )


def quat_rotate_vec(q: Sequence[float], v: Sequence[float]) -> Vec3:
    w, qx, qy, qz = quat_norm(q)
    vx, vy, vz = v
    # v' = v + 2 * cross(q_vec, cross(q_vec, v) + w * v)
    cx = qy * vz - qz * vy + w * vx
    cy = qz * vx - qx * vz + w * vy
    cz = qx * vy - qy * vx + w * vz
    return (
        vx + 2.0 * (qy * cz - qz * cy),
        vy + 2.0 * (qz * cx - qx * cz),
        vz + 2.0 * (qx * cy - qy * cx),
    )


def quat_angle_rad(q: Sequence[float]) -> float:
    qn = quat_norm(q)
    w = abs(clamp(qn[0], -1.0, 1.0))
    return 2.0 * math.acos(w)


def quat_from_axis_angle(axis: Sequence[float], angle_rad: float) -> Quat:
    if not math.isfinite(angle_rad) or abs(angle_rad) < _EPS:
        return quat_identity()
    ax, ay, az = vec_norm(axis)
    half = 0.5 * angle_rad
    s = math.sin(half)
    return quat_norm((math.cos(half), ax * s, ay * s, az * s))


def quat_from_two_vectors(
    v_from: Sequence[float],
    v_to: Sequence[float],
    fallback_axis: Sequence[float] | None = None,
) -> Quat:
    u = vec_norm(v_from)
    v = vec_norm(v_to)
    d = clamp(vec_dot(u, v), -1.0, 1.0)
    if d >= 1.0 - 1e-12:
        return quat_identity()
    if d <= -1.0 + 1e-12:
        axis = _any_orthogonal(u)
        if fallback_axis is not None:
            proj = vec_sub(fallback_axis, vec_scale(u, vec_dot(fallback_axis, u)))
            if vec_len(proj) > 1e-6:
                axis = vec_norm(proj)
        return quat_from_axis_angle(axis, math.pi)
    c = vec_cross(u, v)
    return quat_norm((1.0 + d, c[0], c[1], c[2]))


def shortest_arc_quat(q: Sequence[float], prev_q: Sequence[float] | None) -> Quat:
    """Normalize `q` and flip its sign if needed so `dot(q, prev_q) >= 0`."""
    qn = quat_norm(q)
    if prev_q is None:
        return (-qn[0], -qn[1], -qn[2], -qn[3]) if qn[0] < 0.0 else qn
    if quat_dot(qn, prev_q) < 0.0:
        return (-qn[0], -qn[1], -qn[2], -qn[3])
    return qn


def quat_slerp(q0: Sequence[float], q1: Sequence[float], t: float) -> Quat:
    u = clamp(float(t), 0.0, 1.0)
    a = quat_norm(q0)
    b = shortest_arc_quat(q1, a)
    if u <= 0.0:
        return a
    if u >= 1.0:
        return b
    d = clamp(quat_dot(a, b), -1.0, 1.0)
    if d > 0.999995:
        return quat_norm((
            a[0] + u * (b[0] - a[0]),
            a[1] + u * (b[1] - a[1]),
            a[2] + u * (b[2] - a[2]),
            a[3] + u * (b[3] - a[3]),
        ))
    theta = math.acos(d)
    sin_theta = math.sin(theta)
    s0 = math.sin((1.0 - u) * theta) / sin_theta
    s1 = math.sin(u * theta) / sin_theta
    return quat_norm((
        s0 * a[0] + s1 * b[0],
        s0 * a[1] + s1 * b[1],
        s0 * a[2] + s1 * b[2],
        s0 * a[3] + s1 * b[3],
    ))


def quat_from_basis(x_axis: Sequence[float], y_axis: Sequence[float], z_axis: Sequence[float]) -> Quat:
    """Build unit quaternion whose rotation matrix columns are the right-handed orthonormal basis `(x, y, z)`."""
    m00, m10, m20 = x_axis
    m01, m11, m21 = y_axis
    m02, m12, m22 = z_axis
    trace = m00 + m11 + m22
    if trace > 0.0:
        s = math.sqrt(trace + 1.0) * 2.0
        w = 0.25 * s
        x = (m21 - m12) / s
        y = (m02 - m20) / s
        z = (m10 - m01) / s
    elif m00 > m11 and m00 > m22:
        s = math.sqrt(max(_EPS, 1.0 + m00 - m11 - m22)) * 2.0
        w = (m21 - m12) / s
        x = 0.25 * s
        y = (m01 + m10) / s
        z = (m02 + m20) / s
    elif m11 > m22:
        s = math.sqrt(max(_EPS, 1.0 + m11 - m00 - m22)) * 2.0
        w = (m02 - m20) / s
        x = (m01 + m10) / s
        y = 0.25 * s
        z = (m12 + m21) / s
    else:
        s = math.sqrt(max(_EPS, 1.0 + m22 - m00 - m11)) * 2.0
        w = (m10 - m01) / s
        x = (m02 + m20) / s
        y = (m12 + m21) / s
        z = 0.25 * s
    return quat_norm((w, x, y, z))


def solve_two_bone_ik(
    root_pos: Sequence[float],
    mid_pos: Sequence[float],
    end_pos: Sequence[float],
    target_pos: Sequence[float],
    pole_hint: Sequence[float],
    min_bend_deg: float = 5.0,
    max_bend_deg: float = 135.0,
) -> tuple[Vec3, Vec3]:
    """Compute exact new mid-joint and clamped reachable end-effector positions in world space.

    `bend_deg` is the elbow/knee flexion angle between the upper-bone extension direction and the
    lower-bone direction (`0 deg` = straight, `90 deg` = right angle, `135 deg` = deep flex).
    """
    root = vec3(root_pos)
    mid = vec3(mid_pos)
    end = vec3(end_pos)
    target = vec3(target_pos)
    pole = vec3(pole_hint)

    l1 = vec_dist(mid, root)
    l2 = vec_dist(end, mid)
    if l1 < 1e-9 or l2 < 1e-9:
        return (mid, end)

    min_deg = clamp(float(min_bend_deg), 0.0, 179.0)
    max_deg = clamp(float(max_bend_deg), min_deg, 179.0)
    d_max = math.sqrt(max(0.0, l1 * l1 + l2 * l2 + 2.0 * l1 * l2 * math.cos(math.radians(min_deg))))
    d_min = math.sqrt(max(0.0, l1 * l1 + l2 * l2 + 2.0 * l1 * l2 * math.cos(math.radians(max_deg))))
    # Keep strictly inside triangle inequality so law of cosines is always well-conditioned.
    eps_reach = 1e-7 * (l1 + l2)
    d_min = max(d_min, abs(l1 - l2) + eps_reach)
    d_max = min(d_max, l1 + l2 - eps_reach)
    if d_min > d_max:
        d_min = d_max

    to_target = vec_sub(target, root)
    raw_dist = vec_len(to_target)
    if raw_dist < 1e-9:
        fallback_dir = vec_sub(end, root)
        if vec_len(fallback_dir) < 1e-9:
            fallback_dir = vec_sub(mid, root)
        t_dir = vec_norm(fallback_dir, fallback=(0.0, -1.0, 0.0))
    else:
        t_dir = vec_scale(to_target, 1.0 / raw_dist)

    d = clamp(raw_dist, d_min, d_max)
    end_new = vec_add(root, vec_scale(t_dir, d))

    # Project pole_hint onto plane perpendicular to t_dir; fall back to current bend plane if collinear.
    pole_perp = vec_sub(pole, vec_scale(t_dir, vec_dot(pole, t_dir)))
    if vec_len(pole_perp) < 1e-6:
        cur_mid = vec_sub(mid, root)
        pole_perp = vec_sub(cur_mid, vec_scale(t_dir, vec_dot(cur_mid, t_dir)))
    if vec_len(pole_perp) < 1e-6:
        b_dir = _any_orthogonal(t_dir)
    else:
        b_dir = vec_norm(pole_perp)

    cos_alpha = clamp((l1 * l1 + d * d - l2 * l2) / (2.0 * l1 * d), -1.0, 1.0)
    sin_alpha = math.sqrt(max(0.0, 1.0 - cos_alpha * cos_alpha))
    mid_new = vec_add(
        root,
        vec_add(vec_scale(t_dir, l1 * cos_alpha), vec_scale(b_dir, l1 * sin_alpha)),
    )
    return (mid_new, end_new)


def solve_limb_frame_rotations(
    rest_upper_dir: Sequence[float],
    rest_lower_dir: Sequence[float],
    new_upper_dir: Sequence[float],
    new_lower_dir: Sequence[float],
) -> tuple[Quat, Quat]:
    """Compute world-space delta quaternions `(q_upper, q_lower)` applied parent-to-child."""
    u0 = vec_norm(rest_upper_dir)
    l0 = vec_norm(rest_lower_dir)
    u1 = vec_norm(new_upper_dir)
    l1 = vec_norm(new_lower_dir)

    q_upper = shortest_arc_quat(quat_from_two_vectors(u0, u1), None)
    l_carried = quat_rotate_vec(q_upper, l0)
    q_lower = shortest_arc_quat(quat_from_two_vectors(l_carried, l1, fallback_axis=vec_cross(u1, l1)), None)
    return (q_upper, q_lower)


def _orthonormal_hand_basis(primary: Sequence[float], secondary: Sequence[float]) -> tuple[Vec3, Vec3, Vec3]:
    p = vec_norm(primary)
    s_perp = vec_sub(secondary, vec_scale(p, vec_dot(secondary, p)))
    if vec_len(s_perp) < 1e-6:
        s = _any_orthogonal(p)
    else:
        s = vec_norm(s_perp)
    t = vec_cross(p, s)
    return (p, s, t)


def solve_palm_alignment_with_twist_split(
    current_palm_normal: Sequence[float],
    current_finger_dir: Sequence[float],
    desired_palm_normal: Sequence[float],
    desired_finger_dir: Sequence[float],
    forearm_axis: Sequence[float],
    twist_ratio: float = 0.5,
) -> tuple[Quat, Quat]:
    """Decompose palm alignment into `(q_forearm_twist, q_hand_residual)` around `forearm_axis`.

    Applying `q_forearm_twist` to the forearm (pure axial roll leaving wrist position invariant)
    followed by `q_hand_residual` to the hand aligns both palm normal and finger direction exactly.
    """
    p0, f0, t0 = _orthonormal_hand_basis(current_palm_normal, current_finger_dir)
    des_f_perp = vec_sub(desired_finger_dir, vec_scale(vec_norm(desired_palm_normal), vec_dot(desired_finger_dir, vec_norm(desired_palm_normal))))
    des_f_seed = desired_finger_dir if vec_len(des_f_perp) >= 1e-6 else f0
    p1, f1, t1 = _orthonormal_hand_basis(desired_palm_normal, des_f_seed)

    q_cur = quat_from_basis(p0, f0, t0)
    q_des = quat_from_basis(p1, f1, t1)
    q_total = shortest_arc_quat(quat_mul(q_des, quat_conj(q_cur)), None)

    axis = vec_norm(forearm_axis)
    ratio = clamp(float(twist_ratio), 0.0, 1.0)
    proj_dot = vec_dot((q_total[1], q_total[2], q_total[3]), axis)
    proj = vec_scale(axis, proj_dot)
    twist_norm = math.sqrt(q_total[0] * q_total[0] + vec_dot(proj, proj))
    if twist_norm < _EPS or ratio <= 0.0:
        q_forearm_twist = quat_identity()
    else:
        q_twist_full = shortest_arc_quat((q_total[0], proj[0], proj[1], proj[2]), None)
        signed_sin = vec_dot((q_twist_full[1], q_twist_full[2], q_twist_full[3]), axis)
        twist_angle = 2.0 * math.atan2(signed_sin, q_twist_full[0])
        q_forearm_twist = shortest_arc_quat(quat_from_axis_angle(axis, twist_angle * ratio), None)

    q_hand_residual = shortest_arc_quat(quat_mul(q_total, quat_conj(q_forearm_twist)), None)
    return (q_forearm_twist, q_hand_residual)


def solve_look_at_delta(
    current_forward: Sequence[float],
    current_up: Sequence[float],
    desired_forward: Sequence[float],
    max_yaw_deg: float = 45.0,
    max_pitch_deg: float = 30.0,
) -> Quat:
    """Compute zero-roll clamped yaw+pitch world delta quaternion for head look-at."""
    f0 = vec_norm(current_forward, fallback=(0.0, -1.0, 0.0))
    u0_perp = vec_sub(current_up, vec_scale(f0, vec_dot(current_up, f0)))
    u0 = vec_norm(u0_perp, fallback=_any_orthogonal(f0))
    r0 = vec_cross(f0, u0)

    d = vec_norm(desired_forward, fallback=f0)
    dx = vec_dot(d, r0)
    df = vec_dot(d, f0)
    du = vec_dot(d, u0)

    horiz = math.hypot(dx, df)
    yaw_rad = math.atan2(-dx, df) if horiz > 1e-9 else 0.0
    pitch_rad = math.atan2(du, horiz)

    max_yaw = math.radians(max(0.0, float(max_yaw_deg)))
    max_pitch = math.radians(max(0.0, float(max_pitch_deg)))
    yaw_clamped = clamp(yaw_rad, -max_yaw, max_yaw)
    pitch_clamped = clamp(pitch_rad, -max_pitch, max_pitch)

    q_yaw = quat_from_axis_angle(u0, yaw_clamped)
    r1 = quat_rotate_vec(q_yaw, r0)
    q_pitch = quat_from_axis_angle(r1, pitch_clamped)
    return shortest_arc_quat(quat_mul(q_pitch, q_yaw), None)


def _bend_angle_deg(root: Vec3, mid: Vec3, end: Vec3) -> float:
    u = vec_norm(vec_sub(mid, root))
    l = vec_norm(vec_sub(end, mid))
    return math.degrees(math.acos(clamp(vec_dot(u, l), -1.0, 1.0)))


def _run_self_test() -> dict:
    # 1. Reachable target + segment length preservation + pole half-plane
    root = (0.3246, 0.062, 1.322)
    mid = (0.5509, 0.0863, 1.1006)
    end = (0.7477, 0.0154, 0.958)
    target = (0.04, -0.26, 1.14)
    pole = (0.8, 0.4, -0.5)
    l1 = vec_dist(mid, root)
    l2 = vec_dist(end, mid)
    mid_new, end_new = solve_two_bone_ik(root, mid, end, target, pole)
    reachable_error = vec_dist(end_new, target)
    l1_err = abs(vec_dist(mid_new, root) - l1)
    l2_err = abs(vec_dist(end_new, mid_new) - l2)
    t_dir = vec_norm(vec_sub(end_new, root))
    elbow_perp = vec_sub(vec_sub(mid_new, root), vec_scale(t_dir, vec_dot(vec_sub(mid_new, root), t_dir)))
    pole_dot = vec_dot(elbow_perp, pole)

    # 2. Over-extended (2x) and collapsed (0.01x)
    over_target = vec_add(root, (0.0, -2.0 * (l1 + l2), 0.0))
    ov_mid, ov_end = solve_two_bone_ik(root, mid, end, over_target, pole, 5.0, 135.0)
    ov_bend = _bend_angle_deg(root, ov_mid, ov_end)
    over_finite = all(math.isfinite(v) for v in (*ov_mid, *ov_end, ov_bend))

    col_target = vec_add(root, (0.0, -0.01 * (l1 + l2), 0.0))
    co_mid, co_end = solve_two_bone_ik(root, mid, end, col_target, pole, 5.0, 135.0)
    co_bend = _bend_angle_deg(root, co_mid, co_end)
    collapsed_finite = all(math.isfinite(v) for v in (*co_mid, *co_end, co_bend))

    # 3. Limb rotations
    q_up, q_lo = solve_limb_frame_rotations(
        vec_sub(mid, root), vec_sub(end, mid),
        vec_sub(mid_new, root), vec_sub(end_new, mid_new),
    )
    up_dot = vec_dot(quat_rotate_vec(q_up, vec_norm(vec_sub(mid, root))), vec_norm(vec_sub(mid_new, root)))
    lo_dot = vec_dot(
        quat_rotate_vec(quat_mul(q_lo, q_up), vec_norm(vec_sub(end, mid))),
        vec_norm(vec_sub(end_new, mid_new)),
    )

    # 4. Palm twist split (pure 90 deg roll, 50/50 split)
    q_fa, q_hd = solve_palm_alignment_with_twist_split(
        (1.0, 0.0, 0.0), (0.0, 1.0, 0.0),
        (0.0, 0.0, 1.0), (0.0, 1.0, 0.0),
        (0.0, 1.0, 0.0), twist_ratio=0.5,
    )
    q_comb = quat_mul(q_hd, q_fa)
    palm_dot = vec_dot(quat_rotate_vec(q_comb, (1.0, 0.0, 0.0)), (0.0, 0.0, 1.0))
    finger_dot = vec_dot(quat_rotate_vec(q_comb, (0.0, 1.0, 0.0)), (0.0, 1.0, 0.0))
    fa_deg = math.degrees(quat_angle_rad(q_fa))
    hd_deg = math.degrees(quat_angle_rad(q_hd))

    # 5. Look-at clamp and shortest-arc flip
    q_look = solve_look_at_delta((0.0, -1.0, 0.0), (0.0, 0.0, 1.0), (0.0, 1.0, 1.0), 45.0, 30.0)
    looked = quat_rotate_vec(q_look, (0.0, -1.0, 0.0))
    look_pitch_deg = math.degrees(math.asin(clamp(looked[2], -1.0, 1.0)))
    q_flip = shortest_arc_quat((-1.0, 0.0, 0.0, 0.0), (1.0, 0.0, 0.0, 0.0))

    ok = (
        reachable_error < 1e-5
        and l1_err < 1e-9
        and l2_err < 1e-9
        and pole_dot > 0.0
        and over_finite
        and collapsed_finite
        and 5.0 - 1e-4 <= ov_bend <= 135.0 + 1e-4
        and 5.0 - 1e-4 <= co_bend <= 135.0 + 1e-4
        and up_dot > 0.999999
        and lo_dot > 0.999999
        and palm_dot > 0.999
        and finger_dot > 0.999
        and abs(fa_deg - 45.0) < 1e-3
        and abs(hd_deg - 45.0) < 1e-3
        and abs(look_pitch_deg) <= 30.0 + 1e-4
        and q_flip[0] > 0.999
    )
    return {
        'ok': ok,
        'checks': {
            'reachable_error_m': reachable_error,
            'upper_len_error_m': l1_err,
            'lower_len_error_m': l2_err,
            'pole_dot': pole_dot,
            'over_extended_finite': over_finite,
            'over_extended_bend_deg': ov_bend,
            'collapsed_finite': collapsed_finite,
            'collapsed_bend_deg': co_bend,
            'upper_rot_dot': up_dot,
            'lower_rot_dot': lo_dot,
            'palm_dot': palm_dot,
            'finger_dot': finger_dot,
            'forearm_twist_deg': fa_deg,
            'hand_twist_deg': hd_deg,
            'look_pitch_deg': look_pitch_deg,
            'shortest_arc_w': q_flip[0],
        },
    }


def _handle_solve(payload: dict) -> dict:
    op = payload['op']
    if op == 'solve_two_bone_ik':
        mid_new, end_new = solve_two_bone_ik(
            payload['root_pos'],
            payload['mid_pos'],
            payload['end_pos'],
            payload['target_pos'],
            payload['pole_hint'],
            min_bend_deg=payload.get('min_bend_deg', 5.0),
            max_bend_deg=payload.get('max_bend_deg', 135.0),
        )
        return {
            'mid_new': list(mid_new),
            'end_new': list(end_new),
            'bend_deg': _bend_angle_deg(vec3(payload['root_pos']), mid_new, end_new),
        }
    if op == 'solve_limb_frame_rotations':
        q_up, q_lo = solve_limb_frame_rotations(
            payload['rest_upper_dir'],
            payload['rest_lower_dir'],
            payload['new_upper_dir'],
            payload['new_lower_dir'],
        )
        u_rot = quat_rotate_vec(q_up, vec_norm(payload['rest_upper_dir']))
        l_rot = quat_rotate_vec(quat_mul(q_lo, q_up), vec_norm(payload['rest_lower_dir']))
        return {
            'q_upper': list(q_up),
            'q_lower': list(q_lo),
            'upper_dot': vec_dot(u_rot, vec_norm(payload['new_upper_dir'])),
            'lower_dot': vec_dot(l_rot, vec_norm(payload['new_lower_dir'])),
        }
    if op == 'solve_palm_alignment_with_twist_split':
        q_fa, q_hd = solve_palm_alignment_with_twist_split(
            payload['current_palm_normal'],
            payload['current_finger_dir'],
            payload['desired_palm_normal'],
            payload['desired_finger_dir'],
            payload['forearm_axis'],
            twist_ratio=payload.get('twist_ratio', 0.5),
        )
        q_comb = quat_mul(q_hd, q_fa)
        p_out = quat_rotate_vec(q_comb, vec_norm(payload['current_palm_normal']))
        f_out = quat_rotate_vec(q_comb, vec_norm(payload['current_finger_dir']))
        des_p = vec_norm(payload['desired_palm_normal'])
        des_f = vec_norm(payload['desired_finger_dir'])
        return {
            'q_forearm_twist': list(q_fa),
            'q_hand_residual': list(q_hd),
            'palm_dot': vec_dot(p_out, des_p),
            'finger_dot': vec_dot(f_out, des_f),
            'forearm_angle_deg': math.degrees(quat_angle_rad(q_fa)),
            'hand_angle_deg': math.degrees(quat_angle_rad(q_hd)),
        }
    if op == 'solve_look_at_delta':
        f0 = vec_norm(payload['current_forward'])
        u0 = vec_norm(payload['current_up'])
        r0 = vec_cross(f0, u0)
        q_delta = solve_look_at_delta(
            f0,
            u0,
            payload['desired_forward'],
            max_yaw_deg=payload.get('max_yaw_deg', 45.0),
            max_pitch_deg=payload.get('max_pitch_deg', 30.0),
        )
        f_out = quat_rotate_vec(q_delta, f0)
        dx = vec_dot(f_out, r0)
        df = vec_dot(f_out, f0)
        du = vec_dot(f_out, u0)
        return {
            'q_delta': list(q_delta),
            'forward_out': list(f_out),
            'gaze_dot': vec_dot(f_out, vec_norm(payload['desired_forward'])),
            'yaw_deg': math.degrees(math.atan2(-dx, df)),
            'pitch_deg': math.degrees(math.atan2(du, math.hypot(dx, df))),
        }
    if op == 'shortest_arc_quat':
        q_out = shortest_arc_quat(payload['q'], payload.get('prev_q'))
        return {'q': list(q_out)}
    raise ValueError(f'Unknown op: {op}')


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--self-test', action='store_true', help='Run deterministic geometric invariant self-tests')
    parser.add_argument('--solve', action='store_true', help='Solve a single JSON operation from stdin')
    args = parser.parse_args(argv)

    if args.self_test:
        summary = _run_self_test()
        print(json.dumps(summary, indent=2))
        return 0 if summary['ok'] else 1
    if args.solve:
        payload = json.loads(sys.stdin.read())
        print(json.dumps(_handle_solve(payload)))
        return 0
    parser.print_help()
    return 2


if __name__ == '__main__':
    raise SystemExit(main())
