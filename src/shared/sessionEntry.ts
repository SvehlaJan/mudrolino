/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GameId } from './types';

/**
 * Browsers play no sound before a tap, so a Session may only start from a tap on a Home-screen Game
 * card. The card arms its game here; GameRoute reads the flag on mount and disarms it. The flag lives
 * in module memory on purpose: history state survives a reload, module state does not.
 */
let armedGameId: GameId | null = null;
let inGameParentReturn: { gameId: GameId; path: string } | null = null;

export function armSessionEntry(gameId: GameId): void {
  armedGameId = gameId;
}

/** Pure read; safe to call twice (React StrictMode runs state initialisers twice in dev). */
export function isSessionEntryArmed(gameId: GameId): boolean {
  return armedGameId === gameId;
}

export function disarmSessionEntry(): void {
  armedGameId = null;
}

/**
 * Arms a one-shot in-memory return path when a parent opens /settings/games/:gameId
 * from inside a live game. Kept strictly in module memory (never history.state) so
 * reloads or legacy/forged history entries can never hijack parent navigation.
 */
export function armInGameParentReturn(gameId: GameId, path: string): void {
  inGameParentReturn = { gameId, path };
}

export function getInGameParentReturn(): { gameId: GameId; path: string } | null {
  return inGameParentReturn;
}

export function consumeInGameParentReturn(): { gameId: GameId; path: string } | null {
  const current = inGameParentReturn;
  inGameParentReturn = null;
  return current;
}

export function clearInGameParentReturn(): void {
  inGameParentReturn = null;
}

// A tap that arms but never navigates (a ctrl- or cmd-click opens a new tab) must not leave the entry
// armed for a later Forward. A card tap uses pushState and fires no popstate; Back, Forward and a
// game's exit do. The guard keeps Node (Vitest) able to import this module.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    disarmSessionEntry();
    clearInGameParentReturn();
  });
}
