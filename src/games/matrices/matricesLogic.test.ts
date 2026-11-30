import { describe, expect, it } from 'vitest';
import { buildMatrixRound, type MatrixRound } from './matricesLogic';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function assertValidRound(round: MatrixRound) {
  expect(round.cells).toHaveLength(round.size);
  for (const row of round.cells) {
    expect(row).toHaveLength(round.size);
  }
  expect(round.cells[round.size - 1][round.size - 1]).toBeNull();
  const keys = round.options.map(opt => opt.key);
  expect(new Set(keys).size).toBe(round.options.length);
  expect(round.options.filter(opt => opt.id === round.correctId)).toHaveLength(1);
}

describe('buildMatrixRound (500-seed uniqueness & difficulty contracts)', () => {
  it('generates 2x2 1-attribute matrices with 3 unique options on easy', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildMatrixRound('easy', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.size).toBe(2);
      expect(round.options).toHaveLength(3);
    }
  });

  it('generates 2x2 2-attribute matrices and emoji analogies with 4 unique options on medium', () => {
    let sawAnalogy = false;
    let sawMatrix = false;
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildMatrixRound('medium', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.size).toBe(2);
      expect(round.options).toHaveLength(4);
      if (round.mode === 'analogy') sawAnalogy = true;
      if (round.mode === 'matrix-2attr') sawMatrix = true;
    }
    expect(sawAnalogy).toBe(true);
    expect(sawMatrix).toBe(true);
  });

  it('generates 3x3 Raven-style matrices with 4 unique options on hard', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildMatrixRound('hard', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.size).toBe(3);
      expect(round.options).toHaveLength(4);
    }
  });
});
