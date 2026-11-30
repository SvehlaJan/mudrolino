/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  buildMirrorPuzzle,
  createEmptyRightHalf,
  evaluateMirrorTap,
  getMirrorSolutionRightHalf,
  getMirroredLeftCol,
  isMirrorSolved,
} from './mirrorLogic';

describe('mirrorLogic (500-seed symmetry & completion invariants)', () => {
  it('validates mirrored column index mapping across easy/medium/hard sizes', () => {
    expect(getMirroredLeftCol(4, 0)).toBe(1);
    expect(getMirroredLeftCol(4, 1)).toBe(0);
    expect(getMirroredLeftCol(6, 0)).toBe(2);
    expect(getMirroredLeftCol(6, 2)).toBe(0);
  });

  it('builds valid symmetric puzzles across 500 seeds per tier and rejects empty/mismatched taps', () => {
    const configs = [
      { difficulty: 'easy' as const, rows: 3, cols: 4, colors: 1 },
      { difficulty: 'medium' as const, rows: 4, cols: 4, colors: 2 },
      { difficulty: 'hard' as const, rows: 5, cols: 6, colors: 3 },
    ];

    for (const cfg of configs) {
      for (let seed = 0; seed < 500; seed += 1) {
        const puzzle = buildMirrorPuzzle(cfg.difficulty, seed % 3, seed + 1);
        expect(puzzle.rows).toBe(cfg.rows);
        expect(puzzle.cols).toBe(cfg.cols);
        expect(puzzle.palette).toHaveLength(cfg.colors);
        expect(puzzle.leftHalf).toHaveLength(cfg.rows);

        const solution = getMirrorSolutionRightHalf(puzzle);
        let filledCount = 0;
        let emptySlot: { r: number; rightCol: number } | null = null;
        const usedColors = new Set<string>();

        for (let r = 0; r < puzzle.rows; r += 1) {
          for (let rightCol = 0; rightCol < puzzle.cols / 2; rightCol += 1) {
            const expected = puzzle.leftHalf[r]![getMirroredLeftCol(puzzle.cols, rightCol)]!;
            expect(solution[r]![rightCol]).toBe(expected);
            if (expected) {
              filledCount += 1;
              usedColors.add(expected);
            } else if (!emptySlot) {
              emptySlot = { r, rightCol };
            }
          }
        }

        expect(filledCount, `seed ${seed} (${cfg.difficulty}) must have non-empty cells`).toBeGreaterThanOrEqual(3);
        expect(usedColors.size, `seed ${seed} (${cfg.difficulty}) should use full tier palette`).toBe(cfg.colors);

        let rightHalf = createEmptyRightHalf(puzzle);
        expect(isMirrorSolved(puzzle, rightHalf)).toBe(false);

        if (emptySlot) {
          const wrongRes = evaluateMirrorTap({
            puzzle,
            rightHalf,
            r: emptySlot.r,
            rightCol: emptySlot.rightCol,
            selectedColor: puzzle.palette[0]!,
          });
          expect(wrongRes.isValid).toBe(false);
          expect(wrongRes.isSolved).toBe(false);
          rightHalf = wrongRes.nextRightHalf;
        }

        for (let r = 0; r < puzzle.rows; r += 1) {
          for (let rightCol = 0; rightCol < puzzle.cols / 2; rightCol += 1) {
            const color = solution[r]![rightCol];
            if (!color) continue;
            const res = evaluateMirrorTap({ puzzle, rightHalf, r, rightCol, selectedColor: color });
            expect(res.isValid).toBe(true);
            rightHalf = res.nextRightHalf;
          }
        }

        expect(isMirrorSolved(puzzle, rightHalf)).toBe(true);
      }
    }
  });
});
