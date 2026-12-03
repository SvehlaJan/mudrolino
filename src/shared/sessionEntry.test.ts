import { afterEach, describe, expect, it, vi } from 'vitest';

/** A fresh module graph stands in for a fresh page load: module state is the only thing that
 * survives a client-side navigation and the only thing a reload discards. */
async function loadSessionEntry() {
  vi.resetModules();
  return import('./sessionEntry');
}

describe('session entry', () => {
  it('a fresh page load has no armed entry', async () => {
    const before = await loadSessionEntry();
    before.armSessionEntry('ALPHABET');
    expect(before.isSessionEntryArmed('ALPHABET')).toBe(true);

    const afterReload = await loadSessionEntry();
    expect(afterReload.isSessionEntryArmed('ALPHABET')).toBe(false);
  });

  it('arming is per game and survives repeated reads', async () => {
    const { armSessionEntry, isSessionEntryArmed } = await loadSessionEntry();
    armSessionEntry('ALPHABET');

    // React StrictMode runs a state initialiser twice in development; a read must not consume the entry.
    expect(isSessionEntryArmed('ALPHABET')).toBe(true);
    expect(isSessionEntryArmed('ALPHABET')).toBe(true);
    expect(isSessionEntryArmed('NUMBERS')).toBe(false);
  });

  it('disarming clears it', async () => {
    const { armSessionEntry, disarmSessionEntry, isSessionEntryArmed } = await loadSessionEntry();
    armSessionEntry('ALPHABET');
    disarmSessionEntry();

    expect(isSessionEntryArmed('ALPHABET')).toBe(false);
  });
});

describe('session entry and history navigation', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('a popstate event disarms an entry whose tap never navigated', async () => {
    // Vitest runs in Node: an EventTarget stands in for the browser window.
    const fakeWindow = new EventTarget();
    vi.stubGlobal('window', fakeWindow);
    const { armSessionEntry, isSessionEntryArmed } = await loadSessionEntry();

    // A ctrl- or cmd-click arms the card's game but opens a new tab, so no route ever mounts.
    armSessionEntry('ALPHABET');
    expect(isSessionEntryArmed('ALPHABET')).toBe(true);

    // The browser's Back or Forward later fires popstate.
    fakeWindow.dispatchEvent(new Event('popstate'));
    expect(isSessionEntryArmed('ALPHABET')).toBe(false);
  });

  it('imports without a window, as in Node', async () => {
    vi.stubGlobal('window', undefined);
    const { armSessionEntry, isSessionEntryArmed } = await loadSessionEntry();

    armSessionEntry('NUMBERS');
    expect(isSessionEntryArmed('NUMBERS')).toBe(true);
  });

  it('preserves in-game parent return while popping between protected parent routes', async () => {
    const fakeWindow = Object.assign(new EventTarget(), {
      location: { pathname: '/settings/games/WORDS' },
    });
    vi.stubGlobal('window', fakeWindow);
    const {
      armInGameParentReturn,
      getInGameParentReturn,
    } = await loadSessionEntry();

    armInGameParentReturn('WORDS', '/words');
    // Popping from /content back to /settings/games/WORDS must keep the game return intact.
    fakeWindow.dispatchEvent(new Event('popstate'));
    expect(getInGameParentReturn()).toEqual({ gameId: 'WORDS', path: '/words' });
  });

  it('arms the originating game and consumes the return token on popstate back to that game', async () => {
    const fakeWindow = Object.assign(new EventTarget(), {
      location: { pathname: '/patterns' },
    });
    vi.stubGlobal('window', fakeWindow);
    const {
      armInGameParentReturn,
      getInGameParentReturn,
      isSessionEntryArmed,
    } = await loadSessionEntry();

    armInGameParentReturn('PATTERNS', '/patterns');
    fakeWindow.dispatchEvent(new Event('popstate'));

    expect(isSessionEntryArmed('PATTERNS')).toBe(true);
    expect(getInGameParentReturn()).toBeNull();
  });

  it('clears in-game return and disarms when popstate lands on Home or another game', async () => {
    const fakeWindow = Object.assign(new EventTarget(), {
      location: { pathname: '/' },
    });
    vi.stubGlobal('window', fakeWindow);
    const {
      armInGameParentReturn,
      armSessionEntry,
      getInGameParentReturn,
      isSessionEntryArmed,
    } = await loadSessionEntry();

    armSessionEntry('ALPHABET');
    armInGameParentReturn('PATTERNS', '/patterns');
    fakeWindow.dispatchEvent(new Event('popstate'));

    expect(isSessionEntryArmed('ALPHABET')).toBe(false);
    expect(isSessionEntryArmed('PATTERNS')).toBe(false);
    expect(getInGameParentReturn()).toBeNull();
  });
});
