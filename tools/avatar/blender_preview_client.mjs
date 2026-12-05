#!/usr/bin/env node
/**
 * Typed JSON-RPC client for `tools/avatar/blender_preview_server.py` over a private Unix socket.
 *
 * Programmatic usage:
 *   import { requestBlenderPreview, defaultSocketPath } from './blender_preview_client.mjs';
 *   const res = await requestBlenderPreview(defaultSocketPath(), { cmd: 'ping' });
 *
 * CLI usage:
 *   node tools/avatar/blender_preview_client.mjs ping
 *   node tools/avatar/blender_preview_client.mjs inspect_pose --clip clap --frame 33
 *   node tools/avatar/blender_preview_client.mjs --json '{"cmd":"ping"}'
 */
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const MAX_REQUEST_BYTES = 1_048_576;

export const ALLOWED_COMMANDS = new Set([
  'ping',
  'inspect_pose',
  'test_ik_pose',
  'check_frame_clearance',
  'render_grid',
  'shutdown',
]);

export function defaultSocketPath() {
  const uid = typeof process.getuid === 'function' ? process.getuid() : 0;
  return path.join(os.tmpdir(), `mudrolino-blender-preview-${uid}.sock`);
}

/**
 * Send one newline-delimited JSON request to the Blender preview daemon and return parsed JSON.
 *
 * @param {string} socketPath
 * @param {Record<string, unknown>} payload
 * @param {{ timeoutMs?: number }} [options]
 * @returns {Promise<Record<string, any>>}
 */
export function requestBlenderPreview(socketPath, payload, options = {}) {
  const { timeoutMs = 30_000 } = options;

  if (typeof socketPath !== 'string' || socketPath.length === 0) {
    return Promise.reject(new Error('socketPath must be a non-empty string'));
  }
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) {
    return Promise.reject(new Error('payload must be a plain JSON object'));
  }

  let serialized;
  try {
    serialized = `${JSON.stringify(payload)}\n`;
  } catch (error) {
    return Promise.reject(error);
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    let deferredError = null;
    const chunks = [];

    const finishResolve = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      resolve(value);
    };

    const finishReject = (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      reject(error);
    };

    const tryResolveFromBuffer = (allowIncompleteLine) => {
      if (chunks.length === 0) return false;
      const buf = Buffer.concat(chunks);
      const newlineIdx = buf.indexOf(0x0a);
      if (newlineIdx === -1 && !allowIncompleteLine) return false;
      const rawLine = (newlineIdx === -1 ? buf : buf.subarray(0, newlineIdx)).toString('utf8').trim();
      if (!rawLine) return false;
      try {
        const parsed = JSON.parse(rawLine);
        finishResolve(parsed);
        return true;
      } catch (error) {
        finishReject(
          new Error(`Malformed JSON response from Blender preview daemon: ${error.message}`),
        );
        return true;
      }
    };

    const socket = net.createConnection({ path: socketPath });
    const timer = setTimeout(() => {
      finishReject(new Error(`Blender preview request timed out after ${timeoutMs} ms`));
    }, timeoutMs);

    socket.on('connect', () => {
      socket.write(serialized);
    });

    socket.on('data', (chunk) => {
      if (settled) return;
      chunks.push(chunk);
      tryResolveFromBuffer(false);
    });

    socket.on('error', (error) => {
      if (settled) return;
      // When the server rejects an oversized payload and closes early, the write side
      // may observe EPIPE/ECONNRESET right before the readable error JSON arrives.
      if (error.code === 'EPIPE' || error.code === 'ECONNRESET') {
        deferredError = error;
        return;
      }
      finishReject(error);
    });

    socket.on('end', () => {
      if (settled) return;
      if (!tryResolveFromBuffer(true)) {
        finishReject(
          deferredError ?? new Error('Blender preview daemon closed connection without a response'),
        );
      }
    });

    socket.on('close', () => {
      if (settled) return;
      if (!tryResolveFromBuffer(true)) {
        finishReject(
          deferredError ?? new Error('Blender preview daemon closed connection without a response'),
        );
      }
    });
  });
}

async function runCli(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      socket: { type: 'string' },
      'timeout-ms': { type: 'string' },
      cmd: { type: 'string' },
      json: { type: 'string' },
      clip: { type: 'string' },
      frame: { type: 'string' },
      'output-dir': { type: 'string' },
      samples: { type: 'string' },
      width: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help || (!values.json && !values.cmd && positionals.length === 0)) {
    console.log(
      [
        'Usage: node tools/avatar/blender_preview_client.mjs [COMMAND] [options]',
        '',
        'Commands: ping | inspect_pose | test_ik_pose | check_frame_clearance | render_grid | shutdown',
        'Options:',
        '  --socket <path>       Unix socket path (default: user temp socket)',
        '  --timeout-ms <ms>     Request timeout in ms (default: 30000)',
        '  --json <json>         Raw JSON request payload object',
        '  --clip <name>         Clip action name',
        '  --frame <number>      Frame index',
        '  --output-dir <path>   Output directory for render_grid',
        '  --samples <int>       Cycles samples for render_grid',
        '  --width <int>         Grid width (<= 320) for render_grid',
      ].join('\n'),
    );
    return 0;
  }

  const socketPath = values.socket ?? defaultSocketPath();
  const timeoutMs = values['timeout-ms'] ? Number(values['timeout-ms']) : 30_000;

  let payload;
  if (values.json) {
    payload = JSON.parse(values.json);
  } else {
    const cmd = values.cmd ?? positionals[0];
    payload = { cmd };
    if (values.clip !== undefined) payload.clip = values.clip;
    if (values.frame !== undefined) payload.frame = Number(values.frame);
    if (values['output-dir'] !== undefined) payload.outputDir = values['output-dir'];
    if (values.samples !== undefined) payload.samples = Number(values.samples);
    if (values.width !== undefined) payload.width = Number(values.width);
  }

  const response = await requestBlenderPreview(socketPath, payload, { timeoutMs });
  console.log(JSON.stringify(response, null, 2));
  return response.ok ? 0 : 1;
}

const __filename = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
