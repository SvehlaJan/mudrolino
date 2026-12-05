import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const regionsScript = resolve('tools/blender/catalog/bear_review_regions.py');
const catalogDir = resolve('tools/blender/catalog');

interface RegionPreset {
  target_z: number;
  ortho_scale: number;
  camera_offset: [number, number, number];
}

interface DescribePayload {
  maxReviewWidth: number;
  panelCount: number;
  defaultWidth: number;
  defaultPanelHeight: number;
  defaultRegion: string;
  clipRegions: Record<string, string>;
  regions: Record<string, RegionPreset>;
}

function runDescribe(): DescribePayload {
  const result = spawnSync('python3', [regionsScript, '--describe'], {
    encoding: 'utf8',
  });
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as DescribePayload;
}

function runPythonEval<T>(expr: string): T {
  const code = [
    'import json, sys',
    `sys.path.insert(0, ${JSON.stringify(catalogDir)})`,
    'import bear_review_regions as m',
    `print(json.dumps(${expr}))`,
  ].join('\n');
  const result = spawnSync('python3', ['-c', code], { encoding: 'utf8' });
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout) as T;
}

describe('bear peak review grid regions and width guard', () => {
  it('maps hands, head, hem, and unknown fallback clips cleanly via --describe and select_closeup_region', () => {
    const described = runDescribe();

    const handsClips = ['clap', 'march', 'wiggle', 'high_five', 'search', 'wave'];
    const headClips = [
      'listen',
      'rule_surprise',
      'perfect_crown',
      'think',
      'bow',
      'flex',
      'sleepy_yawn',
      'peekaboo',
    ];
    const hemClips = ['jump', 'walk', 'finale'];

    for (const clip of handsClips) {
      expect(described.clipRegions[clip], clip).toBe('hands');
    }
    for (const clip of headClips) {
      expect(described.clipRegions[clip], clip).toBe('head');
    }
    for (const clip of hemClips) {
      expect(described.clipRegions[clip], clip).toBe('hem');
    }

    expect(described.defaultRegion).toBe('front_upper');
    expect(described.maxReviewWidth).toBe(320);
    expect(described.panelCount).toBe(3);

    const evaluated = runPythonEval<Record<string, string>>(
      `{name: m.select_closeup_region(name) for name in ${JSON.stringify([
        ...handsClips,
        ...headClips,
        ...hemClips,
        'celebrate',
        'unknown_clip_xyz',
      ])}}`,
    );

    for (const clip of handsClips) expect(evaluated[clip], clip).toBe('hands');
    for (const clip of headClips) expect(evaluated[clip], clip).toBe('head');
    for (const clip of hemClips) expect(evaluated[clip], clip).toBe('hem');
    expect(evaluated.celebrate).toBe('front_upper');
    expect(evaluated.unknown_clip_xyz).toBe('front_upper');
  });

  it('clamps review PNG width to <= 320px and divisible by 3', () => {
    const widths = runPythonEval<Record<string, number>>(
      '{str(w): m.clamp_review_width(w) for w in [640, 320, 318, 301, 240, 3]}',
    );

    expect(widths['640']).toBeLessThanOrEqual(320);
    expect(widths['640'] % 3).toBe(0);
    expect(widths['320']).toBe(318);
    expect(widths['318']).toBe(318);
    expect(widths['301']).toBe(300);
    expect(widths['240']).toBe(240);
    expect(widths['3']).toBe(3);
  });

  it('defines the expected ortho close-up camera presets', () => {
    const described = runDescribe();
    expect(described.regions.head).toMatchObject({ target_z: 1.55, ortho_scale: 1.05 });
    expect(described.regions.hands).toMatchObject({ target_z: 1.08, ortho_scale: 1.25 });
    expect(described.regions.hem).toMatchObject({ target_z: 0.72, ortho_scale: 1.15 });
    expect(described.regions.front_upper).toMatchObject({ target_z: 1.25, ortho_scale: 1.55 });
  });
});
