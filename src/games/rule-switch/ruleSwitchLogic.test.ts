/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { RULE_SWITCH_TOTAL_ROUNDS, buildRuleSwitchSessionRounds } from './ruleSwitchLogic';

describe('ruleSwitchLogic (500-seed DCCS rule schedule & incongruence invariants)', () => {
  it('enforces 6 rounds, 100% incongruent stimuli, balanced starting rules, and 1/2/3 switches per tier across 500 seeds', () => {
    const initialRulesSeen = new Set<'color' | 'shape'>();
    for (let seed = 0; seed < 500; seed += 1) {
      const easy = buildRuleSwitchSessionRounds('easy', seed + 1);
      const medium = buildRuleSwitchSessionRounds('medium', seed + 101);
      const hard = buildRuleSwitchSessionRounds('hard', seed + 1001);
      initialRulesSeen.add(easy[0]!.activeRule);

      expect(easy).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);
      expect(medium).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);
      expect(hard).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);

      // Switch flags strictly match 1 (easy), 2 (medium), and 3 (hard) transitions
      expect(easy.map(r => r.isSwitchRound)).toEqual([false, false, false, true, false, false]);
      expect(medium.map(r => r.isSwitchRound)).toEqual([false, false, true, false, true, false]);
      expect(hard.map(r => r.isSwitchRound)).toEqual([false, false, true, true, false, true]);

      // Easy flips once at round 3 (3+3)
      expect(easy[0]!.activeRule).toBe(easy[2]!.activeRule);
      expect(easy[3]!.activeRule).not.toBe(easy[2]!.activeRule);
      expect(easy[3]!.activeRule).toBe(easy[5]!.activeRule);

      // Medium flips twice at rounds 2 and 4 (2+2+2)
      expect(medium[0]!.activeRule).toBe(medium[1]!.activeRule);
      expect(medium[2]!.activeRule).not.toBe(medium[1]!.activeRule);
      expect(medium[4]!.activeRule).not.toBe(medium[3]!.activeRule);

      // Hard flips three times at rounds 2, 3, and 5 (A, A, B, A, A, B)
      expect(hard[0]!.activeRule).toBe(hard[1]!.activeRule);
      expect(hard[2]!.activeRule).not.toBe(hard[1]!.activeRule);
      expect(hard[3]!.activeRule).not.toBe(hard[2]!.activeRule);
      expect(hard[4]!.activeRule).toBe(hard[3]!.activeRule);
      expect(hard[5]!.activeRule).not.toBe(hard[4]!.activeRule);

      for (const round of [...easy, ...medium, ...hard]) {
        // Trays must differ on BOTH color and shape
        expect(round.leftTray.color).not.toBe(round.rightTray.color);
        expect(round.leftTray.shape).not.toBe(round.rightTray.shape);

        // 100% incongruent: color matches one tray, shape matches the OTHER tray
        const colorMatchesLeft = round.stimulus.color === round.leftTray.color;
        const colorMatchesRight = round.stimulus.color === round.rightTray.color;
        const shapeMatchesLeft = round.stimulus.shape === round.leftTray.shape;
        const shapeMatchesRight = round.stimulus.shape === round.rightTray.shape;

        expect(colorMatchesLeft !== colorMatchesRight).toBe(true);
        expect(shapeMatchesLeft !== shapeMatchesRight).toBe(true);
        expect(colorMatchesLeft).not.toBe(shapeMatchesLeft);

        // Correct side matches active rule strictly
        const expectedSide =
          round.activeRule === 'color'
            ? colorMatchesLeft
              ? 'left'
              : 'right'
            : shapeMatchesLeft
              ? 'left'
              : 'right';
        expect(round.correctSide).toBe(expectedSide);
      }
    }
    expect(initialRulesSeen).toEqual(new Set(['color', 'shape']));
  });
});
