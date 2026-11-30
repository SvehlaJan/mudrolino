/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LogicDifficulty } from '../../shared/types';
import { LOGIC_COLOR_IDS, type LogicColorId } from '../../shared/game/logic/logicPalette';
import { createSeededRng } from '../../shared/game/logic/gridUtils';

export type MirrorCell = LogicColorId | null;

export interface MirrorPuzzle {
  id: string;
  difficulty: LogicDifficulty;
  rows: number;
  cols: number;
  palette: LogicColorId[];
  leftHalf: MirrorCell[][];
}

// Left-half pixel patterns mirrored across the center axis (`'.'` = empty, `'0'|'1'|'2'` = palette index).
const EASY_PATTERNS: readonly (readonly string[])[] = [
  ['.0', '00', '00'],
  ['00', '.0', '00'],
  ['.0', '00', '.0'],
  ['0.', '00', '0.'],
  ['.0', '0.', '00'],
  ['00', '0.', '.0'],
];

const MEDIUM_PATTERNS: readonly (readonly string[])[] = [
  ['.0', '00', '.1', '11'],
  ['01', '00', '.1', '01'],
  ['.0', '01', '11', '.0'],
  ['1.', '10', '00', '.1'],
  ['.1', '01', '00', '.0'],
  ['0.', '01', '.1', '01'],
];

const HARD_PATTERNS: readonly (readonly string[])[] = [
  ['..0', '.01', '012', '.12', '..2'],
  ['.0.', '010', '121', '.21', '222'],
  ['0.1', '011', '.12', '212', '2.0'],
  ['..0', '.10', '120', '012', '.22'],
  ['.01', '012', '120', '.12', '..1'],
  ['0..', '01.', '120', '210', '.22'],
];

function rotatedPalette(count: number, rng: () => number): LogicColorId[] {
  const pool = [...LOGIC_COLOR_IDS];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool.slice(0, count);
}

function decodePattern(template: readonly string[], palette: readonly LogicColorId[]): MirrorCell[][] {
  return template.map(row =>
    Array.from(row, ch => {
      if (ch === '.') return null;
      const idx = Number(ch);
      return palette[idx] ?? palette[0] ?? null;
    }),
  );
}

export function getMirroredLeftCol(cols: number, rightHalfCol: number): number {
  const half = cols / 2;
  return half - 1 - rightHalfCol;
}

export function buildMirrorPuzzle(
  difficulty: LogicDifficulty,
  roundIndex: number,
  seedOffset = 0,
): MirrorPuzzle {
  const seed = (roundIndex + 1) * 5381 + seedOffset * 97 + difficulty.length * 311;
  const rng = createSeededRng(seed);

  if (difficulty === 'easy') {
    const palette = rotatedPalette(1, rng);
    const template = EASY_PATTERNS[(roundIndex + seedOffset) % EASY_PATTERNS.length]!;
    return {
      id: `mirror-easy-${roundIndex}-${seedOffset}`,
      difficulty,
      rows: 3,
      cols: 4,
      palette,
      leftHalf: decodePattern(template, palette),
    };
  }

  if (difficulty === 'medium') {
    const palette = rotatedPalette(2, rng);
    const template = MEDIUM_PATTERNS[(roundIndex + seedOffset) % MEDIUM_PATTERNS.length]!;
    return {
      id: `mirror-medium-${roundIndex}-${seedOffset}`,
      difficulty,
      rows: 4,
      cols: 4,
      palette,
      leftHalf: decodePattern(template, palette),
    };
  }

  const palette = rotatedPalette(3, rng);
  const template = HARD_PATTERNS[(roundIndex + seedOffset) % HARD_PATTERNS.length]!;
  return {
    id: `mirror-hard-${roundIndex}-${seedOffset}`,
    difficulty,
    rows: 5,
    cols: 6,
    palette,
    leftHalf: decodePattern(template, palette),
  };
}

export function createEmptyRightHalf(puzzle: MirrorPuzzle): MirrorCell[][] {
  const halfCols = puzzle.cols / 2;
  return Array.from({ length: puzzle.rows }, () => Array.from({ length: halfCols }, () => null));
}

export function getMirrorSolutionRightHalf(puzzle: MirrorPuzzle): MirrorCell[][] {
  const halfCols = puzzle.cols / 2;
  return Array.from({ length: puzzle.rows }, (_, r) =>
    Array.from({ length: halfCols }, (_, rightCol) => {
      const leftCol = getMirroredLeftCol(puzzle.cols, rightCol);
      return puzzle.leftHalf[r]![leftCol]!;
    }),
  );
}

export function isMirrorSolved(puzzle: MirrorPuzzle, rightHalf: readonly (readonly MirrorCell[])[]): boolean {
  const halfCols = puzzle.cols / 2;
  for (let r = 0; r < puzzle.rows; r += 1) {
    for (let rightCol = 0; rightCol < halfCols; rightCol += 1) {
      const expected = puzzle.leftHalf[r]![getMirroredLeftCol(puzzle.cols, rightCol)]!;
      if (rightHalf[r]?.[rightCol] !== expected) return false;
    }
  }
  return true;
}

export function evaluateMirrorTap({
  puzzle,
  rightHalf,
  r,
  rightCol,
  selectedColor,
}: {
  puzzle: MirrorPuzzle;
  rightHalf: readonly (readonly MirrorCell[])[];
  r: number;
  rightCol: number;
  selectedColor: LogicColorId;
}): {
  nextRightHalf: MirrorCell[][];
  isValid: boolean;
  isSolved: boolean;
  mirroredLeftCol: number;
} {
  const mirroredLeftCol = getMirroredLeftCol(puzzle.cols, rightCol);
  const expected = puzzle.leftHalf[r]?.[mirroredLeftCol] ?? null;
  const clone = rightHalf.map(row => [...row]);

  if (expected === null || selectedColor !== expected) {
    return {
      nextRightHalf: clone,
      isValid: false,
      isSolved: isMirrorSolved(puzzle, clone),
      mirroredLeftCol,
    };
  }

  clone[r]![rightCol] = expected;
  return {
    nextRightHalf: clone,
    isValid: true,
    isSolved: isMirrorSolved(puzzle, clone),
    mirroredLeftCol,
  };
}
