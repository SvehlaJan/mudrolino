/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { applyChoiceMiss, createChoiceHintState, type ChoiceHintState } from './logicHint';

export interface ChoicePuzzleManagedState<TRound> {
  round: TRound;
  hint: ChoiceHintState;
}

export function createChoicePuzzleRoundManager<TRound>(buildRound: () => TRound) {
  return {
    startRound(): ChoicePuzzleManagedState<TRound> {
      return {
        round: buildRound(),
        hint: createChoiceHintState(),
      };
    },
    registerMiss(
      current: ChoicePuzzleManagedState<TRound>,
      wrongId: string,
      allOptionIds: readonly string[],
    ): ChoicePuzzleManagedState<TRound> {
      if (current.hint.eliminatedIds.includes(wrongId)) {
        return current;
      }
      return {
        ...current,
        hint: applyChoiceMiss(current.hint, wrongId, allOptionIds),
      };
    },
  };
}
