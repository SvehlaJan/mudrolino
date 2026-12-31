import { describe, expect, it } from 'vitest';
import { LETTER_ITEMS as SK_LETTERS, WORD_ITEMS as SK_WORDS } from '../../shared/locales/sk';
import { LETTER_ITEMS as CS_LETTERS, WORD_ITEMS as CS_WORDS } from '../../shared/locales/cs';
import { Word } from '../../shared/types';
import {
  buildPromptSlots,
  CompleteLetterRound,
  createCompleteLetterRound,
  getActiveCompleteLetterLetters,
  groupPromptSlotsBySyllable,
} from './completeLetterLogic';

function groupTexts(groups: ReturnType<typeof groupPromptSlotsBySyllable>): string | null {
  if (!groups) return null;
  return groups.map((group) => group.map((slot) => slot.text).join(' ')).join(' | ');
}

describe('groupPromptSlotsBySyllable', () => {
  const skActive = getActiveCompleteLetterLetters(SK_LETTERS, true);
  const csActive = getActiveCompleteLetterLetters(CS_LETTERS, true);

  it('groups multi-syllable words cleanly', () => {
    const jahoda = SK_WORDS.find((word) => word.word === 'Jahoda')!;
    const jahodaRound: CompleteLetterRound = {
      word: jahoda,
      units: ['J', 'A', 'H', 'O', 'D', 'A'],
      missingIndexes: [],
    };
    const jahodaSlots = buildPromptSlots(jahodaRound, 0);
    expect(groupTexts(groupPromptSlotsBySyllable(jahodaRound, jahodaSlots, skActive))).toBe('J A | H O | D A');

    const katastrofa = SK_WORDS.find((word) => word.word === 'Katastrofa')!;
    const katastrofaRound: CompleteLetterRound = {
      word: katastrofa,
      units: ['K', 'A', 'T', 'A', 'S', 'T', 'R', 'O', 'F', 'A'],
      missingIndexes: [],
    };
    const katastrofaSlots = buildPromptSlots(katastrofaRound, 0);
    expect(groupTexts(groupPromptSlotsBySyllable(katastrofaRound, katastrofaSlots, skActive))).toBe('K A | T A | S T R O | F A');
  });

  it('supports single-letter syllables such as o-ko', () => {
    const oko = SK_WORDS.find((word) => word.word === 'Oko')!;
    const round: CompleteLetterRound = {
      word: oko,
      units: ['O', 'K', 'O'],
      missingIndexes: [],
    };
    const slots = buildPromptSlots(round, 0);
    expect(groupTexts(groupPromptSlotsBySyllable(round, slots, skActive))).toBe('O | K O');
  });

  it('keeps digraphs intact inside syllables for Slovak and Czech words', () => {
    const chata: Word = { word: 'Chata', syllables: 'cha-ta', emoji: '🏡', audioKey: 'chata' };
    const chataRound: CompleteLetterRound = {
      word: chata,
      units: ['CH', 'A', 'T', 'A'],
      missingIndexes: [],
    };
    const chataSlots = buildPromptSlots(chataRound, 0);
    expect(groupTexts(groupPromptSlotsBySyllable(chataRound, chataSlots, skActive))).toBe('CH A | T A');

    const kachna = CS_WORDS.find((word) => word.word === 'Kachna')!;
    const kachnaRound: CompleteLetterRound = {
      word: kachna,
      units: ['K', 'A', 'CH', 'N', 'A'],
      missingIndexes: [],
    };
    const kachnaSlots = buildPromptSlots(kachnaRound, 0);
    expect(groupTexts(groupPromptSlotsBySyllable(kachnaRound, kachnaSlots, csActive))).toBe('K A CH | N A');
  });

  it('groups single-syllable words into one syllable group', () => {
    const dzus: Word = { word: 'Džús', syllables: 'džús', emoji: '🥤', audioKey: 'dzus' };
    const round: CompleteLetterRound = {
      word: dzus,
      units: ['DŽ', 'Ú', 'S'],
      missingIndexes: [],
    };
    const slots = buildPromptSlots(round, 0);
    expect(groupTexts(groupPromptSlotsBySyllable(round, slots, skActive))).toBe('DŽ Ú S');
  });

  it('preserves slot indices and states across grouped syllables', () => {
    const jahoda = SK_WORDS.find((word) => word.word === 'Jahoda')!;
    const round: CompleteLetterRound = {
      word: jahoda,
      units: ['J', 'A', 'H', 'O', 'D', 'A'],
      missingIndexes: [0, 3, 5],
    };
    const slots = buildPromptSlots(round, 1);
    const groups = groupPromptSlotsBySyllable(round, slots, skActive);
    expect(groups).not.toBeNull();
    expect(groups!.map((group) => group.map((slot) => `${slot.index}:${slot.text}:${slot.state}`))).toEqual([
      ['0:J:filled', '1:A:visible'],
      ['2:H:visible', '3:__:active'],
      ['4:D:visible', '5:__:pending'],
    ]);
  });

  it('returns null gracefully for mismatched, empty, invalid, or digraph-splitting syllables', () => {
    const mama: Word = { word: 'Mama', syllables: 'ma-mi', emoji: '👩', audioKey: 'mama' };
    const mismatchRound: CompleteLetterRound = { word: mama, units: ['M', 'A', 'M', 'A'], missingIndexes: [] };
    expect(groupPromptSlotsBySyllable(mismatchRound, buildPromptSlots(mismatchRound, 0), skActive)).toBeNull();

    const emptySyllables: Word = { word: 'Mama', syllables: '  -  ', emoji: '👩', audioKey: 'mama' };
    const emptyRound: CompleteLetterRound = { word: emptySyllables, units: ['M', 'A', 'M', 'A'], missingIndexes: [] };
    expect(groupPromptSlotsBySyllable(emptyRound, buildPromptSlots(emptyRound, 0), skActive)).toBeNull();

    const splitDigraph: Word = { word: 'Chata', syllables: 'c-hata', emoji: '🏡', audioKey: 'chata' };
    const splitRound: CompleteLetterRound = { word: splitDigraph, units: ['CH', 'A', 'T', 'A'], missingIndexes: [] };
    expect(groupPromptSlotsBySyllable(splitRound, buildPromptSlots(splitRound, 0), skActive)).toBeNull();

    const wrongLengthSlots = buildPromptSlots(mismatchRound, 0).slice(0, 2);
    expect(groupPromptSlotsBySyllable(mismatchRound, wrongLengthSlots, skActive)).toBeNull();

    const unknownChar: Word = { word: 'Mama', syllables: 'ma-ma!', emoji: '👩', audioKey: 'mama' };
    const unknownRound: CompleteLetterRound = { word: unknownChar, units: ['M', 'A', 'M', 'A'], missingIndexes: [] };
    expect(groupPromptSlotsBySyllable(unknownRound, buildPromptSlots(unknownRound, 0), skActive)).toBeNull();
  });

  it('groups every default Slovak and Czech word cleanly when accents are enabled', () => {
    for (const word of SK_WORDS) {
      const round = createCompleteLetterRound(word, skActive, 1, () => 0);
      const slots = buildPromptSlots(round, 0);
      expect(groupPromptSlotsBySyllable(round, slots, skActive), `SK word ${word.word} (${word.syllables})`).not.toBeNull();
    }

    for (const word of CS_WORDS) {
      const round = createCompleteLetterRound(word, csActive, 1, () => 0);
      const slots = buildPromptSlots(round, 0);
      expect(groupPromptSlotsBySyllable(round, slots, csActive), `CS word ${word.word} (${word.syllables})`).not.toBeNull();
    }
  });
});
