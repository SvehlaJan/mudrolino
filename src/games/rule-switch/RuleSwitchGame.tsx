/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { getSuccessOverlayAudioSpec } from '../../shared/components/successOverlayAudio';
import { getPhraseClip } from '../../shared/contentRegistry';
import { useContent } from '../../shared/contexts/ContentContext';
import { pickPraise } from '../../shared/praise';
import { AnswerGroup } from '../../shared/game/AnswerGroup';
import { GamePrompt } from '../../shared/game/GamePrompt';
import { GameShell, type GameShellCompletion, type GameShellFeedback } from '../../shared/game/GameShell';
import { createSessionSeedOffset } from '../../shared/game/logic/gridUtils';
import { applyChoiceMiss, createChoiceHintState, type ChoiceHintState } from '../../shared/game/logic/logicHint';
import { formatLogicTokenLabel } from '../../shared/game/logic/logicPalette';
import { LogicShapeToken } from '../../shared/game/logic/logicShapes';
import { flyVisualClone, waitCueDelay } from '../../shared/game/logic/visualCueMotion';
import { PlayTray } from '../../shared/game/materials/PlayTray';
import { TactilePiece } from '../../shared/game/materials/TactilePiece';
import { getAnswerPieceState } from '../../shared/game/pieceState';
import { useGameSession } from '../../shared/game/useGameSession';
import { useGameSessionAudio } from '../../shared/game/useGameSessionAudio';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { setE2EState } from '../../shared/services/e2eState';
import { playBumpSound, playChimeSound, playTapSound } from '../../shared/services/gameSfx';
import type { AudioSpec, LogicDifficulty, PraiseEntry } from '../../shared/types';
import { getUiCopy } from '../../shared/uiCopy';
import { cn } from '../../shared/ui';
import {
  RULE_SWITCH_TOTAL_ROUNDS,
  buildRuleSwitchSessionRounds,
  type RuleSwitchRound,
} from './ruleSwitchLogic';

const COLOR_RULE_TEXT = msg('Vyber rovnakú farbu!');
const SHAPE_RULE_TEXT = msg('Vyber rovnaký tvar!');
const SWITCH_ALERT_TEXT = msg('Nové pravidlo!');
const ANSWER_GROUP_LABEL = msg('Vyber z dvoch možností');

function buildRuleSwitchAudio(round: RuleSwitchRound, locale: string): AudioSpec {
  const ruleClip = getPhraseClip(locale, round.activeRule === 'color' ? 'ruleSwitchColor' : 'ruleSwitchShape');
  if (round.isSwitchRound) {
    return { clips: [getPhraseClip(locale, 'ruleSwitchAlert'), ruleClip] };
  }
  return { clips: [ruleClip] };
}

export function RuleSwitchGame({ settings, onExit }: GameRuntimeProps) {
  return <RuleSwitchPlayfield key={settings.ruleSwitchDifficulty} difficulty={settings.ruleSwitchDifficulty} onExit={onExit} />;
}

function RuleSwitchPlayfield({ difficulty, onExit }: { difficulty: LogicDifficulty; onExit(): void }) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const answerLockRef = useRef(false);
  const cueAbortRef = useRef<AbortController | null>(null);

  const [sessionIndex, setSessionIndex] = useState(createSessionSeedOffset);
  const [roundIndex, setRoundIndex] = useState(0);
  const [hint, setHint] = useState<ChoiceHintState>(() => createChoiceHintState());
  const [flyingSide, setFlyingSide] = useState<'left' | 'right' | null>(null);
  const [matchedSide, setMatchedSide] = useState<'left' | 'right' | null>(null);
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);
  const [completionPraise, setCompletionPraise] = useState<PraiseEntry>(() => pickPraise(praiseEntries));

  useEffect(() => {
    return () => {
      cueAbortRef.current?.abort();
    };
  }, []);

  const rounds = useMemo(() => buildRuleSwitchSessionRounds(difficulty, sessionIndex), [difficulty, sessionIndex]);
  const round = rounds[Math.min(roundIndex, rounds.length - 1)]!;

  const startNextRound = useCallback(() => {
    cueAbortRef.current?.abort();
    setFlyingSide(null);
    setMatchedSide(null);
    setRoundPraise(null);
    setHint(createChoiceHintState());
    setRoundIndex(prev => prev + 1);
  }, []);

  const startNewSession = useCallback(() => {
    cueAbortRef.current?.abort();
    setFlyingSide(null);
    setMatchedSide(null);
    setRoundPraise(null);
    setHint(createChoiceHintState());
    setRoundIndex(0);
    setSessionIndex(prev => {
      const next = createSessionSeedOffset();
      return next === prev ? (next + 1) % 100_000 : next;
    });
    setCompletionPraise(pickPraise(praiseEntries));
  }, [praiseEntries]);

  const session = useGameSession({
    maxRounds: RULE_SWITCH_TOTAL_ROUNDS,
    maxAttempts: null,
    onNextRound: startNextRound,
    onPlayAgain: startNewSession,
  });
  const { state, canAnswer, replaying, replayPrompt, resolveAnswer, continueAfterFeedback, playAgain } = session;

  useEffect(() => {
    setE2EState({
      gameId: 'RULE_SWITCH',
      difficulty,
      gamePhase: state.phase,
      paused: state.paused,
      correctSide: round.correctSide,
      activeRule: round.activeRule,
      isSwitchRound: round.isSwitchRound,
      hintLevel: hint.hintLevel,
      missCount: hint.missCount,
      roundsPlayed: state.roundsPlayed,
      replaying,
    });
  }, [difficulty, hint, replaying, round, state]);

  useGameSessionAudio({
    session,
    roundKey: round.id,
    enabled: true,
    getPromptAudio: () => buildRuleSwitchAudio(round, locale),
    locale,
    completionPraise,
  });

  const handleReplay = useCallback(() => {
    void replayPrompt(buildRuleSwitchAudio(round, locale));
  }, [locale, replayPrompt, round]);

  const handleChoose = useCallback(
    async (side: 'left' | 'right') => {
      if (!canAnswer || answerLockRef.current) return;
      if (hint.eliminatedIds.includes(side)) return;
      answerLockRef.current = true;
      try {
        if (side === round.correctSide) {
          playTapSound();
          cueAbortRef.current?.abort();
          const controller = new AbortController();
          cueAbortRef.current = controller;

          if (!shouldReduceMotion && typeof document !== 'undefined') {
            const sourceEl = document.querySelector<HTMLElement>(`[data-answer-side="${side}"]`);
            const targetEl = document.querySelector<HTMLElement>('[data-testid="rule-switch-stimulus"]');
            if (sourceEl && targetEl) {
              setFlyingSide(side);
              const completed = await flyVisualClone({
                sourceEl,
                targetEl,
                reducedMotion: false,
                durationMs: 580,
                arcLiftPx: 18,
                signal: controller.signal,
              });
              setFlyingSide(null);
              if (!completed || controller.signal.aborted) return;
            }
          }

          setMatchedSide(side);
          const waited = await waitCueDelay(360, shouldReduceMotion, controller.signal);
          if (!waited || controller.signal.aborted) return;

          playChimeSound();
          const praise = pickPraise(praiseEntries);
          setRoundPraise(praise);
          await resolveAnswer({
            answerId: side,
            outcome: 'correct',
            selectionAudio: { clips: [] },
            verdictAudio: getSuccessOverlayAudioSpec(locale, praise, { echoLine: '' }),
          });
          return;
        }
        playBumpSound();
        setHint(prev => applyChoiceMiss(prev, side, ['left', 'right']));
        await resolveAnswer({
          answerId: side,
          outcome: 'wrong',
          selectionAudio: { clips: [getPhraseClip(locale, 'retry')] },
        });
      } finally {
        answerLockRef.current = false;
      }
    },
    [canAnswer, hint.eliminatedIds, locale, praiseEntries, resolveAnswer, round.correctSide, shouldReduceMotion],
  );

  const instruction = round.activeRule === 'color' ? t(COLOR_RULE_TEXT) : t(SHAPE_RULE_TEXT);

  const feedback: GameShellFeedback | null =
    state.feedback === 'success'
      ? {
          kind: 'success',
          title: roundPraise?.text ?? getUiCopy(locale, 'game.successTitle'),
          emoji: roundPraise?.emoji,
          onContinue: continueAfterFeedback,
        }
      : state.phase === 'answered-incorrectly'
        ? {
            kind: 'retry',
            title: getUiCopy(locale, 'game.retryPrompt'),
            detail: getUiCopy(locale, 'game.retry.detail'),
          }
        : null;

  const completion: GameShellCompletion = {
    praise: completionPraise,
    correctRounds: state.correctRounds,
    totalTaps: state.totalTaps,
    maxRounds: state.maxRounds,
    onPlayAgain: playAgain,
    onHome: onExit,
  };

  const renderTrayCard = (token: typeof round.leftTray, side: 'left' | 'right') => {
    const isSpotlight = hint.spotlightCorrect && round.correctSide === side;
    const isMatched = matchedSide === side;
    const isFlying = flyingSide === side;
    return (
      <div
        data-rule-matched={isMatched ? 'true' : undefined}
        className={cn(
          'flex h-full w-full flex-col items-center justify-center gap-1 rounded-2xl p-1 transition-all',
          isFlying && 'opacity-0',
          isSpotlight && !isMatched && 'ring-4 ring-accent-orange motion-safe:animate-pulse',
          isMatched && 'ring-4 ring-emerald-500 bg-emerald-50 motion-safe:animate-cue-pop',
        )}
      >
        <LogicShapeToken token={token} className="h-[72%] w-[72%]" />
        {hint.hintLevel >= 1 && (
          <span
            data-testid={`rule-switch-cue-${side}`}
            className="rounded-full bg-selected-surface px-2 py-0.5 text-xs font-black text-focus"
          >
            {round.activeRule === 'color' ? t('Farba') : t('Tvar')}
          </span>
        )}
      </div>
    );
  };

  return (
    <GameShell
      gameId="RULE_SWITCH"
      state={state}
      onBack={onExit}
      onRetryError={playAgain}
      prompt={
        <GamePrompt
          instruction={instruction}
          visual={
            <div className="flex flex-wrap items-center justify-center gap-3 [@media(max-height:480px)]:gap-2">
              <div
                key={round.isSwitchRound ? `${round.id}-switch` : round.activeRule}
                data-testid="rule-switch-banner"
                data-active-rule={round.activeRule}
                data-switch-round={round.isSwitchRound ? 'true' : 'false'}
                className={cn(
                  'inline-flex items-center gap-2 rounded-2xl border-2 px-3 py-1.5 text-sm font-black shadow-sm [@media(max-height:480px)]:px-2.5 [@media(max-height:480px)]:py-1',
                  round.isSwitchRound
                    ? 'border-amber-500 bg-amber-100 text-amber-950 motion-safe:animate-cue-flip'
                    : 'border-focus/40 bg-selected-surface text-text-main',
                )}
              >
                <span aria-hidden="true">{round.activeRule === 'color' ? '🎨' : '🔷'}</span>
                <div className="flex flex-col leading-tight">
                  {round.isSwitchRound && (
                    <span className="text-[11px] uppercase tracking-wide text-amber-800">
                      {t(SWITCH_ALERT_TEXT)}
                    </span>
                  )}
                  <span>{round.activeRule === 'color' ? t('Farba') : t('Tvar')}</span>
                </div>
              </div>

              <div
                data-testid="rule-switch-stimulus"
                aria-label={formatLogicTokenLabel(round.stimulus, t)}
                className={cn(
                  'flex h-18 w-18 items-center justify-center rounded-2xl border-2 bg-white p-2 shadow-sm transition-all duration-150 sm:h-22 sm:w-22 [@media(max-height:480px)]:h-13 [@media(max-height:480px)]:w-13',
                  matchedSide
                    ? 'border-emerald-500 bg-emerald-50 ring-4 ring-emerald-400/50 motion-safe:animate-cue-pop'
                    : 'border-border-subtle',
                )}
              >
                <LogicShapeToken token={round.stimulus} className="h-full w-full" />
              </div>
            </div>
          }
          replaying={replaying}
          onReplay={handleReplay}
        />
      }
      feedback={feedback}
      completion={completion}
    >
      <PlayTray label={getUiCopy(locale, 'game.playArea')}>
        <AnswerGroup
          label={t(ANSWER_GROUP_LABEL)}
          maxTileSize="240px"
          disabled={!canAnswer || flyingSide !== null}
        >
          {(
            [
              ['left', round.leftTray],
              ['right', round.rightTray],
            ] as const
          ).map(([side, token]) => {
            const isEliminated = hint.eliminatedIds.includes(side);
            return (
              <TactilePiece
                key={side}
                as="button"
                material="wood"
                visualRole="answer"
                label={formatLogicTokenLabel(token, t)}
                data-answer-side={side}
                disabled={isEliminated}
                state={getAnswerPieceState(state, side)}
                onPress={() => void handleChoose(side)}
                className={cn(isEliminated && 'opacity-35 grayscale-[45%] scale-95')}
              >
                {renderTrayCard(token, side)}
              </TactilePiece>
            );
          })}
        </AnswerGroup>
      </PlayTray>
    </GameShell>
  );
}
