/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { translate } from '../../shared/i18n';
import {
  buildDetectiveRound,
  formatDetectiveInstruction,
  matchesAllDetectiveClues,
  matchesDetectiveClue,
  serializeSuspectTraits,
} from './detectiveLogic';

describe('detectiveLogic (500-seed unique-culprit deductive solver invariants)', () => {
  it('guarantees distinct suspects and exactly one culprit matching all clues across 500 seeds per tier', () => {
    for (let seed = 0; seed < 500; seed += 1) {
      for (const difficulty of ['easy', 'medium', 'hard'] as const) {
        const round = buildDetectiveRound(difficulty, seed % 5, seed + 1);
        const traitKeys = new Set(round.suspects.map(serializeSuspectTraits));
        expect(traitKeys.size, `seed ${seed} (${difficulty}) suspects must be distinct`).toBe(round.suspects.length);

        if (difficulty === 'easy') {
          expect(round.suspects.length).toBeGreaterThanOrEqual(3);
          expect(round.suspects.length).toBeLessThanOrEqual(4);
          expect(round.clues).toHaveLength(1);
        } else if (difficulty === 'medium') {
          expect(round.suspects).toHaveLength(4);
          expect(round.clues).toHaveLength(2);
          expect(round.clues.some(c => c.negated)).toBe(true);
          expect(round.clues.some(c => !c.negated)).toBe(true);
          // Every individual clue must leave >= 2 suspects so conjunction is required
          for (const clue of round.clues) {
            expect(round.suspects.filter(s => matchesDetectiveClue(s, clue)).length).toBeGreaterThanOrEqual(2);
          }
        } else {
          expect(round.suspects).toHaveLength(6);
          expect(round.clues.length).toBeGreaterThanOrEqual(2);
          expect(round.clues.length).toBeLessThanOrEqual(3);
          for (const clue of round.clues) {
            expect(round.suspects.filter(s => matchesDetectiveClue(s, clue)).length).toBeGreaterThanOrEqual(2);
          }
        }

        const winners = round.suspects.filter(s => matchesAllDetectiveClues(s, round.clues));
        expect(winners, `seed ${seed} (${difficulty}) must have exact 1 matching culprit`).toHaveLength(1);
        expect(winners[0]!.id).toBe(round.correctId);
      }
    }
  });

  it('formats dynamic "Nájdi toho, kto …!" instructions for 1, 2, and 3 clues in SK and CS', () => {
    const tSk = (key: string, params?: Record<string, string | number>) => translate('sk', key, params);
    const tCs = (key: string, params?: Record<string, string | number>) => translate('cs', key, params);

    const easyRound = buildDetectiveRound('easy', 0, 1);
    expect(formatDetectiveInstruction(easyRound.clues, tSk)).toMatch(/^Nájdi toho, kto .+!$/);
    expect(formatDetectiveInstruction(easyRound.clues, tCs)).toMatch(/^Najdi toho, kdo .+!$/);

    const mediumRound = buildDetectiveRound('medium', 0, 1);
    expect(formatDetectiveInstruction(mediumRound.clues, tSk)).toMatch(/^Nájdi toho, kto .+ a .+!$/);
    expect(formatDetectiveInstruction(mediumRound.clues, tCs)).toMatch(/^Najdi toho, kdo .+ a .+!$/);

    // Find a hard round with 3 clues
    const hardThreeClues = Array.from({ length: 6 }, (_, idx) => buildDetectiveRound('hard', idx, 1)).find(
      round => round.clues.length === 3,
    )!;
    expect(hardThreeClues).toBeDefined();
    expect(formatDetectiveInstruction(hardThreeClues.clues, tSk)).toMatch(/^Nájdi toho, kto .+, .+ a .+!$/);
    expect(formatDetectiveInstruction(hardThreeClues.clues, tCs)).toMatch(/^Najdi toho, kdo .+, .+ a .+!$/);
  });
});
