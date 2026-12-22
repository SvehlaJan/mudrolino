/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  buildSequenceRound,
  createSequenceBoard,
  evaluateSequenceBoard,
  placeSequenceTile,
  returnSequenceSlot,
} from './sequenceLogic';

describe('sequenceLogic (500-seed seriation & causal partial-lock invariants)', () => {
  it('builds non-pre-solved rounds across easy, medium, and hard for 500 seeds', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      const easy = buildSequenceRound('easy', seed % 3, seed + 1);
      expect(easy.items).toHaveLength(3);
      expect(easy.shuffledTray.map(i => i.id)).not.toEqual(easy.correctOrder);

      const medium = buildSequenceRound('medium', seed % 3, seed + 101);
      expect([3, 4]).toContain(medium.items.length);
      expect(medium.shuffledTray.map(i => i.id)).not.toEqual(medium.correctOrder);

      const hard = buildSequenceRound('hard', seed % 3, seed + 1001);
      expect([4, 5]).toContain(hard.items.length);
      expect(hard.shuffledTray.map(i => i.id)).not.toEqual(hard.correctOrder);
    }
  });

  it('locks correctly placed slots and returns only misplaced tiles when evaluated', () => {
    const round = buildSequenceRound('easy', 0, 7);
    const [a, b, c] = round.correctOrder as [string, string, string];
    let board = createSequenceBoard(round);

    // Place tile `a` correctly in slot 0, and swap `c` and `b` in slots 1 and 2
    board = placeSequenceTile(board, a, 0);
    board = placeSequenceTile(board, c, 1);
    board = placeSequenceTile(board, b, 2);

    const partial = evaluateSequenceBoard(board);
    expect(partial.status).toBe('partial-retry');
    expect(partial.board.slots).toEqual([a, null, null]);
    expect(partial.board.lockedSlots).toEqual([true, false, false]);
    expect(partial.board.trayIds).toHaveLength(2);
    expect(partial.board.trayIds.slice().sort()).toEqual([b, c].sort());

    // Locked slot cannot be returned, empty/unlocked return is safe
    const afterAttemptReturn = returnSequenceSlot(partial.board, 0);
    expect(afterAttemptReturn.slots[0]).toBe(a);

    // Complete remaining slots in correct order
    let next = placeSequenceTile(partial.board, b);
    next = placeSequenceTile(next, c);
    const solved = evaluateSequenceBoard(next);
    expect(solved.status).toBe('solved');
    expect(solved.board.lockedSlots).toEqual([true, true, true]);
  });

  it('keeps trayOrder invariant and restores returned tiles to their original trayOrder positions', () => {
    const round = buildSequenceRound('easy', 0, 7);
    const initialOrder = round.shuffledTray.map(i => i.id);
    const [first, middle, last] = initialOrder as [string, string, string];
    let board = createSequenceBoard(round);
    expect(board.trayOrder).toEqual(initialOrder);
    expect(board.trayIds).toEqual(initialOrder);

    // Place first and middle tiles; only last remains
    board = placeSequenceTile(board, first);
    board = placeSequenceTile(board, middle);
    expect(board.trayOrder).toEqual(initialOrder);
    expect(board.trayIds).toEqual([last]);

    // Manually returning the first tile puts it back before `last`, not at the end
    board = returnSequenceSlot(board, 0);
    expect(board.trayOrder).toEqual(initialOrder);
    expect(board.trayIds).toEqual([first, last]);

    // Place remaining tiles incorrectly across slots so partial-retry returns misplaced ones in trayOrder
    const [a, b, c] = round.correctOrder as [string, string, string];
    let wrongBoard = createSequenceBoard(round);
    wrongBoard = placeSequenceTile(wrongBoard, a, 0);
    wrongBoard = placeSequenceTile(wrongBoard, c, 1);
    wrongBoard = placeSequenceTile(wrongBoard, b, 2);

    const partial = evaluateSequenceBoard(wrongBoard);
    expect(partial.status).toBe('partial-retry');
    expect(partial.board.trayOrder).toEqual(initialOrder);
    expect(partial.board.trayIds).toEqual(initialOrder.filter(id => id !== a));
  });
});
