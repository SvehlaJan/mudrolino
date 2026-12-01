/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { RULE_SWITCH_TOTAL_ROUNDS, buildRuleSwitchSessionRounds } from './ruleSwitchLogic';

describe('ruleSwitchLogic (500-seed DCCS rule schedule & incongruence invariants)', () => {
  it('enforces 6 rounds, 100% incongruent stimuli, and exact tier switch schedules across 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const easy = buildRuleSwitchSessionRounds('easy', seed + 1);
      const medium = buildRuleSwitchSessionRounds('medium', seed + 101);
      const hard = buildRuleSwitchSessionRounds('hard', seed + 1001);

      expect(easy).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);
      expect(medium).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);
      expect(hard).toHaveLength(RULE_SWITCH_TOTAL_ROUNDS);

      expect(easy.filter(r => r.isSwitchRound)).toHaveLength(0);
      expect(medium.map(r => r.isSwitchRound)).toEqual([false, false, false, true, false, false]);
      expect(hard.map(r => r.isSwitchRound)).toEqual([false, false, true, false, true, false]);

      // Medium flips exactly once at round 3 (3+3)
      expect(medium[0]!.activeRule).toBe(medium[2]!.activeRule);
      expect(medium[3]!.activeRule).not.toBe(medium[2]!.activeRule);
      expect(medium[3]!.activeRule).toBe(medium[5]!.activeRule);

      // Hard flips twice at rounds 2 and 4 (2+2+2)
      expect(hard[0]!.activeRule).toBe(hard[1]!.activeRule);
      expect(hard[2]!.activeRule).not.toBe(hard[1]!.activeRule);
      expect(hard[4]!.activeRule).not.toBe(hard[3]!.activeRule);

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
  });
});
