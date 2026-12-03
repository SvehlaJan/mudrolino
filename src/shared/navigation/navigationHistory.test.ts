import { describe, expect, it, beforeEach } from 'vitest';
import {
  NavigationHistoryTracker,
  consumeReturnFocusGameSetting,
  consumeReturnFocusToSettings,
  getSavedContentSection,
  hasReturnFocusGameSetting,
  hasReturnFocusToSettings,
  markReturnFocusGameSetting,
  markReturnFocusToSettings,
  normalizePath,
  resetNavigationUiTokensForTests,
  saveContentSection,
} from './navigationHistory';
import { ScrollPositionStore } from './useScrollRestoration';

describe('NavigationHistoryTracker', () => {
  let tracker: NavigationHistoryTracker;

  beforeEach(() => {
    tracker = new NavigationHistoryTracker();
  });

  it('tracks PUSH, POP, and REPLACE with trailing-slash normalization', () => {
    tracker.recordLocation({ key: 'k0', idx: 0, pathname: '/', search: '' }, 'POP');
    tracker.recordLocation({ key: 'k1', idx: 1, pathname: '/settings/', search: '' }, 'PUSH');
    tracker.recordLocation({ key: 'k2', idx: 2, pathname: '/settings/games', search: '' }, 'PUSH');
    tracker.recordLocation({ key: 'k3', idx: 3, pathname: '/settings/games/SEQUENCE', search: '' }, 'PUSH');

    expect(tracker.getCurrentIdx()).toBe(3);
    expect(tracker.getPreviousEntry()?.pathname).toBe('/settings/games');
    expect(tracker.canPopBack()).toBe(true);

    // POP back to /settings/games
    tracker.recordLocation({ key: 'k2', idx: 2, pathname: '/settings/games', search: '' }, 'POP');
    expect(tracker.getCurrentIdx()).toBe(2);
    expect(tracker.getPreviousEntry()?.pathname).toBe('/settings');

    // REPLACE at idx 2
    tracker.recordLocation({ key: 'k2b', idx: 2, pathname: '/settings/app', search: '' }, 'REPLACE');
    expect(tracker.getCurrentEntry()?.pathname).toBe('/settings/app');
    expect(tracker.getPreviousEntry()?.pathname).toBe('/settings');
  });

  it('truncates forward history when PUSH occurs after a POP', () => {
    tracker.recordLocation({ key: 'k0', idx: 0, pathname: '/', search: '' }, 'POP');
    tracker.recordLocation({ key: 'k1', idx: 1, pathname: '/settings', search: '' }, 'PUSH');
    tracker.recordLocation({ key: 'k2', idx: 2, pathname: '/settings/games', search: '' }, 'PUSH');
    tracker.recordLocation({ key: 'k3', idx: 3, pathname: '/settings/games/ALPHABET', search: '' }, 'PUSH');

    // Back to /settings
    tracker.recordLocation({ key: 'k1', idx: 1, pathname: '/settings', search: '' }, 'POP');
    expect(tracker.findBackDelta(e => e.pathname === '/')).toBe(-1);

    // Push a new branch at idx 2
    tracker.recordLocation({ key: 'k2x', idx: 2, pathname: '/content', search: '' }, 'PUSH');
    expect(tracker.findBackDelta(e => e.pathname === '/settings/games/ALPHABET')).toBeNull();
    expect(tracker.findBackDelta(e => e.pathname === '/')).toBe(-2);
  });

  it('handles direct deep links and synthetic popstate entries safely', () => {
    tracker.recordLocation({ key: 'deep', idx: 0, pathname: '/content', search: '' }, 'POP');
    expect(tracker.canPopBack()).toBe(false);
    expect(tracker.getPreviousEntry()).toBeNull();
    expect(tracker.findBackDelta(e => e.pathname === '/')).toBeNull();

    // Synthetic popstate jump like pushLegacyReturnEntry
    tracker.reset();
    tracker.recordLocation({ key: 'home', idx: 0, pathname: '/', search: '' }, 'POP');
    tracker.recordLocation({ key: 'legacy-return', idx: 1, pathname: '/settings/games/ALPHABET', search: '' }, 'POP');
    expect(tracker.getPreviousEntry()?.pathname).toBe('/');
    expect(tracker.findBackDelta(e => e.pathname === '/')).toBe(-1);
  });

  it('is idempotent on StrictMode double recording of the same PUSH', () => {
    tracker.recordLocation({ key: 'k0', idx: 0, pathname: '/', search: '' }, 'POP');
    tracker.recordLocation({ key: 'k1', idx: 1, pathname: '/settings', search: '' }, 'PUSH');
    tracker.recordLocation({ key: 'k1', idx: 1, pathname: '/settings', search: '' }, 'PUSH');

    expect(tracker.getCurrentIdx()).toBe(1);
    expect(tracker.getPreviousEntry()?.pathname).toBe('/');
  });

  it('normalizes trailing slashes except root', () => {
    expect(normalizePath('/')).toBe('/');
    expect(normalizePath('/settings/')).toBe('/settings');
    expect(normalizePath('/content')).toBe('/content');
  });
});

describe('in-memory UI restoration tokens', () => {
  beforeEach(() => {
    resetNavigationUiTokensForTests();
  });

  it('marks and consumes return-focus-to-settings once', () => {
    expect(hasReturnFocusToSettings()).toBe(false);
    markReturnFocusToSettings();
    expect(hasReturnFocusToSettings()).toBe(true);
    expect(consumeReturnFocusToSettings()).toBe(true);
    expect(consumeReturnFocusToSettings()).toBe(false);
  });

  it('marks and consumes returned game setting id once', () => {
    expect(hasReturnFocusGameSetting()).toBe(false);
    markReturnFocusGameSetting('SEQUENCE');
    expect(hasReturnFocusGameSetting()).toBe(true);
    expect(consumeReturnFocusGameSetting()).toBe('SEQUENCE');
    expect(consumeReturnFocusGameSetting()).toBeNull();
  });

  it('stores content section per location key', () => {
    saveContentSection('loc-1', 'words');
    saveContentSection('loc-2', 'praise');
    expect(getSavedContentSection('loc-1')).toBe('words');
    expect(getSavedContentSection('loc-2')).toBe('praise');
    expect(getSavedContentSection('missing')).toBeNull();
  });
});

describe('ScrollPositionStore', () => {
  it('saves clamped scroll offsets and navigation types per key', () => {
    const store = new ScrollPositionStore();
    store.savePosition('overview', 1599.6);
    store.savePosition('negative', -20);
    store.recordNavigationType('overview', 'POP');

    expect(store.getPosition('overview')).toBe(1600);
    expect(store.getPosition('negative')).toBe(0);
    expect(store.getPosition('unknown')).toBe(0);
    expect(store.getNavigationType('overview')).toBe('POP');
    expect(store.getNavigationType('unknown')).toBe('PUSH');
  });
});
