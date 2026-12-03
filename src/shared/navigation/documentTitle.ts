/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { pwaBrand } from '../../pwa/pwaConfig';
import { GAME_DEFINITIONS, GAME_DEFINITIONS_BY_ID } from '../gameCatalog';
import { translate } from '../i18n';
import { getParentRouteKind } from '../services/parentAccessLogic';
import type { GameId } from '../types';
import { getUiCopy } from '../uiCopy';
import { normalizePath } from './navigationHistory';

const GAME_BY_PATH = new Map(GAME_DEFINITIONS.map(game => [normalizePath(game.path), game]));

/**
 * Computes a descriptive localized page title so browser history lists and assistive
 * technologies distinguish screens clearly without touching non-catalogued translation keys.
 */
export function resolveDocumentTitle(
  pathname: string,
  locale: string,
  isParentUnlocked: boolean,
): string {
  const normalized = normalizePath(pathname);
  const appName = pwaBrand.appName;

  const parentKind = getParentRouteKind(normalized);
  if (parentKind !== null) {
    if (!isParentUnlocked) {
      return `${translate(locale, 'Pre rodičov')} | ${appName}`;
    }
    switch (parentKind) {
      case 'dashboard':
        return `${translate(locale, 'Rodičovská zóna')} | ${appName}`;
      case 'games':
        return `${translate(locale, 'Nastavenia hier')} | ${appName}`;
      case 'game-detail': {
        const gameId = normalized.slice('/settings/games/'.length) as GameId;
        const definition = GAME_DEFINITIONS_BY_ID[gameId];
        if (!definition) {
          return `${translate(locale, 'Nastavenia hry sa nenašli')} | ${appName}`;
        }
        return `${getUiCopy(locale, definition.titleKey)} · ${translate(locale, 'Nastavenia hry')} | ${appName}`;
      }
      case 'app':
        return `${translate(locale, 'Aplikácia a vzhľad')} | ${appName}`;
      case 'help':
        return `${translate(locale, 'Pomoc a spätná väzba')} | ${appName}`;
      case 'worksheets':
        return `${translate(locale, 'Pracovné listy')} | ${appName}`;
      case 'content':
      case 'recordings-legacy':
        return `${translate(locale, 'Vlastný obsah')} | ${appName}`;
    }
  }

  const game = GAME_BY_PATH.get(normalized);
  if (game) {
    return `${getUiCopy(locale, game.titleKey)} | ${appName}`;
  }

  if (normalized === '/ui-kit') return `UI Kit | ${appName}`;
  if (normalized === '/avatar-preview') return `Avatar Preview | ${appName}`;

  return appName;
}
