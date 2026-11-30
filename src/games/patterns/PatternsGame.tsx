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
  isCorrectResolved,
  hint,
  twinIndex,
  unitLength,
  compact = false,
}: {
  items: Array<PatternItem | null>;
  missingIndex?: number;
  correctItem?: PatternItem;
  isCorrectResolved?: boolean;
  hint?: ChoiceHintState;
  twinIndex?: number;
  unitLength?: number;
  compact?: boolean;
}) {
  const showUnitBracket = Boolean(hint && hint.hintLevel >= 1 && unitLength && unitLength > 0);
  const showTwinPulse = Boolean(hint && hint.hintLevel >= 2 && twinIndex !== undefined);

  return (
    <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2.5">
      {items.map((item, idx) => {
        const isMissing = idx === missingIndex;
        const inCoreUnit = showUnitBracket && unitLength !== undefined && idx < unitLength;
        const isTwin = showTwinPulse && idx === twinIndex;
        const displayItem = isMissing && isCorrectResolved && correctItem ? correctItem : item;

        return (
          <div
            key={idx}
            data-pattern-slot={idx}
            data-unit-highlight={inCoreUnit ? 'true' : undefined}
            className={cn(
              'relative flex items-center justify-center rounded-2xl border-2 bg-white shadow-sm transition-all',
              compact
                ? 'h-10 w-10 sm:h-12 sm:w-12'
                : 'h-12 w-12 sm:h-16 sm:w-16 [@media(max-height:480px)]:h-11 [@media(max-height:480px)]:w-11',
              isMissing && !isCorrectResolved
                ? 'border-dashed border-focus bg-selected-surface/70'
                : 'border-border-subtle',
              inCoreUnit && !isMissing && 'ring-2 ring-focus/70 bg-selected-surface/40',
              isTwin && 'ring-4 ring-accent-orange motion-safe:animate-pulse',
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

  const buildRound = useCallback(
    (roundIndex: number, difficulty: GameRuntimeProps['settings']['patternsDifficulty']) =>
      buildPatternRound(difficulty, roundIndex),
    [],
  );

  const renderPromptVisual = useCallback(
    (round: PatternRound, hint: ChoiceHintState, isCorrectResolved: boolean) => {
      const correctOption = round.options.find(opt => opt.id === round.correctId);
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
            isCorrectResolved={isCorrectResolved}
            hint={hint}
            twinIndex={round.twinIndex}
            unitLength={round.unitLength}
          />
        </div>
      );
    },
    [t],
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
      renderOption={opt => renderPatternCellContent(opt, 'option')}
      getPromptAudio={(_round, locale) => ({ clips: [getPhraseClip(locale, 'completePattern')] })}
      onExit={onExit}
    />
  );
}
