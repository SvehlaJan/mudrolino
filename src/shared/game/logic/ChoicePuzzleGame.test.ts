import { describe, expect, it } from 'vitest';
import { createChoicePuzzleRoundManager } from './choicePuzzleState';
import { createChoiceHintState } from './logicHint';

describe('createChoicePuzzleRoundManager', () => {
  it('resets hint state on new round and escalates hints only from the 3rd miss without failing', () => {
    const rounds = [
      { id: 'r1', correctId: 'a', options: ['a', 'b', 'c', 'd'] },
      { id: 'r2', correctId: 'x', options: ['x', 'y', 'z'] },
    ];
    let idx = 0;
    const manager = createChoicePuzzleRoundManager(() => rounds[idx++ % rounds.length]);

    let state = manager.startRound();
    expect(state.hint).toEqual(createChoiceHintState());

    state = manager.registerMiss(state, 'b', state.round.options);
    expect(state.hint.missCount).toBe(1);
    expect(state.hint.hintLevel).toBe(0);
    expect(state.hint.eliminatedIds).toEqual([]);

    state = manager.registerMiss(state, 'c', state.round.options);
    expect(state.hint.missCount).toBe(2);
    expect(state.hint.hintLevel).toBe(0);
    expect(state.hint.eliminatedIds).toEqual([]);

    // 3rd miss unlocks level 1 hint and eliminates the tapped wrong option
    state = manager.registerMiss(state, 'd', state.round.options);
    expect(state.hint.missCount).toBe(3);
    expect(state.hint.hintLevel).toBe(1);
    expect(state.hint.eliminatedIds).toEqual(['d']);

    // Ignoring already-eliminated options prevents duplicate misses if disabled click races
    const unchanged = manager.registerMiss(state, 'd', state.round.options);
    expect(unchanged).toBe(state);

    // Advancing to next round resets hint state cleanly
    const next = manager.startRound();
    expect(next.round.id).toBe('r2');
    expect(next.hint.missCount).toBe(0);
    expect(next.hint.eliminatedIds).toEqual([]);
  });
});
