import { describe, expect, it } from 'vitest';
import { resolveDocumentTitle } from './documentTitle';

describe('resolveDocumentTitle', () => {
  it('returns the brand name on Home', () => {
    expect(resolveDocumentTitle('/', 'sk', false)).toBe('Mudrolíno');
    expect(resolveDocumentTitle('/', 'cs', true)).toBe('Mudrolíno');
  });

  it('hides protected destination names behind the parent gate title while locked', () => {
    expect(resolveDocumentTitle('/settings', 'sk', false)).toBe('Pre rodičov | Mudrolíno');
    expect(resolveDocumentTitle('/settings/games/ALPHABET', 'sk', false)).toBe('Pre rodičov | Mudrolíno');
    expect(resolveDocumentTitle('/content', 'cs', false)).toBe('Pro rodiče | Mudrolíno');
  });

  it('returns specific localized titles when unlocked and for games', () => {
    expect(resolveDocumentTitle('/settings', 'sk', true)).toBe('Rodičovská zóna | Mudrolíno');
    expect(resolveDocumentTitle('/settings/games', 'sk', true)).toBe('Nastavenia hier | Mudrolíno');
    expect(resolveDocumentTitle('/settings/games/ALPHABET', 'sk', true)).toBe(
      'Čítaj písmenká · Nastavenia hry | Mudrolíno',
    );
    expect(resolveDocumentTitle('/settings/games/UNKNOWN', 'sk', true)).toBe(
      'Nastavenia hry sa nenašli | Mudrolíno',
    );
    expect(resolveDocumentTitle('/settings/app', 'cs', true)).toBe('Aplikace a vzhled | Mudrolíno');
    expect(resolveDocumentTitle('/settings/help', 'cs', true)).toBe('Nápověda a zpětná vazba | Mudrolíno');
    expect(resolveDocumentTitle('/settings/worksheets', 'cs', true)).toBe('Pracovní listy | Mudrolíno');
    expect(resolveDocumentTitle('/content', 'cs', true)).toBe('Vlastní obsah | Mudrolíno');
    expect(resolveDocumentTitle('/alphabet', 'sk', false)).toBe('Čítaj písmenká | Mudrolíno');
    expect(resolveDocumentTitle('/alphabet', 'cs', false)).toBe('Čti písmenka | Mudrolíno');
  });
});
