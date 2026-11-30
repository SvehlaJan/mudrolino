import { describe, expect, it } from 'vitest';
import { buildOddOneOutRound, type OddOneOutRound } from './oddOneOutLogic';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function assertValidRound(round: OddOneOutRound) {
  expect(round.items).toHaveLength(4);
  const ids = round.items.map(i => i.id);
  expect(new Set(ids).size).toBe(4);
  const keys = round.items.map(i => i.key);
  expect(new Set(keys).size).toBe(4);
  expect(ids).toContain(round.oddId);
  expect(round.groupIds).toHaveLength(3);
  expect(round.groupIds).not.toContain(round.oddId);
  expect(new Set([...round.groupIds, round.oddId])).toEqual(new Set(ids));
  expect(round.traitCue).toBeTruthy();
}

describe('buildOddOneOutRound (500-seed invariant checks)', () => {
  it('builds single-contrast rounds on easy', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildOddOneOutRound('easy', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.difficultyTag).toBe('easy');
    }
  });

  it('builds shared-distractor 1-rule rounds on medium', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildOddOneOutRound('medium', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.difficultyTag).toBe('medium');
    }
  });

  it('builds multi-attribute / corner-count / dot-count / habitat rounds on hard', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildOddOneOutRound('hard', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.difficultyTag).toBe('hard');
    }
  });
});
