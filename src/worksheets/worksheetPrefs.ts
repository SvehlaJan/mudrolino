/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GameCategoryId } from '../shared/gameCatalog';
import {
  isWorksheetGame,
  PAGE_COUNT_OPTIONS,
  WORKSHEET_GAME_IDS,
  type WorksheetAnswerMode,
  type WorksheetGameId,
  type WorksheetLevelPreset,
  type WorksheetPageCount,
} from './worksheetCatalog';

export const WORKSHEET_PREFS_STORAGE_KEY = 'mudrolino-worksheet-prefs-v2';

export interface WorksheetPrefs {
  categories: GameCategoryId[];
  pageCount: WorksheetPageCount;
  levelPreset: WorksheetLevelPreset;
  answerMode: WorksheetAnswerMode;
  /** null = auto-derived from categories + levelPreset; array = explicit custom selection */
  customGameIds: WorksheetGameId[] | null;
}

const VALID_CATEGORIES: readonly GameCategoryId[] = ['literacy', 'numeracy', 'logic'];
const VALID_PRESETS: readonly WorksheetLevelPreset[] = ['settings', 'age-3-4', 'age-4-5', 'age-6-7'];
const VALID_ANSWER_MODES: readonly WorksheetAnswerMode[] = ['circle', 'write'];

export function createDefaultWorksheetPrefs(): WorksheetPrefs {
  return {
    categories: ['literacy', 'numeracy', 'logic'],
    pageCount: 2,
    levelPreset: 'settings',
    answerMode: 'circle',
    customGameIds: null,
  };
}

type PrefsStorage = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): PrefsStorage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

export function loadWorksheetPrefs(storage: PrefsStorage | null = defaultStorage()): WorksheetPrefs {
  const defaults = createDefaultWorksheetPrefs();
  try {
    if (!storage) return defaults;
    const raw = storage.getItem(WORKSHEET_PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;

    const categories = Array.isArray(parsed.categories)
      ? Array.from(new Set(parsed.categories.filter((c): c is GameCategoryId => VALID_CATEGORIES.includes(c as GameCategoryId))))
      : defaults.categories;

    const pageCount = PAGE_COUNT_OPTIONS.includes(parsed.pageCount as WorksheetPageCount)
      ? (parsed.pageCount as WorksheetPageCount)
      : defaults.pageCount;

    const levelPreset = VALID_PRESETS.includes(parsed.levelPreset as WorksheetLevelPreset)
      ? (parsed.levelPreset as WorksheetLevelPreset)
      : defaults.levelPreset;

    const answerMode = VALID_ANSWER_MODES.includes(parsed.answerMode as WorksheetAnswerMode)
      ? (parsed.answerMode as WorksheetAnswerMode)
      : defaults.answerMode;

    let customGameIds: WorksheetGameId[] | null = null;
    if (Array.isArray(parsed.customGameIds)) {
      const validIds = parsed.customGameIds.filter((id): id is WorksheetGameId => typeof id === 'string' && isWorksheetGame(id));
      const unique = new Set(validIds);
      customGameIds = WORKSHEET_GAME_IDS.filter(id => unique.has(id));
    }

    return {
      categories,
      pageCount,
      levelPreset,
      answerMode,
      customGameIds,
    };
  } catch {
    return defaults;
  }
}

export function saveWorksheetPrefs(
  prefs: WorksheetPrefs,
  storage: PrefsStorage | null = defaultStorage(),
): void {
  try {
    if (!storage) return;
    storage.setItem(WORKSHEET_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore quota or privacy-mode storage failures.
  }
}
