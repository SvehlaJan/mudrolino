/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  DIR_DELTAS,
  createSessionSeedOffset,
  findShortestPath,
  inBounds,
  pathToDirs,
  posKey,
  samePos,
  stepPos,
  traceStraightLine,
} from './gridUtils';

describe('gridUtils', () => {
  it('validates bounds and steps in cardinal directions', () => {
    expect(inBounds({ r: 0, c: 0 }, 3, 3)).toBe(true);
    expect(inBounds({ r: 2, c: 2 }, 3, 3)).toBe(true);
    expect(inBounds({ r: -1, c: 0 }, 3, 3)).toBe(false);
    expect(inBounds({ r: 3, c: 1 }, 3, 3)).toBe(false);
    expect(DIR_DELTAS.up).toEqual({ dr: -1, dc: 0 });
    expect(stepPos({ r: 1, c: 1 }, 'right')).toEqual({ r: 1, c: 2 });
    expect(samePos({ r: 1, c: 2 }, { r: 1, c: 2 })).toBe(true);
    expect(posKey({ r: 2, c: 4 })).toBe('2,4');
  });

  it('finds BFS shortest path around walls and converts path to dirs', () => {
    const walls = new Set(['0,1', '1,1', '2,1', '3,1']);
    const path = findShortestPath({
      rows: 5,
      cols: 5,
      start: { r: 0, c: 0 },
      goal: { r: 0, c: 2 },
      isBlocked: pos => walls.has(posKey(pos)),
    });

    expect(path).not.toBeNull();
    // Must go down to row 4, across col 1, then back up to (0,2): 10 steps = 11 positions
    expect(path!.length).toBe(11);
    expect(path![0]).toEqual({ r: 0, c: 0 });
    expect(path!.at(-1)).toEqual({ r: 0, c: 2 });

    const dirs = pathToDirs(path!);
    expect(dirs).toEqual(['down', 'down', 'down', 'down', 'right', 'right', 'up', 'up', 'up', 'up']);
  });

  it('returns null when goal is unreachable', () => {
    const walls = new Set(['0,1', '1,0', '1,1']);
    const path = findShortestPath({
      rows: 3,
      cols: 3,
      start: { r: 0, c: 0 },
      goal: { r: 2, c: 2 },
      isBlocked: pos => walls.has(posKey(pos)),
    });
    expect(path).toBeNull();
  });

  it('traces unobstructed straight corridor segments and rejects diagonals or blocked targets', () => {
    const walls = new Set(['1,2']);
    expect(
      traceStraightLine({
        rows: 4,
        cols: 4,
        from: { r: 1, c: 0 },
        to: { r: 1, c: 3 },
        isBlocked: pos => walls.has(posKey(pos)),
      }),
    ).toEqual([]);

    expect(
      traceStraightLine({
        rows: 4,
        cols: 4,
        from: { r: 0, c: 0 },
        to: { r: 3, c: 0 },
        isBlocked: pos => walls.has(posKey(pos)),
      }),
    ).toEqual([
      { r: 1, c: 0 },
      { r: 2, c: 0 },
      { r: 3, c: 0 },
    ]);

    expect(
      traceStraightLine({
        rows: 4,
        cols: 4,
        from: { r: 0, c: 0 },
        to: { r: 1, c: 1 },
        isBlocked: () => false,
      }),
    ).toEqual([]);
  });

  it('computes bounded integer session seed offsets from the provided RNG', () => {
    expect(createSessionSeedOffset(() => 0)).toBe(0);
    expect(createSessionSeedOffset(() => 0.42)).toBe(42_000);
    expect(createSessionSeedOffset(() => 0.999999)).toBe(99_999);
    const sample = createSessionSeedOffset();
    expect(Number.isInteger(sample)).toBe(true);
    expect(sample).toBeGreaterThanOrEqual(0);
    expect(sample).toBeLessThan(100_000);
  });
});
