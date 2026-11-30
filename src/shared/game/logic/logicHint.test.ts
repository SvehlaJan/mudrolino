import { describe, expect, it } from 'vitest';
import { applyChoiceMiss, createChoiceHintState, getChoiceCardHintRole } from './logicHint';

describe('logicHint 3rd-miss escalation', () => {
  const candidates = ['c1', 'c2', 'c3', 'c4'] as const;

  it('keeps all cards active and hintLevel 0 on misses 1 and 2', () => {
    let state = createChoiceHintState();
    state = applyChoiceMiss(state, 'c2', candidates);
    expect(state.missCount).toBe(1);
    expect(state.hintLevel).toBe(0);
    expect(state.eliminatedIds).toEqual([]);
    expect(state.spotlightCorrect).toBe(false);

    state = applyChoiceMiss(state, 'c3', candidates);
    expect(state.missCount).toBe(2);
    expect(state.hintLevel).toBe(0);
    expect(state.eliminatedIds).toEqual([]);
    expect(state.spotlightCorrect).toBe(false);
  });

  it('eliminates tapped wrong card and triggers hintLevel 1 on miss 3', () => {
    let state = createChoiceHintState();
    state = applyChoiceMiss(state, 'c2', candidates);
    state = applyChoiceMiss(state, 'c2', candidates);
    state = applyChoiceMiss(state, 'c2', candidates);
    expect(state.missCount).toBe(3);
    expect(state.hintLevel).toBe(1);
    expect(state.eliminatedIds).toEqual(['c2']);
    expect(getChoiceCardHintRole(state, 'c2', 'c1')).toBe('eliminated');
    expect(state.spotlightCorrect).toBe(false);
  });

  it('triggers hintLevel 2 on miss 4 and spotlights correct card on miss 5 or when 1 remains', () => {
    let state = createChoiceHintState();
    for (const wrong of ['c2', 'c3', 'c2', 'c4']) {
      state = applyChoiceMiss(state, wrong, candidates);
    }
    expect(state.missCount).toBe(4);
    expect(state.hintLevel).toBe(2);
    expect(state.eliminatedIds).toEqual(['c2', 'c4']);
    expect(state.spotlightCorrect).toBe(false);

    state = applyChoiceMiss(state, 'c3', candidates);
    expect(state.missCount).toBe(5);
    expect(state.hintLevel).toBe(3);
    expect(state.spotlightCorrect).toBe(true);
    expect(getChoiceCardHintRole(state, 'c1', 'c1')).toBe('spotlight');
  });

  it('immediately activates spotlight if 3-choice round reaches miss 4 leaving only the target', () => {
    const three = ['c1', 'c2', 'c3'] as const;
    let state = createChoiceHintState();
    state = applyChoiceMiss(state, 'c2', three);
    state = applyChoiceMiss(state, 'c3', three);
    state = applyChoiceMiss(state, 'c2', three);
    expect(state.spotlightCorrect).toBe(false);
    state = applyChoiceMiss(state, 'c3', three);
    expect(state.spotlightCorrect).toBe(true);
    expect(getChoiceCardHintRole(state, 'c1', 'c1')).toBe('spotlight');
  });
});
