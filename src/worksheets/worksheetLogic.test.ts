import { describe, expect, it } from 'vitest';
import { simulateCodePath } from '../games/code-path/codePathLogic';
import { matchesAllDetectiveClues } from '../games/detective/detectiveLogic';
import { getLocaleContent } from '../shared/contentRegistry';
import { createDefaultSettings } from '../shared/settings/settingsRegistry';
import type { GameSettings, Word } from '../shared/types';
import { createSeededRandom } from './seededRandom';
import {
  getCuratedGamesForPreset,
  getDefaultAnswerModeForPreset,
  isWorksheetGame,
  resolveEffectiveSettings,
  TASKS_PER_PAGE,
  WORKSHEET_GAME_IDS,
} from './worksheetCatalog';
import {
  arrangeBands,
  buildNumberChoices,
  buildWorksheet,
  getWorksheetRepresentation,
  getWorksheetUnavailableReason,
  taskKey,
  type WorksheetContent,
  type WorksheetSlot,
} from './worksheetLogic';

function content(overrides: Partial<GameSettings> = {}, wordItems?: Word[]): WorksheetContent {
  const locale = getLocaleContent('sk');
  return {
    letterItems: locale.letterItems,
    wordItems: wordItems ?? locale.wordItems,
    syllableItems: locale.syllableItems,
    settings: { ...createDefaultSettings(), ...overrides },
  };
}

describe('buildWorksheet mixed 4-card workbook', () => {
  it('produces identical pages for the same seed and different pages for another seed', () => {
    const request = { gameIds: WORKSHEET_GAME_IDS, pageCount: 2, answerMode: 'circle' as const, content: content() };
    expect(buildWorksheet({ ...request, seed: 42 })).toEqual(buildWorksheet({ ...request, seed: 42 }));
    expect(buildWorksheet({ ...request, seed: 42 })).not.toEqual(buildWorksheet({ ...request, seed: 43 }));
  });

  it('always builds exactly 4 tasks per page with sequential page numbering', () => {
    const pages = buildWorksheet({ gameIds: WORKSHEET_GAME_IDS, pageCount: 4, answerMode: 'circle', seed: 1, content: content() });
    expect(pages).toHaveLength(4);
    pages.forEach((page, idx) => {
      expect(page.pageNumber).toBe(idx + 1);
      expect(page.totalPages).toBe(4);
      expect(page.slots).toHaveLength(TASKS_PER_PAGE);
    });
  });

  it('fills all 4 slots with the single game when only one game is selected', () => {
    const pages = buildWorksheet({ gameIds: ['MAZE'], pageCount: 2, answerMode: 'circle', seed: 9, content: content() });
    expect(pages).toHaveLength(2);
    for (const page of pages) {
      expect(page.slots.every(slot => slot.gameId === 'MAZE')).toBe(true);
      expect(page.bands.map(b => b.layout)).toEqual(['pair', 'pair']);
    }
  });

  it('pairs square tasks side-by-side and gives wide tasks full width', () => {
    const pages = buildWorksheet({
      gameIds: ['COUNTING_ITEMS', 'MAZE', 'ADDITION', 'PATTERNS'],
      pageCount: 1,
      answerMode: 'circle',
      seed: 12,
      content: content(),
    });
    expect(pages[0].bands.map(b => b.layout)).toEqual(['pair', 'full', 'full']);
    expect(pages[0].bands[0].layout === 'pair' && pages[0].bands[0].slots.every(s => s.footprint === 'square')).toBe(true);
  });

  it('promotes an odd leftover square slot to full width', () => {
    const fakeSlots: WorksheetSlot[] = [
      { slotId: 'a', gameId: 'MAZE', footprint: 'square', representation: 'objects', task: {} as WorksheetSlot['task'] },
      { slotId: 'b', gameId: 'ADDITION', footprint: 'wide', representation: 'objects', task: {} as WorksheetSlot['task'] },
      { slotId: 'c', gameId: 'PATTERNS', footprint: 'wide', representation: 'objects', task: {} as WorksheetSlot['task'] },
      { slotId: 'd', gameId: 'WORDS', footprint: 'wide', representation: 'objects', task: {} as WorksheetSlot['task'] },
    ];
    expect(arrangeBands(fakeSlots).map(b => b.layout)).toEqual(['full', 'full', 'full', 'full']);
  });

  it('skips games whose family content cannot fill a worksheet', () => {
    const input = content({}, []);
    expect(getWorksheetUnavailableReason('FIRST_LETTER', input)).not.toBeNull();
    expect(getWorksheetUnavailableReason('WORDS', input)).not.toBeNull();
    expect(getWorksheetUnavailableReason('ASSEMBLY', input)).not.toBeNull();
    const pages = buildWorksheet({
      gameIds: ['FIRST_LETTER', 'WORDS', 'COUNTING_ITEMS'],
      pageCount: 1,
      answerMode: 'circle',
      seed: 3,
      content: input,
    });
    expect(pages[0].slots.every(slot => slot.gameId === 'COUNTING_ITEMS')).toBe(true);
  });

  it('returns empty array when no games are selected', () => {
    expect(buildWorksheet({ gameIds: [], pageCount: 2, answerMode: 'circle', seed: 1, content: content() })).toEqual([]);
  });

  it('deduplicates tasks across pages of the same workbook when distinct items remain', () => {
    const pages = buildWorksheet({
      gameIds: ['ADDITION'],
      pageCount: 2,
      answerMode: 'circle',
      seed: 17,
      content: content({ additionSumRange: 10 }),
    });
    const keys = pages.flatMap(page => page.slots.map(slot => taskKey(slot.task)));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('rerolls only the targeted slot deterministically without changing sibling slots', () => {
    const base = { gameIds: ['ADDITION', 'COUNTING_ITEMS', 'MAZE', 'PATTERNS'] as const, pageCount: 1, answerMode: 'circle' as const, seed: 21, content: content({ additionSumRange: 10 }) };
    const before = buildWorksheet(base)[0];
    const targetSlot = before.slots[0];
    const after = buildWorksheet({ ...base, slotRerolls: { [targetSlot.slotId]: 1 } })[0];

    expect(after.slots.find(s => s.slotId === targetSlot.slotId)?.task).not.toEqual(targetSlot.task);
    for (const slot of before.slots.slice(1)) {
      expect(after.slots.find(s => s.slotId === slot.slotId)?.task).toEqual(slot.task);
    }
  });
});

describe('task invariants and audit fixes across all 13 games', () => {
  it('prefers unambiguous words for FIRST_LETTER when available', () => {
    const pages = buildWorksheet({ gameIds: ['FIRST_LETTER'], pageCount: 3, answerMode: 'circle', seed: 5, content: content() });
    const ambiguous = new Set(['katastrofa', 'pero', 'mama', 'tata', 'baba', 'dede', 'kako', 'hasici', 'limonada', 'kura']);
    for (const slot of pages.flatMap(p => p.slots)) {
      if (slot.task.kind !== 'first-letter') continue;
      expect(ambiguous.has(slot.task.word.audioKey)).toBe(false);
      expect(slot.task.choices).toContain(slot.task.answer);
    }
  });

  it('falls back to custom word even when it is the only word in FIRST_LETTER (Chlieb -> CH)', () => {
    const chlieb: Word = { word: 'Chlieb', syllables: 'chlieb', emoji: '🍞', audioKey: 'chlieb' };
    const pages = buildWorksheet({ gameIds: ['FIRST_LETTER'], pageCount: 1, answerMode: 'circle', seed: 9, content: content({}, [chlieb]) });
    for (const slot of pages[0].slots) {
      if (slot.task.kind !== 'first-letter') continue;
      expect(slot.task.answer).toBe('CH');
      expect(slot.task.choices).toContain('CH');
    }
  });

  it('forces exactly 1 blank in COMPLETE_LETTER circle mode even if setting asks for 2', () => {
    const pages = buildWorksheet({
      gameIds: ['COMPLETE_LETTER'],
      pageCount: 2,
      answerMode: 'circle',
      seed: 12,
      content: content({ completeLetterMissingCount: 2 }),
    });
    for (const slot of pages.flatMap(p => p.slots)) {
      if (slot.task.kind !== 'complete-letter') continue;
      expect(slot.task.answers).toHaveLength(1);
      expect(slot.task.slots.filter(s => s === null)).toHaveLength(1);
      expect(slot.task.choices).toContain(slot.task.answers[0]);
    }
  });

  it('respects completeLetterMissingCount: 2 in write mode', () => {
    const pages = buildWorksheet({
      gameIds: ['COMPLETE_LETTER'],
      pageCount: 2,
      answerMode: 'write',
      seed: 12,
      content: content({ completeLetterMissingCount: 2 }),
    });
    for (const slot of pages.flatMap(p => p.slots)) {
      if (slot.task.kind !== 'complete-letter') continue;
      expect(slot.task.answers).toHaveLength(Math.min(2, slot.task.slots.length));
    }
  });

  it('populates syllableGroups on COMPLETE_LETTER tasks and falls back to null on mismatch', () => {
    const pages = buildWorksheet({
      gameIds: ['COMPLETE_LETTER'],
      pageCount: 2,
      answerMode: 'circle',
      seed: 12,
      content: content({ completeLetterMissingCount: 1 }),
    });
    for (const slot of pages.flatMap(p => p.slots)) {
      if (slot.task.kind !== 'complete-letter') continue;
      expect(slot.task.syllableGroups).not.toBeNull();
      expect(slot.task.syllableGroups!.flat()).toEqual(slot.task.slots);
    }

    const mismatched: Word = { word: 'Mama', syllables: 'ma-mi', emoji: '👩', audioKey: 'mama' };
    const fallbackPages = buildWorksheet({
      gameIds: ['COMPLETE_LETTER'],
      pageCount: 1,
      answerMode: 'circle',
      seed: 1,
      content: content({}, [mismatched]),
    });
    for (const slot of fallbackPages[0].slots) {
      if (slot.task.kind !== 'complete-letter') continue;
      expect(slot.task.syllableGroups).toBeNull();
    }
  });

  it('builds WORDS matching tasks as a derangement', () => {
    const pages = buildWorksheet({ gameIds: ['WORDS'], pageCount: 2, answerMode: 'circle', seed: 14, content: content() });
    for (const slot of pages.flatMap(p => p.slots)) {
      const { task } = slot;
      if (task.kind !== 'words') continue;
      expect(task.pairs.length).toBeGreaterThanOrEqual(3);
      expect(task.shuffledWords).toHaveLength(task.pairs.length);
      task.pairs.forEach((pair, idx) => {
        expect(task.shuffledWords[idx]).not.toBe(pair.word);
        expect(pair.syllables.length).toBeGreaterThanOrEqual(1);
        expect(pair.syllables.join('')).toBe(pair.word);
      });
    }
  });

  it('builds ASSEMBLY tasks with shuffled syllables and correct answer in choices', () => {
    const pages = buildWorksheet({ gameIds: ['ASSEMBLY'], pageCount: 2, answerMode: 'circle', seed: 15, content: content() });
    for (const slot of pages.flatMap(p => p.slots)) {
      if (slot.task.kind !== 'assembly') continue;
      const correctWord = slot.task.correctSyllables.join('');
      expect(slot.task.choices).toContain(correctWord);
      expect(slot.task.choices).toHaveLength(3);
      if (new Set(slot.task.correctSyllables).size > 1) {
        expect(slot.task.shuffledSyllables).not.toEqual(slot.task.correctSyllables);
      }
    }
  });

  it('generates shape-only PATTERNS in write mode so kids can draw them', () => {
    const pages = buildWorksheet({
      gameIds: ['PATTERNS'],
      pageCount: 2,
      answerMode: 'write',
      seed: 19,
      content: content({ patternsDifficulty: 'easy' }),
    });
    for (const slot of pages.flatMap(p => p.slots)) {
      if (slot.task.kind !== 'patterns') continue;
      expect(slot.task.round.sequence.every(item => item === null || item.kind === 'shape')).toBe(true);
    }
  });

  it('generates valid ODD_ONE_OUT, MATRICES, MAZE, and MIRROR tasks', () => {
    const pages = buildWorksheet({
      gameIds: ['ODD_ONE_OUT', 'MATRICES', 'MAZE', 'MIRROR'],
      pageCount: 2,
      answerMode: 'circle',
      seed: 22,
      content: content({ matricesDifficulty: 'hard', mazeDifficulty: 'hard', mirrorDifficulty: 'medium' }),
    });
    const kinds = new Set(pages.flatMap(p => p.slots.map(s => s.task.kind)));
    expect(kinds).toEqual(new Set(['odd-one-out', 'matrices', 'maze', 'mirror']));
    for (const slot of pages.flatMap(p => p.slots)) {
      if (slot.task.kind === 'maze') expect(slot.task.puzzle.keyPos).not.toBeNull();
      if (slot.task.kind === 'mirror') expect(slot.task.puzzle.rows).toBe(4);
      if (slot.task.kind === 'matrices') expect(slot.task.round.size).toBe(3);
    }
  });

  it('generates valid CODE_PATH tasks where exactly 1 of 3 distinct arrow choices reaches the goal', () => {
    const pages = buildWorksheet({
      gameIds: ['CODE_PATH'],
      pageCount: 2,
      answerMode: 'circle',
      seed: 31,
      content: content({ codePathDifficulty: 'medium' }),
    });
    for (const slot of pages.flatMap(p => p.slots)) {
      const { task } = slot;
      if (task.kind !== 'code-path') continue;
      expect(task.arrowChoices).toHaveLength(3);
      const uniqueKeys = new Set(task.arrowChoices.map(dirs => dirs.join(',')));
      expect(uniqueKeys.size).toBe(3);
      const winners = task.arrowChoices.filter(dirs => simulateCodePath(task.puzzle, dirs).reachedGoal);
      expect(winners).toHaveLength(1);
    }
  });

  it('generates valid ROTATION, DETECTIVE, and SEQUENCE tasks across difficulties', () => {
    const pages = buildWorksheet({
      gameIds: ['ROTATION', 'DETECTIVE', 'SEQUENCE'],
      pageCount: 3,
      answerMode: 'circle',
      seed: 44,
      content: content({ rotationDifficulty: 'medium', detectiveDifficulty: 'hard', sequenceDifficulty: 'hard' }),
    });
    const kinds = new Set(pages.flatMap(p => p.slots.map(s => s.task.kind)));
    expect(kinds).toEqual(new Set(['rotation', 'detective', 'sequence']));
    for (const slot of pages.flatMap(p => p.slots)) {
      const { task } = slot;
      if (task.kind === 'rotation') {
        expect(task.round.options).toHaveLength(4);
        expect(task.round.options.some(opt => opt.id === task.round.correctId)).toBe(true);
      }
      if (task.kind === 'detective') {
        expect(task.round.suspects).toHaveLength(6);
        const winners = task.round.suspects.filter(s => matchesAllDetectiveClues(s, task.round.clues));
        expect(winners.map(w => w.id)).toEqual([task.round.correctId]);
      }
      if (task.kind === 'sequence') {
        expect(task.round.shuffledTray).toHaveLength(task.round.items.length);
        expect(task.round.correctOrder).toHaveLength(task.round.items.length);
      }
    }
  });

  it('forces numerals when addition range reaches 20', () => {
    const input = content({ additionSumRange: 20, additionRepresentation: 'objects' });
    expect(getWorksheetRepresentation('ADDITION', input.settings)).toBe('numerals');
  });
});

describe('worksheetCatalog presets', () => {
  it('recognizes all 17 included worksheet games accurately', () => {
    expect(WORKSHEET_GAME_IDS).toHaveLength(17);
    expect(isWorksheetGame('MAZE')).toBe(true);
    expect(isWorksheetGame('WORDS')).toBe(true);
    expect(isWorksheetGame('CODE_PATH')).toBe(true);
    expect(isWorksheetGame('ROTATION')).toBe(true);
    expect(isWorksheetGame('DETECTIVE')).toBe(true);
    expect(isWorksheetGame('SEQUENCE')).toBe(true);
    expect(isWorksheetGame('RULE_SWITCH')).toBe(false);
    expect(isWorksheetGame('ALPHABET')).toBe(false);
  });

  it('resolves age preset settings without mutating base settings', () => {
    const base = createDefaultSettings();
    const older = resolveEffectiveSettings(base, 'age-6-7');
    expect(base.additionSumRange).toBe(5);
    expect(older.additionSumRange).toBe(20);
    expect(older.compareMode).toBe('numerals');
    expect(older.mazeDifficulty).toBe('hard');
  });

  it('curates age-appropriate games and suggests answer mode', () => {
    const young = getCuratedGamesForPreset('age-3-4', ['literacy', 'numeracy', 'logic']);
    expect(young).not.toContain('WORDS');
    expect(young).not.toContain('COMPLETE_LETTER');
    expect(young).toContain('MAZE');
    expect(getDefaultAnswerModeForPreset('age-3-4')).toBe('circle');
    expect(getDefaultAnswerModeForPreset('age-6-7')).toBe('write');
    expect(getDefaultAnswerModeForPreset('settings')).toBeNull();
  });
});

describe('buildNumberChoices', () => {
  it('returns distinct values within bounds even at the edge of a small range', () => {
    const random = createSeededRandom(1);
    for (let target = 1; target <= 5; target += 1) {
      const choices = buildNumberChoices(target, 1, 5, random);
      expect(new Set(choices).size).toBe(3);
      expect(choices.every(value => value >= 1 && value <= 5)).toBe(true);
      expect(choices).toContain(target);
    }
  });
});
