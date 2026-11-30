/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback } from 'react';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { getPhraseClip } from '../../shared/contentRegistry';
import { ChoicePuzzleGame } from '../../shared/game/logic/ChoicePuzzleGame';
import type { ChoiceHintState } from '../../shared/game/logic/logicHint';
import { formatLogicTokenLabel } from '../../shared/game/logic/logicPalette';
import { LogicShapeToken } from '../../shared/game/logic/logicShapes';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { cn } from '../../shared/ui';
import { buildMatrixRound, type MatrixCell, type MatrixRound } from './matricesLogic';

const INSTRUCTION = msg('Čo patrí do prázdneho okienka?');

function renderMatrixCell(cell: MatrixCell, variant: 'slot' | 'option' = 'slot') {
  if (cell.kind === 'emoji') {
    return (
      <span
        className={cn(
          'leading-none select-none',
          variant === 'option'
            ? 'text-[clamp(2.6rem,9.5vw,5rem)] [@media(max-height:480px)]:text-[clamp(1.75rem,6vh,2.5rem)]'
            : 'text-[clamp(1.6rem,4.8vw,2.6rem)]',
        )}
        aria-hidden="true"
      >
        {cell.emoji}
      </span>
    );
  }
  return <LogicShapeToken token={cell.token} className="h-[74%] w-[74%]" />;
}

export function MatricesGame({ settings, onExit }: GameRuntimeProps) {
  const t = useT();

  const buildRound = useCallback(
    (roundIndex: number, difficulty: GameRuntimeProps['settings']['matricesDifficulty']) =>
      buildMatrixRound(difficulty, roundIndex),
    [],
  );

  const renderPromptVisual = useCallback(
    (round: MatrixRound, hint: ChoiceHintState, isCorrectResolved: boolean) => {
      const correctCell = round.options.find(opt => opt.id === round.correctId);
      const last = round.size - 1;
      const highlightRows = hint.hintLevel >= 1;
      const highlightCols = hint.hintLevel >= 2;

      return (
        <div
          data-testid="matrix-grid"
          data-matrix-size={round.size}
          className={cn(
            'grid gap-1.5 rounded-3xl border-2 border-border-subtle bg-white/85 p-2.5 shadow-sm sm:gap-2 sm:p-3 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:p-1.5',
            round.size === 2 ? 'grid-cols-2' : 'grid-cols-3',
          )}
        >
          {round.cells.flatMap((row, r) =>
            row.map((cell, c) => {
              const isMissing = r === last && c === last;
              const inTargetRow = highlightRows && (r === last || r === 0);
              const inTargetCol = highlightCols && c === last;
              const displayCell = isMissing && isCorrectResolved && correctCell ? correctCell : cell;

              return (
                <div
                  key={`${r}-${c}`}
                  data-matrix-cell={`${r}-${c}`}
                  data-hint-active={inTargetRow || inTargetCol ? 'true' : undefined}
                  className={cn(
                    'flex items-center justify-center rounded-2xl border-2 bg-white transition-all',
                    round.size === 2
                      ? 'h-14 w-14 sm:h-18 sm:w-18 [@media(max-height:480px)]:h-10 [@media(max-height:480px)]:w-10'
                      : 'h-11 w-11 sm:h-14 sm:w-14 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8',
                    isMissing && !isCorrectResolved
                      ? 'border-dashed border-focus bg-selected-surface/75'
                      : 'border-border-subtle',
                    inTargetRow && !isMissing && 'ring-2 ring-focus/70 bg-selected-surface/40',
                    inTargetCol && !isMissing && 'ring-3 ring-accent-orange bg-amber-50',
                  )}
                >
                  {displayCell ? (
                    renderMatrixCell(displayCell)
                  ) : (
                    <span className="font-spline text-xl font-black text-focus sm:text-2xl" aria-hidden="true">
                      ?
                    </span>
                  )}
                </div>
              );
            }),
          )}
        </div>
      );
    },
    [],
  );

  return (
    <ChoicePuzzleGame<MatrixRound, MatrixCell>
      gameId="MATRICES"
      difficulty={settings.matricesDifficulty}
      maxRounds={5}
      material="wood"
      instruction={t(INSTRUCTION)}
      buildRound={buildRound}
      getOptions={round => round.options}
      getOptionId={opt => opt.id}
      getCorrectId={round => round.correctId}
      getOptionLabel={opt => (opt.kind === 'emoji' ? t(opt.label) : formatLogicTokenLabel(opt.token, t))}
      renderPromptVisual={renderPromptVisual}
      renderOption={opt => renderMatrixCell(opt, 'option')}
      getPromptAudio={(_round, locale) => ({ clips: [getPhraseClip(locale, 'completeMatrix')] })}
      onExit={onExit}
    />
  );
}
