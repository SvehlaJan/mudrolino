/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback } from 'react';
import { useNavigate, type NavigateFunction } from 'react-router-dom';
import { RETURN_FOCUS_TO_SETTINGS } from '../services/parentAccessLogic';
import {
  markReturnFocusToSettings,
  navigationHistory,
  normalizePath,
  type HistoryEntry,
} from './navigationHistory';

/**
 * Returns a Back handler that pops (`navigate(-1)`) when the previous entry in this
 * tab's tracked stack matches `canPopPrevious` (default: `fallbackPath`), and otherwise
 * replaces to `fallbackPath` so direct deep links never push duplicates or exit the app.
 */
export function useSafeBack(
  fallbackPath: string,
  canPopPrevious?: (prev: HistoryEntry) => boolean,
): () => void {
  const navigate = useNavigate();
  const normalizedFallback = normalizePath(fallbackPath);

  return useCallback(() => {
    const prev = navigationHistory.getPreviousEntry();
    const matches = canPopPrevious
      ? prev !== null && canPopPrevious(prev)
      : prev?.pathname === normalizedFallback;

    if (matches) {
      navigate(-1);
      return;
    }
    navigate(fallbackPath, { replace: true });
  }, [navigate, fallbackPath, normalizedFallback, canPopPrevious]);
}

/**
 * Exits the Parent area back to `/` by popping back to the nearest existing Home entry
 * (preventing zombie parent/game entries behind Home), or replacing to `/` on deep links.
 * Sets the one-shot in-memory return-focus flag so keyboard focus lands on the Home gear.
 *
 * When popping (`delta < 0`), `ParentAccessProvider` locks access on the route transition
 * itself so `ParentsGate` never flashes briefly before `popstate` commits.
 */
export function navigateBackToHome(navigate: NavigateFunction, onReplaceLock?: () => void): void {
  markReturnFocusToSettings();
  const delta = navigationHistory.findBackDelta(entry => entry.pathname === '/');
  if (delta !== null) {
    navigate(delta);
    return;
  }
  onReplaceLock?.();
  navigate('/', { replace: true, state: RETURN_FOCUS_TO_SETTINGS });
}
