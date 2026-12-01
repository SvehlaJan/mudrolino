/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LogicDifficulty } from '../../shared/types';
import { createSeededRng } from '../../shared/game/logic/gridUtils';
import {
  LOGIC_COLOR_IDS,
  type LogicColorId,
  type LogicShapeKind,
  type LogicToken,
} from '../../shared/game/logic/logicPalette';

export type SortingRule = 'color' | 'shape';

export interface RuleSwitchRound {
  id: string;
  roundIndex: number;
  activeRule: SortingRule;
  isSwitchRound: boolean;
  leftTray: LogicToken;
  rightTray: LogicToken;
  stimulus: LogicToken;
  correctSide: 'left' | 'right';
}

export const RULE_SWITCH_TOTAL_ROUNDS = 6;

const RULE_SWITCH_SHAPES: readonly LogicShapeKind[] = ['circle', 'square', 'triangle', 'star', 'heart'];

function pickPair<T>(items: readonly T[], rng: () => number): [T, T] {
  const firstIdx = Math.floor(rng() * items.length);
  let secondIdx = Math.floor(rng() * (items.length - 1));
  if (secondIdx >= firstIdx) secondIdx += 1;
  return [items[firstIdx]!, items[secondIdx]!];
}

function resolveRuleSchedule(difficulty: LogicDifficulty, initialRule: SortingRule, roundIndex: number): {
  activeRule: SortingRule;
  isSwitchRound: boolean;
} {
  const flipped: SortingRule = initialRule === 'color' ? 'shape' : 'color';
  if (difficulty === 'easy') {
    // Easy switches once mid-session (rounds 0-2 -> rule A, rounds 3-5 -> rule B).
    const activeRule = roundIndex >= 3 ? flipped : initialRule;
    return { activeRule, isSwitchRound: roundIndex === 3 };
  }
  if (difficulty === 'medium') {
    // Medium switches twice (rounds 0-1 -> rule A, 2-3 -> rule B, 4-5 -> rule A).
    const activeRule = roundIndex >= 2 && roundIndex < 4 ? flipped : initialRule;
    return { activeRule, isSwitchRound: roundIndex === 2 || roundIndex === 4 };
  }
  // Hard switches three times across 6 rounds: A, A, B, A, A, B.
  const activeRule = roundIndex === 2 || roundIndex === 5 ? flipped : initialRule;
  return { activeRule, isSwitchRound: roundIndex === 2 || roundIndex === 3 || roundIndex === 5 };
}

export function buildRuleSwitchSessionRounds(
  difficulty: LogicDifficulty,
  seedOffset = 0,
): RuleSwitchRound[] {
  const rng = createSeededRng(3313 + seedOffset * 197 + difficulty.length * 601);
  const initialRule: SortingRule = rng() < 0.5 ? 'color' : 'shape';

  const rounds: RuleSwitchRound[] = [];
  for (let roundIndex = 0; roundIndex < RULE_SWITCH_TOTAL_ROUNDS; roundIndex += 1) {
    const { activeRule, isSwitchRound } = resolveRuleSchedule(difficulty, initialRule, roundIndex);
    const [leftColor, rightColor] = pickPair<LogicColorId>(LOGIC_COLOR_IDS, rng);
    const [leftShape, rightShape] = pickPair<LogicShapeKind>(RULE_SWITCH_SHAPES, rng);

    const leftTray: LogicToken = { shape: leftShape, color: leftColor, size: 'lg' };
    const rightTray: LogicToken = { shape: rightShape, color: rightColor, size: 'lg' };

    // Always build an incongruent stimulus: color matches one tray, shape matches the other.
    const colorMatchesLeft = rng() < 0.5;
    const stimulus: LogicToken = colorMatchesLeft
      ? { color: leftColor, shape: rightShape, size: 'lg' }
      : { color: rightColor, shape: leftShape, size: 'lg' };

    const correctSide: 'left' | 'right' =
      activeRule === 'color'
        ? colorMatchesLeft
          ? 'left'
          : 'right'
        : colorMatchesLeft
          ? 'right'
          : 'left';

    rounds.push({
      id: `rule-switch-${difficulty}-${roundIndex}-${seedOffset}`,
      roundIndex,
      activeRule,
      isSwitchRound,
      leftTray,
      rightTray,
      stimulus,
      correctSide,
    });
  }
  return rounds;
}
