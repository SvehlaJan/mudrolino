import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP, KHRMeshQuantization } from '@gltf-transform/extensions';
import { quantize } from '@gltf-transform/functions';
// @ts-expect-error -- gltf-validator ships without TypeScript declarations
import validatorModule from 'gltf-validator';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const validator = validatorModule as {
  validateBytes(
    data: Uint8Array,
    options?: { uri?: string },
  ): Promise<{ issues: { numErrors: number; numWarnings: number; messages: unknown[] } }>;
};
import { afterAll, describe, expect, it } from 'vitest';
import {
  COMPANION_ANIMATION_PACK_CLIPS,
  COMPANION_ANIMATION_PACK_IDS,
  CORE_COMPANION_CLIPS,
} from '../../src/avatar/companionAnimationPacks';
import { COMPANION_CLIP_NAMES } from '../../src/avatar/companionCelebration';
import { BEAR_GENERATED_BONES } from '../../src/avatar/companionPropsSpec';
import { parseCliArgs } from './optimize_generated_bear.mjs';
import { splitBearAnimationPacks } from './split_bear_animation_packs.mjs';

const execFileAsync = promisify(execFile);

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');
const CELEBRATION_V10_MODEL = path.join(
  REPO_ROOT,
  'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/web-v1/model.glb',
);
const OPTIMIZER_SCRIPT = path.join(REPO_ROOT, 'tools/avatar/optimize_generated_bear.mjs');
const FLOAT32_COMPONENT_TYPE = 5126;
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAQAAAAECAYAAACp8Z5+AAAACXBIWXMAAAsSAAALEgHS3X78AAAAEklEQVQImWP4z8BQj4wZSBcAADgxF+G2cJO8AAAAAElFTkSuQmCC',
  'base64',
);
const TINY_WEBP = Buffer.from(
  'UklGRmAAAABXRUJQVlA4WAoAAAAQAAAAAwAAAwAAQUxQSAoAAAABB9C/iAhERP8DVlA4IDAAAADQAQCdASoEAAQAAUAmJaACdLoB+AADsAD+8ut//NgVzXPv9//S4P0uD9Lg/9KQAAA=',
  'base64',
);

const tempRoots: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(dir);
  return dir;
}

function sha256(bytes: Buffer | Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

async function createSyntheticBearGlb(
  outputPath: string,
  {
    clips = COMPANION_CLIP_NAMES,
    webp = true,
    quantized = true,
  }: { clips?: readonly string[]; webp?: boolean; quantized?: boolean } = {},
): Promise<void> {
  const doc = new Document();
  const buffer = doc.createBuffer('buffer');
  const scene = doc.createScene('Scene');

  const armature = doc.createNode('Armature').setScale([0.01, 0.01, 0.01]);
  scene.addChild(armature);

  const bones = new Map<string, ReturnType<Document['createNode']>>();
  for (const name of BEAR_GENERATED_BONES) {
    bones.set(name, doc.createNode(name));
  }

  const parentMap: Record<string, string> = {
    Hips: 'Armature',
    LeftUpLeg: 'Hips',
    LeftLeg: 'LeftUpLeg',
    LeftFoot: 'LeftLeg',
    LeftToeBase: 'LeftFoot',
    RightUpLeg: 'Hips',
    RightLeg: 'RightUpLeg',
    RightFoot: 'RightLeg',
    RightToeBase: 'RightFoot',
    Spine02: 'Hips',
    Spine01: 'Spine02',
    Spine: 'Spine01',
    LeftShoulder: 'Spine',
    LeftArm: 'LeftShoulder',
    LeftForeArm: 'LeftArm',
    LeftHand: 'LeftForeArm',
    RightShoulder: 'Spine',
    RightArm: 'RightShoulder',
    RightForeArm: 'RightArm',
    RightHand: 'RightForeArm',
    neck: 'Spine',
    Head: 'neck',
    head_end: 'Head',
    headfront: 'Head',
  };
  for (const [childName, parentName] of Object.entries(parentMap)) {
    const child = bones.get(childName)!;
    if (parentName === 'Armature') {
      armature.addChild(child);
    } else {
      bones.get(parentName)!.addChild(child);
    }
  }

  const skin = doc.createSkin('Armature');
  const ibmArray = new Float32Array(BEAR_GENERATED_BONES.length * 16);
  for (let i = 0; i < BEAR_GENERATED_BONES.length; i++) {
    const bone = bones.get(BEAR_GENERATED_BONES[i])!;
    skin.addJoint(bone);
    ibmArray[i * 16] = 1;
    ibmArray[i * 16 + 5] = 1;
    ibmArray[i * 16 + 10] = 1;
    ibmArray[i * 16 + 15] = 1;
  }
  const ibmAcc = doc.createAccessor('ibm').setType('MAT4').setArray(ibmArray).setBuffer(buffer);
  skin.setInverseBindMatrices(ibmAcc);

  const positions = new Float32Array([0, 0, 0, 0.2, 0, 0, 0, 0.4, 0]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  const uvs = new Float32Array([0, 0, 1, 0, 0, 1]);
  const joints = new Uint16Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const weights = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  const indices = new Uint16Array([0, 1, 2]);

  const tex = doc.createTexture('texture_0')
    .setMimeType(webp ? 'image/webp' : 'image/png')
    .setImage(webp ? TINY_WEBP : TINY_PNG);
  if (webp) {
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }
  const mat = doc.createMaterial('Bear_Baked_Mat').setBaseColorTexture(tex);

  const prim = doc.createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(normals).setBuffer(buffer))
    .setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(uvs).setBuffer(buffer))
    .setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(joints).setBuffer(buffer))
    .setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(weights).setBuffer(buffer))
    .setIndices(doc.createAccessor().setType('SCALAR').setArray(indices).setBuffer(buffer))
    .setMaterial(mat);

  for (const targetName of ['jaw_open', 'fist_left', 'fist_right']) {
    const delta = doc.createAccessor(targetName)
      .setType('VEC3')
      .setArray(new Float32Array([0, 0, 0, 0, -0.01, 0, 0, 0, 0]))
      .setBuffer(buffer)
      .setSparse(true);
    prim.addTarget(doc.createPrimitiveTarget(targetName).setAttribute('POSITION', delta));
  }

  const mesh = doc.createMesh('output_unwrapped').addPrimitive(prim);
  const meshNode = doc.createNode('Bear_fixed_outfit').setMesh(mesh).setSkin(skin);
  scene.addChild(meshNode);

  if (quantized) {
    await doc.transform(quantize({ pattern: /^NORMAL|TEXCOORD_0$/, quantizeNormal: 10, quantizeTexcoord: 12 }));
    doc.createExtension(KHRMeshQuantization).setRequired(true);
  }

  const hips = bones.get('Hips')!;
  const arm = bones.get('LeftArm')!;
  for (let idx = 0; idx < clips.length; idx++) {
    const clipName = clips[idx];
    const anim = doc.createAnimation(clipName);
    // Intentionally create duplicate timestamp accessors to verify deduplication.
    const t1 = doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, 0.5, 1])).setBuffer(buffer);
    const t2 = doc.createAccessor().setType('SCALAR').setArray(new Float32Array([0, 0.5, 1])).setBuffer(buffer);
    const angle = 0.05 + (idx % 5) * 0.02;
    const rotOut = doc.createAccessor().setType('VEC4').setArray(new Float32Array([
      0, 0, 0, 1,
      0, 0, Math.sin(angle), Math.cos(angle),
      0, 0, 0, 1,
    ])).setBuffer(buffer);
    const posOut = doc.createAccessor().setType('VEC3').setArray(new Float32Array([
      0, 80, 0,
      0, 81 + (idx % 3), 0,
      0, 80, 0,
    ])).setBuffer(buffer);
    const rotSampler = doc.createAnimationSampler().setInput(t1).setOutput(rotOut).setInterpolation('LINEAR');
    const posSampler = doc.createAnimationSampler().setInput(t2).setOutput(posOut).setInterpolation('LINEAR');
    anim.addSampler(rotSampler).addSampler(posSampler);
    anim.addChannel(doc.createAnimationChannel().setSampler(rotSampler).setTargetNode(arm).setTargetPath('rotation'));
    anim.addChannel(doc.createAnimationChannel().setSampler(posSampler).setTargetNode(hips).setTargetPath('translation'));
  }

  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  await io.write(outputPath, doc);
}

async function readAndValidateGlb(filePath: string) {
  const bytes = fs.readFileSync(filePath);
  const validation = await validator.validateBytes(new Uint8Array(bytes), { uri: filePath });
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.readBinary(new Uint8Array(bytes));
  return {
    bytes,
    gzipBytes: gzipSync(bytes).length,
    validation,
    doc,
  };
}

afterAll(() => {
  for (const dir of tempRoots.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('splitBearAnimationPacks', () => {
  it('splits a synthetic 35-clip GLB cleanly, deduplicates timestamp inputs, and supports in-place splitting', async () => {
    const dir = makeTempDir('split-synth-');
    const inputGlb = path.join(dir, 'model.glb');
    await createSyntheticBearGlb(inputGlb);

    const report = await splitBearAnimationPacks({ inputGlb, outputDir: dir });
    expect(report.status).toBe('passed');
    expect(report.failures).toEqual([]);

    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'packs-manifest.json'), 'utf8'));
    expect(manifest.schemaVersion).toBe(1);
    expect(manifest.core.file).toBe('model.glb');
    expect(manifest.core.clips).toEqual([...CORE_COMPANION_CLIPS]);

    const core = await readAndValidateGlb(path.join(dir, 'model.glb'));
    expect(core.validation.issues.numErrors).toBe(0);
    expect(core.validation.issues.numWarnings).toBe(0);
    expect(core.gzipBytes).toBeLessThanOrEqual(550_000);
    expect(core.doc.getRoot().listAnimations().map((a) => a.getName()).sort()).toEqual(
      [...CORE_COMPANION_CLIPS].sort(),
    );
    const meshNode = core.doc.getRoot().listNodes().find((n) => n.getName() === 'Bear_fixed_outfit');
    expect(meshNode?.getMesh()).toBeTruthy();
    const morphNames = meshNode!.getMesh()!.listPrimitives()[0].listTargets().map((t) => t.getName());
    expect(morphNames).toEqual(['jaw_open', 'fist_left', 'fist_right']);

    const seenClips = new Set(core.doc.getRoot().listAnimations().map((a) => a.getName()));
    for (const packId of COMPANION_ANIMATION_PACK_IDS) {
      const packPath = path.join(dir, `anim-${packId}.glb`);
      const pack = await readAndValidateGlb(packPath);
      expect(pack.validation.issues.numErrors).toBe(0);
      expect(pack.validation.issues.numWarnings).toBe(0);
      expect(pack.gzipBytes).toBeLessThanOrEqual(220_000);
      expect(pack.doc.getRoot().listMeshes()).toHaveLength(0);
      expect(pack.doc.getRoot().listTextures()).toHaveLength(0);
      expect(pack.doc.getRoot().listMaterials()).toHaveLength(0);
      expect(pack.doc.getRoot().listSkins()).toHaveLength(0);
      expect(pack.doc.getRoot().listExtensionsUsed()).toHaveLength(0);

      const nodeNames = new Set(pack.doc.getRoot().listNodes().map((n) => n.getName()));
      for (const bone of BEAR_GENERATED_BONES) {
        expect(nodeNames.has(bone)).toBe(true);
      }

      const anims = pack.doc.getRoot().listAnimations();
      expect(anims.map((a) => a.getName()).sort()).toEqual([...COMPANION_ANIMATION_PACK_CLIPS[packId]].sort());

      const uniqueTimeAccessors = new Set();
      for (const anim of anims) {
        seenClips.add(anim.getName());
        for (const sampler of anim.listSamplers()) {
          expect(sampler.getInput()?.getComponentType()).toBe(FLOAT32_COMPONENT_TYPE);
          expect(sampler.getOutput()?.getComponentType()).toBe(FLOAT32_COMPONENT_TYPE);
          uniqueTimeAccessors.add(sampler.getInput());
        }
      }
      expect(uniqueTimeAccessors.size).toBe(1);
    }

    expect(seenClips.size).toBe(COMPANION_CLIP_NAMES.length);
    expect([...seenClips].sort()).toEqual([...COMPANION_CLIP_NAMES].sort());
  });

  it('rejects missing clips and reports budget failures cleanly', async () => {
    const missingDir = makeTempDir('split-missing-');
    const missingGlb = path.join(missingDir, 'incomplete.glb');
    await createSyntheticBearGlb(missingGlb, { clips: ['celebrate', 'idle'] });
    await expect(splitBearAnimationPacks({ inputGlb: missingGlb, outputDir: missingDir })).rejects.toThrow(
      /missing.*clip/i,
    );

    const budgetDir = makeTempDir('split-budget-');
    const budgetGlb = path.join(budgetDir, 'full.glb');
    await createSyntheticBearGlb(budgetGlb);
    const report = await splitBearAnimationPacks({
      inputGlb: budgetGlb,
      outputDir: budgetDir,
      maxCoreGzipBytes: 100,
      maxPackGzipBytes: 100,
    });
    expect(report.status).toBe('failed');
    expect(report.failures.length).toBeGreaterThanOrEqual(4);
  });

  it.runIf(fs.existsSync(CELEBRATION_V10_MODEL))(
    'splits celebration-v10/web-v1/model.glb within byte/gzip budgets and 0 glTF errors/warnings',
    async () => {
      const outDir = makeTempDir('split-v10-');
      const report = await splitBearAnimationPacks({
        inputGlb: CELEBRATION_V10_MODEL,
        outputDir: outDir,
      });

      expect(report.status).toBe('passed');
      expect(report.failures).toEqual([]);

      const core = await readAndValidateGlb(path.join(outDir, 'model.glb'));
      expect(core.validation.issues.numErrors).toBe(0);
      expect(core.validation.issues.numWarnings).toBe(0);
      expect(core.gzipBytes).toBeLessThanOrEqual(550_000);
      expect(core.doc.getRoot().listAnimations().map((a) => a.getName()).sort()).toEqual(
        [...CORE_COMPANION_CLIPS].sort(),
      );

      const bearNode = core.doc.getRoot().listNodes().find((n) => n.getName() === 'Bear_fixed_outfit');
      expect(bearNode?.getMesh()).toBeTruthy();
      const targetNames = bearNode!.getMesh()!.listPrimitives()[0].listTargets().map((t) => t.getName());
      expect(targetNames).toEqual(['jaw_open', 'fist_left', 'fist_right']);

      const allClips = new Set<string>(core.doc.getRoot().listAnimations().map((a) => a.getName()));
      const loader = new GLTFLoader();

      for (const packId of COMPANION_ANIMATION_PACK_IDS) {
        const packPath = path.join(outDir, `anim-${packId}.glb`);
        const pack = await readAndValidateGlb(packPath);
        expect(pack.validation.issues.numErrors).toBe(0);
        expect(pack.validation.issues.numWarnings).toBe(0);
        expect(pack.gzipBytes).toBeLessThanOrEqual(220_000);
        expect(pack.doc.getRoot().listMeshes()).toHaveLength(0);
        expect(pack.doc.getRoot().listTextures()).toHaveLength(0);
        expect(pack.doc.getRoot().listMaterials()).toHaveLength(0);
        expect(pack.doc.getRoot().listSkins()).toHaveLength(0);

        const nodeNames = new Set(pack.doc.getRoot().listNodes().map((n) => n.getName()));
        for (const bone of BEAR_GENERATED_BONES) {
          expect(nodeNames.has(bone)).toBe(true);
        }

        const anims = pack.doc.getRoot().listAnimations();
        expect(anims.map((a) => a.getName()).sort()).toEqual([...COMPANION_ANIMATION_PACK_CLIPS[packId]].sort());
        for (const anim of anims) {
          allClips.add(anim.getName());
          for (const sampler of anim.listSamplers()) {
            expect(sampler.getInput()?.getComponentType()).toBe(FLOAT32_COMPONENT_TYPE);
            expect(sampler.getOutput()?.getComponentType()).toBe(FLOAT32_COMPONENT_TYPE);
          }
        }

        const parsed = await loader.parseAsync(
          pack.bytes.buffer.slice(pack.bytes.byteOffset, pack.bytes.byteOffset + pack.bytes.byteLength),
          '',
        );
        expect(parsed.animations.map((a) => a.name).sort()).toEqual(
          [...COMPANION_ANIMATION_PACK_CLIPS[packId]].sort(),
        );
      }

      expect(allClips.size).toBe(35);
      expect([...allClips].sort()).toEqual([...COMPANION_CLIP_NAMES].sort());

      const manifest = JSON.parse(fs.readFileSync(path.join(outDir, 'packs-manifest.json'), 'utf8'));
      expect(manifest.core.sha256).toBe(sha256(core.bytes));
      expect(manifest.totalGzipBytes).toBe(
        manifest.core.gzipBytes
        + manifest.packs.prompts.gzipBytes
        + manifest.packs.games.gzipBytes
        + manifest.packs.rewards.gzipBytes,
      );
    },
  );
});

describe('optimize_generated_bear.mjs --split-packs', () => {
  it('parses --split-packs variants cleanly and rejects invalid values', () => {
    expect(parseCliArgs(['--input', 'in.glb', '--output-dir', 'out']).splitPacks).toBe(false);
    expect(parseCliArgs(['--input', 'in.glb', '--output-dir', 'out', '--split-packs=false']).splitPacks).toBe(false);
    expect(parseCliArgs(['--input', 'in.glb', '--output-dir', 'out', '--split-packs']).splitPacks).toBe(true);
    expect(parseCliArgs(['--input', 'in.glb', '--output-dir', 'out', '--split-packs=true']).splitPacks).toBe(true);
    expect(() => parseCliArgs(['--input', 'in.glb', '--output-dir', 'out', '--split-packs=maybe'])).toThrow(/Invalid --split-packs/);
  });

  it('preserves monolithic output when --split-packs=false and writes split packs when --split-packs is passed', async () => {
    const workRoot = makeTempDir('opt-split-cli-');
    const sourceGlb = path.join(workRoot, 'source.glb');
    await createSyntheticBearGlb(sourceGlb, { webp: false, quantized: false });

    const monoDir = path.join(workRoot, 'mono');
    const splitDir = path.join(workRoot, 'split');
    await Promise.all([
      execFileAsync(
        process.execPath,
        [OPTIMIZER_SCRIPT, '--input', sourceGlb, '--output-dir', monoDir, '--split-packs=false'],
        { cwd: REPO_ROOT },
      ),
      execFileAsync(
        process.execPath,
        [OPTIMIZER_SCRIPT, '--input', sourceGlb, '--output-dir', splitDir, '--split-packs'],
        { cwd: REPO_ROOT },
      ),
    ]);

    const monoReport = JSON.parse(fs.readFileSync(path.join(monoDir, 'optimization-report.json'), 'utf8'));
    expect(monoReport.status).toBe('passed');
    expect(monoReport.animationPacks).toBeUndefined();
    expect(fs.existsSync(path.join(monoDir, 'packs-manifest.json'))).toBe(false);
    expect(fs.existsSync(path.join(monoDir, 'anim-prompts.glb'))).toBe(false);

    const splitReport = JSON.parse(fs.readFileSync(path.join(splitDir, 'optimization-report.json'), 'utf8'));
    expect(splitReport.status).toBe('passed');
    expect(splitReport.split_packs).toBe(true);
    expect(splitReport.max_gzip_bytes).toBe(550_000);
    expect(splitReport.errors).toBe(0);
    expect(splitReport.warnings).toBe(0);
    expect(fs.existsSync(path.join(splitDir, 'monolith.glb'))).toBe(true);
    expect(fs.existsSync(path.join(splitDir, 'packs-manifest.json'))).toBe(true);
    for (const packId of COMPANION_ANIMATION_PACK_IDS) {
      expect(splitReport.animationPacks[packId]).toMatchObject({
        file: `anim-${packId}.glb`,
        path: path.posix.join(splitDir.split(path.sep).join('/'), `anim-${packId}.glb`),
        clips: [...COMPANION_ANIMATION_PACK_CLIPS[packId]],
      });
      expect(splitReport.animationPacks[packId].sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(splitReport.animationPacks[packId].gzipBytes).toBeLessThanOrEqual(220_000);
    }
    const coreBytes = fs.readFileSync(path.join(splitDir, 'model.glb'));
    expect(splitReport.glb_sha256).toBe(sha256(coreBytes));
    expect(splitReport.bytes).toBe(coreBytes.length);
  }, 30_000);
});
