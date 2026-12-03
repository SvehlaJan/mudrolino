/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LogicDifficulty } from '../../shared/types';
import {
  GRID_DIRS,
  OPPOSITE_DIR,
  createSeededRng,
  findShortestPath,
  inBounds,
  pathToDirs,
  posKey,
  samePos,
  stepPos,
  type GridDir,
  type GridPos,
} from '../../shared/game/logic/gridUtils';

export interface CellWalls {
  up: boolean;
  right: boolean;
  down: boolean;
  left: boolean;
}

export interface MazeEdge {
  from: GridPos;
  dir: GridDir;
}

export interface MazePuzzle {
  id: string;
  rows: number;
  cols: number;
  start: GridPos;
  goal: GridPos;
  /** walls[r][c][dir] === true means a solid wooden wall blocks stepping from (r,c) in dir. Outer borders are always true. */
  walls: CellWalls[][];
  keyPos: GridPos | null;
  /** Open doorway locked by a gate on hard difficulty until hasKey === true. Underlying walls entry is false on both sides. */
  gateEdge: MazeEdge | null;
}

export function canonicalEdgeKey(pos: GridPos, dir: GridDir): string {
  switch (dir) {
    case 'right':
      return `v:${pos.r},${pos.c}`;
    case 'left':
      return `v:${pos.r},${pos.c - 1}`;
    case 'down':
      return `h:${pos.r},${pos.c}`;
    case 'up':
      return `h:${pos.r - 1},${pos.c}`;
  }
}

export function sameMazeEdge(a: MazeEdge, b: MazeEdge): boolean {
  return canonicalEdgeKey(a.from, a.dir) === canonicalEdgeKey(b.from, b.dir);
}

export function isGateEdge(maze: MazePuzzle, from: GridPos, dir: GridDir): boolean {
  return Boolean(maze.gateEdge && canonicalEdgeKey(from, dir) === canonicalEdgeKey(maze.gateEdge.from, maze.gateEdge.dir));
}

function canStepWalls(
  walls: readonly (readonly CellWalls[])[],
  rows: number,
  cols: number,
  from: GridPos,
  dir: GridDir,
  hasKey: boolean,
  gateEdge: MazeEdge | null,
): boolean {
  if (!inBounds(from, rows, cols)) return false;
  const to = stepPos(from, dir);
  if (!inBounds(to, rows, cols)) return false;
  if (walls[from.r]![from.c]![dir]) return false;
  if (!hasKey && gateEdge && canonicalEdgeKey(from, dir) === canonicalEdgeKey(gateEdge.from, gateEdge.dir)) {
    return false;
  }
  return true;
}

export function canStepMaze(maze: MazePuzzle, from: GridPos, dir: GridDir, hasKey: boolean): boolean {
  return canStepWalls(maze.walls, maze.rows, maze.cols, from, dir, hasKey, maze.gateEdge);
}

function createSolidWalls(rows: number, cols: number): CellWalls[][] {
  return Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      up: true,
      right: true,
      down: true,
      left: true,
    })),
  );
}

function openWallBetween(walls: CellWalls[][], from: GridPos, dir: GridDir): void {
  const to = stepPos(from, dir);
  walls[from.r]![from.c]![dir] = false;
  walls[to.r]![to.c]![OPPOSITE_DIR[dir]] = false;
}

/**
 * Carves a spanning-tree labyrinth using the Growing Tree algorithm.
 * Higher `newestWeight` favors longer winding corridors (DFS-like), while
 * lower weights introduce more branching intersections (Prim-like).
 */
function carveGrowingTree(
  rows: number,
  cols: number,
  rng: () => number,
  newestWeight: number,
  excluded?: GridPos,
): CellWalls[][] {
  const walls = createSolidWalls(rows, cols);
  const visited = Array.from({ length: rows }, () => Array<boolean>(cols).fill(false));
  const excludedKey = excluded ? posKey(excluded) : null;

  const start: GridPos = excluded && samePos(excluded, { r: 0, c: 0 }) ? { r: 0, c: 1 } : { r: 0, c: 0 };
  visited[start.r]![start.c] = true;
  const active: GridPos[] = [start];

  while (active.length > 0) {
    const pickNewest = rng() < newestWeight;
    const index = pickNewest ? active.length - 1 : Math.floor(rng() * active.length);
    const curr = active[index]!;

    const neighbors: Array<{ dir: GridDir; next: GridPos }> = [];
    for (const dir of GRID_DIRS) {
      const next = stepPos(curr, dir);
      if (!inBounds(next, rows, cols)) continue;
      if (excludedKey && posKey(next) === excludedKey) continue;
      if (visited[next.r]![next.c]) continue;
      neighbors.push({ dir, next });
    }

    if (neighbors.length === 0) {
      active.splice(index, 1);
      continue;
    }

    const chosen = neighbors[Math.floor(rng() * neighbors.length)]!;
    openWallBetween(walls, curr, chosen.dir);
    visited[chosen.next.r]![chosen.next.c] = true;
    active.push(chosen.next);
  }

  return walls;
}

function countTurns(path: readonly GridPos[]): number {
  const dirs = pathToDirs(path);
  let turns = 0;
  for (let i = 1; i < dirs.length; i += 1) {
    if (dirs[i] !== dirs[i - 1]) turns += 1;
  }
  return turns;
}

function countOpenNeighbors(
  walls: readonly (readonly CellWalls[])[],
  pos: GridPos,
  gateEdge: MazeEdge | null = null,
): number {
  const cell = walls[pos.r]![pos.c]!;
  let open = 0;
  for (const dir of GRID_DIRS) {
    if (!cell[dir]) {
      if (gateEdge && canonicalEdgeKey(pos, dir) === canonicalEdgeKey(gateEdge.from, gateEdge.dir)) continue;
      open += 1;
    }
  }
  return open;
}

function countDeadEnds(
  rows: number,
  cols: number,
  walls: readonly (readonly CellWalls[])[],
  start: GridPos,
  goal: GridPos,
): number {
  let deadEnds = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const pos = { r, c };
      if (samePos(pos, start) || samePos(pos, goal)) continue;
      if (countOpenNeighbors(walls, pos) <= 1) {
        deadEnds += 1;
      }
    }
  }
  return deadEnds;
}

function computeDistanceMap(
  rows: number,
  cols: number,
  origin: GridPos,
  walls: readonly (readonly CellWalls[])[],
  gateEdge: MazeEdge | null,
  hasKey: boolean,
): Map<string, number> {
  const dist = new Map<string, number>([[posKey(origin), 0]]);
  const queue: GridPos[] = [origin];
  let head = 0;

  while (head < queue.length) {
    const curr = queue[head++]!;
    const currDist = dist.get(posKey(curr))!;
    for (const dir of GRID_DIRS) {
      if (!canStepWalls(walls, rows, cols, curr, dir, hasKey, gateEdge)) continue;
      const next = stepPos(curr, dir);
      const nextKey = posKey(next);
      if (dist.has(nextKey)) continue;
      dist.set(nextKey, currDist + 1);
      queue.push(next);
    }
  }

  return dist;
}

function buildEasyMaze(rng: () => number, id: string): MazePuzzle {
  const rows = 4;
  const cols = 4;
  const start: GridPos = { r: 0, c: 0 };
  const goal: GridPos = { r: 3, c: 3 };

  let bestWalls: CellWalls[][] | null = null;
  let bestScore = -Infinity;

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const walls = carveGrowingTree(rows, cols, rng, 0.72);
    const path = findShortestPath({
      rows,
      cols,
      start,
      goal,
      canStep: (from, _to, dir) => canStepWalls(walls, rows, cols, from, dir, true, null),
    });
    if (!path) continue;
    const turns = countTurns(path);
    const deadEnds = countDeadEnds(rows, cols, walls, start, goal);

    if (path.length >= 9 && turns >= 3 && deadEnds >= 1 && deadEnds <= 4) {
      return { id, rows, cols, start, goal, walls, keyPos: null, gateEdge: null };
    }

    const deadEndPenalty = deadEnds === 0 ? -12 : deadEnds > 4 ? -(deadEnds - 4) * 3 : 0;
    const score = path.length * 2 + turns * 3 + deadEndPenalty;
    if (score > bestScore) {
      bestScore = score;
      bestWalls = walls;
    }
  }

  return {
    id,
    rows,
    cols,
    start,
    goal,
    walls: bestWalls ?? carveGrowingTree(rows, cols, rng, 0.72),
    keyPos: null,
    gateEdge: null,
  };
}

function buildMediumMaze(rng: () => number, id: string): MazePuzzle {
  const rows = 5;
  const cols = 5;
  const start: GridPos = { r: 0, c: 0 };
  const goal: GridPos = { r: 4, c: 4 };

  let bestWalls: CellWalls[][] | null = null;
  let bestScore = -Infinity;

  for (let attempt = 0; attempt < 60; attempt += 1) {
    const walls = carveGrowingTree(rows, cols, rng, 0.65);
    const path = findShortestPath({
      rows,
      cols,
      start,
      goal,
      canStep: (from, _to, dir) => canStepWalls(walls, rows, cols, from, dir, true, null),
    });
    if (!path) continue;
    const turns = countTurns(path);
    const deadEnds = countDeadEnds(rows, cols, walls, start, goal);

    if (path.length >= 11 && turns >= 5 && deadEnds >= 3) {
      return { id, rows, cols, start, goal, walls, keyPos: null, gateEdge: null };
    }

    const score = path.length * 2 + turns * 3 + Math.min(deadEnds, 6) * 2;
    if (score > bestScore) {
      bestScore = score;
      bestWalls = walls;
    }
  }

  return {
    id,
    rows,
    cols,
    start,
    goal,
    walls: bestWalls ?? carveGrowingTree(rows, cols, rng, 0.65),
    keyPos: null,
    gateEdge: null,
  };
}

function pickHardKeyPos(
  rows: number,
  cols: number,
  start: GridPos,
  goal: GridPos,
  walls: readonly (readonly CellWalls[])[],
  gateEdge: MazeEdge,
): GridPos {
  const distFromStart = computeDistanceMap(rows, cols, start, walls, gateEdge, false);
  const distFromGate = computeDistanceMap(rows, cols, gateEdge.from, walls, gateEdge, false);

  let preferredKey: GridPos | null = null;
  let preferredScore = -Infinity;
  let fallbackKey: GridPos = { r: 0, c: cols - 1 };
  let fallbackScore = -Infinity;

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const pos = { r, c };
      if (samePos(pos, start) || samePos(pos, goal)) continue;
      const key = posKey(pos);
      const dStart = distFromStart.get(key);
      const dGate = distFromGate.get(key);
      if (dStart === undefined || dGate === undefined) continue;

      const isDeadEnd = countOpenNeighbors(walls, pos, gateEdge) === 1;
      const score = dStart + dGate + (isDeadEnd ? 4 : 0);

      if (dStart >= 5 && dGate >= 3 && score > preferredScore) {
        preferredScore = score;
        preferredKey = pos;
      }
      if (score > fallbackScore) {
        fallbackScore = score;
        fallbackKey = pos;
      }
    }
  }

  return preferredKey ?? fallbackKey;
}

function buildHardMaze(rng: () => number, id: string): MazePuzzle {
  const rows = 6;
  const cols = 6;
  const start: GridPos = { r: 0, c: 0 };
  const goal: GridPos = { r: 5, c: 5 };
  const gateChoices: readonly MazeEdge[] = [
    { from: { r: 5, c: 4 }, dir: 'right' },
    { from: { r: 4, c: 5 }, dir: 'down' },
  ];

  let bestCandidate: { walls: CellWalls[][]; gateEdge: MazeEdge; keyPos: GridPos; score: number } | null = null;

  for (let attempt = 0; attempt < 40; attempt += 1) {
    // Keep goal room detached first so the locked gateEdge is the sole bridge to goal.
    const walls = carveGrowingTree(rows, cols, rng, 0.65, goal);
    const gateEdge = gateChoices[Math.floor(rng() * gateChoices.length)]!;
    openWallBetween(walls, gateEdge.from, gateEdge.dir);

    const toGatePath = findShortestPath({
      rows,
      cols,
      start,
      goal: gateEdge.from,
      canStep: (from, _to, dir) => canStepWalls(walls, rows, cols, from, dir, false, gateEdge),
    });
    if (!toGatePath) continue;

    const turns = countTurns(toGatePath);
    const dStartToGate = toGatePath.length - 1;
    const keyPos = pickHardKeyPos(rows, cols, start, goal, walls, gateEdge);

    if (dStartToGate >= 9 && turns >= 5) {
      return { id, rows, cols, start, goal, walls, keyPos, gateEdge };
    }

    const score = dStartToGate * 2 + turns * 3;
    if (!bestCandidate || score > bestCandidate.score) {
      bestCandidate = { walls, gateEdge, keyPos, score };
    }
  }

  if (bestCandidate) {
    return {
      id,
      rows,
      cols,
      start,
      goal,
      walls: bestCandidate.walls,
      keyPos: bestCandidate.keyPos,
      gateEdge: bestCandidate.gateEdge,
    };
  }

  const walls = carveGrowingTree(rows, cols, rng, 0.65, goal);
  const gateEdge = gateChoices[Math.floor(rng() * gateChoices.length)]!;
  openWallBetween(walls, gateEdge.from, gateEdge.dir);
  const keyPos = pickHardKeyPos(rows, cols, start, goal, walls, gateEdge);
  return { id, rows, cols, start, goal, walls, keyPos, gateEdge };
}

export function buildMazePuzzle(
  difficulty: LogicDifficulty,
  roundIndex: number,
  seedOffset = 0,
): MazePuzzle {
  const seed = (roundIndex + 1) * 7919 + seedOffset * 131 + difficulty.length * 997;
  const rng = createSeededRng(seed);
  const id = `maze-${difficulty}-${roundIndex}-${seedOffset}`;

  if (difficulty === 'easy') return buildEasyMaze(rng, id);
  if (difficulty === 'medium') return buildMediumMaze(rng, id);
  return buildHardMaze(rng, id);
}

export function moveMazePlayer(
  maze: MazePuzzle,
  pos: GridPos,
  hasKey: boolean,
  dir: GridDir,
): { pos: GridPos; hasKey: boolean; pickedKey: boolean; bumped: boolean; bumpedEdge: MazeEdge | null } {
  if (!canStepMaze(maze, pos, dir, hasKey)) {
    return { pos, hasKey, pickedKey: false, bumped: true, bumpedEdge: { from: pos, dir } };
  }
  const next = stepPos(pos, dir);
  const pickedKey = Boolean(!hasKey && maze.keyPos && samePos(next, maze.keyPos));
  return {
    pos: next,
    hasKey: hasKey || pickedKey,
    pickedKey,
    bumped: false,
    bumpedEdge: null,
  };
}

function tryWalkDirs(
  maze: MazePuzzle,
  start: GridPos,
  initialHasKey: boolean,
  dirs: readonly GridDir[],
): { ok: true; steps: GridPos[]; hasKey: boolean; pickedKey: boolean } | { ok: false; bumpedEdge: MazeEdge | null } {
  const steps: GridPos[] = [];
  let cursor = start;
  let currentHasKey = initialHasKey;
  let pickedKey = false;

  for (const dir of dirs) {
    const res = moveMazePlayer(maze, cursor, currentHasKey, dir);
    if (res.bumped) {
      return { ok: false, bumpedEdge: res.bumpedEdge };
    }
    cursor = res.pos;
    currentHasKey = res.hasKey;
    if (res.pickedKey) pickedKey = true;
    steps.push(cursor);
  }

  return { ok: true, steps, hasKey: currentHasKey, pickedKey };
}

/**
 * Resolves pointer tap/drag from `pos` to `target`:
 * - straight cardinal corridors walk step-by-step (returning the blocking edge on wall contact),
 * - single diagonal steps round open 90° L-corners without ever cutting through walls.
 */
export function stepMazeToTarget(
  maze: MazePuzzle,
  pos: GridPos,
  hasKey: boolean,
  target: GridPos,
): { steps: GridPos[]; hasKey: boolean; pickedKey: boolean; bumpedEdge: MazeEdge | null } {
  if (!inBounds(target, maze.rows, maze.cols) || samePos(pos, target)) {
    return { steps: [], hasKey, pickedKey: false, bumpedEdge: null };
  }

  const dr = target.r - pos.r;
  const dc = target.c - pos.c;

  if (dr === 0 || dc === 0) {
    const dir: GridDir = dr < 0 ? 'up' : dr > 0 ? 'down' : dc < 0 ? 'left' : 'right';
    const count = Math.abs(dr) + Math.abs(dc);
    const dirs = Array.from({ length: count }, () => dir);
    const walked = tryWalkDirs(maze, pos, hasKey, dirs);
    if (!walked.ok) {
      return { steps: [], hasKey, pickedKey: false, bumpedEdge: walked.bumpedEdge };
    }
    return {
      steps: walked.steps,
      hasKey: walked.hasKey,
      pickedKey: walked.pickedKey,
      bumpedEdge: null,
    };
  }

  if (Math.abs(dr) === 1 && Math.abs(dc) === 1) {
    const dirH: GridDir = dc > 0 ? 'right' : 'left';
    const dirV: GridDir = dr > 0 ? 'down' : 'up';
    for (const pair of [[dirH, dirV], [dirV, dirH]] as const) {
      const walked = tryWalkDirs(maze, pos, hasKey, pair);
      if (walked.ok) {
        return {
          steps: walked.steps,
          hasKey: walked.hasKey,
          pickedKey: walked.pickedKey,
          bumpedEdge: null,
        };
      }
    }
  }

  return { steps: [], hasKey, pickedKey: false, bumpedEdge: null };
}

export function getMazeHintPath(
  maze: MazePuzzle,
  pos: GridPos,
  hasKey: boolean,
  maxSteps = 3,
): GridPos[] {
  const target = !hasKey && maze.keyPos ? maze.keyPos : maze.goal;
  const path = findShortestPath({
    rows: maze.rows,
    cols: maze.cols,
    start: pos,
    goal: target,
    canStep: (from, _to, dir) => canStepMaze(maze, from, dir, hasKey),
  });
  if (!path || path.length <= 1) return [];
  return path.slice(1, 1 + maxSteps);
}

export function getMazeSolutionDirs(
  maze: MazePuzzle,
  pos: GridPos,
  hasKey: boolean,
): GridDir[] {
  if (!hasKey && maze.keyPos) {
    const toKey = findShortestPath({
      rows: maze.rows,
      cols: maze.cols,
      start: pos,
      goal: maze.keyPos,
      canStep: (from, _to, dir) => canStepMaze(maze, from, dir, false),
    });
    const toGoal = findShortestPath({
      rows: maze.rows,
      cols: maze.cols,
      start: maze.keyPos,
      goal: maze.goal,
      canStep: (from, _to, dir) => canStepMaze(maze, from, dir, true),
    });
    if (!toKey || !toGoal) return [];
    return [...pathToDirs(toKey), ...pathToDirs(toGoal)];
  }
  const path = findShortestPath({
    rows: maze.rows,
    cols: maze.cols,
    start: pos,
    goal: maze.goal,
    canStep: (from, _to, dir) => canStepMaze(maze, from, dir, hasKey),
  });
  return path ? pathToDirs(path) : [];
}
