#!/usr/bin/env node
/**
 * Parallel & tiered Blender verification runner for generated bear companions.
 *
 * Run inside a single outer `python3 tools/avatar/blender_queue.py -- node tools/avatar/verify_bear_pipeline.mjs ...`
 * call; spawns read-only Blender subprocesses directly (never nests blender_queue.py).
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  mergeClearanceShardReports,
  mergeParityShardReports,
  partitionClips,
} from './bearBuildCache.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const PARITY_SCRIPT = path.join(REPO_ROOT, 'tools/blender/catalog/verify_generated_bear_motion.py');
const CLEARANCE_SCRIPT = path.join(REPO_ROOT, 'tools/blender/catalog/audit_generated_bear_clearance.py');
const MAC_BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender';

function isExecutableFile(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    fs.accessSync(filePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function findOnPath(command) {
  if (command.includes(path.sep)) {
    return isExecutableFile(command) ? command : null;
  }
  const pathEnv = process.env.PATH ?? '';
  for (const dir of pathEnv.split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, command);
    if (isExecutableFile(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function resolveBlenderExecutable(env = process.env) {
  const override = env.BLENDER_BIN;
  if (override !== undefined) {
    const candidate = findOnPath(override);
    if (!candidate) {
      throw new Error('BLENDER_BIN must name an executable path or command');
    }
    return candidate;
  }
  if (isExecutableFile(MAC_BLENDER)) {
    return MAC_BLENDER;
  }
  const onPath = findOnPath('blender');
  if (onPath) {
    return onPath;
  }
  const localBlender = path.join(os.homedir(), '.local/bin/blender');
  if (isExecutableFile(localBlender)) {
    return localBlender;
  }
  throw new Error('Blender not found; set BLENDER_BIN to its executable');
}

function parseArgs(argv) {
  const options = {
    blend: null,
    glb: null,
    samples: null,
    parityReport: null,
    clearanceReport: null,
    mode: 'release',
    clips: '',
    workers: null,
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
      case '--blend':
        options.blend = nextValue();
        break;
      case '--glb':
        options.glb = nextValue();
        break;
      case '--samples':
        options.samples = nextValue();
        break;
      case '--parity-report':
        options.parityReport = nextValue();
        break;
      case '--clearance-report':
        options.clearanceReport = nextValue();
        break;
      case '--mode':
        options.mode = nextValue();
        break;
      case '--clips':
        options.clips = nextValue();
        break;
      case '--workers':
        options.workers = Number(nextValue());
        break;
      case '--help':
        console.log(
          'Usage: node tools/avatar/verify_bear_pipeline.mjs \\\n'
          + '  --blend <path> --glb <path> --samples <path> \\\n'
          + '  --parity-report <path> --clearance-report <path> \\\n'
          + '  [--mode=release|fast] [--clips=<csv>] [--workers=<n>]',
        );
        process.exit(0);
        break;
      default:
        throw new Error(`Unknown option: ${key}`);
    }
  }

  for (const [flag, value] of [
    ['--blend', options.blend],
    ['--glb', options.glb],
    ['--samples', options.samples],
    ['--parity-report', options.parityReport],
    ['--clearance-report', options.clearanceReport],
  ]) {
    if (!value) {
      throw new Error(`Missing required option: ${flag}`);
    }
  }

  if (options.mode !== 'release' && options.mode !== 'fast') {
    throw new Error(`Invalid --mode "${options.mode}" (expected "release" or "fast")`);
  }

  const defaultWorkers = Math.max(1, Math.min(4, os.availableParallelism()));
  const workers = options.workers === null ? defaultWorkers : options.workers;
  if (!Number.isInteger(workers) || workers < 1) {
    throw new Error(`--workers must be a positive integer, received ${options.workers}`);
  }
  options.workers = workers;

  return options;
}

function runBlenderPool(blenderBin, jobs, concurrency) {
  return new Promise((resolve, reject) => {
    const activeChildren = new Set();
    let nextIndex = 0;
    let completed = 0;
    let firstError = null;

    const killActive = () => {
      for (const child of activeChildren) {
        try {
          child.kill('SIGTERM');
        } catch {
          // Process already exited.
        }
      }
    };

    const onSignal = (signal) => {
      if (!firstError) {
        firstError = new Error(`Verification interrupted by ${signal}`);
      }
      killActive();
    };
    process.on('SIGINT', onSignal);
    process.on('SIGTERM', onSignal);

    const cleanupSignals = () => {
      process.off('SIGINT', onSignal);
      process.off('SIGTERM', onSignal);
    };

    const finishIfDone = () => {
      if (activeChildren.size === 0 && (firstError || completed === jobs.length)) {
        cleanupSignals();
        if (firstError) {
          reject(firstError);
        } else {
          resolve();
        }
      }
    };

    const launchNext = () => {
      while (!firstError && activeChildren.size < concurrency && nextIndex < jobs.length) {
        const job = jobs[nextIndex];
        nextIndex += 1;
        const args = [
          '--background',
          '--factory-startup',
          '--python-exit-code',
          '1',
          '--python',
          job.script,
          '--',
          ...job.scriptArgs,
        ];
        const child = spawn(blenderBin, args, {
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        activeChildren.add(child);

        let stderrBuf = '';
        let stdoutBuf = '';
        child.stdout.on('data', (chunk) => {
          stdoutBuf = (stdoutBuf + chunk.toString('utf8')).slice(-4000);
        });
        child.stderr.on('data', (chunk) => {
          stderrBuf = (stderrBuf + chunk.toString('utf8')).slice(-4000);
        });

        child.on('error', (error) => {
          activeChildren.delete(child);
          if (!firstError) {
            firstError = new Error(`Failed to spawn Blender for ${job.label}: ${error.message}`);
            killActive();
          }
          finishIfDone();
        });

        child.on('close', (code, signal) => {
          activeChildren.delete(child);
          if (code === 0 && !signal) {
            completed += 1;
            launchNext();
          } else if (!firstError) {
            const detail = (stderrBuf.trim() || stdoutBuf.trim() || 'no output').slice(-1000);
            firstError = new Error(
              `Blender worker "${job.label}" failed (exit=${code ?? 'null'}, signal=${signal ?? 'none'}): ${detail}`,
            );
            killActive();
          }
          finishIfDone();
        });
      }
      finishIfDone();
    };

    launchNext();
  });
}

async function main() {
  const startedAt = Date.now();
  const options = parseArgs(process.argv.slice(2));
  const blenderBin = resolveBlenderExecutable();
  const substeps = options.mode === 'fast' ? 1 : 4;

  const samples = JSON.parse(fs.readFileSync(options.samples, 'utf8'));
  const availableClips = Array.isArray(samples.clips) && samples.clips.length > 0
    ? samples.clips.map((entry) => entry.clip)
    : [samples.clip ?? 'celebrate'];

  let selectedClips = availableClips;
  if (options.clips) {
    const requested = options.clips
      .split(',')
      .map((name) => name.trim())
      .filter(Boolean);
    const availableSet = new Set(availableClips);
    const unknown = requested.filter((name) => !availableSet.has(name));
    if (unknown.length > 0) {
      throw new Error(`Unknown clip(s) requested via --clips: ${unknown.join(', ')}`);
    }
    selectedClips = requested;
  }

  const shards = partitionClips(selectedClips, options.workers);
  if (shards.length === 0) {
    throw new Error('No clips selected for verification');
  }
  if (options.mode === 'release' && !selectedClips.includes('celebrate')) {
    throw new Error('Release verification requires the "celebrate" clip');
  }

  const requireCelebrate = options.mode === 'release' || selectedClips.includes('celebrate');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bear-verify-shards-'));

  try {
    const parityShardPaths = [];
    const clearanceShardPaths = [];
    const jobs = [];

    shards.forEach((shardClips, index) => {
      const clipCsv = shardClips.join(',');
      const parityOut = path.join(tmpDir, `parity-shard-${index}.json`);
      const clearanceOut = path.join(tmpDir, `clearance-shard-${index}.json`);
      parityShardPaths.push(parityOut);
      clearanceShardPaths.push(clearanceOut);

      jobs.push({
        label: `parity[${index}] (${shardClips.length} clips)`,
        script: PARITY_SCRIPT,
        scriptArgs: [
          '--blend', options.blend,
          '--glb', options.glb,
          '--samples', options.samples,
          '--report', parityOut,
          '--clips', clipCsv,
          '--substeps', String(substeps),
        ],
      });
      jobs.push({
        label: `clearance[${index}] (${shardClips.length} clips)`,
        script: CLEARANCE_SCRIPT,
        scriptArgs: [
          '--blend', options.blend,
          '--report', clearanceOut,
          '--clips', clipCsv,
          '--substeps', String(substeps),
        ],
      });
    });

    await runBlenderPool(blenderBin, jobs, options.workers);

    const parityShards = parityShardPaths.map((p) => JSON.parse(fs.readFileSync(p, 'utf8')));
    const clearanceShards = clearanceShardPaths.map((p) => JSON.parse(fs.readFileSync(p, 'utf8')));

    const parityReport = mergeParityShardReports(parityShards, { requireCelebrate });
    const clearanceReport = mergeClearanceShardReports(clearanceShards, { requireCelebrate });

    fs.mkdirSync(path.dirname(path.resolve(options.parityReport)), { recursive: true });
    fs.writeFileSync(options.parityReport, `${JSON.stringify(parityReport, null, 2)}\n`, 'utf8');

    fs.mkdirSync(path.dirname(path.resolve(options.clearanceReport)), { recursive: true });
    fs.writeFileSync(options.clearanceReport, `${JSON.stringify(clearanceReport, null, 2)}\n`, 'utf8');

    const summary = {
      mode: options.mode,
      substeps,
      workers: options.workers,
      shards: shards.length,
      clip_count: parityReport.clips.length,
      duration_ms: Date.now() - startedAt,
      parity: {
        status: parityReport.status,
        frame_count: parityReport.frame_count,
        total_sampled_frames: parityReport.total_sampled_frames,
        maximum_vertex_error_m: parityReport.maximum_vertex_error_m,
        minimum_floor_m: parityReport.minimum_floor_m,
      },
      clearance: {
        status: clearanceReport.status,
        frame_count: clearanceReport.frame_count,
        total_sampled_frames: clearanceReport.total_sampled_frames,
        source_bind_contacts: clearanceReport.source_bind_contacts,
        maximum_new_arm_torso_leg_pairs: clearanceReport.maximum_new_arm_torso_leg_pairs,
        maximum_new_arm_head_pairs: clearanceReport.maximum_new_arm_head_pairs,
        maximum_total_contacts: clearanceReport.maximum_total_contacts,
      },
    };
    console.log(JSON.stringify(summary, null, 2));

    if (parityReport.status !== 'passed' || clearanceReport.status !== 'passed') {
      throw new Error(
        `Bear verification failed (parity=${parityReport.status}, clearance=${clearanceReport.status})`,
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((error) => {
    console.error(error?.message ?? String(error));
    process.exitCode = 1;
  });
}
