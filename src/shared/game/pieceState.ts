/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GameState } from './gameState';
import type { TactilePieceState } from './materials/TactilePiece';

/**
 * Only the tapped answer ever gets a non-idle state — every other tile stays 'idle' and
 * relies on AnswerGroup's own disabled cloning to look locked while input is resolving.
 */
export function getAnswerPieceState(state: GameState, answerId: string): TactilePieceState | undefined {
  if (state.selectedAnswerId !== answerId) return undefined;
  if (state.phase === 'resolving-answer') return 'pressed';
  if (state.phase === 'answered-correctly') return 'settled';
  if (state.phase === 'answered-incorrectly') return 'retry';
  return undefined;
}
