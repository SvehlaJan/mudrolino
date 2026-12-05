import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const SCRIPT = 'tools/blender/catalog/bear_ik_math.py';

function runSelfTest() {
  const result = spawnSync('python3', [SCRIPT, '--self-test'], { encoding: 'utf8' });
  return {
    ...result,
    data: result.status === 0 ? JSON.parse(result.stdout) : undefined,
  };
}

function runSolve(payload: Record<string, unknown>) {
  const result = spawnSync('python3', [SCRIPT, '--solve'], {
    input: JSON.stringify(payload),
    encoding: 'utf8',
  });
  return {
    ...result,
    data: result.status === 0 ? JSON.parse(result.stdout) : undefined,
  };
}

function dist(a: number[], b: number[]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function dot(a: number[], b: number[]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function norm(v: number[]): number[] {
  const len = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / len, v[1] / len, v[2] / len];
}

function sub(a: number[], b: number[]): number[] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

describe('bear_ik_math analytical 2-bone IK & twist-split palm solver', () => {
  it('passes deterministic CLI --self-test invariants', () => {
    const res = runSelfTest();
    expect(res.status, res.stderr).toBe(0);
    expect(res.data?.ok).toBe(true);
    expect(res.data?.checks?.reachable_error_m).toBeLessThan(1e-5);
    expect(res.data?.checks?.over_extended_finite).toBe(true);
    expect(res.data?.checks?.collapsed_finite).toBe(true);
    expect(res.data?.checks?.palm_dot).toBeGreaterThan(0.999);
    expect(res.data?.checks?.finger_dot).toBeGreaterThan(0.999);
  });

  it('hits reachable targets within < 1e-5 m while preserving exact segment lengths and pole half-plane', () => {
    const root = [0.32, 0.06, 1.32];
    const mid = [0.55, 0.09, 1.10];
    const end = [0.75, 0.02, 0.96];
    const target = [0.05, -0.25, 1.14];
    const poleHint = [0.7, 0.5, -0.4];

    const upperLen = dist(mid, root);
    const lowerLen = dist(end, mid);

    const res = runSolve({
      op: 'solve_two_bone_ik',
      root_pos: root,
      mid_pos: mid,
      end_pos: end,
      target_pos: target,
      pole_hint: poleHint,
    });
    expect(res.status, res.stderr).toBe(0);

    const { mid_new: midNew, end_new: endNew, bend_deg: bendDeg } = res.data;
    expect(dist(endNew, target)).toBeLessThan(1e-5);
    expect(Math.abs(dist(midNew, root) - upperLen)).toBeLessThan(1e-9);
    expect(Math.abs(dist(endNew, midNew) - lowerLen)).toBeLessThan(1e-9);
    expect(bendDeg).toBeGreaterThanOrEqual(5.0 - 1e-6);
    expect(bendDeg).toBeLessThanOrEqual(135.0 + 1e-6);

    // Elbow offset perpendicular to root->end stays on the same half-plane as poleHint
    const tDir = norm(sub(endNew, root));
    const rootToMid = sub(midNew, root);
    const proj = dot(rootToMid, tDir);
    const elbowPerp = [
      rootToMid[0] - tDir[0] * proj,
      rootToMid[1] - tDir[1] * proj,
      rootToMid[2] - tDir[2] * proj,
    ];
    expect(dot(elbowPerp, poleHint)).toBeGreaterThan(0);
  });

  it('clamps over-extended (2x reach) and collapsed (0.01x reach) targets without NaN and within [5 deg, 135 deg]', () => {
    const root = [0.0, 0.0, 1.3];
    const mid = [0.3, 0.0, 1.3];
    const end = [0.55, 0.0, 1.3];
    const totalReach = dist(mid, root) + dist(end, mid);

    for (const scale of [2.0, 0.01, 0.0]) {
      const target = [root[0] + totalReach * scale, root[1], root[2]];
      const res = runSolve({
        op: 'solve_two_bone_ik',
        root_pos: root,
        mid_pos: mid,
        end_pos: end,
        target_pos: target,
        pole_hint: [0.0, 1.0, 0.0],
        min_bend_deg: 5.0,
        max_bend_deg: 135.0,
      });
      expect(res.status, res.stderr).toBe(0);
      const { mid_new: midNew, end_new: endNew, bend_deg: bendDeg } = res.data;

      for (const v of [...midNew, ...endNew, bendDeg]) {
        expect(Number.isFinite(v)).toBe(true);
      }
      expect(Math.abs(dist(midNew, root) - 0.3)).toBeLessThan(1e-9);
      expect(Math.abs(dist(endNew, midNew) - 0.25)).toBeLessThan(1e-9);
      expect(bendDeg).toBeGreaterThanOrEqual(5.0 - 1e-4);
      expect(bendDeg).toBeLessThanOrEqual(135.0 + 1e-4);
    }
  });

  it('computes exact parent-to-child world limb frame rotations', () => {
    const res = runSolve({
      op: 'solve_limb_frame_rotations',
      rest_upper_dir: [0.7, 0.1, -0.7],
      rest_lower_dir: [0.8, -0.3, -0.5],
      new_upper_dir: [-0.2, -0.6, -0.75],
      new_lower_dir: [-0.5, -0.8, 0.3],
    });
    expect(res.status, res.stderr).toBe(0);
    expect(res.data.upper_dot).toBeGreaterThan(0.999999);
    expect(res.data.lower_dot).toBeGreaterThan(0.999999);
  });

  it('aligns palm normal and finger direction while splitting forearm roll 50/50', () => {
    // Pure 90-degree pronation roll around forearm axis (0, 1, 0)
    const pureRoll = runSolve({
      op: 'solve_palm_alignment_with_twist_split',
      current_palm_normal: [1.0, 0.0, 0.0],
      current_finger_dir: [0.0, 1.0, 0.0],
      desired_palm_normal: [0.0, 0.0, 1.0],
      desired_finger_dir: [0.0, 1.0, 0.0],
      forearm_axis: [0.0, 1.0, 0.0],
      twist_ratio: 0.5,
    });
    expect(pureRoll.status, pureRoll.stderr).toBe(0);
    expect(pureRoll.data.palm_dot).toBeGreaterThan(0.9999);
    expect(pureRoll.data.finger_dot).toBeGreaterThan(0.9999);
    expect(pureRoll.data.forearm_angle_deg).toBeCloseTo(45.0, 3);
    expect(pureRoll.data.hand_angle_deg).toBeCloseTo(45.0, 3);

    // Compound swing + twist alignment
    const compound = runSolve({
      op: 'solve_palm_alignment_with_twist_split',
      current_palm_normal: [-0.713, -0.124, -0.69],
      current_finger_dir: [0.694, -0.259, -0.671],
      desired_palm_normal: [0.0, -1.0, 0.0],
      desired_finger_dir: [0.0, 0.0, 1.0],
      forearm_axis: [-0.3, -0.6, 0.74],
      twist_ratio: 0.5,
    });
    expect(compound.status, compound.stderr).toBe(0);
    expect(compound.data.palm_dot).toBeGreaterThan(0.999);
    expect(compound.data.finger_dot).toBeGreaterThan(0.999);
  });

  it('clamps look-at yaw/pitch within bounds and shortest_arc_quat flips antipodal quaternions', () => {
    // Extreme backward + upward gaze must be clamped to max_yaw=45, max_pitch=30
    const clamped = runSolve({
      op: 'solve_look_at_delta',
      current_forward: [0.0, -1.0, 0.0],
      current_up: [0.0, 0.0, 1.0],
      desired_forward: [-0.3, 0.8, 0.9],
      max_yaw_deg: 45.0,
      max_pitch_deg: 30.0,
    });
    expect(clamped.status, clamped.stderr).toBe(0);
    expect(Math.abs(clamped.data.yaw_deg)).toBeLessThanOrEqual(45.0 + 1e-6);
    expect(Math.abs(clamped.data.pitch_deg)).toBeLessThanOrEqual(30.0 + 1e-6);

    // Within-bounds gaze hits desired direction accurately
    const inBounds = runSolve({
      op: 'solve_look_at_delta',
      current_forward: [0.0, -1.0, 0.0],
      current_up: [0.0, 0.0, 1.0],
      desired_forward: [-0.3, -0.9, 0.2],
      max_yaw_deg: 45.0,
      max_pitch_deg: 30.0,
    });
    expect(inBounds.status, inBounds.stderr).toBe(0);
    expect(inBounds.data.gaze_dot).toBeGreaterThan(0.9999);

    // Antipodal quaternion flip
    const flipped = runSolve({
      op: 'shortest_arc_quat',
      q: [-0.70710678, 0.0, -0.70710678, 0.0],
      prev_q: [0.70710678, 0.0, 0.70710678, 0.0],
    });
    expect(flipped.status, flipped.stderr).toBe(0);
    const outQ: number[] = flipped.data.q;
    expect(outQ[0]).toBeGreaterThan(0.7);
    expect(outQ[2]).toBeGreaterThan(0.7);
  });
});
