/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { isProtectedParentPath } from './services/parentAccessLogic';
import type { GameId } from './types';

/**
 * Browsers play no sound before a tap, so a Session may only start from a tap on a Home-screen Game
 * card. The card arms its game here; GameRoute reads the flag on mount and disarms it. The flag lives
 * in module memory on purpose: history state survives a reload, module state does not.
 */
let armedGameId: GameId | null = null;
let inGameParentReturn: { gameId: GameId; path: string } | null = null;

function normalizePath(pathname: string): string {
  return pathname.length > 1 && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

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
// game's exit do. When returning directly from in-game parent settings (either via in-app Back or
// browser/Android hardware Back), consume the one-shot return token and arm that exact game; when
// popping between protected parent routes (e.g. /content -> /settings/games/WORDS), keep the token
// intact. The guard keeps Node (Vitest) able to import this module.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const rawPath = window.location?.pathname ?? '';
    const currentPath = normalizePath(rawPath);

    if (currentPath && isProtectedParentPath(currentPath)) {
      disarmSessionEntry();
      return;
    }

    if (inGameParentReturn && currentPath === normalizePath(inGameParentReturn.path)) {
      const ret = inGameParentReturn;
      inGameParentReturn = null;
      armedGameId = ret.gameId;
      return;
    }

    disarmSessionEntry();
    clearInGameParentReturn();
  });
}
