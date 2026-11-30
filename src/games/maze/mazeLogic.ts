/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LogicDifficulty } from '../../shared/types';
import {
  createSeededRng,
  findShortestPath,
  inBounds,
  pathToDirs,
  posKey,
  samePos,
  stepPos,
  traceStraightLine,
  type GridDir,
  type GridPos,
} from '../../shared/game/logic/gridUtils';

export interface MazePuzzle {
  id: string;
  rows: number;
  cols: number;
  start: GridPos;
  goal: GridPos;
  walls: GridPos[];
  keyPos: GridPos | null;
  gatePos: GridPos | null;
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j]!, next[i]!];
  }
  return next;
}

function carveSpanningTreeMaze(
  roomRows: number,
  roomCols: number,
  rng: () => number,
  excludedRoom?: GridPos,
): Set<string> {
  const open = new Set<string>();
  const visitedRooms = new Set<string>();
  const excludedKey = excludedRoom ? posKey(excludedRoom) : null;

  function dfs(rr: number, cc: number) {
    visitedRooms.add(`${rr},${cc}`);
    open.add(`${rr * 2},${cc * 2}`);
    const neighbors = shuffled(
      [
        { rr: rr - 1, cc },
        { rr: rr + 1, cc },
        { rr, cc: cc - 1 },
        { rr, cc: cc + 1 },
      ],
      rng,
    );
    for (const next of neighbors) {
      if (next.rr < 0 || next.rr >= roomRows || next.cc < 0 || next.cc >= roomCols) continue;
      const nKey = `${next.rr},${next.cc}`;
      if (nKey === excludedKey || visitedRooms.has(nKey)) continue;
      open.add(`${rr + next.rr},${cc + next.cc}`);
      dfs(next.rr, next.cc);
    }
  }

  dfs(0, 0);
  return open;
}

function buildEasyOpenSet(rng: () => number): Set<string> {
  const roomRows = 3;
  const roomCols = 3;
  const target: GridPos = { r: 2, c: 2 };
  const visited = new Set<string>(['0,0']);
  const spine: GridPos[] = [{ r: 0, c: 0 }];

  function walk(curr: GridPos): boolean {
    if (samePos(curr, target)) return true;
    const dirs = shuffled(
      [
        { r: curr.r - 1, c: curr.c },
        { r: curr.r + 1, c: curr.c },
        { r: curr.r, c: curr.c - 1 },
        { r: curr.r, c: curr.c + 1 },
      ],
      rng,
    );
    for (const next of dirs) {
      if (next.r < 0 || next.r >= roomRows || next.c < 0 || next.c >= roomCols) continue;
      const k = posKey(next);
      if (visited.has(k)) continue;
      visited.add(k);
      spine.push(next);
      if (walk(next)) return true;
      spine.pop();
      visited.delete(k);
    }
    return false;
  }

  walk({ r: 0, c: 0 });
  const open = new Set<string>();
  for (let i = 0; i < spine.length; i += 1) {
    const cur = spine[i]!;
    open.add(`${cur.r * 2},${cur.c * 2}`);
    if (i > 0) {
      const prev = spine[i - 1]!;
      open.add(`${cur.r + prev.r},${cur.c + prev.c}`);
    }
  }

  // Add at most 1 short dead-end branch off an interior spine room so deadEnds <= 1.
  const candidates: Array<{ from: GridPos; branch: GridPos }> = [];
  for (let i = 1; i < spine.length - 1; i += 1) {
    const from = spine[i]!;
    for (const next of [
      { r: from.r - 1, c: from.c },
      { r: from.r + 1, c: from.c },
      { r: from.r, c: from.c - 1 },
      { r: from.r, c: from.c + 1 },
    ]) {
      if (next.r < 0 || next.r >= roomRows || next.c < 0 || next.c >= roomCols) continue;
      if (!visited.has(posKey(next))) {
        candidates.push({ from, branch: next });
      }
    }
  }
  if (candidates.length > 0) {
    const picked = candidates[Math.floor(rng() * candidates.length)]!;
    open.add(`${picked.from.r + picked.branch.r},${picked.from.c + picked.branch.c}`);
    open.add(`${picked.branch.r * 2},${picked.branch.c * 2}`);
  }

  return open;
}

function wallsFromOpenSet(rows: number, cols: number, open: Set<string>): GridPos[] {
  const walls: GridPos[] = [];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      if (!open.has(`${r},${c}`)) {
        walls.push({ r, c });
      }
    }
  }
  return walls;
}

export function buildMazePuzzle(
  difficulty: LogicDifficulty,
  roundIndex: number,
  seedOffset = 0,
): MazePuzzle {
  const seed = (roundIndex + 1) * 7919 + seedOffset * 131 + difficulty.length * 997;
  const rng = createSeededRng(seed);

  if (difficulty === 'easy') {
    const open = buildEasyOpenSet(rng);
    return {
      id: `maze-easy-${roundIndex}-${seedOffset}`,
      rows: 5,
      cols: 5,
      start: { r: 0, c: 0 },
      goal: { r: 4, c: 4 },
      walls: wallsFromOpenSet(5, 5, open),
      keyPos: null,
      gatePos: null,
    };
  }

  if (difficulty === 'medium') {
    const open = carveSpanningTreeMaze(4, 4, rng);
    return {
      id: `maze-medium-${roundIndex}-${seedOffset}`,
      rows: 7,
      cols: 7,
      start: { r: 0, c: 0 },
      goal: { r: 6, c: 6 },
      walls: wallsFromOpenSet(7, 7, open),
      keyPos: null,
      gatePos: null,
    };
  }

  // Hard 9x9: keep goal room (4,4) detached first, then link via 1 gate corridor.
  const open = carveSpanningTreeMaze(5, 5, rng, { r: 4, c: 4 });
  const gateChoices: Array<{ room: GridPos; gate: GridPos }> = [
    { room: { r: 8, c: 6 }, gate: { r: 8, c: 7 } },
    { room: { r: 6, c: 8 }, gate: { r: 7, c: 8 } },
  ];
  const chosenGate = gateChoices[Math.floor(rng() * gateChoices.length)]!;
  open.add(posKey(chosenGate.gate));
  open.add('8,8');

  const walls = wallsFromOpenSet(9, 9, open);
  const wallSet = new Set(walls.map(posKey));
  const lockedKey = posKey(chosenGate.gate);

  // Choose the farthest room cell reachable from start while gate is locked.
  let keyPos: GridPos = { r: 0, c: 8 };
  let bestDist = -1;
  for (let rr = 0; rr < 5; rr += 1) {
    for (let cc = 0; cc < 5; cc += 1) {
      if (rr === 0 && cc === 0) continue;
      if (rr === 4 && cc === 4) continue;
      const candidate = { r: rr * 2, c: cc * 2 };
      const path = findShortestPath({
        rows: 9,
        cols: 9,
        start: { r: 0, c: 0 },
        goal: candidate,
        isBlocked: pos => wallSet.has(posKey(pos)) || posKey(pos) === lockedKey,
      });
      if (path && path.length > bestDist) {
        bestDist = path.length;
        keyPos = candidate;
      }
    }
  }

  return {
    id: `maze-hard-${roundIndex}-${seedOffset}`,
    rows: 9,
    cols: 9,
    start: { r: 0, c: 0 },
    goal: { r: 8, c: 8 },
    walls,
    keyPos,
    gatePos: chosenGate.gate,
  };
}

export function isMazeBlocked(maze: MazePuzzle, pos: GridPos, hasKey: boolean): boolean {
  if (!inBounds(pos, maze.rows, maze.cols)) return true;
  if (maze.walls.some(wall => samePos(wall, pos))) return true;
  if (!hasKey && maze.gatePos && samePos(maze.gatePos, pos)) return true;
  return false;
}

export function moveMazePlayer(
  maze: MazePuzzle,
  pos: GridPos,
  hasKey: boolean,
  dir: GridDir,
): { pos: GridPos; hasKey: boolean; pickedKey: boolean; bumped: boolean } {
  const next = stepPos(pos, dir);
  if (isMazeBlocked(maze, next, hasKey)) {
    return { pos, hasKey, pickedKey: false, bumped: true };
  }
  const pickedKey = Boolean(!hasKey && maze.keyPos && samePos(next, maze.keyPos));
  return {
    pos: next,
    hasKey: hasKey || pickedKey,
    pickedKey,
    bumped: false,
  };
}

export function stepMazeAlongCorridor(
  maze: MazePuzzle,
  pos: GridPos,
  hasKey: boolean,
  target: GridPos,
): { steps: GridPos[]; hasKey: boolean; pickedKey: boolean } {
  const line = traceStraightLine({
    rows: maze.rows,
    cols: maze.cols,
    from: pos,
    to: target,
    isBlocked: candidate => isMazeBlocked(maze, candidate, hasKey),
  });
  if (line.length === 0) {
    return { steps: [], hasKey, pickedKey: false };
  }
  const pickedKey = Boolean(!hasKey && maze.keyPos && line.some(cell => samePos(cell, maze.keyPos!)));
  return {
    steps: line,
    hasKey: hasKey || pickedKey,
    pickedKey,
  };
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
    isBlocked: cell => isMazeBlocked(maze, cell, hasKey),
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
      isBlocked: cell => isMazeBlocked(maze, cell, false),
    });
    const toGoal = findShortestPath({
      rows: maze.rows,
      cols: maze.cols,
      start: maze.keyPos,
      goal: maze.goal,
      isBlocked: cell => isMazeBlocked(maze, cell, true),
    });
    if (!toKey || !toGoal) return [];
    return [...pathToDirs(toKey), ...pathToDirs(toGoal)];
  }
  const path = findShortestPath({
    rows: maze.rows,
    cols: maze.cols,
    start: pos,
    goal: maze.goal,
    isBlocked: cell => isMazeBlocked(maze, cell, hasKey),
  });
  return path ? pathToDirs(path) : [];
}
