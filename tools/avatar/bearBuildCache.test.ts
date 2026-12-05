import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  computeBaseBakeKey,
  isBaseBakeFresh,
  mergeClearanceShardReports,
  mergeParityShardReports,
  partitionClips,
} from './bearBuildCache.mjs';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bear-build-cache-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('computeBaseBakeKey', () => {
  const baseParams = {
    sourceGlbSha256: 'a'.repeat(64),
    commonPySha256: 'b'.repeat(64),
    baseBuilderSha256: 'c'.repeat(64),
    decimateRatio: 0.255,
  };

  it('returns a 64-hex SHA-256 matching canonical sorted-keys JSON with 4-decimal decimateRatio', () => {
    const key = computeBaseBakeKey(baseParams);
    const expectedJson = JSON.stringify({
      baseBuilderSha256: baseParams.baseBuilderSha256,
      commonPySha256: baseParams.commonPySha256,
      decimateRatio: '0.2550',
      sourceGlbSha256: baseParams.sourceGlbSha256,
    });
    const expectedHash = createHash('sha256').update(expectedJson, 'utf8').digest('hex');

    expect(key).toMatch(/^[0-9a-f]{64}$/);
    expect(key).toBe(expectedHash);
  });

  it('stays identical for equal inputs and equivalent float values', () => {
    expect(computeBaseBakeKey(baseParams)).toBe(
      computeBaseBakeKey({ ...baseParams, decimateRatio: 0.2550 }),
    );
  });

  it('changes whenever any input field changes', () => {
    const baseKey = computeBaseBakeKey(baseParams);

    expect(computeBaseBakeKey({ ...baseParams, sourceGlbSha256: '1'.repeat(64) })).not.toBe(baseKey);
    expect(computeBaseBakeKey({ ...baseParams, commonPySha256: '2'.repeat(64) })).not.toBe(baseKey);
    expect(computeBaseBakeKey({ ...baseParams, baseBuilderSha256: '3'.repeat(64) })).not.toBe(baseKey);
    expect(computeBaseBakeKey({ ...baseParams, decimateRatio: 0.28 })).not.toBe(baseKey);
  });
});

describe('isBaseBakeFresh', () => {
  const expectedKey = 'f'.repeat(64);

  it('returns true only when report and sibling base-baked.blend exist and cache_key matches', () => {
    const dir = makeTempDir();
    const reportPath = path.join(dir, 'base-baked-report.json');
    const blendPath = path.join(dir, 'base-baked.blend');
    fs.writeFileSync(reportPath, JSON.stringify({ cache_key: expectedKey }));
    fs.writeFileSync(blendPath, 'BLENDER');

    expect(isBaseBakeFresh(reportPath, expectedKey)).toBe(true);
  });

  it('returns false when report is missing', () => {
    const dir = makeTempDir();
    const reportPath = path.join(dir, 'base-baked-report.json');
    fs.writeFileSync(path.join(dir, 'base-baked.blend'), 'BLENDER');

    expect(isBaseBakeFresh(reportPath, expectedKey)).toBe(false);
  });

  it('returns false when sibling base-baked.blend is missing', () => {
    const dir = makeTempDir();
    const reportPath = path.join(dir, 'base-baked-report.json');
    fs.writeFileSync(reportPath, JSON.stringify({ cache_key: expectedKey }));

    expect(isBaseBakeFresh(reportPath, expectedKey)).toBe(false);
  });

  it('returns false when report contains malformed JSON', () => {
    const dir = makeTempDir();
    const reportPath = path.join(dir, 'base-baked-report.json');
    fs.writeFileSync(reportPath, '{not valid json');
    fs.writeFileSync(path.join(dir, 'base-baked.blend'), 'BLENDER');

    expect(isBaseBakeFresh(reportPath, expectedKey)).toBe(false);
  });

  it('returns false when cache_key mismatches or is absent', () => {
    const dir = makeTempDir();
    const reportPath = path.join(dir, 'base-baked-report.json');
    fs.writeFileSync(path.join(dir, 'base-baked.blend'), 'BLENDER');

    fs.writeFileSync(reportPath, JSON.stringify({ cache_key: '0'.repeat(64) }));
    expect(isBaseBakeFresh(reportPath, expectedKey)).toBe(false);

    fs.writeFileSync(reportPath, JSON.stringify({}));
    expect(isBaseBakeFresh(reportPath, expectedKey)).toBe(false);
  });
});

describe('partitionClips', () => {
  const all35Clips = [
    'wave', 'clap', 'jump', 'finale', 'idle', 'idle_breathe', 'search',
    'think', 'listen', 'encourage', 'shrug', 'flex', 'bow', 'march',
    'walk', 'point_down', 'peekaboo', 'stretch', 'wiggle', 'celebrate',
    'compare_tilt', 'count_one_two_three', 'gentle_try_again', 'happy_spin',
    'high_five', 'hint_spotlight', 'mini_nod', 'navigate_step',
    'perfect_crown', 'rule_surprise', 'sleepy_yawn', 'sort_sequence',
    'talk_explain', 'tickle_giggle', 'warm_hug',
  ];

  it('partitions 35 clips across 4 workers into balanced non-empty shards with celebrate in shard 0', () => {
    const shards = partitionClips(all35Clips, 4);

    expect(shards).toHaveLength(4);
    expect(shards[0]).toContain('celebrate');
    expect(shards[0][0]).toBe('celebrate');

    const sizes = shards.map((s) => s.length);
    expect(Math.min(...sizes)).toBe(8);
    expect(Math.max(...sizes)).toBe(9);
    expect(sizes.reduce((a, b) => a + b, 0)).toBe(35);

    const flat = shards.flat();
    expect(new Set(flat).size).toBe(35);
    expect(new Set(flat)).toEqual(new Set(all35Clips));
  });

  it('clamps shard count when there are fewer clips than workers', () => {
    const shards = partitionClips(['clap', 'celebrate'], 4);
    expect(shards).toEqual([['celebrate'], ['clap']]);
  });

  it('returns empty array for empty clip list and rejects invalid worker counts', () => {
    expect(partitionClips([], 4)).toEqual([]);
    expect(() => partitionClips(['celebrate'], 0)).toThrow();
    expect(() => partitionClips(['celebrate'], -2)).toThrow();
    expect(() => partitionClips(['celebrate'], 1.5)).toThrow();
  });
});

describe('mergeParityShardReports', () => {
  const hashA = 'a'.repeat(64);
  const hashB = 'b'.repeat(64);
  const hashC = 'c'.repeat(64);
  const hashD = 'd'.repeat(64);
  const hashE = 'e'.repeat(64);

  const celebrateFrames = Array.from({ length: 169 }, (_, i) => ({
    frame: i / 4,
    maximum_vertex_error_m: 1e-6 * ((i % 5) + 1),
    native_floor_m: -1e-5,
    runtime_floor_m: -1.5e-5,
  }));

  function makeShard(overrides: Record<string, unknown> = {}) {
    return {
      status: 'passed',
      scope: 'Bidirectional fixed vertex correspondence established in first pose, then evaluated across 1 clip(s) (169 total 120Hz native/runtime poses); not separate-garment fit or wardrobe proof',
      blend: 'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend',
      blend_sha256: hashA,
      glb: 'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb',
      glb_sha256: hashB,
      samples_sha256: hashC,
      positions_sha256: hashD,
      verifier_sha256: hashE,
      blender_version: '5.2.2 LTS',
      frame_count: 169,
      total_sampled_frames: 169,
      maximum_vertex_error_m: 5e-6,
      tolerance_m: 3e-5,
      minimum_floor_m: -1.5e-5,
      runtime_vertices: 11746,
      clips: [
        {
          clip: 'celebrate',
          frame_count: 169,
          maximum_vertex_error_m: 5e-6,
          minimum_floor_m: -1.5e-5,
          positions_sha256: hashD,
        },
      ],
      frames: celebrateFrames,
      ...overrides,
    };
  }

  it('merges shards with canonical clip order, worst-case metrics, and preserved celebrate frames', () => {
    const shard0 = makeShard({
      total_sampled_frames: 434,
      maximum_vertex_error_m: 1.6e-5,
      minimum_floor_m: -2e-5,
      clips: [
        {
          clip: 'wave',
          frame_count: 265,
          maximum_vertex_error_m: 1.6e-5,
          minimum_floor_m: -2e-5,
          positions_sha256: '1'.repeat(64),
        },
        {
          clip: 'celebrate',
          frame_count: 169,
          maximum_vertex_error_m: 5e-6,
          minimum_floor_m: -1.5e-5,
          positions_sha256: hashD,
        },
      ],
    });
    const shard1 = makeShard({
      frame_count: 0,
      total_sampled_frames: 458,
      maximum_vertex_error_m: 2.8e-5,
      minimum_floor_m: -0.00063,
      clips: [
        {
          clip: 'jump',
          frame_count: 193,
          maximum_vertex_error_m: 1.4e-5,
          minimum_floor_m: -0.00063,
          positions_sha256: '2'.repeat(64),
        },
        {
          clip: 'clap',
          frame_count: 265,
          maximum_vertex_error_m: 2.8e-5,
          minimum_floor_m: -1.6e-5,
          positions_sha256: '3'.repeat(64),
        },
      ],
      frames: [],
    });

    const merged = mergeParityShardReports([shard1, shard0]);

    expect(merged.status).toBe('passed');
    expect(merged.blend_sha256).toBe(hashA);
    expect(merged.glb_sha256).toBe(hashB);
    expect(merged.samples_sha256).toBe(hashC);
    expect(merged.positions_sha256).toBe(hashD);
    expect(merged.frame_count).toBe(169);
    expect(merged.frames).toEqual(celebrateFrames);
    expect(merged.total_sampled_frames).toBe(892);
    expect(merged.maximum_vertex_error_m).toBe(2.8e-5);
    expect(merged.minimum_floor_m).toBe(-0.00063);
    expect(merged.clips.map((c: { clip: string }) => c.clip)).toEqual([
      'celebrate',
      'clap',
      'jump',
      'wave',
    ]);
    expect(merged.scope).toContain('4 clip(s) (892 total 120Hz native/runtime poses)');
  });

  it('sets status to failed if any shard exceeds 3e-5 m error or -0.007 m floor', () => {
    const shard0 = makeShard();
    const failingErrorShard = makeShard({
      status: 'failed',
      frame_count: 0,
      total_sampled_frames: 265,
      maximum_vertex_error_m: 3.1e-5,
      minimum_floor_m: -1e-5,
      clips: [
        {
          clip: 'clap',
          frame_count: 265,
          maximum_vertex_error_m: 3.1e-5,
          minimum_floor_m: -1e-5,
          positions_sha256: '3'.repeat(64),
        },
      ],
      frames: [],
    });

    const mergedErr = mergeParityShardReports([shard0, failingErrorShard]);
    expect(mergedErr.status).toBe('failed');
    expect(mergedErr.maximum_vertex_error_m).toBe(3.1e-5);

    const failingFloorShard = makeShard({
      status: 'passed',
      frame_count: 0,
      total_sampled_frames: 193,
      maximum_vertex_error_m: 1e-5,
      minimum_floor_m: -0.008,
      clips: [
        {
          clip: 'jump',
          frame_count: 193,
          maximum_vertex_error_m: 1e-5,
          minimum_floor_m: -0.008,
          positions_sha256: '2'.repeat(64),
        },
      ],
      frames: [],
    });

    const mergedFloor = mergeParityShardReports([shard0, failingFloorShard]);
    expect(mergedFloor.status).toBe('failed');
    expect(mergedFloor.minimum_floor_m).toBe(-0.008);
  });

  it('throws on mismatched identity hashes or missing celebrate', () => {
    const shard0 = makeShard();
    const shard1 = makeShard({
      frame_count: 0,
      clips: [
        {
          clip: 'clap',
          frame_count: 265,
          maximum_vertex_error_m: 1e-5,
          minimum_floor_m: -1e-5,
          positions_sha256: '3'.repeat(64),
        },
      ],
      frames: [],
    });

    expect(() => mergeParityShardReports([shard0, { ...shard1, blend_sha256: '9'.repeat(64) }]))
      .toThrow(/blend_sha256/);
    expect(() => mergeParityShardReports([shard0, { ...shard1, glb_sha256: '9'.repeat(64) }]))
      .toThrow(/glb_sha256/);
    expect(() => mergeParityShardReports([shard0, { ...shard1, samples_sha256: '9'.repeat(64) }]))
      .toThrow(/samples_sha256/);
    expect(() => mergeParityShardReports([shard0, { ...shard1, positions_sha256: '9'.repeat(64) }]))
      .toThrow(/positions_sha256/);
    expect(() => mergeParityShardReports([shard1])).toThrow(/celebrate/);
    expect(() => mergeParityShardReports([])).toThrow();
  });

  it('fails closed when any shard status is missing or not "passed"', () => {
    const shard0 = makeShard();
    const unknownStatusShard = makeShard({
      status: undefined,
      frame_count: 0,
      clips: [
        {
          clip: 'clap',
          frame_count: 265,
          maximum_vertex_error_m: 1e-5,
          minimum_floor_m: -1e-5,
          positions_sha256: '3'.repeat(64),
        },
      ],
      frames: [],
    });

    expect(mergeParityShardReports([shard0, unknownStatusShard]).status).toBe('failed');
    expect(mergeParityShardReports([shard0, { ...unknownStatusShard, status: 'error' }]).status).toBe('failed');
  });
});

describe('mergeClearanceShardReports', () => {
  const hashA = 'a'.repeat(64);
  const hashE = 'e'.repeat(64);

  const celebrateFrames = Array.from({ length: 169 }, (_, i) => ({
    frame: i / 4,
    nonadjacent_contacts: 42,
    new_pairs: 2,
    new_arm_torso_leg_pairs: 0,
    new_arm_head_pairs: 0,
    critical_examples: [],
  }));

  function makeShard(overrides: Record<string, unknown> = {}) {
    return {
      status: 'passed',
      profile: 'generated-fixed-outfit-arm-clearance',
      scope: 'No new nonadjacent arm-versus-torso/leg or arm-versus-head triangle contacts relative to the source bind pose across all authored clips at 120Hz; all other contacts recorded, not declared absent. Not independent garment or wardrobe proof.',
      blend: 'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend',
      blend_sha256: hashA,
      verifier_sha256: hashE,
      blender_version: '5.2.2 LTS',
      rest_weld_epsilon_m: 1e-5,
      source_bind_contacts: 40,
      frame_count: 169,
      total_sampled_frames: 169,
      maximum_new_arm_torso_leg_pairs: 0,
      maximum_new_arm_head_pairs: 0,
      maximum_total_contacts: 53,
      clips: [
        {
          clip: 'celebrate',
          frame_count: 169,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 53,
        },
      ],
      frames: celebrateFrames,
      ...overrides,
    };
  }

  it('merges shards with canonical clip order, aggregated contact maxima, and preserved celebrate frames', () => {
    const shard0 = makeShard({
      total_sampled_frames: 434,
      maximum_total_contacts: 71,
      clips: [
        {
          clip: 'wave',
          frame_count: 265,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 71,
        },
        {
          clip: 'celebrate',
          frame_count: 169,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 53,
        },
      ],
    });
    const shard1 = makeShard({
      frame_count: 0,
      total_sampled_frames: 458,
      maximum_total_contacts: 342,
      clips: [
        {
          clip: 'clap',
          frame_count: 265,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 342,
        },
        {
          clip: 'bow',
          frame_count: 193,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 53,
        },
      ],
      frames: [],
    });

    const merged = mergeClearanceShardReports([shard1, shard0]);

    expect(merged.status).toBe('passed');
    expect(merged.profile).toBe('generated-fixed-outfit-arm-clearance');
    expect(merged.blend_sha256).toBe(hashA);
    expect(merged.source_bind_contacts).toBe(40);
    expect(merged.frame_count).toBe(169);
    expect(merged.frames).toEqual(celebrateFrames);
    expect(merged.total_sampled_frames).toBe(892);
    expect(merged.maximum_new_arm_torso_leg_pairs).toBe(0);
    expect(merged.maximum_new_arm_head_pairs).toBe(0);
    expect(merged.maximum_total_contacts).toBe(342);
    expect(merged.clips.map((c: { clip: string }) => c.clip)).toEqual([
      'celebrate',
      'bow',
      'clap',
      'wave',
    ]);
  });

  it('fails if any shard has > 0 arm torso/leg or arm head contacts', () => {
    const shard0 = makeShard();
    const torsoFail = makeShard({
      status: 'failed',
      frame_count: 0,
      total_sampled_frames: 265,
      maximum_new_arm_torso_leg_pairs: 3,
      maximum_new_arm_head_pairs: 0,
      maximum_total_contacts: 88,
      clips: [
        {
          clip: 'clap',
          frame_count: 265,
          maximum_new_arm_torso_leg_pairs: 3,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 88,
        },
      ],
      frames: [],
    });

    const mergedTorso = mergeClearanceShardReports([shard0, torsoFail]);
    expect(mergedTorso.status).toBe('failed');
    expect(mergedTorso.maximum_new_arm_torso_leg_pairs).toBe(3);

    const headFail = makeShard({
      status: 'failed',
      frame_count: 0,
      total_sampled_frames: 265,
      maximum_new_arm_torso_leg_pairs: 0,
      maximum_new_arm_head_pairs: 2,
      maximum_total_contacts: 90,
      clips: [
        {
          clip: 'listen',
          frame_count: 265,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 2,
          maximum_total_contacts: 90,
        },
      ],
      frames: [],
    });

    const mergedHead = mergeClearanceShardReports([shard0, headFail]);
    expect(mergedHead.status).toBe('failed');
    expect(mergedHead.maximum_new_arm_head_pairs).toBe(2);
  });

  it('throws on mismatched blend_sha256, mismatched source_bind_contacts, or missing celebrate', () => {
    const shard0 = makeShard();
    const shard1 = makeShard({
      frame_count: 0,
      clips: [
        {
          clip: 'clap',
          frame_count: 265,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 100,
        },
      ],
      frames: [],
    });

    expect(() => mergeClearanceShardReports([shard0, { ...shard1, blend_sha256: '9'.repeat(64) }]))
      .toThrow(/blend_sha256/);
    expect(() => mergeClearanceShardReports([shard0, { ...shard1, source_bind_contacts: 41 }]))
      .toThrow(/source_bind_contacts/);
    expect(() => mergeClearanceShardReports([shard1])).toThrow(/celebrate/);
    expect(() => mergeClearanceShardReports([])).toThrow();
  });

  it('throws when clearance contact metrics are missing or non-finite and fails closed on non-passed status', () => {
    const shard0 = makeShard();
    const missingMetricsShard = makeShard({
      maximum_new_arm_torso_leg_pairs: undefined,
      maximum_new_arm_head_pairs: undefined,
      maximum_total_contacts: undefined,
      clips: [
        {
          clip: 'celebrate',
          frame_count: 169,
          maximum_new_arm_torso_leg_pairs: undefined,
          maximum_new_arm_head_pairs: undefined,
          maximum_total_contacts: undefined,
        },
      ],
    });

    expect(() => mergeClearanceShardReports([missingMetricsShard])).toThrow(/numeric contact metrics/);

    const partialMalformedShard = makeShard({
      frame_count: 0,
      maximum_new_arm_head_pairs: Number.NaN,
      clips: [
        {
          clip: 'clap',
          frame_count: 265,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 100,
        },
      ],
      frames: [],
    });
    expect(() => mergeClearanceShardReports([shard0, partialMalformedShard])).toThrow(/numeric contact metrics/);

    const unknownStatusShard = makeShard({
      status: undefined,
      frame_count: 0,
      clips: [
        {
          clip: 'clap',
          frame_count: 265,
          maximum_new_arm_torso_leg_pairs: 0,
          maximum_new_arm_head_pairs: 0,
          maximum_total_contacts: 100,
        },
      ],
      frames: [],
    });
    expect(mergeClearanceShardReports([shard0, unknownStatusShard]).status).toBe('failed');
    expect(mergeClearanceShardReports([shard0, { ...unknownStatusShard, status: 'error' }]).status).toBe('failed');
  });
});
