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
export type RuleSwitchSide = 'left' | 'right' | 'card-1' | 'card-2' | 'card-3' | 'card-4';

export interface RuleSwitchTray {
  side: RuleSwitchSide;
  token: LogicToken;
}

export interface RuleSwitchRound {
  id: string;
  roundIndex: number;
  activeRule: SortingRule;
  isSwitchRound: boolean;
  trays: readonly RuleSwitchTray[];
  stimulus: LogicToken;
  correctSide: RuleSwitchSide;
}

export const RULE_SWITCH_TOTAL_ROUNDS = 6;
export const RULE_SWITCH_MIN_RULE_RUN = 2;

const RULE_SWITCH_SHAPES: readonly LogicShapeKind[] = ['circle', 'square', 'triangle', 'star', 'heart'];

function pickDistinct<T>(items: readonly T[], count: number, rng: () => number): T[] {
  const pool = [...items];
  for (let i = 0; i < count; i += 1) {
    const idx = i + Math.floor(rng() * (pool.length - i));
    const current = pool[i]!;
    pool[i] = pool[idx]!;
    pool[idx] = current;
  }
  return pool.slice(0, count);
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
  // Medium and hard switch twice (rounds 0-1 -> rule A, 2-3 -> rule B, 4-5 -> rule A),
  // keeping every active rule for at least 2 consecutive rounds.
  const activeRule = roundIndex >= 2 && roundIndex < 4 ? flipped : initialRule;
  return { activeRule, isSwitchRound: roundIndex === 2 || roundIndex === 4 };
}

export function buildRuleSwitchSessionRounds(
  difficulty: LogicDifficulty,
  seedOffset = 0,
): RuleSwitchRound[] {
  const rng = createSeededRng(3313 + seedOffset * 197 + difficulty.length * 601);
  const initialRule: SortingRule = rng() < 0.5 ? 'color' : 'shape';
  const sides: readonly RuleSwitchSide[] =
    difficulty === 'hard' ? ['card-1', 'card-2', 'card-3', 'card-4'] : ['left', 'right'];

  const rounds: RuleSwitchRound[] = [];
  for (let roundIndex = 0; roundIndex < RULE_SWITCH_TOTAL_ROUNDS; roundIndex += 1) {
    const { activeRule, isSwitchRound } = resolveRuleSchedule(difficulty, initialRule, roundIndex);
    const colors = pickDistinct<LogicColorId>(LOGIC_COLOR_IDS, sides.length, rng);
    const shapes = pickDistinct<LogicShapeKind>(RULE_SWITCH_SHAPES, sides.length, rng);

    const trays: RuleSwitchTray[] = sides.map((side, index) => ({
      side,
      token: { shape: shapes[index]!, color: colors[index]!, size: 'lg' },
    }));

    // Always build an incongruent stimulus: color matches one tray, shape matches a different tray.
    const colorMatchIndex = Math.floor(rng() * trays.length);
    let shapeMatchIndex = Math.floor(rng() * (trays.length - 1));
    if (shapeMatchIndex >= colorMatchIndex) shapeMatchIndex += 1;

    const stimulus: LogicToken = {
      color: trays[colorMatchIndex]!.token.color,
      shape: trays[shapeMatchIndex]!.token.shape,
      size: 'lg',
    };

    const correctSide: RuleSwitchSide =
      activeRule === 'color' ? trays[colorMatchIndex]!.side : trays[shapeMatchIndex]!.side;

    rounds.push({
      id: `rule-switch-${difficulty}-${roundIndex}-${seedOffset}`,
      roundIndex,
      activeRule,
      isSwitchRound,
      trays,
      stimulus,
      correctSide,
    });
  }
  return rounds;
}
