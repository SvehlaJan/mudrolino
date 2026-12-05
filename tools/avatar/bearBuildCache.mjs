import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Compute the canonical SHA-256 cache key for a baked bear base mesh (`base-baked.blend`).
 * Matches `compute_base_bake_key` in `tools/blender/catalog/build_bear_base.py`:
 * compact sorted-keys JSON with `decimateRatio` formatted to 4 decimal places.
 */
export function computeBaseBakeKey({
  sourceGlbSha256,
  commonPySha256,
  baseBuilderSha256,
  decimateRatio,
}) {
  const numericRatio = Number(decimateRatio);
  if (!Number.isFinite(numericRatio)) {
    throw new Error(`Invalid decimateRatio: ${decimateRatio}`);
  }
  const canonicalJson = JSON.stringify({
    baseBuilderSha256: String(baseBuilderSha256),
    commonPySha256: String(commonPySha256),
    decimateRatio: numericRatio.toFixed(4),
    sourceGlbSha256: String(sourceGlbSha256),
  });
  return createHash('sha256').update(canonicalJson, 'utf8').digest('hex');
}

/**
 * Return true iff `reportPath` and sibling `base-baked.blend` both exist
 * and `report.cache_key === expectedKey`.
 */
export function isBaseBakeFresh(reportPath, expectedKey) {
  if (!reportPath || typeof expectedKey !== 'string' || expectedKey.length === 0) {
    return false;
  }
  const blendPath = path.join(path.dirname(reportPath), 'base-baked.blend');
  if (!fs.existsSync(reportPath) || !fs.existsSync(blendPath)) {
    return false;
  }
  try {
    const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
    return typeof report?.cache_key === 'string' && report.cache_key === expectedKey;
  } catch {
    return false;
  }
}

function compareClipNames(a, b) {
  if (a === b) return 0;
  if (a === 'celebrate') return -1;
  if (b === 'celebrate') return 1;
  return a < b ? -1 : 1;
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.length > 0;
}

function requireMatchingField(shards, field, predicate, description) {
  const expected = shards[0]?.[field];
  if (!predicate(expected)) {
    throw new Error(`Invalid ${field} in shard 0 (expected ${description})`);
  }
  for (let i = 1; i < shards.length; i += 1) {
    if (shards[i]?.[field] !== expected) {
      throw new Error(`Shard mismatch for ${field}: shard 0 has ${expected}, shard ${i} has ${shards[i]?.[field]}`);
    }
  }
  return expected;
}

/**
 * Partition clip names across up to `workerCount` non-empty balanced shards via
 * round-robin distribution, keeping `celebrate` first in shard 0 when present.
 */
export function partitionClips(clipNames, workerCount) {
  if (!Array.isArray(clipNames)) {
    throw new Error('clipNames must be an array');
  }
  if (!Number.isInteger(workerCount) || workerCount < 1) {
    throw new Error(`workerCount must be a positive integer, received ${workerCount}`);
  }
  const unique = [...new Set(clipNames)];
  if (unique.length === 0) {
    return [];
  }
  for (const name of unique) {
    if (!isNonEmptyString(name)) {
      throw new Error('Clip names must be non-empty strings');
    }
  }
  const ordered = [...unique].sort(compareClipNames);
  const shardCount = Math.min(workerCount, ordered.length);
  const shards = Array.from({ length: shardCount }, () => []);
  ordered.forEach((clip, index) => {
    shards[index % shardCount].push(clip);
  });
  return shards;
}

/**
 * Merge sharded outputs of `verify_generated_bear_motion.py` into a single
 * canonical parity report matching `publish_bear_companion.mjs`.
 */
export function mergeParityShardReports(shards, { requireCelebrate = true } = {}) {
  if (!Array.isArray(shards) || shards.length === 0) {
    throw new Error('mergeParityShardReports requires at least one shard report');
  }
  const first = shards[0];
  const blendSha256 = requireMatchingField(shards, 'blend_sha256', isNonEmptyString, 'non-empty string');
  const glbSha256 = requireMatchingField(shards, 'glb_sha256', isNonEmptyString, 'non-empty string');
  const samplesSha256 = requireMatchingField(shards, 'samples_sha256', isNonEmptyString, 'non-empty string');
  const positionsSha256 = requireMatchingField(shards, 'positions_sha256', isNonEmptyString, 'non-empty string');

  const clips = [];
  const seen = new Set();
  let celebrateClip = null;
  let celebrateFrames = null;

  for (let i = 0; i < shards.length; i += 1) {
    const shard = shards[i];
    if (!Array.isArray(shard.clips)) {
      throw new Error(`Parity shard ${i} is missing clips array`);
    }
    let shardHasCelebrate = false;
    for (const entry of shard.clips) {
      if (!isNonEmptyString(entry?.clip)) {
        throw new Error(`Parity shard ${i} contains clip entry without clip name`);
      }
      if (seen.has(entry.clip)) {
        throw new Error(`Duplicate clip in parity shards: ${entry.clip}`);
      }
      seen.add(entry.clip);
      clips.push(entry);
      if (entry.clip === 'celebrate') {
        shardHasCelebrate = true;
        celebrateClip = entry;
      }
    }
    if (shardHasCelebrate) {
      celebrateFrames = shard.frames;
    }
  }

  if (requireCelebrate) {
    if (!celebrateClip) {
      throw new Error('Merged parity shards are missing required celebrate clip');
    }
    if (!Array.isArray(celebrateFrames) || celebrateFrames.length === 0) {
      throw new Error('Merged parity shards are missing celebrate frames');
    }
    if (celebrateFrames.length !== celebrateClip.frame_count) {
      throw new Error(
        `Parity celebrate frames length (${celebrateFrames.length}) does not match frame_count (${celebrateClip.frame_count})`,
      );
    }
  } else if (!Array.isArray(celebrateFrames)) {
    celebrateFrames = [];
  }

  clips.sort((a, b) => compareClipNames(a.clip, b.clip));

  const errorValues = [
    ...clips.map((c) => c.maximum_vertex_error_m),
    ...shards.map((s) => s.maximum_vertex_error_m),
  ].filter(Number.isFinite);
  const floorValues = [
    ...clips.map((c) => c.minimum_floor_m),
    ...shards.map((s) => s.minimum_floor_m),
  ].filter(Number.isFinite);

  if (errorValues.length === 0 || floorValues.length === 0) {
    throw new Error('Parity shards are missing numeric error or floor metrics');
  }

  const maximumVertexErrorM = Math.max(...errorValues);
  const minimumFloorM = Math.min(...floorValues);
  const totalSampledFrames = clips.reduce((sum, clip) => sum + clip.frame_count, 0);
  const toleranceM = Number.isFinite(first.tolerance_m) ? first.tolerance_m : 0.00003;
  const passed = maximumVertexErrorM <= toleranceM
    && minimumFloorM >= -0.007
    && shards.every((shard) => shard.status === 'passed');

  const hzMatch = typeof first.scope === 'string' ? first.scope.match(/(\d+)Hz/) : null;
  const hz = hzMatch ? hzMatch[1] : '120';

  return {
    status: passed ? 'passed' : 'failed',
    scope:
      `Bidirectional fixed vertex correspondence established in first pose, then evaluated `
      + `across ${clips.length} clip(s) (${totalSampledFrames} total ${hz}Hz native/runtime poses); `
      + 'not separate-garment fit or wardrobe proof',
    blend: first.blend,
    blend_sha256: blendSha256,
    glb: first.glb,
    glb_sha256: glbSha256,
    samples_sha256: samplesSha256,
    positions_sha256: positionsSha256,
    verifier_sha256: first.verifier_sha256,
    blender_version: first.blender_version,
    frame_count: celebrateFrames.length,
    total_sampled_frames: totalSampledFrames,
    maximum_vertex_error_m: maximumVertexErrorM,
    tolerance_m: toleranceM,
    minimum_floor_m: minimumFloorM,
    runtime_vertices: first.runtime_vertices,
    clips,
    frames: celebrateFrames,
  };
}

/**
 * Merge sharded outputs of `audit_generated_bear_clearance.py` into a single
 * canonical clearance report matching `publish_bear_companion.mjs`.
 */
export function mergeClearanceShardReports(shards, { requireCelebrate = true } = {}) {
  if (!Array.isArray(shards) || shards.length === 0) {
    throw new Error('mergeClearanceShardReports requires at least one shard report');
  }
  const first = shards[0];
  const blendSha256 = requireMatchingField(shards, 'blend_sha256', isNonEmptyString, 'non-empty string');
  const sourceBindContacts = requireMatchingField(
    shards,
    'source_bind_contacts',
    (v) => Number.isSafeInteger(v) && v >= 0,
    'non-negative integer',
  );

  const clips = [];
  const seen = new Set();
  let celebrateClip = null;
  let celebrateFrames = null;

  for (let i = 0; i < shards.length; i += 1) {
    const shard = shards[i];
    if (!Array.isArray(shard.clips)) {
      throw new Error(`Clearance shard ${i} is missing clips array`);
    }
    let shardHasCelebrate = false;
    for (const entry of shard.clips) {
      if (!isNonEmptyString(entry?.clip)) {
        throw new Error(`Clearance shard ${i} contains clip entry without clip name`);
      }
      if (seen.has(entry.clip)) {
        throw new Error(`Duplicate clip in clearance shards: ${entry.clip}`);
      }
      seen.add(entry.clip);
      clips.push(entry);
      if (entry.clip === 'celebrate') {
        shardHasCelebrate = true;
        celebrateClip = entry;
      }
    }
    if (shardHasCelebrate) {
      celebrateFrames = shard.frames;
    }
  }

  if (requireCelebrate) {
    if (!celebrateClip) {
      throw new Error('Merged clearance shards are missing required celebrate clip');
    }
    if (!Array.isArray(celebrateFrames) || celebrateFrames.length === 0) {
      throw new Error('Merged clearance shards are missing celebrate frames');
    }
    if (celebrateFrames.length !== celebrateClip.frame_count) {
      throw new Error(
        `Clearance celebrate frames length (${celebrateFrames.length}) does not match frame_count (${celebrateClip.frame_count})`,
      );
    }
  } else if (!Array.isArray(celebrateFrames)) {
    celebrateFrames = [];
  }

  clips.sort((a, b) => compareClipNames(a.clip, b.clip));

  for (let i = 0; i < shards.length; i += 1) {
    const shard = shards[i];
    if (
      !Number.isFinite(shard.maximum_new_arm_torso_leg_pairs)
      || !Number.isFinite(shard.maximum_new_arm_head_pairs)
      || !Number.isFinite(shard.maximum_total_contacts)
    ) {
      throw new Error(`Clearance shard ${i} is missing numeric contact metrics`);
    }
  }
  for (const clip of clips) {
    if (
      !Number.isFinite(clip.maximum_new_arm_torso_leg_pairs)
      || !Number.isFinite(clip.maximum_new_arm_head_pairs)
      || !Number.isFinite(clip.maximum_total_contacts)
    ) {
      throw new Error(`Clearance clip "${clip.clip}" is missing numeric contact metrics`);
    }
  }

  const torsoValues = [
    ...clips.map((c) => c.maximum_new_arm_torso_leg_pairs),
    ...shards.map((s) => s.maximum_new_arm_torso_leg_pairs),
  ];
  const headValues = [
    ...clips.map((c) => c.maximum_new_arm_head_pairs),
    ...shards.map((s) => s.maximum_new_arm_head_pairs),
  ];
  const totalContactValues = [
    ...clips.map((c) => c.maximum_total_contacts),
    ...shards.map((s) => s.maximum_total_contacts),
  ];

  if (torsoValues.length === 0 || headValues.length === 0 || totalContactValues.length === 0) {
    throw new Error('Clearance shards are missing numeric contact metrics');
  }

  const maximumNewArmTorsoLegPairs = Math.max(...torsoValues);
  const maximumNewArmHeadPairs = Math.max(...headValues);
  const maximumTotalContacts = Math.max(...totalContactValues);
  const totalSampledFrames = clips.reduce((sum, clip) => sum + clip.frame_count, 0);
  const passed = maximumNewArmTorsoLegPairs === 0
    && maximumNewArmHeadPairs === 0
    && shards.every((shard) => shard.status === 'passed');

  return {
    status: passed ? 'passed' : 'failed',
    profile: first.profile ?? 'generated-fixed-outfit-arm-clearance',
    scope: first.scope,
    blend: first.blend,
    blend_sha256: blendSha256,
    verifier_sha256: first.verifier_sha256,
    blender_version: first.blender_version,
    rest_weld_epsilon_m: first.rest_weld_epsilon_m,
    source_bind_contacts: sourceBindContacts,
    frame_count: celebrateFrames.length,
    total_sampled_frames: totalSampledFrames,
    maximum_new_arm_torso_leg_pairs: maximumNewArmTorsoLegPairs,
    maximum_new_arm_head_pairs: maximumNewArmHeadPairs,
    maximum_total_contacts: maximumTotalContacts,
    clips,
    frames: celebrateFrames,
  };
}
