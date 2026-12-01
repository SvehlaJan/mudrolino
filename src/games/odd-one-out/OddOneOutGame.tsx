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
import { waitCueDelay } from '../../shared/game/logic/visualCueMotion';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { cn } from '../../shared/ui';
import { buildOddOneOutRound, type OddOneOutItem, type OddOneOutRound } from './oddOneOutLogic';

const INSTRUCTION = msg('Ktorý obrázok sem nepatrí?');

export function OddOneOutGame({ settings, onExit }: GameRuntimeProps) {
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const abortRef = useRef<AbortController | null>(null);
  const [celebrateRound, setCelebrateRound] = useState<OddOneOutRound | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const buildRound = useCallback(
    (roundIndex: number, difficulty: GameRuntimeProps['settings']['oddOneOutDifficulty']) =>
      buildOddOneOutRound(difficulty, roundIndex),
    [],
  );

  const handleBeforeCorrectResolve = useCallback(
    async (round: OddOneOutRound) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setCelebrateRound(round);
      if (shouldReduceMotion) return true;
      const waited = await waitCueDelay(380, false, controller.signal);
      return waited && !controller.signal.aborted;
    },
    [shouldReduceMotion],
  );

  const renderPromptVisual = useCallback(
    (round: OddOneOutRound, hint: ChoiceHintState) => {
      if (hint.hintLevel < 2) return null;
      return (
        <div
          data-testid="odd-one-out-trait-cue"
          className="inline-flex items-center gap-2 rounded-2xl border-2 border-focus/40 bg-selected-surface px-4 py-1.5 text-sm font-black text-text-main shadow-sm motion-safe:animate-cue-pop"
        >
          {round.traitCue.token ? (
            <LogicShapeToken token={round.traitCue.token} className="h-7 w-7" />
          ) : (
            <span className="text-xl leading-none" aria-hidden="true">
              {round.traitCue.icon}
            </span>
          )}
          <span>{t(round.traitCue.label)}</span>
        </div>
      );
    },
    [t],
  );

  const renderOption = useCallback(
    (item: OddOneOutItem, round: OddOneOutRound, hint: ChoiceHintState) => {
      const inGroup = round.groupIds.includes(item.id);
      const isCelebrating = celebrateRound === round;
      const isOddCelebrate = isCelebrating && item.id === round.oddId;
      const showGroupBond = isCelebrating && inGroup;
      const showGroupRing = (hint.hintLevel >= 1 && inGroup) || showGroupBond;
      return (
        <div
          data-group-hint={showGroupRing ? 'true' : undefined}
          data-group-bond={showGroupBond ? 'true' : undefined}
          data-odd-celebrate={isOddCelebrate ? 'true' : undefined}
          className={cn(
            'flex h-full w-full items-center justify-center rounded-[18px] transition-all duration-200',
            showGroupRing && 'ring-3 ring-focus/75 bg-selected-surface/45',
            showGroupBond && 'scale-[0.97]',
            isOddCelebrate && 'ring-4 ring-emerald-500 bg-emerald-50 motion-safe:animate-cue-pop',
          )}
        >
          {item.kind === 'emoji' ? (
            <span
              className="text-[clamp(2.75rem,10vw,5.25rem)] leading-none select-none [@media(max-height:480px)]:text-[clamp(1.85rem,6.5vh,2.75rem)]"
              aria-hidden="true"
            >
              {item.emoji}
            </span>
          ) : (
            <LogicShapeToken token={item.token} className="h-[76%] w-[76%]" />
          )}
        </div>
      );
    },
    [celebrateRound],
  );

  return (
    <ChoicePuzzleGame<OddOneOutRound, OddOneOutItem>
      gameId="ODD_ONE_OUT"
      difficulty={settings.oddOneOutDifficulty}
      maxRounds={5}
      material="picture"
      instruction={t(INSTRUCTION)}
      buildRound={buildRound}
      getOptions={round => round.items}
      getOptionId={item => item.id}
      getCorrectId={round => round.oddId}
      getOptionLabel={item => (item.kind === 'emoji' ? t(item.label) : formatLogicTokenLabel(item.token, t))}
      renderPromptVisual={renderPromptVisual}
      renderOption={renderOption}
      getPromptAudio={(_round, locale) => ({ clips: [getPhraseClip(locale, 'oddOneOut')] })}
      onBeforeCorrectResolve={handleBeforeCorrectResolve}
      onExit={onExit}
    />
  );
}
