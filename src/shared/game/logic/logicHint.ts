/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface ChoiceHintState {
  missCount: number;
  hintLevel: 0 | 1 | 2 | 3;
  eliminatedIds: string[];
  spotlightCorrect: boolean;
}

export function createChoiceHintState(): ChoiceHintState {
  return {
    missCount: 0,
    hintLevel: 0,
    eliminatedIds: [],
    spotlightCorrect: false,
  };
}

/**
 * Enforces Mudrolíno's 3rd-miss progressive Hint contract (ADR-0002):
 * - Misses 1 & 2: retry feedback only (no dimming, no structural hint)
 * - Miss 3: eliminate tapped option + structural hint level 1
 * - Miss 4: eliminate tapped option + structural hint level 2 (or spotlight if 1 active option left)
 * - Miss 5+: spotlight correct option (hintLevel 3)
 */
export function applyChoiceMiss(
  prev: ChoiceHintState,
  wrongId: string,
  allCandidateIds: readonly string[],
): ChoiceHintState {
  const missCount = prev.missCount + 1;
  if (missCount <= 2) {
    return {
      missCount,
      hintLevel: 0,
      eliminatedIds: prev.eliminatedIds,
      spotlightCorrect: false,
    };
  }

  const eliminatedIds = prev.eliminatedIds.includes(wrongId)
    ? prev.eliminatedIds
    : [...prev.eliminatedIds, wrongId];

  const remainingCount = allCandidateIds.length - eliminatedIds.length;
  const spotlightCorrect = missCount >= 5 || remainingCount <= 1;
  const hintLevel: 0 | 1 | 2 | 3 = spotlightCorrect ? 3 : missCount === 3 ? 1 : 2;

  return {
    missCount,
    hintLevel,
    eliminatedIds,
    spotlightCorrect,
  };
}

export function getChoiceCardHintRole(
  state: ChoiceHintState,
  cardId: string,
  correctId: string,
): 'active' | 'eliminated' | 'spotlight' {
  if (state.eliminatedIds.includes(cardId)) return 'eliminated';
  if (state.spotlightCorrect && cardId === correctId) return 'spotlight';
  return 'active';
}
