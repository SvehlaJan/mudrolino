/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { findShortestPath, posKey } from '../../shared/game/logic/gridUtils';
import { buildCodePathPuzzle, simulateCodePath } from './codePathLogic';

describe('codePathLogic (500-seed BFS solvability & step-failure debugging)', () => {
  it('builds valid solvable puzzles with tier step counts and obstacle invariants across 500 seeds', () => {
    const configs = [
      { difficulty: 'easy' as const, size: 3, minSteps: 2, maxSteps: 3, minObstacles: 1, maxObstacles: 1 },
      { difficulty: 'medium' as const, size: 4, minSteps: 3, maxSteps: 5, minObstacles: 2, maxObstacles: 3 },
      { difficulty: 'hard' as const, size: 5, minSteps: 5, maxSteps: 7, minObstacles: 4, maxObstacles: 8 },
    ];

    for (const cfg of configs) {
      for (let seed = 0; seed < 500; seed += 1) {
        const puzzle = buildCodePathPuzzle(cfg.difficulty, seed % 3, seed + 1);
        expect(puzzle.rows).toBe(cfg.size);
        expect(puzzle.cols).toBe(cfg.size);
        expect(puzzle.obstacles.length).toBeGreaterThanOrEqual(cfg.minObstacles);
        expect(puzzle.obstacles.length).toBeLessThanOrEqual(cfg.maxObstacles);
        expect(puzzle.solutionDirs.length).toBeGreaterThanOrEqual(cfg.minSteps);
        expect(puzzle.solutionDirs.length).toBeLessThanOrEqual(cfg.maxSteps);

        if (cfg.difficulty === 'hard') {
          expect(new Set(puzzle.solutionDirs).size, `seed ${seed} hard must require turns`).toBeGreaterThanOrEqual(2);
        }

        const blocked = new Set(puzzle.obstacles.map(o => posKey(o.pos)));
        const bfs = findShortestPath({
          rows: puzzle.rows,
          cols: puzzle.cols,
          start: puzzle.start,
          goal: puzzle.goal,
          isBlocked: pos => blocked.has(posKey(pos)),
        });
        expect(bfs, `seed ${seed} (${cfg.difficulty}) must have BFS path`).not.toBeNull();
        expect(bfs!.length - 1).toBe(puzzle.solutionDirs.length);

        // Optimal program must reach goal cleanly
        const ok = simulateCodePath(puzzle, puzzle.solutionDirs);
        expect(ok.reachedGoal).toBe(true);
        expect(ok.failedStepIndex).toBeNull();
        expect(ok.failureReason).toBeNull();

        // Short program stops incomplete at last step
        const short = simulateCodePath(puzzle, puzzle.solutionDirs.slice(0, -1));
        expect(short.reachedGoal).toBe(false);
        expect(short.failureReason).toBe('incomplete');
        expect(short.failedStepIndex).toBe(puzzle.solutionDirs.length - 2);
      }
    }
  });

  it('reports exact colliding step index on boundary or obstacle hits', () => {
    const puzzle = buildCodePathPuzzle('easy', 0, 0);
    // Moving left from (0,0) collides immediately at step 0 if start is top-left
    const badAtZero = simulateCodePath(puzzle, ['up', 'right']);
    expect(badAtZero.reachedGoal).toBe(false);
    expect(badAtZero.failureReason).toBe('collision');
    expect(badAtZero.failedStepIndex).toBe(0);

    // Taking first valid step, then reversing out of bounds fails at step index 1
    const firstValid = puzzle.solutionDirs[0]!;
    const reverse = firstValid === 'right' ? 'left' : 'up';
    const backOut = firstValid === 'right' ? 'up' : 'left';
    const badAtOne = simulateCodePath(puzzle, [firstValid, backOut, reverse]);
    expect(badAtOne.reachedGoal).toBe(false);
    expect(badAtOne.failureReason).toBe('collision');
    expect(badAtOne.failedStepIndex).toBe(1);
  });
});
