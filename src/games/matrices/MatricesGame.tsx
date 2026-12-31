/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useReducedMotion } from 'motion/react';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { getPhraseClip } from '../../shared/contentRegistry';
import { ChoicePuzzleGame } from '../../shared/game/logic/ChoicePuzzleGame';
import type { ChoiceHintState } from '../../shared/game/logic/logicHint';
import { formatLogicTokenLabel } from '../../shared/game/logic/logicPalette';
import { LogicShapeToken } from '../../shared/game/logic/logicShapes';
import { morphTileToTarget, waitCueDelay } from '../../shared/game/logic/visualCueMotion';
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
            ? 'text-[clamp(1.75rem,56cqmin,4.5rem)]'
            : 'text-[clamp(1.75rem,56cqmin,5rem)]',
        )}
        aria-hidden="true"
      >
        {cell.emoji}
      </span>
    );
  }
  return <LogicShapeToken token={cell.token} className="h-[78%] w-[78%]" />;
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
        const completed = await morphTileToTarget({
          sourceEl,
          targetEl,
          useContainerSize: true,
          targetStyle: {
            borderRadius: '16px',
            borderWidth: '2px',
            borderColor: '#10b981',
            backgroundColor: '#ecfdf5',
          },
          reducedMotion: false,
          durationMs: 560,
          arcLiftPx: 18,
          signal: controller.signal,
          onLand: () => flushSync(() => setLandedRound(round)),
        });
        if (!completed || controller.signal.aborted) {
          setFlyingOptionId(null);
          return false;
        }
      } else {
        setLandedRound(round);
      }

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
            'grid aspect-square h-[100cqmin] w-[100cqmin] gap-1.5 rounded-3xl border-2 border-border-subtle bg-white/85 p-2 shadow-sm sm:gap-2.5 sm:p-3 [@media(max-height:480px)]:gap-1.5 [@media(max-height:480px)]:p-2',
            round.size === 2
              ? 'max-h-[340px] max-w-[340px] grid-cols-2 grid-rows-2'
              : 'max-h-[380px] max-w-[380px] grid-cols-3 grid-rows-3',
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
                    'flex h-full w-full min-h-0 min-w-0 items-center justify-center rounded-2xl border-2 bg-white transition-all [container-type:size]',
                    isMissing && !isFilled
                      ? 'border-dashed border-focus bg-selected-surface/75'
                      : isMissing && isFilled
                        ? 'border-emerald-500 bg-emerald-50'
                        : 'border-border-subtle',
                    inTargetRow && !isMissing && !isFilled && 'ring-2 ring-focus/70 bg-selected-surface/40 motion-safe:animate-cue-wave',
                    inTargetCol && !isMissing && !isFilled && 'ring-3 ring-accent-orange bg-amber-50 motion-safe:animate-cue-wave',
                  )}
                >
                  {displayCell ? (
                    renderMatrixCell(displayCell)
                  ) : (
                    <span className="font-spline text-[clamp(1.5rem,48cqmin,3.5rem)] font-black leading-none text-focus" aria-hidden="true">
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
      layout="stage"
      instruction={t(INSTRUCTION)}
      buildRound={buildRound}
      getOptions={round => round.options}
      getOptionId={opt => opt.id}
      getCorrectId={round => round.correctId}
      getOptionLabel={opt => (opt.kind === 'emoji' ? t(opt.label) : formatLogicTokenLabel(opt.token, t))}
      renderPromptVisual={renderPromptVisual}
      renderOption={(opt, round) => (
        <div
          className={cn(
            'flex h-full w-full items-center justify-center [container-type:size] transition-opacity duration-100',
            (flyingOptionId === opt.id || (landedRound === round && opt.id === round.correctId)) && 'opacity-0',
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
