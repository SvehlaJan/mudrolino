import { describe, expect, it } from 'vitest';
import { buildPatternRound, type PatternRound } from './patternsLogic';

function seededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function assertValidRound(round: PatternRound) {
  expect(round.sequence.length).toBeGreaterThanOrEqual(4);
  expect(round.missingIndex).toBeGreaterThanOrEqual(0);
  expect(round.missingIndex).toBeLessThan(round.sequence.length);
  expect(round.sequence[round.missingIndex]).toBeNull();
  const keys = round.options.map(opt => opt.key);
  expect(new Set(keys).size).toBe(round.options.length);
  expect(round.options.filter(opt => opt.id === round.correctId)).toHaveLength(1);
  expect(round.unitLength).toBeGreaterThanOrEqual(1);
}

describe('buildPatternRound (500-seed uniqueness & tier contracts)', () => {
  it('generates ABAB/AABB end-completion with 3 unique options on easy', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildPatternRound('easy', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.options).toHaveLength(3);
      expect(round.missingIndex).toBe(round.sequence.length - 1);
      expect(['ABAB', 'AABB']).toContain(round.ruleTag);
    }
  });

  it('generates AAB/ABB/ABC and occasional middle gaps with 4 unique options on medium', () => {
    let sawMiddleGap = false;
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildPatternRound('medium', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.options).toHaveLength(4);
      if (round.missingIndex < round.sequence.length - 1) sawMiddleGap = true;
      expect(['AAB', 'ABB', 'ABC']).toContain(round.ruleTag);
    }
    expect(sawMiddleGap).toBe(true);
  });

  it('generates transfer abstraction and growing patterns with 4 unique options on hard', () => {
    let sawTransfer = false;
    let sawGrowing = false;
    for (let seed = 0; seed < 500; seed += 1) {
      const round = buildPatternRound('hard', seed % 5, seededRng(seed));
      assertValidRound(round);
      expect(round.options).toHaveLength(4);
      if (round.ruleTag === 'transfer') {
        sawTransfer = true;
        expect(round.referenceSequence).toBeDefined();
        const refKeys = new Set(round.referenceSequence!.map(item => item.key));
        const targetKeys = round.sequence.filter(Boolean).map(item => item!.key);
        expect(targetKeys.every(k => !refKeys.has(k))).toBe(true);
      }
      if (round.ruleTag === 'growing') sawGrowing = true;
    }
    expect(sawTransfer).toBe(true);
    expect(sawGrowing).toBe(true);
  });
});
