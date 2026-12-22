/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  RULE_SWITCH_MIN_RULE_RUN,
  RULE_SWITCH_TOTAL_ROUNDS,
  buildRuleSwitchSessionRounds,
  type RuleSwitchRound,
  type RuleSwitchSide,
} from './ruleSwitchLogic';

function assertMinRuleRun(rounds: readonly RuleSwitchRound[], minRun: number): void {
  let runLength = 1;
  for (let i = 1; i < rounds.length; i += 1) {
    if (rounds[i]!.activeRule === rounds[i - 1]!.activeRule) {
      runLength += 1;
    } else {
      expect(runLength).toBeGreaterThanOrEqual(minRun);
      runLength = 1;
    }
  }
  expect(runLength).toBeGreaterThanOrEqual(minRun);
}

describe('ruleSwitchLogic (500-seed DCCS rule schedule & incongruence invariants)', () => {
  it('enforces 6 rounds, min 2-round rule runs, 100% incongruent stimuli, and 2/2/4 trays per tier across 500 seeds', () => {
    const initialRulesSeen = new Set<'color' | 'shape'>();
    const hardCorrectSidesSeen = new Set<RuleSwitchSide>();

    for (let seed = 0; seed < 500; seed += 1) {
      const easy = buildRuleSwitchSessionRounds('easy', seed + 1);
      const medium = buildRuleSwitchSessionRounds('medium', seed + 101);
      const hard = buildRuleSwitchSessionRounds('hard', seed + 1001);
      initialRulesSeen.add(easy[0]!.activeRule);

      expect(easy).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);
      expect(medium).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);
      expect(hard).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);

      // Switch flags strictly match 1 (easy: 3+3) and 2 (medium/hard: 2+2+2) transitions
      expect(easy.map(r => r.isSwitchRound)).toEqual([false, false, false, true, false, false]);
      expect(medium.map(r => r.isSwitchRound)).toEqual([false, false, true, false, true, false]);
      expect(hard.map(r => r.isSwitchRound)).toEqual([false, false, true, false, true, false]);

      // Every rule run lasts at least RULE_SWITCH_MIN_RULE_RUN (2) rounds across all tiers
      assertMinRuleRun(easy, RULE_SWITCH_MIN_RULE_RUN);
      assertMinRuleRun(medium, RULE_SWITCH_MIN_RULE_RUN);
      assertMinRuleRun(hard, RULE_SWITCH_MIN_RULE_RUN);

      // Easy flips once at round 3 (3+3)
      expect(easy[0]!.activeRule).toBe(easy[2]!.activeRule);
      expect(easy[3]!.activeRule).not.toBe(easy[2]!.activeRule);
      expect(easy[3]!.activeRule).toBe(easy[5]!.activeRule);

      // Medium and hard flip twice at rounds 2 and 4 (2+2+2)
      for (const tier of [medium, hard]) {
        expect(tier[0]!.activeRule).toBe(tier[1]!.activeRule);
        expect(tier[2]!.activeRule).not.toBe(tier[1]!.activeRule);
        expect(tier[2]!.activeRule).toBe(tier[3]!.activeRule);
        expect(tier[4]!.activeRule).not.toBe(tier[3]!.activeRule);
        expect(tier[4]!.activeRule).toBe(tier[5]!.activeRule);
      }

      // Tray counts and sides per difficulty
      for (const round of easy) {
        expect(round.trays.map(t => t.side)).toEqual(['left', 'right']);
      }
      for (const round of medium) {
        expect(round.trays.map(t => t.side)).toEqual(['left', 'right']);
      }
      for (const round of hard) {
        expect(round.trays.map(t => t.side)).toEqual(['card-1', 'card-2', 'card-3', 'card-4']);
        hardCorrectSidesSeen.add(round.correctSide);
      }

      for (const round of [...easy, ...medium, ...hard]) {
        // Trays must have distinct colors and distinct shapes
        expect(new Set(round.trays.map(t => t.token.color)).size).toBe(round.trays.length);
        expect(new Set(round.trays.map(t => t.token.shape)).size).toBe(round.trays.length);

        // 100% incongruent: color matches exactly one tray, shape matches a DIFFERENT tray
        const colorMatches = round.trays.filter(t => t.token.color === round.stimulus.color);
        const shapeMatches = round.trays.filter(t => t.token.shape === round.stimulus.shape);

        expect(colorMatches).toHaveLength(1);
        expect(shapeMatches).toHaveLength(1);
        expect(colorMatches[0]!.side).not.toBe(shapeMatches[0]!.side);

        // On hard (4 trays), the remaining 2 trays match neither color nor shape
        if (round.trays.length === 4) {
          const neutralTrays = round.trays.filter(
            t => t.token.color !== round.stimulus.color && t.token.shape !== round.stimulus.shape,
          );
          expect(neutralTrays).toHaveLength(round.trays.length - 2);
        }

        // Correct side matches active rule strictly
        const expectedSide = round.activeRule === 'color' ? colorMatches[0]!.side : shapeMatches[0]!.side;
        expect(round.correctSide).toBe(expectedSide);
      }
    }

    expect(initialRulesSeen).toEqual(new Set(['color', 'shape']));
    expect(hardCorrectSidesSeen).toEqual(new Set(['card-1', 'card-2', 'card-3', 'card-4']));
  }, 15_000);
});
