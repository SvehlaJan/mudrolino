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
  type GridDir,
  type GridPos,
} from '../../shared/game/logic/gridUtils';

export interface CodePathObstacle {
  pos: GridPos;
  kind: 'rock' | 'puddle';
}

export interface CodePathPuzzle {
  id: string;
  difficulty: LogicDifficulty;
  rows: number;
  cols: number;
  start: GridPos;
  goal: GridPos;
  obstacles: CodePathObstacle[];
  solutionDirs: GridDir[];
}

export interface CodePathSimulationResult {
  reachedGoal: boolean;
  path: GridPos[];
  finalPos: GridPos;
  failedStepIndex: number | null;
  failureReason: 'collision' | 'incomplete' | null;
}

interface TierSpec {
  size: number;
  minSteps: number;
  maxSteps: number;
  minObstacles: number;
  maxObstacles: number;
  requireTurns: boolean;
  goals: readonly GridPos[];
  fallbackObstacles: readonly GridPos[];
  fallbackGoal: GridPos;
}

const TIER_SPECS: Record<LogicDifficulty, TierSpec> = {
  easy: {
    size: 3,
    minSteps: 2,
    maxSteps: 3,
    minObstacles: 1,
    maxObstacles: 1,
    requireTurns: false,
    goals: [
      { r: 1, c: 2 },
      { r: 2, c: 1 },
      { r: 0, c: 2 },
      { r: 2, c: 0 },
    ],
    fallbackGoal: { r: 1, c: 2 },
    fallbackObstacles: [{ r: 1, c: 1 }],
  },
  medium: {
    size: 4,
    minSteps: 3,
    maxSteps: 5,
    minObstacles: 2,
    maxObstacles: 3,
    requireTurns: true,
    goals: [
      { r: 2, c: 2 },
      { r: 3, c: 1 },
      { r: 1, c: 3 },
      { r: 3, c: 2 },
      { r: 2, c: 3 },
    ],
    fallbackGoal: { r: 3, c: 2 },
    fallbackObstacles: [
      { r: 1, c: 1 },
      { r: 2, c: 1 },
    ],
  },
  hard: {
    size: 5,
    minSteps: 5,
    maxSteps: 7,
    minObstacles: 4,
    maxObstacles: 7,
    requireTurns: true,
    goals: [
      { r: 4, c: 2 },
      { r: 2, c: 4 },
      { r: 3, c: 4 },
      { r: 4, c: 3 },
      { r: 3, c: 3 },
    ],
    fallbackGoal: { r: 4, c: 2 },
    fallbackObstacles: [
      { r: 1, c: 0 },
      { r: 1, c: 1 },
      { r: 2, c: 2 },
      { r: 3, c: 1 },
      { r: 3, c: 3 },
    ],
  },
};

function makeObstacles(positions: readonly GridPos[], rng: () => number): CodePathObstacle[] {
  return positions.map(pos => ({
    pos,
    kind: rng() < 0.5 ? 'rock' : 'puddle',
  }));
}

export function buildCodePathPuzzle(
  difficulty: LogicDifficulty,
  roundIndex: number,
  seedOffset = 0,
): CodePathPuzzle {
  const spec = TIER_SPECS[difficulty];
  const seed = (roundIndex + 1) * 6173 + seedOffset * 149 + difficulty.length * 419;
  const rng = createSeededRng(seed);
  const start: GridPos = { r: 0, c: 0 };

  for (let attempt = 0; attempt < 96; attempt += 1) {
    const goal = spec.goals[Math.floor(rng() * spec.goals.length)]!;
    const candidates: GridPos[] = [];
    for (let r = 0; r < spec.size; r += 1) {
      for (let c = 0; c < spec.size; c += 1) {
        const p = { r, c };
        if (!samePos(p, start) && !samePos(p, goal)) {
          candidates.push(p);
        }
      }
    }

    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [candidates[i], candidates[j]] = [candidates[j]!, candidates[i]!];
    }

    const obstacleCount =
      spec.minObstacles +
      Math.floor(rng() * (spec.maxObstacles - spec.minObstacles + 1));
    const obstaclePositions = candidates.slice(0, obstacleCount);
    const blocked = new Set(obstaclePositions.map(posKey));

    const path = findShortestPath({
      rows: spec.size,
      cols: spec.size,
      start,
      goal,
      isBlocked: pos => blocked.has(posKey(pos)),
    });
    if (!path) continue;
    const dirs = pathToDirs(path);
    if (dirs.length < spec.minSteps || dirs.length > spec.maxSteps) continue;
    if (spec.requireTurns && new Set(dirs).size < 2) continue;

    return {
      id: `codepath-${difficulty}-${roundIndex}-${seedOffset}`,
      difficulty,
      rows: spec.size,
      cols: spec.size,
      start,
      goal,
      obstacles: makeObstacles(obstaclePositions, rng),
      solutionDirs: dirs,
    };
  }

  const fallbackBlocked = new Set(spec.fallbackObstacles.map(posKey));
  const fallbackPath = findShortestPath({
    rows: spec.size,
    cols: spec.size,
    start,
    goal: spec.fallbackGoal,
    isBlocked: pos => fallbackBlocked.has(posKey(pos)),
  });
  return {
    id: `codepath-${difficulty}-${roundIndex}-${seedOffset}`,
    difficulty,
    rows: spec.size,
    cols: spec.size,
    start,
    goal: spec.fallbackGoal,
    obstacles: makeObstacles(spec.fallbackObstacles, rng),
    solutionDirs: fallbackPath ? pathToDirs(fallbackPath) : [],
  };
}

export function simulateCodePath(
  puzzle: CodePathPuzzle,
  commands: readonly GridDir[],
): CodePathSimulationResult {
  if (commands.length === 0) {
    return {
      reachedGoal: false,
      path: [puzzle.start],
      finalPos: puzzle.start,
      failedStepIndex: null,
      failureReason: 'incomplete',
    };
  }

  const blocked = new Set(puzzle.obstacles.map(o => posKey(o.pos)));
  const path: GridPos[] = [puzzle.start];
  let curr = puzzle.start;

  for (let i = 0; i < commands.length; i += 1) {
    const next = stepPos(curr, commands[i]!);
    if (!inBounds(next, puzzle.rows, puzzle.cols) || blocked.has(posKey(next))) {
      return {
        reachedGoal: false,
        path,
        finalPos: curr,
        failedStepIndex: i,
        failureReason: 'collision',
      };
    }
    path.push(next);
    curr = next;
  }

  if (samePos(curr, puzzle.goal)) {
    return {
      reachedGoal: true,
      path,
      finalPos: curr,
      failedStepIndex: null,
      failureReason: null,
    };
  }

  return {
    reachedGoal: false,
    path,
    finalPos: curr,
    failedStepIndex: commands.length - 1,
    failureReason: 'incomplete',
  };
}
