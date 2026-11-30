import { describe, expect, it } from 'vitest';
import { getAnswerPieceState } from '../game/pieceState';
import { createGameState } from '../game/gameState';
import { loadSettings } from '../services/settingsService';

describe('getAnswerPieceState', () => {
  it('maps resolving, correct, and wrong phases only for the selected answerId', () => {
    const base = createGameState();
    expect(getAnswerPieceState({ ...base, phase: 'resolving-answer', selectedAnswerId: 'a' }, 'a')).toBe('pressed');
    expect(getAnswerPieceState({ ...base, phase: 'answered-correctly', selectedAnswerId: 'a' }, 'a')).toBe('settled');
    expect(getAnswerPieceState({ ...base, phase: 'answered-incorrectly', selectedAnswerId: 'a' }, 'a')).toBe('retry');
    expect(getAnswerPieceState({ ...base, phase: 'answered-incorrectly', selectedAnswerId: 'a' }, 'b')).toBeUndefined();
  });
});

describe('legacy settings backward compatibility', () => {
  it('loads legacy stored settings cleanly without throwing', () => {
    const loaded = loadSettings({
      getItem: () => JSON.stringify({ alphabetGridSize: 4 }),
      setItem: () => {},
    });
    expect(loaded.alphabetGridSize).toBe(4);
  });
});
