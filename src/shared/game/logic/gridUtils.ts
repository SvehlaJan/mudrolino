/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface GridPos {
  r: number;
  c: number;
}

export type GridDir = 'up' | 'down' | 'left' | 'right';

export const GRID_DIRS: readonly GridDir[] = ['up', 'down', 'left', 'right'];

export const DIR_DELTAS: Record<GridDir, { dr: number; dc: number }> = {
  up: { dr: -1, dc: 0 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
  right: { dr: 0, dc: 1 },
};

export const OPPOSITE_DIR: Record<GridDir, GridDir> = {
  up: 'down',
  down: 'up',
  left: 'right',
  right: 'left',
};

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSessionSeedOffset(rng: () => number = Math.random): number {
  return Math.floor(rng() * 100_000);
}

export function inBounds(pos: GridPos, rows: number, cols: number): boolean {
  return pos.r >= 0 && pos.r < rows && pos.c >= 0 && pos.c < cols;
}

export function samePos(a: GridPos, b: GridPos): boolean {
  return a.r === b.r && a.c === b.c;
}

export function posKey(pos: GridPos): string {
  return `${pos.r},${pos.c}`;
}

export function stepPos(pos: GridPos, dir: GridDir): GridPos {
  const delta = DIR_DELTAS[dir];
  return { r: pos.r + delta.dr, c: pos.c + delta.dc };
}

export function deltaToDir(from: GridPos, to: GridPos): GridDir | null {
  const dr = to.r - from.r;
  const dc = to.c - from.c;
  if (dr === -1 && dc === 0) return 'up';
  if (dr === 1 && dc === 0) return 'down';
  if (dr === 0 && dc === -1) return 'left';
  if (dr === 0 && dc === 1) return 'right';
  return null;
}

export function findShortestPath({
  rows,
  cols,
  start,
  goal,
  isBlocked = () => false,
  canStep,
}: {
  rows: number;
  cols: number;
  start: GridPos;
  goal: GridPos;
  isBlocked?: (pos: GridPos) => boolean;
  canStep?: (from: GridPos, to: GridPos, dir: GridDir) => boolean;
}): GridPos[] | null {
  if (!inBounds(start, rows, cols) || !inBounds(goal, rows, cols)) return null;
  if (isBlocked(start) || isBlocked(goal)) return null;
  if (samePos(start, goal)) return [start];

  const queue: GridPos[] = [start];
  const cameFrom = new Map<string, GridPos | null>([[posKey(start), null]]);
  let head = 0;

  while (head < queue.length) {
    const current = queue[head++]!;
    if (samePos(current, goal)) {
      const path: GridPos[] = [];
      let cursor: GridPos | null = current;
      while (cursor) {
        path.push(cursor);
        cursor = cameFrom.get(posKey(cursor)) ?? null;
      }
      return path.reverse();
    }

    for (const dir of GRID_DIRS) {
      const next = stepPos(current, dir);
      if (!inBounds(next, rows, cols) || isBlocked(next)) continue;
      if (canStep && !canStep(current, next, dir)) continue;
      const key = posKey(next);
      if (cameFrom.has(key)) continue;
      cameFrom.set(key, current);
      queue.push(next);
    }
  }

  return null;
}

export function pathToDirs(path: readonly GridPos[]): GridDir[] {
  const dirs: GridDir[] = [];
  for (let i = 1; i < path.length; i += 1) {
    const dir = deltaToDir(path[i - 1]!, path[i]!);
    if (dir) dirs.push(dir);
  }
  return dirs;
}

/**
 * Walks step-by-step from `from` toward `to` along a straight cardinal corridor.
 * Returns the sequence of intermediate positions ending at `to`, or `[]` if
 * `to` is not aligned on a row/col, equals `from`, hits any blocked cell, or is
 * blocked by `canStep`.
 */
export function traceStraightLine({
  rows,
  cols,
  from,
  to,
  isBlocked = () => false,
  canStep,
}: {
  rows: number;
  cols: number;
  from: GridPos;
  to: GridPos;
  isBlocked?: (pos: GridPos) => boolean;
  canStep?: (from: GridPos, to: GridPos, dir: GridDir) => boolean;
}): GridPos[] {
  if (samePos(from, to) || !inBounds(to, rows, cols)) return [];
  const dr = Math.sign(to.r - from.r);
  const dc = Math.sign(to.c - from.c);
  if (dr !== 0 && dc !== 0) return [];

  const dir: GridDir = dr === -1 ? 'up' : dr === 1 ? 'down' : dc === -1 ? 'left' : 'right';
  const steps: GridPos[] = [];
  let cursor = { ...from };
  while (!samePos(cursor, to)) {
    const prev = cursor;
    const next = { r: cursor.r + dr, c: cursor.c + dc };
    if (!inBounds(next, rows, cols) || isBlocked(next)) return [];
    if (canStep && !canStep(prev, next, dir)) return [];
    cursor = next;
    steps.push(next);
  }
  return steps;
}
