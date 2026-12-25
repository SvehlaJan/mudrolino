import { describe, expect, it } from 'vitest';
import {
  createDefaultWorksheetPrefs,
  loadWorksheetPrefs,
  saveWorksheetPrefs,
  WORKSHEET_PREFS_STORAGE_KEY,
} from './worksheetPrefs';

function memoryStorage(initial: Record<string, string> = {}) {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, value); },
  };
}

describe('worksheetPrefs', () => {
  it('returns defaults when storage is empty or unavailable', () => {
    expect(loadWorksheetPrefs(null)).toEqual(createDefaultWorksheetPrefs());
    expect(loadWorksheetPrefs(memoryStorage())).toEqual(createDefaultWorksheetPrefs());
  });

  it('persists and restores valid preferences', () => {
    const storage = memoryStorage();
    const prefs = {
      categories: ['logic' as const, 'numeracy' as const],
      pageCount: 4 as const,
      levelPreset: 'age-4-5' as const,
      answerMode: 'write' as const,
      customGameIds: ['MAZE' as const, 'ADDITION' as const],
    };
    saveWorksheetPrefs(prefs, storage);
    expect(loadWorksheetPrefs(storage)).toEqual({
      ...prefs,
      // Canonical catalog order preserved
      customGameIds: ['ADDITION', 'MAZE'],
    });
  });

  it('falls back safely on corrupt JSON or invalid field values', () => {
    const defaults = createDefaultWorksheetPrefs();
    expect(loadWorksheetPrefs(memoryStorage({ [WORKSHEET_PREFS_STORAGE_KEY]: '{broken' }))).toEqual(defaults);
    expect(loadWorksheetPrefs(memoryStorage({
      [WORKSHEET_PREFS_STORAGE_KEY]: JSON.stringify({
        categories: ['invalid', 'logic'],
        pageCount: 99,
        levelPreset: 'toddler',
        answerMode: 'sing',
        customGameIds: ['NOPE', 'MIRROR'],
      }),
    }))).toEqual({
      categories: ['logic'],
      pageCount: defaults.pageCount,
      levelPreset: defaults.levelPreset,
      answerMode: defaults.answerMode,
      customGameIds: ['MIRROR'],
    });
  });
});
