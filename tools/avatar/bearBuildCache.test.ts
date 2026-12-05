import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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

describe('build_bear_revision.mjs CLI (--dry-run)', () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const scriptPath = path.join(repoRoot, 'tools/avatar/build_bear_revision.mjs');

  function runCli(args: string[], envOverrides: Record<string, string | undefined> = {}) {
    const env = { ...process.env };
    for (const [key, value] of Object.entries(envOverrides)) {
      if (value === undefined) {
        delete env[key];
      } else {
        env[key] = value;
      }
    }
    return spawnSync(process.execPath, [scriptPath, ...args], {
      cwd: repoRoot,
      encoding: 'utf8',
      env,
    });
  }

  it('prints a valid JSON plan for fast single-clip dry-run with all outputs inside the canonical revision directory', () => {
    const result = runCli(
      ['--revision=celebration-test', '--mode=fast', '--clips=clap', '--dry-run'],
      { TEO_LEARN_BLENDER_QUEUE_ACTIVE: undefined },
    );

    expect(result.status).toBe(0);
    const plan = JSON.parse(result.stdout);

    expect(plan.revision).toBe('celebration-test');
    expect(plan.mode).toBe('fast');
    expect(plan.dryRun).toBe(true);
    expect(plan.revisionDir).toBe('assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-test');
    expect(plan.cache.dir).toBe('assets/avatar/catalog-a/companions/bear-v2/cache/base-baked');
    expect(plan.cache.key).toMatch(/^[0-9a-f]{64}$/);
    expect(['hit', 'miss']).toContain(plan.cache.status);
    expect(plan.blenderQueue.wrapper).toBe('tools/avatar/blender_queue.py');
    expect(plan.blenderQueue.willWrapOuter).toBe(true);

    const outputPaths = Object.values(plan.outputs) as string[];
    expect(outputPaths.length).toBeGreaterThan(0);
    for (const outputPath of outputPaths) {
      expect(outputPath.startsWith('assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-test/')).toBe(true);
      expect(outputPath).not.toContain('/tmp');
    }

    const stepIds = plan.steps.map((step: { id: string }) => step.id);
    expect(stepIds).toContain('build-motion');
    expect(stepIds).toContain('optimize-glb');
    expect(stepIds).toContain('bind-runtime-contract');
    expect(stepIds).toContain('sample-runtime');
    expect(stepIds).toContain('verify-pipeline');
    expect(stepIds).toContain('audit-animation-quality');
    expect(stepIds).toContain('render-review-grid');
    expect(stepIds).not.toContain('render-still');

    // Never nests blender_queue.py inside individual step commands.
    for (const step of plan.steps as Array<{ command: string[] | null }>) {
      if (step.command) {
        expect(step.command.join(' ')).not.toContain('blender_queue.py');
      }
    }

    // Motion step uses --base-blend + --skip-renders and ensures celebrate is built alongside clap.
    const motionStep = plan.steps.find((step: { id: string }) => step.id === 'build-motion');
    expect(motionStep.command).toContain('--base-blend');
    expect(motionStep.command).toContain('--skip-renders');
    const onlyClipsIdx = motionStep.command.indexOf('--only-clips');
    expect(onlyClipsIdx).toBeGreaterThan(-1);
    expect(motionStep.command[onlyClipsIdx + 1]).toBe('celebrate,clap');

    // Verification and fast review grid target only the requested clap clip.
    const verifyStep = plan.steps.find((step: { id: string }) => step.id === 'verify-pipeline');
    expect(verifyStep.command).toContain('--mode');
    expect(verifyStep.command).toContain('fast');
    expect(verifyStep.command).toContain('--clips');
    expect(verifyStep.command[verifyStep.command.indexOf('--clips') + 1]).toBe('clap');

    const gridStep = plan.steps.find((step: { id: string }) => step.id === 'render-review-grid');
    expect(gridStep.command).toContain('tools/blender/catalog/render_clip_review_grid.py');
    expect(gridStep.command[gridStep.command.indexOf('--clips') + 1]).toBe('clap');
  });

  it('plans release mode with render_bear_still.py at 352x400 and camera-distance 5.85', () => {
    const result = runCli(
      ['--revision=celebration-v11', '--mode=release', '--workers=2', '--dry-run'],
      { TEO_LEARN_BLENDER_QUEUE_ACTIVE: '1' },
    );

    expect(result.status).toBe(0);
    const plan = JSON.parse(result.stdout);

    expect(plan.mode).toBe('release');
    expect(plan.workers).toBe(2);
    expect(plan.blenderQueue.active).toBe(true);
    expect(plan.blenderQueue.willWrapOuter).toBe(false);

    const stepIds = plan.steps.map((step: { id: string }) => step.id);
    expect(stepIds).toContain('render-still');
    expect(stepIds).not.toContain('render-review-grid');

    const motionStep = plan.steps.find((step: { id: string }) => step.id === 'build-motion');
    expect(motionStep.command).not.toContain('--skip-renders');
    expect(motionStep.command).not.toContain('--only-clips');

    const stillStep = plan.steps.find((step: { id: string }) => step.id === 'render-still');
    expect(stillStep.command).toContain('tools/blender/catalog/render_bear_still.py');
    expect(stillStep.command[stillStep.command.indexOf('--width') + 1]).toBe('352');
    expect(stillStep.command[stillStep.command.indexOf('--height') + 1]).toBe('400');
    expect(stillStep.command[stillStep.command.indexOf('--camera-distance') + 1]).toBe('5.85');
  });

  it('plans --patch-from with --patch-blend and skips build-base', () => {
    const result = runCli([
      '--revision=celebration-v11',
      '--patch-from=celebration-v10',
      '--clips=clap',
      '--mode=fast',
      '--dry-run',
    ]);

    expect(result.status).toBe(0);
    const plan = JSON.parse(result.stdout);

    const stepIds = plan.steps.map((step: { id: string }) => step.id);
    expect(stepIds).not.toContain('build-base');

    const motionStep = plan.steps.find((step: { id: string }) => step.id === 'build-motion');
    expect(motionStep.command).toContain('--patch-blend');
    expect(motionStep.command).not.toContain('--base-blend');
    expect(motionStep.command[motionStep.command.indexOf('--patch-blend') + 1]).toBe(
      'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend',
    );
    expect(motionStep.command[motionStep.command.indexOf('--only-clips') + 1]).toBe('clap');
  });

  it('rejects path-traversal and invalid revision or patch-from names with non-zero exit', () => {
    for (const badRevision of ['../evil', '/tmp/foo', 'a/b', 'BadName', '-leading', 'foo_bar', '']) {
      const res = runCli([`--revision=${badRevision}`, '--mode=fast', '--dry-run']);
      expect(res.status).not.toBe(0);
      expect(res.stderr).toMatch(/--revision/i);
    }

    for (const badPatch of ['../evil', '/tmp/foo', 'celebration-test']) {
      const res = runCli([
        '--revision=celebration-test',
        `--patch-from=${badPatch}`,
        '--clips=clap',
        '--mode=fast',
        '--dry-run',
      ]);
      expect(res.status).not.toBe(0);
      expect(res.stderr).toMatch(/--patch-from/i);
    }

    // --patch-from requires --clips
    const missingClips = runCli([
      '--revision=celebration-v11',
      '--patch-from=celebration-v10',
      '--mode=fast',
      '--dry-run',
    ]);
    expect(missingClips.status).not.toBe(0);
    expect(missingClips.stderr).toMatch(/--clips/i);
  });

  it('includes build-base on base cache miss and omits it on base cache hit', async () => {
    const mod = await import('./build_bear_revision.mjs');
    const cacheDir = makeTempDir();

    const missPlan = mod.buildRevisionPlan(
      { revision: 'celebration-cache-test', mode: 'fast', clips: ['clap'], workers: 2, dryRun: true },
      { cacheDirOverride: cacheDir },
    );
    expect(missPlan.cache.status).toBe('miss');
    expect(missPlan.cache.fresh).toBe(false);
    expect(missPlan.steps.map((s: { id: string }) => s.id)).toContain('build-base');

    fs.writeFileSync(path.join(cacheDir, 'base-baked.blend'), 'BLENDER');
    fs.writeFileSync(
      path.join(cacheDir, 'base-baked-report.json'),
      JSON.stringify({ cache_key: missPlan.cache.key }),
    );

    const hitPlan = mod.buildRevisionPlan(
      { revision: 'celebration-cache-test', mode: 'fast', clips: ['clap'], workers: 2, dryRun: true },
      { cacheDirOverride: cacheDir },
    );
    expect(hitPlan.cache.status).toBe('hit');
    expect(hitPlan.cache.fresh).toBe(true);
    expect(hitPlan.steps.map((s: { id: string }) => s.id)).not.toContain('build-base');
  });

  it('writes runtime-contract.json bound to the optimized model SHA-256 and exported clips', async () => {
    const mod = await import('./build_bear_revision.mjs');
    const fakeRepo = makeTempDir();
    const designSrc = path.join(repoRoot, 'assets/avatar/catalog-a/companions/bear-v2/motion-design.json');
    const designDst = path.join(fakeRepo, 'assets/avatar/catalog-a/companions/bear-v2/motion-design.json');
    fs.mkdirSync(path.dirname(designDst), { recursive: true });
    fs.copyFileSync(designSrc, designDst);

    const revRel = 'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-contract-test';
    const outputs = {
      celebrationReport: `${revRel}/celebration-report.json`,
      optimizedGlb: `${revRel}/web-v1/model.glb`,
      runtimeContract: `${revRel}/web-v1/runtime-contract.json`,
    };
    fs.mkdirSync(path.join(fakeRepo, revRel, 'web-v1'), { recursive: true });
    const fakeGlbBytes = Buffer.from('glTF-fake-model-bytes');
    fs.writeFileSync(path.join(fakeRepo, outputs.optimizedGlb), fakeGlbBytes);
    fs.writeFileSync(
      path.join(fakeRepo, outputs.celebrationReport),
      JSON.stringify({
        animations: [
          { name: 'celebrate', duration_seconds: 1.4 },
          { name: 'clap', duration_seconds: 2.2 },
        ],
        mesh_names: ['Bear_fixed_outfit'],
      }),
    );

    const contract = mod.writeRuntimeContract({ repoRoot: fakeRepo, outputs });
    const expectedSha = createHash('sha256').update(fakeGlbBytes).digest('hex');

    expect(contract.glbSha256).toBe(expectedSha);
    expect(contract.clipName).toBe('celebrate');
    expect(contract.durationSeconds).toBe(1.4);
    expect(contract.stationaryRootBone).toBe('Hips');
    expect(contract.meshNames).toEqual(['Bear_fixed_outfit']);
    expect(contract.clips).toEqual([
      { name: 'celebrate', durationSeconds: 1.4, minMotionM: 0.02 },
      { name: 'clap', durationSeconds: 2.2, minMotionM: 0.02 },
    ]);

    const written = JSON.parse(fs.readFileSync(path.join(fakeRepo, outputs.runtimeContract), 'utf8'));
    expect(written).toEqual(contract);
  });

  it('targets web-v1/monolith.glb in audit-animation-quality when --split-packs is set and web-v1/model.glb when omitted', () => {
    const splitRes = runCli([
      '--revision=celebration-split-test',
      '--mode=release',
      '--split-packs',
      '--dry-run',
    ]);
    expect(splitRes.status).toBe(0);
    const splitPlan = JSON.parse(splitRes.stdout);
    const revDir = 'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-split-test';

    expect(splitPlan.splitPacks).toBe(true);
    expect(splitPlan.outputs.monolithGlb).toBe(`${revDir}/web-v1/monolith.glb`);
    expect(splitPlan.outputs.packsManifest).toBe(`${revDir}/web-v1/packs-manifest.json`);

    const splitOptStep = splitPlan.steps.find((s: { id: string }) => s.id === 'optimize-glb');
    expect(splitOptStep.command).toContain('--split-packs');
    expect(splitOptStep.outputs).toContain(`${revDir}/web-v1/monolith.glb`);

    const splitAuditStep = splitPlan.steps.find((s: { id: string }) => s.id === 'audit-animation-quality');
    expect(splitAuditStep.command[splitAuditStep.command.indexOf('--glb') + 1]).toBe(
      `${revDir}/web-v1/monolith.glb`,
    );

    const monolithRes = runCli([
      '--revision=celebration-monolith-test',
      '--mode=release',
      '--dry-run',
    ]);
    expect(monolithRes.status).toBe(0);
    const monolithPlan = JSON.parse(monolithRes.stdout);
    const monoRevDir = 'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-monolith-test';

    expect(monolithPlan.splitPacks).toBe(false);
    expect(monolithPlan.outputs.monolithGlb).toBeUndefined();

    const monolithAuditStep = monolithPlan.steps.find((s: { id: string }) => s.id === 'audit-animation-quality');
    expect(monolithAuditStep.command[monolithAuditStep.command.indexOf('--glb') + 1]).toBe(
      `${monoRevDir}/web-v1/model.glb`,
    );
  });
});
