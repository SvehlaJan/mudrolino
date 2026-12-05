import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import validator from 'gltf-validator';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_SPEC_PATH = path.join(REPO_ROOT, 'src/avatar/companionPropsSpec.json');
const DEFAULT_GLB_PATH = path.join(REPO_ROOT, 'src/avatar/companions/bear-props.glb');

export const DEFAULT_MAX_BYTES = 80_000;
export const DEFAULT_MAX_GZIP_BYTES = 30_000;

// Bear_fixed_outfit armature world scale is 0.01 (1 bone-local unit = 1 cm = 0.01 m).
// Every prop and facial mesh in bear-props.glb is authored in bone-local centimetre units
// so mounting onto socket nodes at scale 1.0 produces exact world-metre dimensions.
export const BEAR_PROPS_SCALE_CONTRACT = Object.freeze({
  unit: 'cm',
  boneLocalUnitsPerMeter: 100,
  armatureWorldScale: 0.01,
});

function round3(value) {
  return Math.round(value * 1000) / 1000;
}

function isVecClose(actual, expected, tol = 1e-4) {
  if (!Array.isArray(actual) || actual.length !== expected.length) return false;
  return expected.every((v, i) => Math.abs(actual[i] - v) <= tol);
}

function isQuatIdentity(quat, tol = 1e-4) {
  if (!Array.isArray(quat) || quat.length !== 4) return false;
  const sign = quat[3] < 0 ? -1 : 1;
  return (
    Math.abs(quat[0]) <= tol &&
    Math.abs(quat[1]) <= tol &&
    Math.abs(quat[2]) <= tol &&
    Math.abs(sign * quat[3] - 1) <= tol
  );
}

function computeMeshMetrics(mesh) {
  const primitives = mesh.listPrimitives();
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  let vertices = 0;
  let triangles = 0;
  let hasNonFinite = false;

  for (const prim of primitives) {
    const pos = prim.getAttribute('POSITION');
    if (!pos) continue;
    const count = pos.getCount();
    vertices += count;
    const indices = prim.getIndices();
    triangles += indices ? Math.floor(indices.getCount() / 3) : Math.floor(count / 3);
    const pt = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      pos.getElement(i, pt);
      if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !Number.isFinite(pt[2])) {
        hasNonFinite = true;
        continue;
      }
      if (pt[0] < min[0]) min[0] = pt[0];
      if (pt[1] < min[1]) min[1] = pt[1];
      if (pt[2] < min[2]) min[2] = pt[2];
      if (pt[0] > max[0]) max[0] = pt[0];
      if (pt[1] > max[1]) max[1] = pt[1];
      if (pt[2] > max[2]) max[2] = pt[2];
    }
  }

  const finiteBbox =
    !hasNonFinite &&
    min.every((v) => Number.isFinite(v)) &&
    max.every((v) => Number.isFinite(v));

  const bbox = finiteBbox
    ? {
        min: min.map(round3),
        max: max.map(round3),
        size: [round3(max[0] - min[0]), round3(max[1] - min[1]), round3(max[2] - min[2])],
      }
    : {
        min: [NaN, NaN, NaN],
        max: [NaN, NaN, NaN],
        size: [NaN, NaN, NaN],
      };

  return {
    primitives: primitives.length,
    vertices,
    triangles,
    finiteBbox,
    bbox,
  };
}

function collectExpectedNodes(spec) {
  const expected = [];
  for (const prop of spec.props ?? []) {
    expected.push({ name: prop.nodeName, expectedParent: null, kind: 'prop' });
    for (const childName of prop.childNodeNames ?? []) {
      expected.push({ name: childName, expectedParent: prop.nodeName, kind: 'propChild' });
    }
  }
  for (const facialName of Object.values(spec.facialNodes?.nodes ?? {})) {
    expected.push({ name: facialName, expectedParent: null, kind: 'facial' });
  }
  return expected;
}

/**
 * @typedef {{
 *   min: number[];
 *   max: number[];
 *   size: number[];
 * }} NodeBbox
 *
 * @typedef {{
 *   kind: string;
 *   parent: string | null;
 *   translation: number[];
 *   rotation: number[];
 *   scale: number[];
 *   primitives: number;
 *   vertices: number;
 *   triangles: number;
 *   bbox: NodeBbox;
 * }} BearPropNodeReport
 */

export async function verifyBearPropsGlb(
  glbPath = DEFAULT_GLB_PATH,
  {
    specPath = DEFAULT_SPEC_PATH,
    maxBytes = DEFAULT_MAX_BYTES,
    maxGzipBytes = DEFAULT_MAX_GZIP_BYTES,
  } = {},
) {
  const resolvedGlb = path.resolve(glbPath);
  const resolvedSpec = path.resolve(specPath);
  /** @type {string[]} */
  const failures = [];

  const spec = JSON.parse(fs.readFileSync(resolvedSpec, 'utf8'));
  const expectedEntries = collectExpectedNodes(spec);

  if (!fs.existsSync(resolvedGlb)) {
    /** @type {Record<string, BearPropNodeReport>} */
    const emptyNodes = {};
    return {
      status: 'failed',
      glbPath: resolvedGlb,
      specPath: resolvedSpec,
      sha256: null,
      bytes: 0,
      gzipBytes: 0,
      errors: 1,
      warnings: 0,
      infos: 0,
      hints: 0,
      validatorMessages: [],
      scaleContract: { ...BEAR_PROPS_SCALE_CONTRACT },
      expectedNodeCount: expectedEntries.length,
      missingNodes: expectedEntries.map((e) => e.name),
      nodes: emptyNodes,
      failures: [`GLB file not found: ${resolvedGlb}`],
    };
  }

  const rawBuffer = fs.readFileSync(resolvedGlb);
  const bytes = rawBuffer.length;
  const gzipBytes = gzipSync(rawBuffer, { level: 9 }).length;
  const sha256 = crypto.createHash('sha256').update(rawBuffer).digest('hex');

  if (bytes > maxBytes) {
    failures.push(`Raw GLB size ${bytes} exceeds budget ${maxBytes}`);
  }
  if (gzipBytes > maxGzipBytes) {
    failures.push(`Gzip GLB size ${gzipBytes} exceeds budget ${maxGzipBytes}`);
  }

  const validationReport = await validator.validateBytes(new Uint8Array(rawBuffer), {
    uri: path.basename(resolvedGlb),
    format: resolvedGlb.endsWith('.glb') ? 'glb' : undefined,
    maxIssues: 50,
  });
  const { numErrors, numWarnings, numInfos, numHints, messages } = validationReport.issues;

  if (numErrors > 0) {
    failures.push(`gltf-validator reported ${numErrors} error(s)`);
  }
  if (numWarnings > 0) {
    failures.push(`gltf-validator reported ${numWarnings} warning(s)`);
  }

  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.readBinary(new Uint8Array(rawBuffer));
  const allNodes = doc.getRoot().listNodes();
  const nodeByName = new Map();
  const duplicateNames = [];
  const parentNameByNode = new Map();

  for (const node of allNodes) {
    const name = node.getName();
    if (name) {
      if (nodeByName.has(name)) {
        duplicateNames.push(name);
      } else {
        nodeByName.set(name, node);
      }
    }
    for (const child of node.listChildren()) {
      parentNameByNode.set(child, name || null);
    }
  }

  if (duplicateNames.length > 0) {
    failures.push(`Duplicate node names found: ${duplicateNames.join(', ')}`);
  }

  /** @type {string[]} */
  const missingNodes = [];
  /** @type {Record<string, BearPropNodeReport>} */
  const nodes = {};

  for (const entry of expectedEntries) {
    const node = nodeByName.get(entry.name);
    if (!node) {
      missingNodes.push(entry.name);
      continue;
    }

    const parentName = parentNameByNode.get(node) ?? null;
    const translation = node.getTranslation().map(round3);
    const rotation = node.getRotation().map(round3);
    const scale = node.getScale().map(round3);
    const mesh = node.getMesh();

    if (parentName !== entry.expectedParent) {
      failures.push(
        `Node ${entry.name} parent mismatch: expected ${entry.expectedParent ?? 'root'}, got ${parentName ?? 'root'}`,
      );
    }

    if (!mesh) {
      failures.push(`Node ${entry.name} has no mesh`);
      nodes[entry.name] = {
        kind: entry.kind,
        parent: parentName,
        translation,
        rotation,
        scale,
        primitives: 0,
        vertices: 0,
        triangles: 0,
        bbox: { min: [NaN, NaN, NaN], max: [NaN, NaN, NaN], size: [NaN, NaN, NaN] },
      };
      continue;
    }

    const metrics = computeMeshMetrics(mesh);
    if (metrics.primitives === 0 || metrics.vertices === 0) {
      failures.push(`Node ${entry.name} has empty geometry (primitives=${metrics.primitives}, vertices=${metrics.vertices})`);
    }
    if (!metrics.finiteBbox || metrics.bbox.size.some((s) => !(s > 0))) {
      failures.push(`Node ${entry.name} has invalid or degenerate bounding box: ${JSON.stringify(metrics.bbox)}`);
    }

    if (entry.expectedParent === null) {
      if (!isVecClose(node.getTranslation(), [0, 0, 0], 1e-4)) {
        failures.push(`Root node ${entry.name} translation must be [0,0,0], got ${JSON.stringify(translation)}`);
      }
      if (!isQuatIdentity(node.getRotation(), 1e-4)) {
        failures.push(`Root node ${entry.name} rotation must be identity, got ${JSON.stringify(rotation)}`);
      }
      if (!isVecClose(node.getScale(), [1, 1, 1], 1e-4)) {
        failures.push(`Root node ${entry.name} scale must be [1,1,1], got ${JSON.stringify(scale)}`);
      }
    } else if (entry.name === 'Prop_ThinkBulb_Rays') {
      if (!isVecClose(node.getTranslation(), [0, 5.6, 0], 1e-3)) {
        failures.push(`Prop_ThinkBulb_Rays translation must be [0, 5.6, 0], got ${JSON.stringify(translation)}`);
      }
      if (!isQuatIdentity(node.getRotation(), 1e-4)) {
        failures.push(`Prop_ThinkBulb_Rays rotation must be identity, got ${JSON.stringify(rotation)}`);
      }
      if (!isVecClose(node.getScale(), [1, 1, 1], 1e-4)) {
        failures.push(`Prop_ThinkBulb_Rays scale must be [1,1,1], got ${JSON.stringify(scale)}`);
      }
    }

    nodes[entry.name] = {
      kind: entry.kind,
      parent: parentName,
      translation,
      rotation,
      scale,
      primitives: metrics.primitives,
      vertices: metrics.vertices,
      triangles: metrics.triangles,
      bbox: metrics.bbox,
    };
  }

  if (missingNodes.length > 0) {
    failures.push(`Missing required node(s): ${missingNodes.join(', ')}`);
  }

  // Axis orientation invariants in glTF Y-up centimetre socket frames
  if (nodes.Prop_BowHat && nodes.Prop_BowHat.vertices > 0) {
    const { min, max, size } = nodes.Prop_BowHat.bbox;
    if (!(min[1] >= -0.5 && max[1] >= 20 && size[1] >= 20)) {
      failures.push(`Prop_BowHat must extend upright along +Y (got minY=${min[1]}, maxY=${max[1]})`);
    }
  }
  if (nodes.Prop_MarchFlag && nodes.Prop_MarchFlag.vertices > 0) {
    const { max, size } = nodes.Prop_MarchFlag.bbox;
    if (!(max[2] >= 65 && size[2] > size[1])) {
      failures.push(
        `Prop_MarchFlag pole must extend along +Z grip tunnel (got maxZ=${max[2]}, size=${JSON.stringify(size)})`,
      );
    }
  }
  if (nodes.Prop_PerfectCrown && nodes.Prop_PerfectCrown.vertices > 0) {
    const { min, max } = nodes.Prop_PerfectCrown.bbox;
    if (!(min[1] >= -2 && max[1] >= 17)) {
      failures.push(`Prop_PerfectCrown must be vertical along +Y (got minY=${min[1]}, maxY=${max[1]})`);
    }
  }
  if (nodes.Prop_FlexMask && nodes.Prop_FlexMask.vertices > 0) {
    const { min, max } = nodes.Prop_FlexMask.bbox;
    if (!(max[2] >= 8 && min[2] <= -70)) {
      failures.push(
        `Prop_FlexMask must face +Z with wrap-around strap to -Z (got minZ=${min[2]}, maxZ=${max[2]})`,
      );
    }
  }

  const status = failures.length === 0 ? 'passed' : 'failed';
  return {
    status,
    glbPath: resolvedGlb,
    specPath: resolvedSpec,
    sha256,
    bytes,
    gzipBytes,
    errors: numErrors,
    warnings: numWarnings,
    infos: numInfos,
    hints: numHints,
    validatorMessages: messages.slice(0, 20).map((m) => ({
      severity: m.severity,
      code: m.code,
      message: m.message,
      pointer: m.pointer,
    })),
    scaleContract: { ...BEAR_PROPS_SCALE_CONTRACT },
    expectedNodeCount: expectedEntries.length,
    missingNodes,
    nodes,
    failures,
  };
}

const isCli =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCli) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      spec: { type: 'string' },
      'max-bytes': { type: 'string' },
      'max-gzip-bytes': { type: 'string' },
    },
  });
  const glbArg = positionals[0] ?? DEFAULT_GLB_PATH;
  const report = await verifyBearPropsGlb(glbArg, {
    specPath: values.spec ?? DEFAULT_SPEC_PATH,
    maxBytes: values['max-bytes'] ? Number(values['max-bytes']) : DEFAULT_MAX_BYTES,
    maxGzipBytes: values['max-gzip-bytes'] ? Number(values['max-gzip-bytes']) : DEFAULT_MAX_GZIP_BYTES,
  });
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== 'passed') {
    process.exit(1);
  }
}
