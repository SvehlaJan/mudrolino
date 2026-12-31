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
import { buildPatternRound, type PatternItem, type PatternRound } from './patternsLogic';

const INSTRUCTION = msg('Čo patrí na prázdne miesto?');
const TRANSFER_HINT_LABEL = msg('Rovnaký vzor:');

function renderPatternCellContent(item: PatternItem, variant: 'slot' | 'option' = 'slot') {
  if (item.kind === 'emoji') {
    return (
      <span
        className={cn(
          'leading-none select-none',
          variant === 'option'
            ? 'text-[clamp(2.6rem,9.5vw,5rem)] [@media(max-height:480px)]:text-[clamp(1.75rem,6vh,2.5rem)]'
            : 'text-[clamp(1.5rem,4.5vw,2.4rem)]',
        )}
        aria-hidden="true"
      >
        {item.emoji}
      </span>
    );
  }
  return <LogicShapeToken token={item.token} className="h-[74%] w-[74%]" />;
}

function PatternRow({
  items,
  missingIndex,
  correctItem,
  isFilled,
  waveActive = false,
  hint,
  twinIndex,
  unitLength,
  compact = false,
  isMainRow = false,
}: {
  items: Array<PatternItem | null>;
  missingIndex?: number;
  correctItem?: PatternItem;
  isFilled?: boolean;
  waveActive?: boolean;
  hint?: ChoiceHintState;
  twinIndex?: number;
  unitLength?: number;
  compact?: boolean;
  isMainRow?: boolean;
}) {
  const showUnitBracket = Boolean(hint && hint.hintLevel >= 1 && unitLength && unitLength > 0);
  const showTwinPulse = Boolean(hint && hint.hintLevel >= 2 && twinIndex !== undefined);

  return (
    <div
      data-pattern-row-main={isMainRow ? 'true' : undefined}
      className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5"
    >
      {items.map((item, idx) => {
        const isMissing = idx === missingIndex;
        const inCoreUnit = showUnitBracket && unitLength !== undefined && idx < unitLength;
        const isTwin = showTwinPulse && idx === twinIndex;
        const displayItem = isMissing && isFilled && correctItem ? correctItem : item;
        const cueDelayMs = waveActive
          ? idx * 110
          : inCoreUnit && !isMissing
            ? idx * 130
            : undefined;

        return (
          <div
            key={`${idx}-${waveActive ? 'wave' : hint?.hintLevel ?? 0}`}
            data-pattern-slot={idx}
            data-pattern-landed={isMissing ? (isFilled ? 'true' : 'false') : undefined}
            data-unit-highlight={inCoreUnit ? 'true' : undefined}
            style={
              cueDelayMs !== undefined
                ? ({ '--cue-delay': `${cueDelayMs}ms` } as React.CSSProperties)
                : undefined
            }
            className={cn(
              'relative flex items-center justify-center rounded-2xl border-2 bg-white shadow-sm transition-all',
              compact
                ? 'h-10 w-10 sm:h-12 sm:w-12'
                : 'h-12 w-12 sm:h-16 sm:w-16 [@media(max-height:480px)]:h-11 [@media(max-height:480px)]:w-11',
              isMissing && !isFilled
                ? 'border-dashed border-focus bg-selected-surface/70'
                : isMissing && isFilled
                  ? 'border-emerald-500 bg-emerald-50'
                  : 'border-border-subtle',
              inCoreUnit && !isMissing && !waveActive && 'ring-2 ring-focus/70 bg-selected-surface/40 motion-safe:animate-cue-wave',
              isTwin && !waveActive && 'ring-4 ring-accent-orange motion-safe:animate-pulse',
              waveActive && 'motion-safe:animate-cue-wave border-emerald-400/80',
            )}
          >
            {displayItem ? (
              renderPatternCellContent(displayItem)
            ) : (
              <span className="font-spline text-xl font-black text-focus sm:text-2xl" aria-hidden="true">
                ?
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function PatternsGame({ settings, onExit }: GameRuntimeProps) {
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const abortRef = useRef<AbortController | null>(null);
  const [flyingOptionId, setFlyingOptionId] = useState<string | null>(null);
  const [landedRound, setLandedRound] = useState<PatternRound | null>(null);
  const [waveRound, setWaveRound] = useState<PatternRound | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const buildRound = useCallback(
    (roundIndex: number, difficulty: GameRuntimeProps['settings']['patternsDifficulty']) =>
      buildPatternRound(difficulty, roundIndex),
    [],
  );

  const handleBeforeCorrectResolve = useCallback(
    async (round: PatternRound, option: PatternItem, sourceEl: HTMLElement | null) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (shouldReduceMotion) {
        setLandedRound(round);
        return true;
      }

      const targetEl = document.querySelector<HTMLElement>(
        `[data-pattern-row-main="true"] [data-pattern-slot="${round.missingIndex}"]`,
      );
      if (sourceEl && targetEl) {
        const siblingEmoji = option.kind === 'emoji'
          ? document.querySelector<HTMLElement>('[data-pattern-row-main="true"] [data-pattern-slot]:not([data-pattern-landed]) span')
          : null;
        const targetContentFontSize = siblingEmoji ? getComputedStyle(siblingEmoji).fontSize : undefined;
        setFlyingOptionId(option.id);
        const completed = await morphTileToTarget({
          sourceEl,
          targetEl,
          targetStyle: {
            borderRadius: '16px',
            borderWidth: '2px',
            borderColor: '#10b981',
            backgroundColor: '#ecfdf5',
          },
          targetContentFontSize,
          reducedMotion: false,
          durationMs: 560,
          arcLiftPx: 20,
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

      setWaveRound(round);
      const waited = await waitCueDelay(620, false, controller.signal);
      return waited && !controller.signal.aborted;
    },
    [shouldReduceMotion],
  );

  const renderPromptVisual = useCallback(
    (round: PatternRound, hint: ChoiceHintState, isCorrectResolved: boolean) => {
      const correctOption = round.options.find(opt => opt.id === round.correctId);
      const isFilled = isCorrectResolved || landedRound === round;
      const isWaving = waveRound === round;
      return (
        <div className="flex flex-col items-center gap-2">
          {round.referenceSequence && (
            <div className="flex flex-col items-center gap-1 rounded-2xl bg-white/80 px-3 py-1.5 border border-border-subtle">
              <span className="text-xs font-bold text-text-muted">{t(TRANSFER_HINT_LABEL)}</span>
              <PatternRow items={round.referenceSequence} compact />
            </div>
          )}
          <PatternRow
            items={round.sequence}
            missingIndex={round.missingIndex}
            correctItem={correctOption}
            isFilled={isFilled}
            waveActive={isWaving}
            hint={hint}
            twinIndex={round.twinIndex}
            unitLength={round.unitLength}
            isMainRow
          />
        </div>
      );
    },
    [landedRound, t, waveRound],
  );

  return (
    <ChoicePuzzleGame<PatternRound, PatternItem>
      gameId="PATTERNS"
      difficulty={settings.patternsDifficulty}
      maxRounds={5}
      material="wood"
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
            'flex h-full w-full items-center justify-center transition-opacity duration-100',
            (flyingOptionId === opt.id || (landedRound === round && opt.id === round.correctId)) && 'opacity-0',
          )}
        >
          {renderPatternCellContent(opt, 'option')}
        </div>
      )}
      getPromptAudio={(_round, locale) => ({ clips: [getPhraseClip(locale, 'completePattern')] })}
      onBeforeCorrectResolve={handleBeforeCorrectResolve}
      onExit={onExit}
    />
  );
}
