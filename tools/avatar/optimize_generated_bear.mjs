// Texture/normal packing, dead animation track pruning, and sparse morph target compression;
// preserve positions, float32 weights, joints, morph targets and posed tracks.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune } from '@gltf-transform/functions';
import validator from 'gltf-validator';

import {
  COMPANION_ANIMATION_PACK_IDS,
} from '../../src/avatar/companionAnimationPacks.ts';
import {
  DEFAULT_MAX_CORE_GZIP_BYTES,
  DEFAULT_MAX_PACK_GZIP_BYTES,
  deduplicateAnimationTimeAccessors,
  splitBearAnimationPacks,
} from './split_bear_animation_packs.mjs';

const MAX_GZIP_BYTES = 900_000;

export function parseCliArgs(argv) {
  const forwarded = [];
  let splitPacks = false;
  for (const arg of argv) {
    if (arg === '--split-packs' || arg === '--split-packs=true') {
      splitPacks = true;
    } else if (arg === '--split-packs=false') {
      splitPacks = false;
    } else if (arg.startsWith('--split-packs=')) {
      throw new Error(`Invalid --split-packs value: ${arg}`);
    } else {
      forwarded.push(arg);
    }
  }
  const { values } = parseArgs({
    args: forwarded,
    options: { input: { type: 'string' }, 'output-dir': { type: 'string' } },
  });
  if (!values.input || !values['output-dir']) throw new Error('Required: --input --output-dir');
  return { input: values.input, directory: values['output-dir'], splitPacks };
}

function matchesRestRotation(outputAccessor, restQuat, tolerance = 1e-6) {
  if (!outputAccessor) return false;
  const count = outputAccessor.getCount();
  const q = [0, 0, 0, 1];
  for (let i = 0; i < count; i++) {
    outputAccessor.getElement(i, q);
    const dot = q[0] * restQuat[0] + q[1] * restQuat[1] + q[2] * restQuat[2] + q[3] * restQuat[3];
    if (1 - Math.abs(dot) > tolerance) return false;
    const sign = dot < 0 ? -1 : 1;
    for (let c = 0; c < 4; c++) {
      if (Math.abs(sign * q[c] - restQuat[c]) > tolerance) return false;
    }
  }
  return true;
}

export async function optimizeGeneratedBear({ input, directory, splitPacks = false }) {
  if (!input || !directory) throw new Error('Required: --input --output-dir');
  if (fs.existsSync(directory) && fs.readdirSync(directory).length) throw new Error('Use a new or empty output directory');
  fs.mkdirSync(directory, { recursive: true });
  const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const cli = fs.realpathSync(path.join(repoRoot, 'node_modules/.bin/gltf-transform'));
  const version = JSON.parse(fs.readFileSync(path.join(repoRoot, 'node_modules/@gltf-transform/cli/package.json'))).version;
  const steps = [];
  let previous = input;
  const textureSteps = splitPacks
    ? [
        ['resized.glb', 'resize', ['--width', '768', '--height', '768']],
        ['resized-normal.glb', 'resize', ['--width', '256', '--height', '256', '--pattern', '*normal*']],
        ['resized-mr.glb', 'resize', ['--width', '128', '--height', '128', '--pattern', '*metallic*']],
        ['webp-albedo.glb', 'webp', ['--slots', '*baseColor*', '--quality', '76', '--effort', '100']],
        ['webp.glb', 'webp', ['--slots', '{*normal*,*metallic*,*occlusion*,*emissive*}', '--quality', '60', '--effort', '100']],
      ]
    : [
        ['resized.glb', 'resize', ['--width', '640', '--height', '640']],
        ['resized-normal.glb', 'resize', ['--width', '192', '--height', '192', '--pattern', '*normal*']],
        ['resized-mr.glb', 'resize', ['--width', '128', '--height', '128', '--pattern', '*metallic*']],
        ['webp.glb', 'webp', ['--quality', '60', '--effort', '80']],
      ];
  for (const [name, command, options] of textureSteps) {
    const output = path.join(directory, name);
    execFileSync(process.execPath, [cli, command, previous, output, ...options], { stdio: 'inherit' });
    steps.push({ command, input: previous, output, options, sha256: hash(fs.readFileSync(output)) });
    previous = output;
  }

  // Prune dead scale channels, non-Hips translation channels, and rest-identical rotation channels
  // (plus their orphaned samplers) without quantizing WEIGHTS_0 or touching posed constant tracks.
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(previous);
  let prunedChannels = 0;
  let keptChannels = 0;
  let prunedSamplers = 0;
  for (const anim of doc.getRoot().listAnimations()) {
    for (const channel of [...anim.listChannels()]) {
      const targetPath = channel.getTargetPath();
      const targetNode = channel.getTargetNode();
      const sampler = channel.getSampler();
      let drop = false;
      if (targetPath === 'scale') {
        drop = true;
      } else if (targetPath === 'translation' && targetNode?.getName() !== 'Hips') {
        drop = true;
      } else if (targetPath === 'rotation' && targetNode && matchesRestRotation(sampler?.getOutput(), targetNode.getRotation())) {
        drop = true;
      }
      if (drop) {
        channel.dispose();
        prunedChannels++;
      } else {
        keptChannels++;
      }
    }
    const usedSamplers = new Set(anim.listChannels().map(c => c.getSampler()).filter(Boolean));
    for (const sampler of [...anim.listSamplers()]) {
      if (!usedSamplers.has(sampler)) {
        sampler.dispose();
        prunedSamplers++;
      }
    }
  }

  // Deduplicate identical float32 animation input timestamp accessors across samplers
  // while preserving full float32 rotation & Hips.position precision (<= 30 um parity).
  const deduplicatedTimeAccessors = deduplicateAnimationTimeAccessors(doc);

  await doc.transform(prune());
  const prunedOutput = path.join(directory, 'pruned.glb');
  await io.write(prunedOutput, doc);
  steps.push({
    command: 'prune-dead-tracks',
    input: previous,
    output: prunedOutput,
    prunedChannels,
    keptChannels,
    prunedSamplers,
    deduplicatedTimeAccessors,
    sha256: hash(fs.readFileSync(prunedOutput)),
  });
  previous = prunedOutput;

  for (const [name, command, options] of [
    ['tangents.glb', 'tangents', []],
    ['tangent8.glb', 'quantize', ['--pattern', 'TANGENT', '--quantize-normal', '8']],
    ['packed.glb', 'quantize', ['--pattern', '{NORMAL,TEXCOORD_*}', '--quantize-normal', '10', '--quantize-texcoord', '12']],
  ]) {
    const output = path.join(directory, name);
    execFileSync(process.execPath, [cli, command, previous, output, ...options], { stdio: 'inherit' });
    const stepEntry = { command, input: previous, output, options, sha256: hash(fs.readFileSync(output)) };
    if (name === 'tangents.glb') {
      const tDoc = await io.read(output);
      let sanitizedTangents = 0;
      const t = [0, 0, 0, 1];
      const n = [0, 1, 0];
      for (const mesh of tDoc.getRoot().listMeshes()) {
        for (const prim of mesh.listPrimitives()) {
          const tangentAcc = prim.getAttribute('TANGENT');
          const normalAcc = prim.getAttribute('NORMAL');
          if (!tangentAcc || !normalAcc) continue;
          for (let i = 0; i < tangentAcc.getCount(); i++) {
            tangentAcc.getElement(i, t);
            const len = Math.hypot(t[0], t[1], t[2]);
            if (!Number.isFinite(len) || len < 0.5) {
              normalAcc.getElement(i, n);
              const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
              const tx = n[1] * ref[2] - n[2] * ref[1];
              const ty = n[2] * ref[0] - n[0] * ref[2];
              const tz = n[0] * ref[1] - n[1] * ref[0];
              const tLen = Math.hypot(tx, ty, tz) || 1;
              tangentAcc.setElement(i, [tx / tLen, ty / tLen, tz / tLen, 1]);
              sanitizedTangents++;
            }
          }
        }
      }
      if (sanitizedTangents > 0) {
        await io.write(output, tDoc);
        stepEntry.sha256 = hash(fs.readFileSync(output));
      }
      stepEntry.sanitizedTangents = sanitizedTangents;
    }
    steps.push(stepEntry);
    previous = output;
  }

  // Compress named morph target attributes (e.g. jaw_open) using sparse accessors after
  // quantize, because quantizeAttribute() resets quantized attributes to dense storage.
  const morphTargets = [];
  let sparseMorphAccessors = 0;
  const sparseDoc = await io.read(previous);
  for (const mesh of sparseDoc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      for (const primTarget of prim.listTargets()) {
        const targetName = primTarget.getName();
        if (!targetName) continue;
        if (!morphTargets.includes(targetName)) morphTargets.push(targetName);
        for (const semantic of primTarget.listSemantics()) {
          const acc = primTarget.getAttribute(semantic);
          if (acc) {
            acc.setSparse(true);
            sparseMorphAccessors++;
          }
        }
      }
    }
  }
  if (sparseMorphAccessors > 0) {
    const sparseOutput = path.join(directory, 'sparse.glb');
    await io.write(sparseOutput, sparseDoc);
    steps.push({
      command: 'sparse-morph-targets',
      input: previous,
      output: sparseOutput,
      morphTargets,
      sparseMorphAccessors,
      sha256: hash(fs.readFileSync(sparseOutput)),
    });
    previous = sparseOutput;
  }

  // Explicitly declare packed NORMAL/TANGENT formats. Partial quantization with
  // 4.3.0 can omit this marker when POSITION remains floating point.
  const packed = fs.readFileSync(previous), jsonLength = packed.readUInt32LE(12);
  const json = JSON.parse(packed.subarray(20, 20 + jsonLength));
  for (const key of ['extensionsUsed', 'extensionsRequired']) {
    json[key] = [...new Set([...(json[key] ?? []), 'KHR_mesh_quantization'])];
  }
  const raw = Buffer.from(JSON.stringify(json));
  const jsonChunk = Buffer.alloc(Math.ceil(raw.length / 4) * 4, 0x20);
  raw.copy(jsonChunk);
  const binaryChunks = packed.subarray(20 + jsonLength);
  const model = Buffer.alloc(20 + jsonChunk.length + binaryChunks.length);
  packed.copy(model, 0, 0, 12);
  model.writeUInt32LE(model.length, 8);
  model.writeUInt32LE(jsonChunk.length, 12);
  model.writeUInt32LE(0x4e4f534a, 16);
  jsonChunk.copy(model, 20);
  binaryChunks.copy(model, 20 + jsonChunk.length);
  const output = path.join(directory, 'model.glb');
  fs.writeFileSync(output, model);
  let report;
  if (splitPacks) {
    const monolithOutput = path.join(directory, 'monolith.glb');
    fs.writeFileSync(monolithOutput, model);
    steps.push({
      command: 'monolith-packed',
      input: previous,
      output: monolithOutput,
      bytes: model.length,
      gzipBytes: gzipSync(model).length,
      sha256: hash(model),
    });
    const splitReport = await splitBearAnimationPacks({
      inputGlb: output,
      outputDir: directory,
      maxCoreGzipBytes: DEFAULT_MAX_CORE_GZIP_BYTES,
      maxPackGzipBytes: DEFAULT_MAX_PACK_GZIP_BYTES,
    });
    steps.push({
      command: 'split-packs',
      input: monolithOutput,
      output,
      manifest: splitReport.manifestPath,
      coreGzipBytes: splitReport.core.gzipBytes,
      totalGzipBytes: splitReport.totalGzipBytes,
      sha256: splitReport.core.sha256,
    });
    const animationPacks = Object.fromEntries(
      COMPANION_ANIMATION_PACK_IDS.map((packId) => {
        const entry = splitReport.packs[packId];
        return [
          packId,
          {
            file: entry.file,
            path: entry.path,
            sha256: entry.sha256,
            bytes: entry.bytes,
            gzipBytes: entry.gzipBytes,
            clips: entry.clips,
          },
        ];
      }),
    );
    const allSplitEntries = [splitReport.core, ...COMPANION_ANIMATION_PACK_IDS.map((id) => splitReport.packs[id])];
    const errors = allSplitEntries.reduce((sum, entry) => sum + entry.errors, 0);
    const warnings = allSplitEntries.reduce((sum, entry) => sum + entry.warnings, 0);
    const issues = allSplitEntries.flatMap((entry) => entry.issues.map((issue) => ({ ...issue, file: entry.file })));
    report = {
      status: splitReport.status === 'passed' && errors === 0 && warnings === 0 ? 'passed' : 'failed',
      input,
      input_sha256: hash(fs.readFileSync(input)),
      output: splitReport.core.path,
      glb_sha256: splitReport.core.sha256,
      bytes: splitReport.core.bytes,
      gzip_bytes: splitReport.core.gzipBytes,
      max_gzip_bytes: DEFAULT_MAX_CORE_GZIP_BYTES,
      max_pack_gzip_bytes: DEFAULT_MAX_PACK_GZIP_BYTES,
      split_packs: true,
      animationPacks,
      pruned_channels: prunedChannels,
      kept_channels: keptChannels,
      pruned_samplers: prunedSamplers,
      morph_targets: morphTargets,
      tool: 'gltf-transform',
      tool_version: version,
      node_version: process.version,
      optimizer_sha256: hash(fs.readFileSync(new URL(import.meta.url))),
      steps,
      errors,
      warnings,
      issues,
      failures: splitReport.failures,
      scope: 'Texture resize/WebP, dead animation channel/sampler pruning, sparse morph target packing, normal/tangent/UV packing, and core/lazy animation pack splitting; skinning, source parity and actual texture appearance require separate checks.',
    };
  } else {
    const validation = await validator.validateBytes(new Uint8Array(model), { uri: output });
    report = { status: 'pending', input, input_sha256: hash(fs.readFileSync(input)), output,
      glb_sha256: hash(model), bytes: model.length, gzip_bytes: gzipSync(model).length,
      max_gzip_bytes: MAX_GZIP_BYTES, pruned_channels: prunedChannels, kept_channels: keptChannels,
      pruned_samplers: prunedSamplers, morph_targets: morphTargets, tool: 'gltf-transform', tool_version: version, node_version: process.version,
      optimizer_sha256: hash(fs.readFileSync(new URL(import.meta.url))), steps,
      errors: validation.issues.numErrors, warnings: validation.issues.numWarnings,
      issues: validation.issues.messages,
      scope: 'Texture resize/WebP, dead animation channel/sampler pruning, sparse morph target packing, and normal/tangent/UV packing; skinning, source parity and actual texture appearance require separate checks.' };
    report.status = report.errors === 0 && report.warnings === 0 && report.gzip_bytes <= MAX_GZIP_BYTES ? 'passed' : 'failed';
  }
  fs.writeFileSync(path.join(directory, 'optimization-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify({ status: report.status, output: report.output, bytes: report.bytes, gzipBytes: report.gzip_bytes,
    prunedChannels, keptChannels, morphTargets, errors: report.errors, warnings: report.warnings,
    ...(splitPacks ? { animationPacks: Object.fromEntries(COMPANION_ANIMATION_PACK_IDS.map((id) => [id, report.animationPacks[id].gzipBytes])) } : {}) }));
  return report;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const report = await optimizeGeneratedBear(parseCliArgs(process.argv.slice(2)));
  if (report.status !== 'passed') process.exitCode = 1;
}
