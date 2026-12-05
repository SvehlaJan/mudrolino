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
