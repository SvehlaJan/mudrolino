/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  GRID_DIRS,
  OPPOSITE_DIR,
  findShortestPath,
  inBounds,
  pathToDirs,
  stepPos,
  type GridPos,
} from '../../shared/game/logic/gridUtils';
import {
  buildMazePuzzle,
  canStepMaze,
  getMazeHintPath,
  getMazeSolutionDirs,
  moveMazePlayer,
  sameMazeEdge,
  stepMazeToTarget,
  type MazePuzzle,
} from './mazeLogic';

function assertWallSymmetryAndOuterBounds(maze: MazePuzzle, context: string) {
  for (let r = 0; r < maze.rows; r += 1) {
    for (let c = 0; c < maze.cols; c += 1) {
      const pos: GridPos = { r, c };
      const cell = maze.walls[r]![c]!;
      for (const dir of GRID_DIRS) {
        const next = stepPos(pos, dir);
        if (!inBounds(next, maze.rows, maze.cols)) {
          expect(cell[dir], `${context} outer wall (${r},${c}) ${dir}`).toBe(true);
        } else {
          const opp = maze.walls[next.r]![next.c]![OPPOSITE_DIR[dir]];
          expect(cell[dir], `${context} symmetric wall (${r},${c}) ${dir}`).toBe(opp);
        }
      }
    }
  }
}

function countTurns(path: readonly GridPos[]): number {
  const dirs = pathToDirs(path);
  let turns = 0;
  for (let i = 1; i < dirs.length; i += 1) {
    if (dirs[i] !== dirs[i - 1]) turns += 1;
  }
  return turns;
}

function countDeadEnds(maze: MazePuzzle): number {
  let deadEnds = 0;
  for (let r = 0; r < maze.rows; r += 1) {
    for (let c = 0; c < maze.cols; c += 1) {
      if ((r === maze.start.r && c === maze.start.c) || (r === maze.goal.r && c === maze.goal.c)) continue;
      let open = 0;
      for (const dir of GRID_DIRS) {
        if (!maze.walls[r]![c]![dir]) open += 1;
      }
      if (open <= 1) deadEnds += 1;
    }
  }
  return deadEnds;
}

function simulateSolution(maze: MazePuzzle) {
  const dirs = getMazeSolutionDirs(maze, maze.start, false);
  expect(dirs.length).toBeGreaterThan(0);
  let pos = maze.start;
  let hasKey = false;
  for (const dir of dirs) {
    const res = moveMazePlayer(maze, pos, hasKey, dir);
    expect(res.bumped).toBe(false);
    pos = res.pos;
    hasKey = res.hasKey;
  }
  return { pos, hasKey };
}

describe('mazeLogic (500-seed BFS solvability, quality & edge-wall invariants)', () => {
  it('builds solvable 4x4 easy mazes with turns and controlled dead ends across 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const maze = buildMazePuzzle('easy', seed % 3, seed + 1);
      expect(maze.rows).toBe(4);
      expect(maze.cols).toBe(4);
      expect(maze.keyPos).toBeNull();
      expect(maze.gateEdge).toBeNull();
      assertWallSymmetryAndOuterBounds(maze, `seed ${seed} easy`);

      const path = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.start,
        goal: maze.goal,
        canStep: (from, _to, dir) => canStepMaze(maze, from, dir, true),
      });
      expect(path, `seed ${seed} easy maze should have valid BFS path`).not.toBeNull();
      expect(path!.length, `seed ${seed} easy path length`).toBeGreaterThanOrEqual(9);
      expect(countTurns(path!), `seed ${seed} easy turns`).toBeGreaterThanOrEqual(3);

      const deadEnds = countDeadEnds(maze);
      expect(deadEnds, `seed ${seed} easy dead ends min`).toBeGreaterThanOrEqual(1);
      expect(deadEnds, `seed ${seed} easy dead ends max`).toBeLessThanOrEqual(4);

      const sim = simulateSolution(maze);
      expect(sim.pos).toEqual(maze.goal);
    }
  });

  it('builds solvable 5x5 medium mazes with branching across 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const maze = buildMazePuzzle('medium', seed % 3, seed + 101);
      expect(maze.rows).toBe(5);
      expect(maze.cols).toBe(5);
      expect(maze.keyPos).toBeNull();
      expect(maze.gateEdge).toBeNull();
      assertWallSymmetryAndOuterBounds(maze, `seed ${seed} medium`);

      const path = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.start,
        goal: maze.goal,
        canStep: (from, _to, dir) => canStepMaze(maze, from, dir, true),
      });
      expect(path, `seed ${seed} medium maze`).not.toBeNull();
      expect(path!.length, `seed ${seed} medium path length`).toBeGreaterThanOrEqual(11);
      expect(countTurns(path!), `seed ${seed} medium turns`).toBeGreaterThanOrEqual(5);
      expect(countDeadEnds(maze), `seed ${seed} medium dead ends`).toBeGreaterThanOrEqual(3);

      const sim = simulateSolution(maze);
      expect(sim.pos).toEqual(maze.goal);
    }
  });

  it('builds 6x6 hard mazes where key is reachable before locked gateEdge and unlocks path to goal across 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const maze = buildMazePuzzle('hard', seed % 3, seed + 1001);
      expect(maze.rows).toBe(6);
      expect(maze.cols).toBe(6);
      expect(maze.keyPos).not.toBeNull();
      expect(maze.gateEdge).not.toBeNull();
      assertWallSymmetryAndOuterBounds(maze, `seed ${seed} hard`);

      const directWithoutKey = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.start,
        goal: maze.goal,
        canStep: (from, _to, dir) => canStepMaze(maze, from, dir, false),
      });
      expect(directWithoutKey, `seed ${seed} gateEdge must block direct access to goal`).toBeNull();

      const toKey = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.start,
        goal: maze.keyPos!,
        canStep: (from, _to, dir) => canStepMaze(maze, from, dir, false),
      });
      expect(toKey, `seed ${seed} key must be reachable before gate`).not.toBeNull();

      const keyToGoal = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.keyPos!,
        goal: maze.goal,
        canStep: (from, _to, dir) => canStepMaze(maze, from, dir, true),
      });
      expect(keyToGoal, `seed ${seed} goal must be reachable after unlocking gate`).not.toBeNull();

      const sim = simulateSolution(maze);
      expect(sim.hasKey).toBe(true);
      expect(sim.pos).toEqual(maze.goal);
      expect(getMazeHintPath(maze, maze.start, false).length).toBeGreaterThan(0);
    }
  });

  it('reports bumpedEdge on wall or locked-gate collisions and handles corridor + 90-degree corner dragging safely', () => {
    const maze = buildMazePuzzle('hard', 0, 7);
    const gate = maze.gateEdge!;

    // Stepping into an outer wall bumps on that exact edge
    const outerBump = moveMazePlayer(maze, { r: 0, c: 0 }, false, 'up');
    expect(outerBump.bumped).toBe(true);
    expect(outerBump.bumpedEdge).toEqual({ from: { r: 0, c: 0 }, dir: 'up' });

    // Stepping through locked gateEdge bumps on gateEdge until key is held
    const lockedBump = moveMazePlayer(maze, gate.from, false, gate.dir);
    expect(lockedBump.bumped).toBe(true);
    expect(lockedBump.bumpedEdge && sameMazeEdge(lockedBump.bumpedEdge, gate)).toBe(true);

    const unlockedStep = moveMazePlayer(maze, gate.from, true, gate.dir);
    expect(unlockedStep.bumped).toBe(false);
    expect(unlockedStep.pos).toEqual(maze.goal);

    // Construct a deterministic 3x3 puzzle to test straight-corridor blocking and L-corner rounding
    const custom: MazePuzzle = {
      id: 'custom-test',
      rows: 3,
      cols: 3,
      start: { r: 0, c: 0 },
      goal: { r: 2, c: 2 },
      keyPos: null,
      gateEdge: null,
      walls: [
        [
          { up: true, right: false, down: true, left: true },
          { up: true, right: false, down: false, left: false },
          { up: true, right: true, down: true, left: false },
        ],
        [
          { up: true, right: true, down: true, left: true },
          { up: false, right: true, down: false, left: true },
          { up: true, right: true, down: false, left: true },
        ],
        [
          { up: true, right: false, down: true, left: true },
          { up: false, right: false, down: true, left: false },
          { up: false, right: true, down: true, left: false },
        ],
      ],
    };

    // Straight unobstructed corridor from (0,0) -> (0,2)
    const straightOk = stepMazeToTarget(custom, { r: 0, c: 0 }, false, { r: 0, c: 2 });
    expect(straightOk.bumpedEdge).toBeNull();
    expect(straightOk.steps).toEqual([
      { r: 0, c: 1 },
      { r: 0, c: 2 },
    ]);

    // Blocked straight attempt from (0,0) -> (2,0) hits wall at (0,0) down
    const straightBlocked = stepMazeToTarget(custom, { r: 0, c: 0 }, false, { r: 2, c: 0 });
    expect(straightBlocked.steps).toEqual([]);
    expect(straightBlocked.bumpedEdge).toEqual({ from: { r: 0, c: 0 }, dir: 'down' });

    // Diagonal corner rounding from (0,0) -> (1,1) succeeds via (0,1)
    const cornerOk = stepMazeToTarget(custom, { r: 0, c: 0 }, false, { r: 1, c: 1 });
    expect(cornerOk.bumpedEdge).toBeNull();
    expect(cornerOk.steps).toEqual([
      { r: 0, c: 1 },
      { r: 1, c: 1 },
    ]);

    // Diagonal step across closed walls from (1,1) -> (0,2) is open via (0,1), while (1,1) -> (2,0) is open via (2,1),
    // whereas (0,0) -> (1,1) when blocked on both corners must return no steps:
    const closedCornerPuzzle: MazePuzzle = {
      ...custom,
      walls: custom.walls.map((row, r) =>
        row.map((cell, c) =>
          r === 0 && c === 0
            ? { ...cell, right: true }
            : r === 0 && c === 1
              ? { ...cell, left: true }
              : cell,
        ),
      ),
    };
    const cornerBlocked = stepMazeToTarget(closedCornerPuzzle, { r: 0, c: 0 }, false, { r: 1, c: 1 });
    expect(cornerBlocked.steps).toEqual([]);
    expect(cornerBlocked.bumpedEdge).toBeNull();
  });
});
