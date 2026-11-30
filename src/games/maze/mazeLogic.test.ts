/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { findShortestPath, posKey } from '../../shared/game/logic/gridUtils';
import { buildMazePuzzle, getMazeHintPath, getMazeSolutionDirs, moveMazePlayer } from './mazeLogic';

describe('mazeLogic (500-seed BFS solvability & key/gate invariants)', () => {
  it('builds solvable 5x5 easy mazes with at most 1 dead end across 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const maze = buildMazePuzzle('easy', seed % 3, seed + 1);
      expect(maze.rows).toBe(5);
      expect(maze.cols).toBe(5);
      expect(maze.keyPos).toBeNull();
      expect(maze.gatePos).toBeNull();

      const wallSet = new Set(maze.walls.map(posKey));
      const path = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.start,
        goal: maze.goal,
        isBlocked: pos => wallSet.has(posKey(pos)),
      });
      expect(path, `seed ${seed} easy maze should have valid BFS path`).not.toBeNull();
      expect(path!.length).toBeGreaterThanOrEqual(5);

      let deadEnds = 0;
      for (let r = 0; r < maze.rows; r += 1) {
        for (let c = 0; c < maze.cols; c += 1) {
          if (wallSet.has(`${r},${c}`)) continue;
          if ((r === maze.start.r && c === maze.start.c) || (r === maze.goal.r && c === maze.goal.c)) continue;
          let openNeighbors = 0;
          for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
            const nr = r + dr!;
            const nc = c + dc!;
            if (nr >= 0 && nr < maze.rows && nc >= 0 && nc < maze.cols && !wallSet.has(`${nr},${nc}`)) {
              openNeighbors += 1;
            }
          }
          if (openNeighbors <= 1) deadEnds += 1;
        }
      }
      expect(deadEnds, `seed ${seed} easy dead ends`).toBeLessThanOrEqual(1);
    }
  });

  it('builds solvable 7x7 medium mazes across 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const maze = buildMazePuzzle('medium', seed % 3, seed + 101);
      expect(maze.rows).toBe(7);
      expect(maze.cols).toBe(7);
      const wallSet = new Set(maze.walls.map(posKey));
      const path = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.start,
        goal: maze.goal,
        isBlocked: pos => wallSet.has(posKey(pos)),
      });
      expect(path, `seed ${seed} medium maze`).not.toBeNull();
      expect(path!.length).toBeGreaterThanOrEqual(7);
    }
  });

  it('builds 9x9 hard mazes where key is reachable before locked gate and unlocks path to goal across 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const maze = buildMazePuzzle('hard', seed % 3, seed + 1001);
      expect(maze.rows).toBe(9);
      expect(maze.cols).toBe(9);
      expect(maze.keyPos).not.toBeNull();
      expect(maze.gatePos).not.toBeNull();

      const wallSet = new Set(maze.walls.map(posKey));
      const lockedSet = new Set([...wallSet, posKey(maze.gatePos!)]);

      // 1. Goal MUST be blocked by the gate before picking up key
      const directWithoutKey = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.start,
        goal: maze.goal,
        isBlocked: pos => lockedSet.has(posKey(pos)),
      });
      expect(directWithoutKey, `seed ${seed} gate must block direct access to goal`).toBeNull();

      // 2. Key MUST be reachable from start while gate is locked
      const toKey = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.start,
        goal: maze.keyPos!,
        isBlocked: pos => lockedSet.has(posKey(pos)),
      });
      expect(toKey, `seed ${seed} key must be reachable before gate`).not.toBeNull();

      // 3. Goal MUST be reachable from key once gate unlocks
      const keyToGoal = findShortestPath({
        rows: maze.rows,
        cols: maze.cols,
        start: maze.keyPos!,
        goal: maze.goal,
        isBlocked: pos => wallSet.has(posKey(pos)),
      });
      expect(keyToGoal, `seed ${seed} goal must be reachable after unlocking gate`).not.toBeNull();

      // 4. Full optimal solution dir simulation reaches goal cleanly
      const dirs = getMazeSolutionDirs(maze, maze.start, false);
      let pos = maze.start;
      let hasKey = false;
      for (const dir of dirs) {
        const res = moveMazePlayer(maze, pos, hasKey, dir);
        expect(res.bumped).toBe(false);
        pos = res.pos;
        hasKey = res.hasKey;
      }
      expect(hasKey).toBe(true);
      expect(pos).toEqual(maze.goal);
      expect(getMazeHintPath(maze, maze.start, false).length).toBeGreaterThan(0);
    }
  });
});
