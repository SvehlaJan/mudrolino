import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computeBaseBakeKey, isBaseBakeFresh } from './bearBuildCache.mjs';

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
