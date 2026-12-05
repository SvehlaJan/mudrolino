#!/usr/bin/env node
/**
 * Canonical incremental bear revision build orchestrator.
 *
 * Writes all revision artifacts strictly under
 * `assets/avatar/catalog-a/companions/bear-v2/revisions/<revision>/` and shares
 * the content-addressed base bake cache under
 * `assets/avatar/catalog-a/companions/bear-v2/cache/base-baked/`.
 *
 * Wraps live runs under a single outer `tools/avatar/blender_queue.py` lock
 * when `TEO_LEARN_BLENDER_QUEUE_ACTIVE` is unset (never nesting the queue).
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeBaseBakeKey, isBaseBakeFresh } from './bearBuildCache.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');

export const REVISION_NAME_RE = /^[a-z0-9][a-z0-9-]*$/;
const BLENDER_QUEUE_ACTIVE_ENV = 'TEO_LEARN_BLENDER_QUEUE_ACTIVE';

const BEAR_ROOT = 'assets/avatar/catalog-a/companions/bear-v2';
const REVISIONS_ROOT = `${BEAR_ROOT}/revisions`;
const SOURCE_GLB_REL = `${REVISIONS_ROOT}/meshy-rig-v1/rigged.glb`;
const DESIGN_REL = `${BEAR_ROOT}/motion-design.json`;
const BASE_CACHE_DIR_REL = `${BEAR_ROOT}/cache/base-baked`;

const COMMON_PY_REL = 'tools/blender/catalog/bear_companion_common.py';
const BASE_BUILDER_REL = 'tools/blender/catalog/build_bear_base.py';
const MOTION_BUILDER_REL = 'tools/blender/catalog/build_generated_bear_celebration.py';
const STILL_RENDERER_REL = 'tools/blender/catalog/render_bear_still.py';
const REVIEW_GRID_RENDERER_REL = 'tools/blender/catalog/render_clip_review_grid.py';

const BLENDER_CLI_REL = 'tools/avatar/blender_cli.py';
const BLENDER_QUEUE_REL = 'tools/avatar/blender_queue.py';
const OPTIMIZER_REL = 'tools/avatar/optimize_generated_bear.mjs';
const RUNTIME_SAMPLER_REL = 'tools/avatar/sample_generated_bear_runtime.mjs';
const PIPELINE_VERIFIER_REL = 'tools/avatar/verify_bear_pipeline.mjs';
const QUALITY_AUDITOR_REL = 'tools/avatar/audit_bear_animation_quality.mjs';

const GENERATED_BONES = [
  'Head',
  'Hips',
  'LeftArm',
  'LeftFoot',
  'LeftForeArm',
  'LeftHand',
  'LeftLeg',
  'LeftShoulder',
  'LeftToeBase',
  'LeftUpLeg',
  'RightArm',
  'RightFoot',
  'RightForeArm',
  'RightHand',
  'RightLeg',
  'RightShoulder',
  'RightToeBase',
  'RightUpLeg',
  'Spine',
  'Spine01',
  'Spine02',
  'head_end',
  'headfront',
  'neck',
];

const STILL_WIDTH = 352;
const STILL_HEIGHT = 400;
const STILL_CAMERA_DISTANCE = 5.85;
const REVIEW_GRID_SAMPLES = 8;
const REVIEW_GRID_WIDTH = 320;

function sha256File(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Required input file not found: ${filePath}`);
  }
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

export function validateRevisionName(value, flag = '--revision') {
  if (typeof value !== 'string' || !REVISION_NAME_RE.test(value)) {
    throw new Error(
      `Invalid ${flag} "${value ?? ''}": must match ${REVISION_NAME_RE} (lowercase alphanumeric and hyphens only)`,
    );
  }
  return value;
}

function parseClipList(raw) {
  const clips = [];
  const seen = new Set();
  for (const part of raw.split(',')) {
    const name = part.trim();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    clips.push(name);
  }
  if (clips.length === 0) {
    throw new Error('Invalid --clips: provide at least one comma-separated clip name');
  }
  return clips;
}

export function parseArgs(argv) {
  const options = {
    revision: null,
    mode: 'fast',
    clips: [],
    patchFrom: null,
    workers: null,
    splitPacks: false,
    dryRun: false,
    help: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
    const eqIndex = arg.indexOf('=');
    const key = eqIndex === -1 ? arg : arg.slice(0, eqIndex);
    const nextValue = () => {
      if (eqIndex !== -1) return arg.slice(eqIndex + 1);
      if (i + 1 >= argv.length) {
        throw new Error(`Missing value for ${key}`);
      }
      i += 1;
      return argv[i];
    };

    switch (key) {
      case '--revision':
        options.revision = nextValue();
        break;
      case '--mode':
        options.mode = nextValue();
        break;
      case '--clips':
        options.clips = parseClipList(nextValue());
        break;
      case '--patch-from':
        options.patchFrom = nextValue();
        break;
      case '--workers': {
        const raw = nextValue();
        if (!/^\d+$/.test(raw) || Number(raw) < 1) {
          throw new Error(`--workers must be a positive integer, received "${raw}"`);
        }
        options.workers = Number(raw);
        break;
      }
      case '--split-packs':
        if (eqIndex === -1) {
          options.splitPacks = true;
        } else {
          const raw = arg.slice(eqIndex + 1);
          if (raw === 'true') {
            options.splitPacks = true;
          } else if (raw === 'false') {
            options.splitPacks = false;
          } else {
            throw new Error(`Invalid --split-packs value "${raw}" (expected true or false)`);
          }
        }
        break;
      case '--dry-run':
        if (eqIndex !== -1) {
          throw new Error('--dry-run does not take a value');
        }
        options.dryRun = true;
        break;
      case '--help':
        options.help = true;
        return options;
      default:
        throw new Error(`Unknown option: ${key}`);
    }
  }

  if (options.revision === null) {
    throw new Error('Missing required option: --revision');
  }
  validateRevisionName(options.revision, '--revision');

  if (options.mode !== 'fast' && options.mode !== 'release') {
    throw new Error(`Invalid --mode "${options.mode}" (expected "fast" or "release")`);
  }

  if (options.patchFrom !== null) {
    validateRevisionName(options.patchFrom, '--patch-from');
    if (options.patchFrom === options.revision) {
      throw new Error('--patch-from must differ from --revision');
    }
    if (options.clips.length === 0) {
      throw new Error('--patch-from requires --clips');
    }
  }

  const defaultWorkers = Math.max(1, Math.min(4, os.availableParallelism()));
  options.workers = options.workers === null ? defaultWorkers : options.workers;

  return options;
}

function assertCanonicalRevisionPath(filePath, revisionDir) {
  if (
    typeof filePath !== 'string'
    || !filePath.startsWith(`${revisionDir}/`)
    || filePath.includes('\\')
    || path.posix.normalize(filePath) !== filePath
  ) {
    throw new Error(`Non-canonical revision output path: ${filePath}`);
  }
  return filePath;
}

/**
 * @param {{
 *   revision: string,
 *   mode?: 'fast' | 'release',
 *   clips?: string[],
 *   patchFrom?: string | null,
 *   workers?: number | null,
 *   splitPacks?: boolean,
 *   dryRun?: boolean,
 * }} options
 * @param {{
 *   repoRoot?: string,
 *   env?: NodeJS.ProcessEnv,
 *   cacheDirOverride?: string | null,
 * }} [context]
 */
export function buildRevisionPlan(
  options,
  { repoRoot = REPO_ROOT, env = process.env, cacheDirOverride = null } = {},
) {
  const revision = validateRevisionName(options.revision, '--revision');
  const mode = options.mode ?? 'fast';
  if (mode !== 'fast' && mode !== 'release') {
    throw new Error(`Invalid --mode "${mode}" (expected "fast" or "release")`);
  }
  const patchFrom = options.patchFrom ?? null;
  const requestedClips = Array.isArray(options.clips) ? [...options.clips] : [];
  if (patchFrom !== null) {
    validateRevisionName(patchFrom, '--patch-from');
    if (patchFrom === revision) {
      throw new Error('--patch-from must differ from --revision');
    }
    if (requestedClips.length === 0) {
      throw new Error('--patch-from requires --clips');
    }
  }
  const workers = options.workers ?? Math.max(1, Math.min(4, os.availableParallelism()));
  if (!Number.isInteger(workers) || workers < 1) {
    throw new Error(`--workers must be a positive integer, received ${workers}`);
  }
  const splitPacks = Boolean(options.splitPacks);

  const designAbs = path.join(repoRoot, DESIGN_REL);
  const design = JSON.parse(fs.readFileSync(designAbs, 'utf8'));
  const allDesignClips = Object.keys(design.clips ?? {});
  if (allDesignClips.length === 0) {
    throw new Error(`No clips defined in ${DESIGN_REL}`);
  }
  const designClipSet = new Set(allDesignClips);
  const unknownClips = requestedClips.filter((name) => !designClipSet.has(name));
  if (unknownClips.length > 0) {
    throw new Error(`Unknown clip(s) in --clips: ${unknownClips.join(', ')}`);
  }

  if (mode === 'release' && !patchFrom && requestedClips.length > 0 && !requestedClips.includes('celebrate')) {
    throw new Error(
      'Release mode requires the "celebrate" clip (or use --patch-from to patch a clip inside a full revision)',
    );
  }

  const decimateRatio = Number(design.decimateRatio ?? 0.28);
  const cacheKey = computeBaseBakeKey({
    sourceGlbSha256: sha256File(path.join(repoRoot, SOURCE_GLB_REL)),
    commonPySha256: sha256File(path.join(repoRoot, COMMON_PY_REL)),
    baseBuilderSha256: sha256File(path.join(repoRoot, BASE_BUILDER_REL)),
    decimateRatio,
  });

  const cacheDirAbs = cacheDirOverride ?? path.join(repoRoot, BASE_CACHE_DIR_REL);
  const baseBlendRel = `${BASE_CACHE_DIR_REL}/base-baked.blend`;
  const baseReportRel = `${BASE_CACHE_DIR_REL}/base-baked-report.json`;
  const baseCacheFresh = isBaseBakeFresh(path.join(cacheDirAbs, 'base-baked-report.json'), cacheKey);

  const revisionDir = `${REVISIONS_ROOT}/${revision}`;
  const patchBlendRel = patchFrom ? `${REVISIONS_ROOT}/${patchFrom}/celebration.blend` : null;

  const outputs = {
    blend: assertCanonicalRevisionPath(`${revisionDir}/celebration.blend`, revisionDir),
    exportedGlb: assertCanonicalRevisionPath(`${revisionDir}/celebration.glb`, revisionDir),
    celebrationReport: assertCanonicalRevisionPath(`${revisionDir}/celebration-report.json`, revisionDir),
    webDir: assertCanonicalRevisionPath(`${revisionDir}/web-v1`, revisionDir),
    optimizedGlb: assertCanonicalRevisionPath(`${revisionDir}/web-v1/model.glb`, revisionDir),
    optimizationReport: assertCanonicalRevisionPath(`${revisionDir}/web-v1/optimization-report.json`, revisionDir),
    ...(splitPacks
      ? {
          monolithGlb: assertCanonicalRevisionPath(`${revisionDir}/web-v1/monolith.glb`, revisionDir),
          packsManifest: assertCanonicalRevisionPath(`${revisionDir}/web-v1/packs-manifest.json`, revisionDir),
        }
      : {}),
    runtimeContract: assertCanonicalRevisionPath(`${revisionDir}/web-v1/runtime-contract.json`, revisionDir),
    runtimeSamplesDir: assertCanonicalRevisionPath(`${revisionDir}/web-v1/runtime-samples`, revisionDir),
    runtimeSamples: assertCanonicalRevisionPath(`${revisionDir}/web-v1/runtime-samples/samples.json`, revisionDir),
    parityReport: assertCanonicalRevisionPath(`${revisionDir}/native-runtime-parity.json`, revisionDir),
    clearanceReport: assertCanonicalRevisionPath(`${revisionDir}/arm-clearance-audit.json`, revisionDir),
    animationQualityReport: assertCanonicalRevisionPath(`${revisionDir}/animation-quality-audit.json`, revisionDir),
    ...(mode === 'release'
      ? {
          stillDir: assertCanonicalRevisionPath(`${revisionDir}/still-v1`, revisionDir),
          stillImage: assertCanonicalRevisionPath(`${revisionDir}/still-v1/bear-still.png`, revisionDir),
          stillReport: assertCanonicalRevisionPath(`${revisionDir}/still-v1/still-report.json`, revisionDir),
        }
      : {
          reviewGridDir: assertCanonicalRevisionPath(`${revisionDir}/review-grid`, revisionDir),
          reviewGridReport: assertCanonicalRevisionPath(`${revisionDir}/review-grid/review-grid-report.json`, revisionDir),
        }),
  };

  // Runtime sampling & Blender verifiers require `celebrate` to exist in the .blend/.glb.
  // When patching an existing full revision, `celebrate` is already present in --patch-blend;
  // when building fresh from --base-blend with a subset, include `celebrate` automatically.
  let motionBuildClips = null;
  if (patchFrom) {
    motionBuildClips = [...requestedClips];
  } else if (requestedClips.length > 0) {
    motionBuildClips = requestedClips.includes('celebrate')
      ? [...requestedClips]
      : ['celebrate', ...requestedClips];
  }

  // In release mode with --patch-from, verify all clips at 120Hz so release proof is complete.
  const verifyClips = mode === 'release' && patchFrom
    ? null
    : requestedClips.length > 0
      ? [...requestedClips]
      : null;

  const reviewGridClips = requestedClips.length > 0 ? [...requestedClips] : [...allDesignClips];

  const steps = [];

  if (!patchFrom && !baseCacheFresh) {
    steps.push({
      id: 'build-base',
      usesBlender: true,
      command: [
        'python3',
        BLENDER_CLI_REL,
        BASE_BUILDER_REL,
        '--glb',
        SOURCE_GLB_REL,
        '--design',
        DESIGN_REL,
        '--output-dir',
        BASE_CACHE_DIR_REL,
      ],
      outputs: [baseBlendRel, baseReportRel],
    });
  }

  const motionCmd = [
    'python3',
    BLENDER_CLI_REL,
    MOTION_BUILDER_REL,
    '--glb',
    SOURCE_GLB_REL,
    '--design',
    DESIGN_REL,
    '--output-dir',
    revisionDir,
    ...(patchBlendRel ? ['--patch-blend', patchBlendRel] : ['--base-blend', baseBlendRel]),
    ...(motionBuildClips ? ['--only-clips', motionBuildClips.join(',')] : []),
    ...(mode === 'fast' ? ['--skip-renders'] : []),
  ];
  steps.push({
    id: 'build-motion',
    usesBlender: true,
    command: motionCmd,
    outputs: [outputs.blend, outputs.exportedGlb, outputs.celebrationReport],
  });

  steps.push({
    id: 'optimize-glb',
    usesBlender: false,
    command: [
      'node',
      OPTIMIZER_REL,
      '--input',
      outputs.exportedGlb,
      '--output-dir',
      outputs.webDir,
      ...(splitPacks ? ['--split-packs'] : []),
    ],
    outputs: [
      outputs.optimizedGlb,
      outputs.optimizationReport,
      ...(splitPacks ? [outputs.monolithGlb, outputs.packsManifest] : []),
    ],
  });

  steps.push({
    id: 'bind-runtime-contract',
    kind: 'internal',
    usesBlender: false,
    command: null,
    outputs: [outputs.runtimeContract],
  });

  steps.push({
    id: 'sample-runtime',
    usesBlender: false,
    command: [
      'node',
      RUNTIME_SAMPLER_REL,
      '--glb',
      outputs.optimizedGlb,
      '--contract',
      outputs.runtimeContract,
      '--output-dir',
      outputs.runtimeSamplesDir,
    ],
    outputs: [outputs.runtimeSamples],
  });

  const verifyCmd = [
    'node',
    PIPELINE_VERIFIER_REL,
    '--blend',
    outputs.blend,
    '--glb',
    outputs.optimizedGlb,
    '--samples',
    outputs.runtimeSamples,
    '--parity-report',
    outputs.parityReport,
    '--clearance-report',
    outputs.clearanceReport,
    '--mode',
    mode,
    '--workers',
    String(workers),
    ...(verifyClips ? ['--clips', verifyClips.join(',')] : []),
  ];
  steps.push({
    id: 'verify-pipeline',
    usesBlender: true,
    command: verifyCmd,
    outputs: [outputs.parityReport, outputs.clearanceReport],
  });

  steps.push({
    id: 'audit-animation-quality',
    usesBlender: false,
    command: [
      'node',
      QUALITY_AUDITOR_REL,
      '--glb',
      splitPacks ? outputs.monolithGlb : outputs.optimizedGlb,
      '--output',
      outputs.animationQualityReport,
    ],
    outputs: [outputs.animationQualityReport],
  });

  if (mode === 'release') {
    steps.push({
      id: 'render-still',
      usesBlender: true,
      command: [
        'python3',
        BLENDER_CLI_REL,
        STILL_RENDERER_REL,
        '--blend',
        outputs.blend,
        '--output-dir',
        outputs.stillDir,
        '--width',
        String(STILL_WIDTH),
        '--height',
        String(STILL_HEIGHT),
        '--camera-distance',
        String(STILL_CAMERA_DISTANCE),
      ],
      outputs: [outputs.stillImage, outputs.stillReport],
    });
  } else {
    steps.push({
      id: 'render-review-grid',
      usesBlender: true,
      command: [
        'python3',
        BLENDER_CLI_REL,
        REVIEW_GRID_RENDERER_REL,
        '--blend',
        outputs.blend,
        '--clips',
        reviewGridClips.join(','),
        '--output-dir',
        outputs.reviewGridDir,
        '--samples',
        String(REVIEW_GRID_SAMPLES),
        '--width',
        String(REVIEW_GRID_WIDTH),
      ],
      outputs: [outputs.reviewGridReport],
    });
  }

  return {
    revision,
    mode,
    splitPacks,
    dryRun: Boolean(options.dryRun),
    workers,
    requestedClips,
    motionBuildClips: motionBuildClips ?? allDesignClips,
    verifyClips: verifyClips ?? allDesignClips,
    revisionDir,
    inputs: {
      sourceGlb: SOURCE_GLB_REL,
      design: DESIGN_REL,
      ...(patchBlendRel ? { patchBlend: patchBlendRel } : {}),
    },
    cache: {
      dir: BASE_CACHE_DIR_REL,
      blend: baseBlendRel,
      report: baseReportRel,
      key: cacheKey,
      fresh: baseCacheFresh,
      status: baseCacheFresh ? 'hit' : 'miss',
      skipped: Boolean(patchFrom),
    },
    blenderQueue: {
      wrapper: BLENDER_QUEUE_REL,
      active: Boolean(env[BLENDER_QUEUE_ACTIVE_ENV]),
      willWrapOuter: !env[BLENDER_QUEUE_ACTIVE_ENV],
    },
    outputs,
    steps,
  };
}

export function writeRuntimeContract({ repoRoot = REPO_ROOT, outputs }) {
  const glbAbs = path.join(repoRoot, outputs.optimizedGlb);
  const designAbs = path.join(repoRoot, DESIGN_REL);
  const celebrationReportAbs = path.join(repoRoot, outputs.celebrationReport);
  const contractAbs = path.join(repoRoot, outputs.runtimeContract);

  const glbSha256 = sha256File(glbAbs);
  const design = JSON.parse(fs.readFileSync(designAbs, 'utf8'));
  const designClips = design.clips ?? {};

  let clipNames = Object.keys(designClips);
  let boneNames = GENERATED_BONES;
  let meshNames = ['Bear_fixed_outfit'];

  if (fs.existsSync(celebrationReportAbs)) {
    const celebrationReport = JSON.parse(fs.readFileSync(celebrationReportAbs, 'utf8'));
    if (Array.isArray(celebrationReport.animations) && celebrationReport.animations.length > 0) {
      clipNames = celebrationReport.animations.map((item) => item.name).filter(Boolean);
    }
    if (Array.isArray(celebrationReport.bone_names) && celebrationReport.bone_names.length > 0) {
      boneNames = [...celebrationReport.bone_names].sort();
    }
    if (Array.isArray(celebrationReport.mesh_names) && celebrationReport.mesh_names.length > 0) {
      meshNames = [...celebrationReport.mesh_names];
    }
  }

  const clips = clipNames.map((name) => {
    const meta = designClips[name];
    const durationSeconds = Number(meta?.durationSeconds);
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
      throw new Error(`Missing valid durationSeconds for clip "${name}" in ${DESIGN_REL}`);
    }
    return {
      name,
      durationSeconds,
      minMotionM: 0.02,
    };
  });

  const contract = {
    glbSha256,
    boneNames,
    meshNames,
    clipName: 'celebrate',
    durationSeconds: 1.4,
    clips,
    maxTriangles: 20000,
    maxGzipBytes: 900000,
    minMotionM: 0.02,
    maxFloorPenetrationM: 0.005,
    stationaryRootBone: 'Hips',
  };

  fs.mkdirSync(path.dirname(contractAbs), { recursive: true });
  fs.writeFileSync(contractAbs, `${JSON.stringify(contract, null, 2)}\n`, 'utf8');
  return contract;
}

function runSubprocess(command, args, { cwd }) {
  return new Promise((resolve, reject) => {
    const executable = command === 'node' ? process.execPath : command;
    const child = spawn(executable, args, {
      cwd,
      stdio: 'inherit',
    });

    const forwardSignal = (signal) => {
      try {
        child.kill(signal);
      } catch {
        // Child already exited.
      }
    };
    process.on('SIGINT', forwardSignal);
    process.on('SIGTERM', forwardSignal);

    const cleanup = () => {
      process.off('SIGINT', forwardSignal);
      process.off('SIGTERM', forwardSignal);
    };

    child.on('error', (error) => {
      cleanup();
      reject(new Error(`Failed to spawn ${command}: ${error.message}`));
    });

    child.on('close', (code, signal) => {
      cleanup();
      if (signal) {
        reject(new Error(`Command "${command} ${args.join(' ')}" terminated by ${signal}`));
      } else if (code !== 0) {
        reject(new Error(`Command "${command} ${args.join(' ')}" exited with code ${code}`));
      } else {
        resolve();
      }
    });
  });
}

function printUsage() {
  console.log(
    'Usage: node tools/avatar/build_bear_revision.mjs \\\n'
    + '  --revision <name> [--mode=fast|release] [--clips=<csv>] \\\n'
    + '  [--patch-from=<prev-revision>] [--workers=<n>] [--split-packs] [--dry-run]',
  );
}

async function main() {
  const rawArgv = process.argv.slice(2);
  const options = parseArgs(rawArgv);
  if (options.help) {
    printUsage();
    return;
  }

  const plan = buildRevisionPlan(options);

  if (options.dryRun) {
    console.log(JSON.stringify(plan, null, 2));
    return;
  }

  // Fail fast before acquiring the Blender queue lock or creating cache files.
  const revisionDirAbs = path.join(REPO_ROOT, plan.revisionDir);
  if (fs.existsSync(revisionDirAbs) && fs.readdirSync(revisionDirAbs).length > 0) {
    throw new Error(`Preserve prior motion; choose a new revision directory (non-empty: ${plan.revisionDir})`);
  }
  if (plan.inputs.patchBlend) {
    const patchBlendAbs = path.join(REPO_ROOT, plan.inputs.patchBlend);
    if (!fs.existsSync(patchBlendAbs)) {
      throw new Error(`Patch source blend not found: ${plan.inputs.patchBlend}`);
    }
  }

  // Wrap the entire live run once under blender_queue.py without ever nesting.
  if (!process.env[BLENDER_QUEUE_ACTIVE_ENV]) {
    await runSubprocess(
      'python3',
      [BLENDER_QUEUE_REL, '--', process.execPath, __filename, ...rawArgv],
      { cwd: REPO_ROOT },
    );
    return;
  }

  const startedAt = Date.now();
  const completedSteps = [];

  for (const step of plan.steps) {
    const stepStart = Date.now();
    if (step.id === 'bind-runtime-contract') {
      writeRuntimeContract({ repoRoot: REPO_ROOT, outputs: plan.outputs });
    } else {
      await runSubprocess(step.command[0], step.command.slice(1), { cwd: REPO_ROOT });
    }
    completedSteps.push({
      id: step.id,
      duration_ms: Date.now() - stepStart,
    });
  }

  console.log(
    JSON.stringify(
      {
        status: 'passed',
        revision: plan.revision,
        mode: plan.mode,
        revisionDir: plan.revisionDir,
        cache: plan.cache,
        outputs: plan.outputs,
        steps: completedSteps,
        total_duration_ms: Date.now() - startedAt,
      },
      null,
      2,
    ),
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error) => {
    console.error(error?.message ?? String(error));
    process.exitCode = 1;
  });
}
