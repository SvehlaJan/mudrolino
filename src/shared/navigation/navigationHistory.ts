/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GameId } from '../types';

export interface HistoryEntry {
  key: string;
  idx: number;
  pathname: string;
  search: string;
}

export type RouterNavigationType = 'PUSH' | 'POP' | 'REPLACE';

export function normalizePath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

export function readHistoryIdx(): number {
  if (typeof window === 'undefined') return 0;
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 ? idx : 0;
}

/**
 * Pure in-memory mirror of React Router's session history stack for this tab.
 * Used to decide whether Back can safely `navigate(-1)` or must `replace` to a safe fallback
 * (e.g. on direct deep links where `history.back()` would exit the app).
 */
export class NavigationHistoryTracker {
  private entries = new Map<number, HistoryEntry>();
  private currentIdx = 0;

  recordLocation(
    entry: { key: string; idx: number; pathname: string; search: string },
    navigationType: RouterNavigationType,
  ): void {
    const normalized: HistoryEntry = {
      key: entry.key,
      idx: entry.idx,
      pathname: normalizePath(entry.pathname),
      search: entry.search,
    };

    if (navigationType === 'PUSH') {
      const existing = this.entries.get(normalized.idx);
      const isIdempotentReplay =
        existing !== undefined &&
        existing.key === normalized.key &&
        existing.pathname === normalized.pathname &&
        existing.search === normalized.search &&
        this.currentIdx === normalized.idx;
      if (!isIdempotentReplay) {
        for (const existingIdx of this.entries.keys()) {
          if (existingIdx >= normalized.idx) {
            this.entries.delete(existingIdx);
          }
        }
      }
    }

    this.entries.set(normalized.idx, normalized);
    this.currentIdx = normalized.idx;
  }

  getCurrentIdx(): number {
    return this.currentIdx;
  }

  getCurrentEntry(): HistoryEntry | null {
    return this.entries.get(this.currentIdx) ?? null;
  }

  getPreviousEntry(): HistoryEntry | null {
    if (this.currentIdx <= 0) return null;
    return this.entries.get(this.currentIdx - 1) ?? null;
  }

  canPopBack(): boolean {
    return this.getPreviousEntry() !== null;
  }

  /**
   * Finds the nearest ancestor entry matching `predicate` and returns a negative delta
   * suitable for `navigate(delta)`, or `null` if no matching entry precedes the current one.
   */
  findBackDelta(predicate: (entry: HistoryEntry) => boolean): number | null {
    for (let idx = this.currentIdx - 1; idx >= 0; idx -= 1) {
      const entry = this.entries.get(idx);
      if (entry && predicate(entry)) {
        return idx - this.currentIdx;
      }
    }
    return null;
  }

  reset(): void {
    this.entries.clear();
    this.currentIdx = 0;
  }
}

export const navigationHistory = new NavigationHistoryTracker();

// ── In-memory one-shot UI restoration tokens (never written to history.state) ──

let pendingReturnFocusToSettings = false;
let pendingReturnFocusGameSetting: GameId | null = null;
const contentSectionByLocationKey = new Map<string, string>();
const MAX_CONTENT_SECTIONS = 50;

export function markReturnFocusToSettings(): void {
  pendingReturnFocusToSettings = true;
}

export function hasReturnFocusToSettings(): boolean {
  return pendingReturnFocusToSettings;
}

export function consumeReturnFocusToSettings(): boolean {
  const value = pendingReturnFocusToSettings;
  pendingReturnFocusToSettings = false;
  return value;
}

export function markReturnFocusGameSetting(gameId: GameId): void {
  pendingReturnFocusGameSetting = gameId;
}

export function hasReturnFocusGameSetting(): boolean {
  return pendingReturnFocusGameSetting !== null;
}

export function consumeReturnFocusGameSetting(): GameId | null {
  const value = pendingReturnFocusGameSetting;
  pendingReturnFocusGameSetting = null;
  return value;
}

export function saveContentSection(locationKey: string, section: string): void {
  if (!locationKey) return;
  if (contentSectionByLocationKey.has(locationKey)) {
    contentSectionByLocationKey.delete(locationKey);
  }
  contentSectionByLocationKey.set(locationKey, section);
  if (contentSectionByLocationKey.size > MAX_CONTENT_SECTIONS) {
    const oldestKey = contentSectionByLocationKey.keys().next().value;
    if (oldestKey !== undefined) {
      contentSectionByLocationKey.delete(oldestKey);
    }
  }
}

export function getSavedContentSection(locationKey: string): string | null {
  return contentSectionByLocationKey.get(locationKey) ?? null;
}

export function resetNavigationUiTokensForTests(): void {
  pendingReturnFocusToSettings = false;
  pendingReturnFocusGameSetting = null;
  contentSectionByLocationKey.clear();
}
