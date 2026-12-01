/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { getPhraseClip } from '../../shared/contentRegistry';
import { ChoicePuzzleGame } from '../../shared/game/logic/ChoicePuzzleGame';
import type { ChoiceHintState } from '../../shared/game/logic/logicHint';
import { formatLogicTokenLabel } from '../../shared/game/logic/logicPalette';
import { LogicShapeToken } from '../../shared/game/logic/logicShapes';
import { flyVisualClone, waitCueDelay } from '../../shared/game/logic/visualCueMotion';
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
  const shouldReduceMotion = Boolean(useReducedMotion());
  const abortRef = useRef<AbortController | null>(null);
  const [flyingOptionId, setFlyingOptionId] = useState<string | null>(null);
  const [landedRound, setLandedRound] = useState<MatrixRound | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const buildRound = useCallback(
    (roundIndex: number, difficulty: GameRuntimeProps['settings']['matricesDifficulty']) =>
      buildMatrixRound(difficulty, roundIndex),
    [],
  );

  const handleBeforeCorrectResolve = useCallback(
    async (round: MatrixRound, option: MatrixCell, sourceEl: HTMLElement | null) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (shouldReduceMotion) {
        setLandedRound(round);
        return true;
      }

      const last = round.size - 1;
      const targetEl = document.querySelector<HTMLElement>(`[data-matrix-cell="${last}-${last}"]`);
      if (sourceEl && targetEl) {
        setFlyingOptionId(option.id);
        const completed = await flyVisualClone({
          sourceEl,
          targetEl,
          reducedMotion: false,
          durationMs: 580,
          arcLiftPx: 18,
          signal: controller.signal,
        });
        setFlyingOptionId(null);
        if (!completed || controller.signal.aborted) return false;
      }

      setLandedRound(round);
      const waited = await waitCueDelay(420, false, controller.signal);
      return waited && !controller.signal.aborted;
    },
    [shouldReduceMotion],
  );

  const renderPromptVisual = useCallback(
    (round: MatrixRound, hint: ChoiceHintState, isCorrectResolved: boolean) => {
      const correctCell = round.options.find(opt => opt.id === round.correctId);
      const last = round.size - 1;
      const highlightRows = hint.hintLevel >= 1;
      const highlightCols = hint.hintLevel >= 2;
      const isFilled = isCorrectResolved || landedRound === round;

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
              const displayCell = isMissing && isFilled && correctCell ? correctCell : cell;
              const sweepDelayMs =
                !isFilled && inTargetCol && !isMissing
                  ? r * 160
                  : !isFilled && inTargetRow && !isMissing
                    ? c * 160
                    : undefined;

              return (
                <div
                  key={`${r}-${c}-${hint.hintLevel}-${isFilled ? 'filled' : 'open'}`}
                  data-matrix-cell={`${r}-${c}`}
                  data-matrix-landed={isMissing ? (isFilled ? 'true' : 'false') : undefined}
                  data-hint-active={inTargetRow || inTargetCol ? 'true' : undefined}
                  style={
                    sweepDelayMs !== undefined
                      ? ({ '--cue-delay': `${sweepDelayMs}ms` } as React.CSSProperties)
                      : undefined
                  }
                  className={cn(
                    'flex items-center justify-center rounded-2xl border-2 bg-white transition-all',
                    round.size === 2
                      ? 'h-14 w-14 sm:h-18 sm:w-18 [@media(max-height:480px)]:h-10 [@media(max-height:480px)]:w-10'
                      : 'h-11 w-11 sm:h-14 sm:w-14 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8',
                    isMissing && !isFilled
                      ? 'border-dashed border-focus bg-selected-surface/75'
                      : isMissing && isFilled
                        ? 'border-emerald-500 bg-emerald-50 motion-safe:animate-cue-pop'
                        : 'border-border-subtle',
                    inTargetRow && !isMissing && !isFilled && 'ring-2 ring-focus/70 bg-selected-surface/40 motion-safe:animate-cue-wave',
                    inTargetCol && !isMissing && !isFilled && 'ring-3 ring-accent-orange bg-amber-50 motion-safe:animate-cue-wave',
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
    [landedRound],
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
      renderOption={opt => (
        <div
          className={cn(
            'flex h-full w-full items-center justify-center transition-opacity duration-100',
            flyingOptionId === opt.id && 'opacity-0',
          )}
        >
          {renderMatrixCell(opt, 'option')}
        </div>
      )}
      getPromptAudio={(_round, locale) => ({ clips: [getPhraseClip(locale, 'completeMatrix')] })}
      onBeforeCorrectResolve={handleBeforeCorrectResolve}
      onExit={onExit}
    />
  );
}
