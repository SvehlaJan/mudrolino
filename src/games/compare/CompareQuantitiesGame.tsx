/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { AudioClip, NumberItem, PraiseEntry, SuccessSpec } from '../../shared/types';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useContent } from '../../shared/contexts/ContentContext';
import { pickPraise } from '../../shared/praise';
import { getSuccessOverlayAudioSpec } from '../../shared/components/successOverlayAudio';
import { COUNTING_EMOJIS, getItemAnnouncementAudio, getPhraseClip, getWrongAnswerAudio } from '../../shared/contentRegistry';
import { audioManager } from '../../shared/services/audioManager';
import { setE2EState } from '../../shared/services/e2eState';
import { getUiCopy } from '../../shared/uiCopy';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { cn } from '../../shared/ui';
import { waitCueDelay } from '../../shared/game/logic/visualCueMotion';
import {
  BalancePlayfield,
  GamePrompt,
  GameShell,
  QuantityTray,
  getAnswerPieceState,
  useGameSession,
  useGameSessionAudio,
  type GameShellCompletion,
  type GameShellFeedback,
} from '../../shared/game';
import {
  createComparisonRound,
  formatComparison,
  pairKey,
  type ComparisonRound,
  type ComparisonSide,
} from './compareLogic';

const MAX_ROUNDS = 5;
const RETRY_TITLE = msg('Skús druhú skupinu.');
interface RoundState extends ComparisonRound {
  emoji: string;
}

function getComparisonAudioClip(locale: string, larger: number, smaller: number): AudioClip {
  const fallbackText = formatComparison(locale, larger, smaller);
  const audioKey = locale === 'cs'
    ? `${larger}-je-vice-nez-${smaller}`
    : `${larger}-je-viac-ako-${smaller}`;
  return { path: `${locale}/compare/${audioKey}`, fallbackText };
}

interface ComparePlayfieldProps {
  availableItems: NumberItem[];
  mode: 'objects' | 'numerals';
  onExit(): void;
}

function ComparePlayfield({ availableItems, mode, onExit }: ComparePlayfieldProps) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const isEmpty = availableItems.length < 2;
  const lastPairKeyRef = useRef<string | null>(null);
  const answerLockRef = useRef(false);
  const cueAbortRef = useRef<AbortController | null>(null);
  const [round, setRound] = useState<RoundState | null>(() => {
    if (availableItems.length < 2) return null;
    const comparison = createComparisonRound(availableItems);
    return { ...comparison, emoji: COUNTING_EMOJIS[Math.floor(Math.random() * COUNTING_EMOJIS.length)] };
  });
  const [roundSeq, setRoundSeq] = useState(0);
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);
  const [wrongSide, setWrongSide] = useState<ComparisonSide | null>(null);
  const [tiltedSide, setTiltedSide] = useState<ComparisonSide | null>(null);
  const [completionPraise, setCompletionPraise] = useState<PraiseEntry>(() => pickPraise(praiseEntries));

  useEffect(() => {
    return () => {
      cueAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (round) lastPairKeyRef.current = pairKey(round.left.value, round.right.value);
  }, [round]);

  const startNewRound = useCallback(() => {
    cueAbortRef.current?.abort();
    answerLockRef.current = false;
    setTiltedSide(null);
    setRoundSeq((prev) => prev + 1);
    if (availableItems.length < 2) return;
    let comparison = createComparisonRound(availableItems);
    for (let attempt = 0; attempt < 9 && pairKey(comparison.left.value, comparison.right.value) === lastPairKeyRef.current; attempt += 1) {
      comparison = createComparisonRound(availableItems);
    }
    lastPairKeyRef.current = pairKey(comparison.left.value, comparison.right.value);
    setRound({ ...comparison, emoji: COUNTING_EMOJIS[Math.floor(Math.random() * COUNTING_EMOJIS.length)] });
    setRoundPraise(null);
    setWrongSide(null);
  }, [availableItems]);

  const startNewSession = useCallback(() => {
    lastPairKeyRef.current = null;
    setCompletionPraise(pickPraise(praiseEntries));
    startNewRound();
  }, [praiseEntries, startNewRound]);

  const session = useGameSession({
    maxRounds: MAX_ROUNDS,
    maxAttempts: null,
    onNextRound: startNewRound,
    onPlayAgain: startNewSession,
  });
  const {
    state,
    canAnswer,
    replaying,
    replayPrompt,
    resolveAnswer,
    continueAfterFeedback,
    playAgain,
    fail,
  } = session;

  useEffect(() => {
    if (isEmpty) fail(getUiCopy(locale, 'game.error.emptyPool'));
  }, [fail, isEmpty, locale]);

  useGameSessionAudio({
    session, roundKey: round, enabled: !isEmpty && !!round,
    getPromptAudio: () => ({ clips: [getPhraseClip(locale, 'whereIsMore')] }), locale, completionPraise,
  });

  useEffect(() => {
    if (!round) return;
    audioManager.preload([`${locale}/numbers/${round.left.audioKey}`, `${locale}/numbers/${round.right.audioKey}`]);
  }, [round, locale]);

  useEffect(() => {
    setE2EState({
      gameId: 'COMPARE_QUANTITIES',
      gamePhase: state.phase,
      phase: state.phase,
      paused: state.paused,
      correctSide: round?.correctSide ?? null,
      wrongSide,
      overlay: state.phase === 'session-complete' ? 'session-complete' : state.feedback === 'success' ? 'success' : null,
      roundsPlayed: state.roundsPlayed,
    });
  }, [round, state, wrongSide]);

  const chooseSide = useCallback(async (side: ComparisonSide) => {
    if (!round || !canAnswer || answerLockRef.current) return;
    answerLockRef.current = true;
    try {
      const item = round[side];
      if (side === round.correctSide) {
        cueAbortRef.current?.abort();
        const controller = new AbortController();
        cueAbortRef.current = controller;
        let cueDone: Promise<boolean> = Promise.resolve(true);

        const praise = pickPraise(praiseEntries);
        setRoundPraise(praise);
        const other = round[side === 'left' ? 'right' : 'left'];
        const successSpec: SuccessSpec = {
          echoLine: formatComparison(locale, item.value, other.value),
          audioSpec: { clips: [getComparisonAudioClip(locale, item.value, other.value)] },
        };
        const pending = resolveAnswer({
          answerId: side,
          outcome: 'correct',
          beforeOutcome: () => cueDone,
          selectionAudio: getItemAnnouncementAudio(locale, 'numbers', item.audioKey, String(item.value)),
          verdictAudio: getSuccessOverlayAudioSpec(locale, praise, successSpec),
        });
        setTiltedSide(side);
        cueDone = waitCueDelay(650, shouldReduceMotion, controller.signal).then((waited) => {
          if (!waited || controller.signal.aborted) {
            setTiltedSide(null);
            return false;
          }
          return true;
        });
        await pending;
        return;
      }

      setWrongSide(side);
      await resolveAnswer({
        answerId: side,
        outcome: 'wrong',
        selectionAudio: getWrongAnswerAudio(locale, 'numbers', item.audioKey, String(item.value)),
      });
    } finally {
      answerLockRef.current = false;
    }
  }, [canAnswer, locale, praiseEntries, resolveAnswer, round, shouldReduceMotion]);

  useEffect(() => {
    if (state.paused) {
      cueAbortRef.current?.abort();
      setTiltedSide(null);
    }
  }, [state.paused]);

  const isResolvingOrCorrect = state.phase === 'resolving-answer' || state.phase === 'answered-correctly';
  const activeTiltedSide =
    isResolvingOrCorrect && tiltedSide !== null && state.selectedAnswerId === tiltedSide
      ? tiltedSide
      : null;

  const handleReplay = useCallback(() => {
    cueAbortRef.current?.abort();
    setTiltedSide(null);
    void replayPrompt({ clips: [getPhraseClip(locale, 'whereIsMore')] });
  }, [locale, replayPrompt]);

  const retryAfterError = useCallback(() => {
    if (!isEmpty) playAgain();
  }, [isEmpty, playAgain]);

  const feedback: GameShellFeedback | null = state.feedback === 'success'
    ? {
        kind: 'success',
        title: roundPraise?.text ?? getUiCopy(locale, 'game.successTitle'),
        emoji: roundPraise?.emoji,
        detail: round
          ? formatComparison(
              locale,
              round[round.correctSide].value,
              round[round.correctSide === 'left' ? 'right' : 'left'].value,
            )
          : undefined,
        onContinue: continueAfterFeedback,
      }
    : state.phase === 'answered-incorrectly' || (state.phase === 'awaiting-answer' && wrongSide !== null)
    ? { kind: 'retry', title: t(RETRY_TITLE) }
    : null;

  const completion: GameShellCompletion = {
    praise: completionPraise,
    correctRounds: state.correctRounds,
    totalTaps: state.totalTaps,
    maxRounds: state.maxRounds,
    onPlayAgain: playAgain,
    onHome: onExit,
  };

  const leftLabel = round ? t('Skupina so {count} predmetmi', { count: round.left.value }) : t('Ľavá skupina');
  const rightLabel = round ? t('Skupina so {count} predmetmi', { count: round.right.value }) : t('Pravá skupina');

  return (
    <GameShell
      gameId="COMPARE_QUANTITIES"
      state={state}
      onBack={onExit}
      onRetryError={retryAfterError}
      prompt={<GamePrompt instruction={getUiCopy(locale, 'game.compare.instruction')} replaying={replaying} onReplay={handleReplay} />}
      feedback={feedback}
      completion={completion}
    >
      {round && (
        <div
          key={roundSeq}
          data-testid="compare-scale"
          data-compare-tilt={activeTiltedSide ?? 'none'}
          className="flex min-h-0 w-full flex-1 flex-col items-center justify-center"
        >
          <BalancePlayfield
            leftLabel={leftLabel}
            rightLabel={rightLabel}
            onChoose={side => void chooseSide(side)}
            disabled={!canAnswer || activeTiltedSide !== null}
            leftState={activeTiltedSide === 'left' ? 'settled' : getAnswerPieceState(state, 'left')}
            rightState={activeTiltedSide === 'right' ? 'settled' : getAnswerPieceState(state, 'right')}
            className={cn(
              'w-full transition-transform duration-500 ease-out',
              activeTiltedSide === 'left' && 'motion-safe:-rotate-2',
              activeTiltedSide === 'right' && 'motion-safe:rotate-2',
            )}
            leftButtonProps={{
              className: cn(
                'transition-all duration-500',
                activeTiltedSide === 'left' && 'border-emerald-500 bg-emerald-50 motion-safe:translate-y-1.5 motion-safe:scale-[1.02]',
                activeTiltedSide === 'right' && 'opacity-80 motion-safe:-translate-y-1.5',
              ),
            }}
            rightButtonProps={{
              className: cn(
                'transition-all duration-500',
                activeTiltedSide === 'right' && 'border-emerald-500 bg-emerald-50 motion-safe:translate-y-1.5 motion-safe:scale-[1.02]',
                activeTiltedSide === 'left' && 'opacity-80 motion-safe:-translate-y-1.5',
              ),
            }}
            left={<QuantityTray count={round.left.value} emoji={round.emoji} mode={mode} arrangement="scattered" label={leftLabel} className="h-full min-h-0 w-full" />}
            right={<QuantityTray count={round.right.value} emoji={round.emoji} mode={mode} arrangement="scattered" label={rightLabel} className="h-full min-h-0 w-full" />}
          />
        </div>
      )}
    </GameShell>
  );
}

export function CompareQuantitiesGame({ settings, onExit }: GameRuntimeProps) {
  const { numberItems } = useContent();
  const availableItems = useMemo(() => {
    const inSelectedRange = numberItems.filter(item => item.value >= settings.compareRange.start && item.value <= settings.compareRange.end);
    return inSelectedRange.length >= 2 ? inSelectedRange : numberItems.filter(item => item.value >= 1 && item.value <= 5);
  }, [numberItems, settings.compareRange.end, settings.compareRange.start]);

  return <ComparePlayfield availableItems={availableItems} mode={settings.compareMode} onExit={onExit} />;
}
