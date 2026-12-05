// Deterministic glTF splitter partitioning a 35-clip bear GLB into core model.glb + 3 skeleton-only animation packs.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { cloneDocument, prune } from '@gltf-transform/functions';
import validator from 'gltf-validator';
import {
  COMPANION_ANIMATION_PACK_CLIPS,
  COMPANION_ANIMATION_PACK_IDS,
  CORE_COMPANION_CLIPS,
} from '../../src/avatar/companionAnimationPacks.ts';

export const DEFAULT_MAX_CORE_GZIP_BYTES = 550_000;
export const DEFAULT_MAX_PACK_GZIP_BYTES = 220_000;
const FLOAT32_COMPONENT_TYPE = 5126;

const hashBytes = (bytes) => crypto.createHash('sha256').update(bytes).digest('hex');

const toPosixPath = (dir, file) => path.posix.join(dir.split(path.sep).join('/'), file);

function disposeAnimation(anim) {
  for (const channel of [...anim.listChannels()]) channel.dispose();
  for (const sampler of [...anim.listSamplers()]) sampler.dispose();
  anim.dispose();
}

export function deduplicateAnimationTimeAccessors(doc) {
  const inputAccessorByHash = new Map();
  let deduplicatedTimeAccessors = 0;

  for (const anim of doc.getRoot().listAnimations()) {
    for (const channel of anim.listChannels()) {
      const sampler = channel.getSampler();
      const inputAcc = sampler?.getInput();
      const arr = inputAcc?.getArray();
      if (!sampler || !inputAcc || !arr) continue;

      const key = `${inputAcc.getComponentType()}:${arr.length}:${hashBytes(
        Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength),
      )}`;
      const shared = inputAccessorByHash.get(key);
      if (shared && shared !== inputAcc) {
        sampler.setInput(shared);
        deduplicatedTimeAccessors++;
      } else if (!shared) {
        inputAccessorByHash.set(key, inputAcc);
      }
    }
  }

  return deduplicatedTimeAccessors;
}

function keepOnlyAnimations(doc, allowedClipNames) {
  const allowedSet = new Set(allowedClipNames);
  for (const anim of [...doc.getRoot().listAnimations()]) {
    if (!allowedSet.has(anim.getName())) {
      disposeAnimation(anim);
    }
  }
}

function collectSkeletonNodes(doc) {
  const skeletonNodes = new Set();
  const markWithAncestors = (node) => {
    let cur = node;
    while (cur && !skeletonNodes.has(cur)) {
      skeletonNodes.add(cur);
      cur = cur.getParentNode();
    }
  };

  for (const skin of doc.getRoot().listSkins()) {
    for (const joint of skin.listJoints()) {
      markWithAncestors(joint);
    }
  }
  for (const anim of doc.getRoot().listAnimations()) {
    for (const channel of anim.listChannels()) {
      markWithAncestors(channel.getTargetNode());
    }
  }
  return skeletonNodes;
}

function stripNonSkeletonResources(doc) {
  const skeletonNodes = collectSkeletonNodes(doc);
  const root = doc.getRoot();

  for (const node of [...root.listNodes()]) {
    node.setMesh(null);
    node.setSkin(null);
    node.setCamera(null);
    if (!skeletonNodes.has(node)) {
      node.dispose();
    }
  }
  for (const mesh of [...root.listMeshes()]) {
    for (const prim of [...mesh.listPrimitives()]) {
      for (const target of [...prim.listTargets()]) target.dispose();
      prim.dispose();
    }
    mesh.dispose();
  }
  for (const skin of [...root.listSkins()]) skin.dispose();
  for (const material of [...root.listMaterials()]) material.dispose();
  for (const texture of [...root.listTextures()]) texture.dispose();
  for (const camera of [...root.listCameras()]) camera.dispose();
  for (const ext of [...root.listExtensionsUsed()]) ext.dispose();
}

function assertFloat32SamplersAndExactClips(doc, expectedClips, label) {
  const actualNames = doc.getRoot().listAnimations().map((a) => a.getName());
  if (
    actualNames.length !== expectedClips.length
    || JSON.stringify([...actualNames].sort()) !== JSON.stringify([...expectedClips].sort())
  ) {
    throw new Error(`${label} clip mismatch: expected [${expectedClips.join(', ')}], got [${actualNames.join(', ')}]`);
  }

  for (const anim of doc.getRoot().listAnimations()) {
    for (const sampler of anim.listSamplers()) {
      const inputType = sampler.getInput()?.getComponentType();
      const outputType = sampler.getOutput()?.getComponentType();
      if (inputType !== FLOAT32_COMPONENT_TYPE || outputType !== FLOAT32_COMPONENT_TYPE) {
        throw new Error(
          `${label} animation "${anim.getName()}" must retain FLOAT32 (5126) sampler precision; got input=${inputType}, output=${outputType}`,
        );
      }
    }
  }
}

async function buildAndValidateGlb({
  io,
  doc,
  fileName,
  outputDir,
  expectedClips,
  maxGzipBytes,
  deduplicatedTimeAccessors,
}) {
  assertFloat32SamplersAndExactClips(doc, expectedClips, fileName);

  const bytes = Buffer.from(await io.writeBinary(doc));
  const fullPath = path.join(outputDir, fileName);
  const validation = await validator.validateBytes(new Uint8Array(bytes), { uri: fullPath });
  const gzipBytes = gzipSync(bytes).length;
  const sha256 = hashBytes(bytes);
  const errors = validation.issues.numErrors;
  const warnings = validation.issues.numWarnings;
  const issues = validation.issues.messages;

  const failures = [];
  if (errors > 0) failures.push(`${fileName}: ${errors} glTF validation error(s)`);
  if (warnings > 0) failures.push(`${fileName}: ${warnings} glTF validation warning(s)`);
  if (gzipBytes > maxGzipBytes) {
    failures.push(`${fileName}: gzipBytes ${gzipBytes} exceeds budget ${maxGzipBytes}`);
  }

  return {
    bytesBuffer: bytes,
    manifestEntry: {
      file: fileName,
      sha256,
      bytes: bytes.length,
      gzipBytes,
      clips: [...expectedClips],
    },
    reportEntry: {
      file: fileName,
      path: toPosixPath(outputDir, fileName),
      sha256,
      bytes: bytes.length,
      gzipBytes,
      clips: [...expectedClips],
      deduplicatedTimeAccessors,
      errors,
      warnings,
      issues,
    },
    failures,
  };
}

export async function splitBearAnimationPacks({
  inputGlb,
  outputDir,
  maxCoreGzipBytes = DEFAULT_MAX_CORE_GZIP_BYTES,
  maxPackGzipBytes = DEFAULT_MAX_PACK_GZIP_BYTES,
}) {
  if (!inputGlb || !outputDir) {
    throw new Error('Required: inputGlb and outputDir');
  }
  if (!Number.isInteger(maxCoreGzipBytes) || maxCoreGzipBytes <= 0) {
    throw new Error(`Invalid maxCoreGzipBytes: ${maxCoreGzipBytes}`);
  }
  if (!Number.isInteger(maxPackGzipBytes) || maxPackGzipBytes <= 0) {
    throw new Error(`Invalid maxPackGzipBytes: ${maxPackGzipBytes}`);
  }

  const sourceBytes = fs.readFileSync(inputGlb);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const sourceDoc = await io.readBinary(new Uint8Array(sourceBytes));

  const sourceClipNames = sourceDoc.getRoot().listAnimations().map((a) => a.getName());
  const sourceClipSet = new Set(sourceClipNames);
  const expectedAllClips = [
    ...CORE_COMPANION_CLIPS,
    ...COMPANION_ANIMATION_PACK_IDS.flatMap((packId) => COMPANION_ANIMATION_PACK_CLIPS[packId]),
  ];
  const missingClips = expectedAllClips.filter((name) => !sourceClipSet.has(name));
  if (missingClips.length > 0) {
    throw new Error(`Missing expected animation clip(s) in ${inputGlb}: ${missingClips.join(', ')}`);
  }

  // Build and validate core + all 3 packs in memory first so in-place inputGlb overwrites are atomic.
  const coreDoc = cloneDocument(sourceDoc);
  keepOnlyAnimations(coreDoc, CORE_COMPANION_CLIPS);
  const coreDedup = deduplicateAnimationTimeAccessors(coreDoc);
  await coreDoc.transform(prune());
  const coreResult = await buildAndValidateGlb({
    io,
    doc: coreDoc,
    fileName: 'model.glb',
    outputDir,
    expectedClips: CORE_COMPANION_CLIPS,
    maxGzipBytes: maxCoreGzipBytes,
    deduplicatedTimeAccessors: coreDedup,
  });

  const packResults = {};
  for (const packId of COMPANION_ANIMATION_PACK_IDS) {
    const packClips = COMPANION_ANIMATION_PACK_CLIPS[packId];
    const packDoc = cloneDocument(sourceDoc);
    keepOnlyAnimations(packDoc, packClips);
    stripNonSkeletonResources(packDoc);
    const packDedup = deduplicateAnimationTimeAccessors(packDoc);
    await packDoc.transform(prune({ keepLeaves: true }));
    packResults[packId] = await buildAndValidateGlb({
      io,
      doc: packDoc,
      fileName: `anim-${packId}.glb`,
      outputDir,
      expectedClips: packClips,
      maxGzipBytes: maxPackGzipBytes,
      deduplicatedTimeAccessors: packDedup,
    });
  }

  fs.mkdirSync(outputDir, { recursive: true });
  fs.writeFileSync(path.join(outputDir, 'model.glb'), coreResult.bytesBuffer);
  for (const packId of COMPANION_ANIMATION_PACK_IDS) {
    fs.writeFileSync(path.join(outputDir, `anim-${packId}.glb`), packResults[packId].bytesBuffer);
  }

  const totalGzipBytes = coreResult.manifestEntry.gzipBytes + COMPANION_ANIMATION_PACK_IDS.reduce(
    (sum, packId) => sum + packResults[packId].manifestEntry.gzipBytes,
    0,
  );

  const manifest = {
    schemaVersion: 1,
    core: coreResult.manifestEntry,
    packs: Object.fromEntries(
      COMPANION_ANIMATION_PACK_IDS.map((packId) => [packId, packResults[packId].manifestEntry]),
    ),
    totalGzipBytes,
  };
  const manifestPath = path.join(outputDir, 'packs-manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);

  const failures = [
    ...coreResult.failures,
    ...COMPANION_ANIMATION_PACK_IDS.flatMap((packId) => packResults[packId].failures),
  ];

  return {
    schemaVersion: 1,
    status: failures.length === 0 ? 'passed' : 'failed',
    failures,
    outputDir,
    manifestPath,
    maxCoreGzipBytes,
    maxPackGzipBytes,
    core: coreResult.reportEntry,
    packs: Object.fromEntries(
      COMPANION_ANIMATION_PACK_IDS.map((packId) => [packId, packResults[packId].reportEntry]),
    ),
    totalGzipBytes,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      input: { type: 'string' },
      'output-dir': { type: 'string' },
      'max-core-gzip-bytes': { type: 'string' },
      'max-pack-gzip-bytes': { type: 'string' },
    },
  });
  if (!values.input || !values['output-dir']) {
    throw new Error('Required: --input --output-dir');
  }
  const report = await splitBearAnimationPacks({
    inputGlb: values.input,
    outputDir: values['output-dir'],
    ...(values['max-core-gzip-bytes']
      ? { maxCoreGzipBytes: Number(values['max-core-gzip-bytes']) }
      : {}),
    ...(values['max-pack-gzip-bytes']
      ? { maxPackGzipBytes: Number(values['max-pack-gzip-bytes']) }
      : {}),
  });
  console.log(JSON.stringify({
    status: report.status,
    outputDir: report.outputDir,
    coreGzipBytes: report.core.gzipBytes,
    packGzipBytes: Object.fromEntries(
      COMPANION_ANIMATION_PACK_IDS.map((id) => [id, report.packs[id].gzipBytes]),
    ),
    totalGzipBytes: report.totalGzipBytes,
    failures: report.failures,
  }));
  if (report.status !== 'passed') process.exitCode = 1;
}
