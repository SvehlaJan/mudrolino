import { spawn, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MAX_REQUEST_BYTES,
  defaultSocketPath,
  requestBlenderPreview,
} from './blender_preview_client.mjs';

const REPO_ROOT = path.resolve(__dirname, '../..');
const SERVER_SCRIPT = path.join(REPO_ROOT, 'tools/avatar/blender_preview_server.py');
const QUEUE_SCRIPT = path.join(REPO_ROOT, 'tools/avatar/blender_queue.py');
const CELEBRATION_BLEND = path.join(
  REPO_ROOT,
  'assets/avatar/catalog-a/companions/bear-v2/revisions/celebration-v10/celebration.blend',
);

const tempDirs: string[] = [];

function makeTempSocketPath(prefix = 'mudrolino-preview-test-'): string {
  // Keep Unix domain socket path well under the 107-byte sun_path limit.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return path.join(dir, 's.sock');
}

function resolveBlenderBinary(): string | null {
  const candidates = [
    process.env.BLENDER_BIN,
    '/Applications/Blender.app/Contents/MacOS/Blender',
    path.join(os.homedir(), '.local/bin/blender'),
    '/usr/bin/blender',
    '/usr/local/bin/blender',
  ].filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      // try next
    }
  }
  return null;
}

function sha256File(filePath: string): string {
  return createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('blender_preview_client protocol & security (mock Unix socket)', () => {
  it('computes a user-scoped default socket path inside os.tmpdir()', () => {
    const sock = defaultSocketPath();
    expect(sock.startsWith(os.tmpdir())).toBe(true);
    expect(sock).toContain('mudrolino-blender-preview-');
    expect(sock.endsWith('.sock')).toBe(true);
  });

  it('round-trips ping and inspect_pose and rejects unknown commands and >1 MB payloads cleanly', async () => {
    const sockPath = makeTempSocketPath();
    const ALLOWED = new Set([
      'ping',
      'inspect_pose',
      'test_ik_pose',
      'check_frame_clearance',
      'render_grid',
      'shutdown',
    ]);

    const server = net.createServer((conn) => {
      const chunks: Buffer[] = [];
      let totalBytes = 0;
      let handled = false;

      conn.on('data', (chunk) => {
        if (handled) return;
        totalBytes += chunk.length;
        if (totalBytes > MAX_REQUEST_BYTES + 1) {
          handled = true;
          conn.end(`${JSON.stringify({ ok: false, error: 'Request payload exceeds 1 MB limit' })}\n`);
          return;
        }
        chunks.push(chunk);
        const buf = Buffer.concat(chunks);
        const nl = buf.indexOf(0x0a);
        if (nl === -1) return;
        if (nl > MAX_REQUEST_BYTES) {
          handled = true;
          conn.end(`${JSON.stringify({ ok: false, error: 'Request payload exceeds 1 MB limit' })}\n`);
          return;
        }
        handled = true;
        const line = buf.subarray(0, nl).toString('utf8');
        let req: Record<string, unknown>;
        try {
          req = JSON.parse(line) as Record<string, unknown>;
        } catch {
          conn.end(`${JSON.stringify({ ok: false, error: 'Invalid JSON request' })}\n`);
          return;
        }

        const cmd = typeof req.cmd === 'string' ? req.cmd : '';
        if (!ALLOWED.has(cmd)) {
          conn.end(`${JSON.stringify({ ok: false, error: `Unknown command: ${cmd}` })}\n`);
          return;
        }

        if (cmd === 'ping') {
          conn.end(
            `${JSON.stringify({ ok: true, blend: 'mock.blend', clips: ['clap', 'celebrate'] })}\n`,
          );
          return;
        }
        if (cmd === 'inspect_pose') {
          conn.end(
            `${JSON.stringify({
              ok: true,
              clip: req.clip,
              frame: req.frame,
              summary: {
                left_hand_pos: [0.04, -0.26, 1.14],
                right_hand_pos: [-0.04, -0.26, 1.14],
                left_palm_normal: [-1, 0, 0],
                right_palm_normal: [1, 0, 0],
              },
            })}\n`,
          );
          return;
        }
        conn.end(`${JSON.stringify({ ok: true })}\n`);
      });
    });

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(sockPath, () => resolve());
    });

    try {
      const pingRes = await requestBlenderPreview(sockPath, { cmd: 'ping' });
      expect(pingRes.ok).toBe(true);
      expect(pingRes.blend).toBe('mock.blend');
      expect(pingRes.clips).toEqual(['clap', 'celebrate']);

      const poseRes = await requestBlenderPreview(sockPath, {
        cmd: 'inspect_pose',
        clip: 'clap',
        frame: 33,
      });
      expect(poseRes.ok).toBe(true);
      expect(poseRes.clip).toBe('clap');
      expect(poseRes.frame).toBe(33);
      expect(poseRes.summary.left_hand_pos).toHaveLength(3);
      expect(poseRes.summary.left_palm_normal).toHaveLength(3);

      const badCmd = await requestBlenderPreview(sockPath, { cmd: 'exec', code: '1+1' });
      expect(badCmd.ok).toBe(false);
      expect(String(badCmd.error)).toMatch(/unknown command/i);

      const oversized = await requestBlenderPreview(sockPath, {
        cmd: 'ping',
        padding: 'a'.repeat(MAX_REQUEST_BYTES + 1024),
      });
      expect(oversized.ok).toBe(false);
      expect(String(oversized.error)).toMatch(/1 MB|exceeds|limit/i);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('rejects cleanly when connecting to a missing socket', async () => {
    const missing = makeTempSocketPath();
    await expect(
      requestBlenderPreview(missing, { cmd: 'ping' }, { timeoutMs: 2000 }),
    ).rejects.toThrow();
  });

  it('enforces security invariants in blender_preview_server.py source', () => {
    const src = fs.readFileSync(SERVER_SCRIPT, 'utf8');
    expect(src).toContain('0o177');
    expect(src).toContain('1_048_576');
    expect(src).not.toMatch(/\beval\s*\(/);
    expect(src).not.toMatch(/\bexec\s*\(/);
    expect(src).not.toContain('save_mainfile');
    expect(src).not.toContain('save_as_mainfile');
  });
});

const blenderBin = resolveBlenderBinary();
const hasBlend = fs.existsSync(CELEBRATION_BLEND);
const describeLive = blenderBin && hasBlend ? describe : describe.skip;

describeLive('blender_preview_server live headless Blender smoke test', () => {
  it(
    'serves 0600 Unix socket, handles ping/inspect_pose/test_ik_pose/check_frame_clearance, rejects bad requests, and unlinks socket on shutdown',
    async () => {
      const sockPath = makeTempSocketPath('mudrolino-live-');
      const blendShaBefore = sha256File(CELEBRATION_BLEND);

      let child: ChildProcess | null = null;
      const stdoutLines: string[] = [];
      const stderrChunks: string[] = [];

      const readyPromise = new Promise<Record<string, unknown>>((resolve, reject) => {
        child = spawn(
          'python3',
          [
            QUEUE_SCRIPT,
            '--',
            blenderBin!,
            '--background',
            '--python-exit-code',
            '1',
            '--python',
            SERVER_SCRIPT,
            '--',
            '--blend',
            CELEBRATION_BLEND,
            '--socket',
            sockPath,
            '--idle-timeout',
            '30',
          ],
          {
            cwd: REPO_ROOT,
            stdio: ['ignore', 'pipe', 'pipe'],
          },
        );

        let buffer = '';
        child.stdout!.setEncoding('utf8');
        child.stdout!.on('data', (chunk: string) => {
          buffer += chunk;
          let idx = buffer.indexOf('\n');
          while (idx !== -1) {
            const line = buffer.slice(0, idx).trim();
            buffer = buffer.slice(idx + 1);
            if (line) {
              stdoutLines.push(line);
              if (line.startsWith('{')) {
                try {
                  const parsed = JSON.parse(line) as Record<string, unknown>;
                  if (parsed.event === 'ready') {
                    resolve(parsed);
                  }
                } catch {
                  // Ignore non-JSON Blender log lines
                }
              }
            }
            idx = buffer.indexOf('\n');
          }
        });

        child.stderr!.setEncoding('utf8');
        child.stderr!.on('data', (chunk: string) => {
          stderrChunks.push(chunk);
        });

        child.once('error', reject);
        child.once('exit', (code, signal) => {
          reject(
            new Error(
              `Daemon exited before ready (code=${code}, signal=${signal})\nSTDOUT:\n${stdoutLines.join('\n')}\nSTDERR:\n${stderrChunks.join('')}`,
            ),
          );
        });
      });

      const exitPromise = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
        (resolve) => {
          child!.once('exit', (code, signal) => resolve({ code, signal }));
        },
      );

      try {
        const ready = await readyPromise;
        expect(ready.socket).toBe(sockPath);

        // Verify strict 0600 permissions on the Unix socket file
        const st = fs.statSync(sockPath);
        expect(st.isSocket()).toBe(true);
        expect(st.mode & 0o777).toBe(0o600);

        // 1. ping
        const ping = await requestBlenderPreview(sockPath, { cmd: 'ping' });
        expect(ping.ok).toBe(true);
        expect(Array.isArray(ping.clips)).toBe(true);
        expect(ping.clips).toContain('clap');
        expect(ping.clips).toContain('celebrate');

        // 2. inspect_pose(clap, 33) — fast query from RAM
        const tInspectStart = performance.now();
        const pose = await requestBlenderPreview(sockPath, {
          cmd: 'inspect_pose',
          clip: 'clap',
          frame: 33,
        });
        const inspectMs = performance.now() - tInspectStart;
        expect(pose.ok).toBe(true);
        expect(pose.clip).toBe('clap');
        expect(pose.frame).toBe(33);
        expect(pose.summary.left_hand_pos).toHaveLength(3);
        expect(pose.summary.right_hand_pos).toHaveLength(3);
        expect(pose.summary.left_palm_normal).toHaveLength(3);
        expect(pose.summary.right_palm_normal).toHaveLength(3);
        expect(typeof pose.summary.hands_distance_m).toBe('number');
        expect(inspectMs).toBeLessThan(200);

        // 3. check_frame_clearance(clap, 33)
        const frameClearance = await requestBlenderPreview(sockPath, {
          cmd: 'check_frame_clearance',
          clip: 'clap',
          frame: 33,
        });
        expect(frameClearance.ok).toBe(true);
        expect(frameClearance.clearance.arm_torso_leg).toBe(0);
        expect(frameClearance.clearance.arm_head).toBe(0);

        // 4. test_ik_pose — chest-clearing pose + head look-at with 0/0 clearance
        const ikRes = await requestBlenderPreview(sockPath, {
          cmd: 'test_ik_pose',
          clip: 'clap',
          left: {
            target: [0.22, -0.46, 1.28],
            elbowPole: [1.0, -0.3, -0.1],
            palmNormal: [-1.0, 0.0, 0.0],
            fingerDir: [0.0, -0.95, 0.3],
            shoulderFollow: 0.0,
          },
          right: {
            target: [-0.22, -0.46, 1.28],
            elbowPole: [-1.0, -0.3, -0.1],
            palmNormal: [1.0, 0.0, 0.0],
            fingerDir: [0.0, -0.95, 0.3],
            shoulderFollow: 0.0,
          },
          headLookAt: [0.0, -1.5, 1.55],
        });
        expect(ikRes.ok).toBe(true);
        expect(ikRes.clearance.arm_torso_leg).toBe(0);
        expect(ikRes.clearance.arm_head).toBe(0);
        expect(ikRes.summary.hands_distance_m).toBeCloseTo(0.44, 2);

        // 5. Security: reject unknown command and oversized payload without crashing
        const badCmd = await requestBlenderPreview(sockPath, { cmd: 'exec' });
        expect(badCmd.ok).toBe(false);
        expect(String(badCmd.error)).toMatch(/unknown command/i);

        const oversized = await requestBlenderPreview(sockPath, {
          cmd: 'ping',
          pad: 'x'.repeat(MAX_REQUEST_BYTES + 2048),
        });
        expect(oversized.ok).toBe(false);
        expect(String(oversized.error)).toMatch(/1 MB|exceeds|limit/i);

        // Verify daemon is still healthy after rejected requests
        const pingAfter = await requestBlenderPreview(sockPath, { cmd: 'ping' });
        expect(pingAfter.ok).toBe(true);

        // 6. shutdown — exits 0 and removes socket cleanly
        const shutdownRes = await requestBlenderPreview(sockPath, { cmd: 'shutdown' });
        expect(shutdownRes.ok).toBe(true);

        const exited = await exitPromise;
        expect(exited.code, stderrChunks.join('')).toBe(0);
        expect(fs.existsSync(sockPath)).toBe(false);

        // 7. Read-only guarantee on .blend
        expect(sha256File(CELEBRATION_BLEND)).toBe(blendShaBefore);
      } finally {
        if (child && child.exitCode === null && child.signalCode === null) {
          child.kill('SIGTERM');
          await exitPromise;
        }
      }
    },
    90_000,
  );
});
