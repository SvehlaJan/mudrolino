/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GameCategoryId } from '../shared/gameCatalog';
import { cloneSettings } from '../shared/settings/settingsRegistry';
import type { GameId, GameSettings } from '../shared/types';
import { msg } from '../shared/i18n';

/**
 * Games included in printable worksheets (17 paper-friendly games across numeracy, literacy,
 * and logic). Lightweight metadata only (zero React/CSS) so parent settings can link straight
 * to a game's worksheet without pulling worksheet code into the settings chunk.
 */
export const WORKSHEET_GAME_IDS = [
  'COUNTING_ITEMS',
  'COMPARE_QUANTITIES',
  'ADDITION',
  'FIRST_LETTER',
  'WORDS',
  'ASSEMBLY',
  'COMPLETE_SYLLABLE',
  'COMPLETE_LETTER',
  'PATTERNS',
  'ODD_ONE_OUT',
  'MATRICES',
  'MAZE',
  'MIRROR',
  'CODE_PATH',
  'ROTATION',
  'DETECTIVE',
  'SEQUENCE',
] as const;

export type WorksheetGameId = typeof WORKSHEET_GAME_IDS[number];

/** How the child answers: circle/connect printed choices, or write/draw into open space. */
export type WorksheetAnswerMode = 'circle' | 'write';
export type WorksheetFootprint = 'square' | 'wide';
export type WorksheetLevelPreset = 'settings' | 'age-3-4' | 'age-4-5' | 'age-6-7';

export const PAGE_COUNT_OPTIONS = [1, 2, 4, 6] as const;
export type WorksheetPageCount = typeof PAGE_COUNT_OPTIONS[number];
export const TASKS_PER_PAGE = 4;

export interface WorksheetGameMeta {
  footprint: WorksheetFootprint;
  categoryId: GameCategoryId;
}

export const WORKSHEET_GAME_META: Record<WorksheetGameId, WorksheetGameMeta> = {
  COUNTING_ITEMS: { footprint: 'square', categoryId: 'numeracy' },
  COMPARE_QUANTITIES: { footprint: 'wide', categoryId: 'numeracy' },
  ADDITION: { footprint: 'wide', categoryId: 'numeracy' },
  FIRST_LETTER: { footprint: 'square', categoryId: 'literacy' },
  WORDS: { footprint: 'wide', categoryId: 'literacy' },
  ASSEMBLY: { footprint: 'wide', categoryId: 'literacy' },
  COMPLETE_SYLLABLE: { footprint: 'wide', categoryId: 'literacy' },
  COMPLETE_LETTER: { footprint: 'wide', categoryId: 'literacy' },
  PATTERNS: { footprint: 'wide', categoryId: 'logic' },
  ODD_ONE_OUT: { footprint: 'wide', categoryId: 'logic' },
  MATRICES: { footprint: 'square', categoryId: 'logic' },
  MAZE: { footprint: 'square', categoryId: 'logic' },
  MIRROR: { footprint: 'square', categoryId: 'logic' },
  CODE_PATH: { footprint: 'wide', categoryId: 'logic' },
  ROTATION: { footprint: 'square', categoryId: 'logic' },
  DETECTIVE: { footprint: 'wide', categoryId: 'logic' },
  SEQUENCE: { footprint: 'wide', categoryId: 'logic' },
};

const WORKSHEET_GAME_ID_SET: ReadonlySet<string> = new Set(WORKSHEET_GAME_IDS);

export function isWorksheetGame(gameId: GameId | string): gameId is WorksheetGameId {
  return WORKSHEET_GAME_ID_SET.has(gameId);
}

export const LEVEL_PRESET_LABELS: Record<WorksheetLevelPreset, string> = {
  settings: msg('Podľa nastavení'),
  'age-3-4': msg('3–4 r.'),
  'age-4-5': msg('4–5 r.'),
  'age-6-7': msg('6–7 r.'),
};

export function resolveEffectiveSettings(base: GameSettings, preset: WorksheetLevelPreset): GameSettings {
  const next = cloneSettings(base);
  if (preset === 'settings') return next;

  if (preset === 'age-3-4') {
    return {
      ...next,
      countingRange: { start: 1, end: 5 },
      compareRange: { start: 1, end: 5 },
      compareMode: 'objects',
      additionSumRange: 5,
      additionRepresentation: 'objects',
      alphabetAccents: false,
      completeLetterMissingCount: 1,
      patternsDifficulty: 'easy',
      oddOneOutDifficulty: 'easy',
      matricesDifficulty: 'easy',
      mazeDifficulty: 'easy',
      mirrorDifficulty: 'easy',
      codePathDifficulty: 'easy',
      rotationDifficulty: 'easy',
      ruleSwitchDifficulty: 'easy',
      detectiveDifficulty: 'easy',
      sequenceDifficulty: 'easy',
    };
  }

  if (preset === 'age-4-5') {
    return {
      ...next,
      countingRange: { start: 1, end: 10 },
      compareRange: { start: 1, end: 10 },
      compareMode: 'objects',
      additionSumRange: 10,
      additionRepresentation: 'objects',
      alphabetAccents: true,
      completeLetterMissingCount: 1,
      patternsDifficulty: 'medium',
      oddOneOutDifficulty: 'medium',
      matricesDifficulty: 'medium',
      mazeDifficulty: 'medium',
      mirrorDifficulty: 'medium',
      codePathDifficulty: 'medium',
      rotationDifficulty: 'medium',
      ruleSwitchDifficulty: 'medium',
      detectiveDifficulty: 'medium',
      sequenceDifficulty: 'medium',
    };
  }

  return {
    ...next,
    countingRange: { start: 1, end: 10 },
    compareRange: { start: 1, end: 10 },
    compareMode: 'numerals',
    additionSumRange: 20,
    additionRepresentation: 'numerals',
    alphabetAccents: true,
    completeLetterMissingCount: 2,
    patternsDifficulty: 'hard',
    oddOneOutDifficulty: 'hard',
    matricesDifficulty: 'hard',
    mazeDifficulty: 'hard',
    mirrorDifficulty: 'hard',
    codePathDifficulty: 'hard',
    rotationDifficulty: 'hard',
    ruleSwitchDifficulty: 'hard',
    detectiveDifficulty: 'hard',
    sequenceDifficulty: 'hard',
  };
}

const AGE_3_4_GAMES: ReadonlySet<WorksheetGameId> = new Set([
  'COUNTING_ITEMS',
  'COMPARE_QUANTITIES',
  'FIRST_LETTER',
  'PATTERNS',
  'ODD_ONE_OUT',
  'MAZE',
  'DETECTIVE',
  'SEQUENCE',
]);

const AGE_4_5_GAMES: ReadonlySet<WorksheetGameId> = new Set([
  'COUNTING_ITEMS',
  'COMPARE_QUANTITIES',
  'ADDITION',
  'FIRST_LETTER',
  'COMPLETE_SYLLABLE',
  'COMPLETE_LETTER',
  'PATTERNS',
  'ODD_ONE_OUT',
  'MATRICES',
  'MAZE',
  'MIRROR',
  'CODE_PATH',
  'ROTATION',
  'DETECTIVE',
  'SEQUENCE',
]);

export function getCuratedGamesForPreset(
  preset: WorksheetLevelPreset,
  categories: readonly GameCategoryId[],
): WorksheetGameId[] {
  const categorySet = new Set(categories);
  return WORKSHEET_GAME_IDS.filter(gameId => {
    if (!categorySet.has(WORKSHEET_GAME_META[gameId].categoryId)) return false;
    if (preset === 'age-3-4') return AGE_3_4_GAMES.has(gameId);
    if (preset === 'age-4-5') return AGE_4_5_GAMES.has(gameId);
    return true;
  });
}

export function getDefaultAnswerModeForPreset(preset: WorksheetLevelPreset): WorksheetAnswerMode | null {
  if (preset === 'age-3-4' || preset === 'age-4-5') return 'circle';
  if (preset === 'age-6-7') return 'write';
  return null;
}
