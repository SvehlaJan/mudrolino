import { describe, expect, it } from 'vitest';
import type { UserPraise, UserWord } from '../shared/types';
import { migratePraises, migrateWords } from './contentState';

const defaultPraises: UserPraise[] = [
  { id: 'default:praise:sk:vyborne', text: 'Výborne!', emoji: '🌟', audioKey: 'vyborne', status: 'ready', enabled: true, isDefault: true, locale: 'sk', order: 0 },
  { id: 'default:praise:sk:parada', text: 'Paráda!', emoji: '🎊', audioKey: 'parada', status: 'ready', enabled: true, isDefault: true, locale: 'sk', order: 1 },
];

const defaultWords: UserWord[] = [
  { id: 'default:word:sk:mama', word: 'Mama', syllables: 'ma-ma', emoji: '👩', audioKey: 'mama', status: 'ready', enabled: true, isDefault: true, locale: 'sk', order: 0 },
];

describe('contentState retired default migration', () => {
  it('drops retired built-in praises while preserving remaining defaults and custom praises', () => {
    const stored = {
      version: 2,
      items: [
        ...defaultPraises,
        { id: 'default:praise:sk:si-sikovny', text: 'Si šikovný!', emoji: '⭐', audioKey: 'si-sikovny', status: 'ready', enabled: true, isDefault: true, locale: 'sk', order: 2 },
        { id: 'custom-praise-1', text: 'Bravo!', emoji: '👏', audioKey: 'custom-bravo', status: 'ready', enabled: true, isDefault: false, locale: 'sk', order: 3 },
      ],
    };

    const result = migratePraises({ raw: stored, defaults: defaultPraises, locale: 'sk', seeded: true });

    expect(result.items.map((item) => item.audioKey)).toEqual(['vyborne', 'parada', 'custom-bravo']);
    expect(result.repaired).toBe(false);
  });

  it('repairs availability when a retired built-in praise was the only enabled item in storage', () => {
    const stored = {
      version: 2,
      items: [
        { ...defaultPraises[0], enabled: false },
        { ...defaultPraises[1], enabled: false },
        { id: 'default:praise:sk:si-sikovny', text: 'Si šikovný!', emoji: '⭐', audioKey: 'si-sikovny', status: 'ready', enabled: true, isDefault: true, locale: 'sk', order: 2 },
      ],
    };

    const result = migratePraises({ raw: stored, defaults: defaultPraises, locale: 'sk', seeded: true });

    expect(result.repaired).toBe(true);
    expect(result.items.map((item) => [item.audioKey, item.enabled])).toEqual([
      ['vyborne', true],
      ['parada', false],
    ]);
  });

  it('drops retired built-in words while preserving parent-created custom words', () => {
    const stored = {
      version: 2,
      items: [
        ...defaultWords,
        { id: 'default:word:sk:retired', word: 'Staré', syllables: 'sta-ré', emoji: '🕰️', audioKey: 'retired-word', status: 'ready', enabled: true, isDefault: true, locale: 'sk', order: 1 },
        { id: 'custom-word-1', word: 'Lúka', syllables: 'lú-ka', emoji: '🌼', audioKey: 'custom-luka', status: 'ready', enabled: true, isDefault: false, locale: 'sk', order: 2 },
      ],
    };

    const result = migrateWords({ raw: stored, defaults: defaultWords, locale: 'sk', seeded: true });

    expect(result.items.map((item) => item.audioKey)).toEqual(['mama', 'custom-luka']);
  });
});
