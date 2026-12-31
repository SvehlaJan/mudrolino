/** @license SPDX-License-Identifier: Apache-2.0 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import type { FailureSpec, NumberItem, PraiseEntry, SuccessSpec } from '../../shared/types';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useContent } from '../../shared/contexts/ContentContext';
import { pickPraise } from '../../shared/praise';
import { getSuccessOverlayAudioSpec } from '../../shared/components/successOverlayAudio';
import { COUNTING_EMOJIS, getItemAnnouncementAudio, getPhraseClip, getWrongAnswerAudio } from '../../shared/contentRegistry';
import { audioManager } from '../../shared/services/audioManager';
import { setE2EState } from '../../shared/services/e2eState';
import { additionRangeForcesNumerals } from '../../shared/settings/settingsRegistry';
import { getUiCopy } from '../../shared/uiCopy';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { cn } from '../../shared/ui';
import { waitCueDelay } from '../../shared/game/logic/visualCueMotion';
import { AnswerGroup, GamePrompt, GameShell, PlayTray, QuantityTray, TactilePiece, getAnswerPieceState, useGameSession, useGameSessionAudio, type GameShellCompletion, type GameShellFeedback } from '../../shared/game';
import { buildAnswerOptions, createAdditionProblem, pairKey } from './additionLogic';

const MAX_ROUNDS = 5;
const MAX_ATTEMPTS = 3;
const OPTION_COUNT = 4;
const INSTRUCTION = msg('Koľko je spolu?');
const ANSWER_GROUP_LABEL = msg('Vyber súčet');

interface AdditionRound { a: NumberItem; b: NumberItem; sum: NumberItem; options: NumberItem[]; emoji: string; }

function formatAddition(locale: string, a: number, b: number, sum: number): string {
  return locale === 'cs' ? `${a} a ${b} je dohromady ${sum}` : `${a} a ${b} je dokopy ${sum}`;
}

function getAdditionAudioClip(locale: string, a: number, b: number, sum: number) {
  const fallbackText = formatAddition(locale, a, b, sum);
  const audioKey = locale === 'cs' ? `${a}-a-${b}-je-dohromady-${sum}` : `${a}-a-${b}-je-dokopy-${sum}`;
  return { path: `${locale}/addition/${audioKey}`, fallbackText };
}

function getSuccessSpec(locale: string, round: AdditionRound): SuccessSpec {
  return { echoLine: formatAddition(locale, round.a.value, round.b.value, round.sum.value), audioSpec: { clips: [getAdditionAudioClip(locale, round.a.value, round.b.value, round.sum.value)] } };
}

function getFailureSpec(locale: string, round: AdditionRound): FailureSpec {
  return { echoLine: formatAddition(locale, round.a.value, round.b.value, round.sum.value), audioSpec: { clips: [getPhraseClip(locale, 'neverMind'), getAdditionAudioClip(locale, round.a.value, round.b.value, round.sum.value)] } };
}

function createRound(sumRange: 5 | 10 | 20 | 100, lastPairKeyRef: React.MutableRefObject<string | null>): AdditionRound {
  let problem = createAdditionProblem(sumRange);
  for (let attempt = 0; attempt < 10 && pairKey(problem.a.value, problem.b.value) === lastPairKeyRef.current; attempt += 1) problem = createAdditionProblem(sumRange);
  lastPairKeyRef.current = pairKey(problem.a.value, problem.b.value);
  return { ...problem, options: buildAnswerOptions(problem.sum, sumRange, OPTION_COUNT), emoji: COUNTING_EMOJIS[Math.floor(Math.random() * COUNTING_EMOJIS.length)] };
}

interface AdditionPlayfieldProps { sumRange: 5 | 10 | 20 | 100; representation: 'objects' | 'numerals'; onExit(): void; }

function AdditionPlayfield({ sumRange, representation, onExit }: AdditionPlayfieldProps) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const effectiveRepresentation = additionRangeForcesNumerals(sumRange) ? 'numerals' : representation;
  const lastPairKeyRef = useRef<string | null>(null);
  const cueAbortRef = useRef<AbortController | null>(null);
  const [round, setRound] = useState<AdditionRound>(() => createRound(sumRange, lastPairKeyRef));
  const [roundSeq, setRoundSeq] = useState(0);
  const [merging, setMerging] = useState(false);
  const [confirmedAnswerId, setConfirmedAnswerId] = useState<string | null>(null);
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);
  const [completionPraise, setCompletionPraise] = useState(() => pickPraise(praiseEntries));

  useEffect(() => {
    return () => {
      cueAbortRef.current?.abort();
    };
  }, []);

  const startNewRound = useCallback(() => {
    cueAbortRef.current?.abort();
    setMerging(false);
    setConfirmedAnswerId(null);
    setRoundSeq((prev) => prev + 1);
    setRound(createRound(sumRange, lastPairKeyRef));
    setRoundPraise(null);
  }, [sumRange]);
  const startNewSession = useCallback(() => { lastPairKeyRef.current = null; setCompletionPraise(pickPraise(praiseEntries)); startNewRound(); }, [praiseEntries, startNewRound]);
  const session = useGameSession({ maxRounds: MAX_ROUNDS, maxAttempts: MAX_ATTEMPTS, onNextRound: startNewRound, onPlayAgain: startNewSession });
  const { state, canAnswer, replaying, replayPrompt, resolveAnswer, continueAfterFeedback, playAgain } = session;

  useGameSessionAudio({
    session, roundKey: round, enabled: true,
    getPromptAudio: () => ({ clips: [getPhraseClip(locale, 'howManyTogether')] }), locale, completionPraise,
  });

  useEffect(() => {
    audioManager.preload(round.options.map((n) => `${locale}/numbers/${n.audioKey}`));
  }, [round, locale]);
  useEffect(() => {
    setE2EState({ gameId: 'ADDITION', phase: state.phase, gamePhase: state.phase, paused: state.paused, overlay: state.phase === 'session-complete' ? 'session-complete' : state.feedback === 'success' ? 'success' : state.feedback === 'failure' ? 'failure' : null, correctSum: round.sum.value, optionValues: round.options.map(option => option.value), roundsPlayed: state.roundsPlayed, totalTaps: state.totalTaps });
  }, [round, state]);

  useEffect(() => {
    if (state.paused) {
      cueAbortRef.current?.abort();
      setMerging(false);
      setConfirmedAnswerId(null);
    }
  }, [state.paused]);

  const isResolvingOrCorrect = state.phase === 'resolving-answer' || state.phase === 'answered-correctly';
  const isMerging = merging && isResolvingOrCorrect;
  const activeConfirmedId =
    isResolvingOrCorrect && confirmedAnswerId !== null && confirmedAnswerId === state.selectedAnswerId
      ? confirmedAnswerId
      : null;

  const answerLockRef = useRef(false);
  const chooseAnswer = useCallback(async (option: NumberItem) => {
    if (!canAnswer || answerLockRef.current) return;
    answerLockRef.current = true;
    try {
      const answerId = String(option.value);
      if (option.value === round.sum.value) {
        cueAbortRef.current?.abort();
        const controller = new AbortController();
        cueAbortRef.current = controller;
        let cueDone: Promise<boolean> = Promise.resolve(true);

        const praise = pickPraise(praiseEntries);
        setRoundPraise(praise);
        const pending = resolveAnswer({
          answerId,
          outcome: 'correct',
          beforeOutcome: () => cueDone,
          selectionAudio: getItemAnnouncementAudio(locale, 'numbers', option.audioKey, String(option.value)),
          verdictAudio: getSuccessOverlayAudioSpec(locale, praise, getSuccessSpec(locale, round)),
        });
        setMerging(true);
        setConfirmedAnswerId(answerId);
        cueDone = waitCueDelay(650, shouldReduceMotion, controller.signal).then((waited) => {
          if (!waited || controller.signal.aborted) {
            setMerging(false);
            setConfirmedAnswerId(null);
            return false;
          }
          return true;
        });
        await pending;
        return;
      }
      const exhausted = state.maxAttempts !== null && state.wrongAttempts + 1 >= state.maxAttempts;
      await resolveAnswer({ answerId, outcome: 'wrong', selectionAudio: getWrongAnswerAudio(locale, 'numbers', option.audioKey, String(option.value)), verdictAudio: exhausted ? getFailureSpec(locale, round).audioSpec : undefined });
    } finally { answerLockRef.current = false; }
  }, [canAnswer, locale, praiseEntries, resolveAnswer, round, shouldReduceMotion, state.maxAttempts, state.wrongAttempts]);
  const handleReplay = useCallback(() => {
    cueAbortRef.current?.abort();
    setMerging(false);
    setConfirmedAnswerId(null);
    void replayPrompt({ clips: [getPhraseClip(locale, 'howManyTogether')] });
  }, [locale, replayPrompt]);
  const feedback: GameShellFeedback | null = state.feedback === 'success'
    ? { kind: 'success', title: roundPraise?.text ?? getUiCopy(locale, 'game.successTitle'), detail: getSuccessSpec(locale, round).echoLine, emoji: roundPraise?.emoji, onContinue: continueAfterFeedback }
    : state.feedback === 'failure'
    ? { kind: 'failure', title: getUiCopy(locale, 'game.failureTitle'), detail: getFailureSpec(locale, round).echoLine, onContinue: continueAfterFeedback }
    : state.phase === 'answered-incorrectly' || (state.phase === 'awaiting-answer' && state.wrongAttempts > 0)
    ? { kind: 'retry', title: getUiCopy(locale, 'game.retryPrompt'), detail: getUiCopy(locale, 'game.retry.detail') }
    : null;
  const completion: GameShellCompletion = { praise: completionPraise, correctRounds: state.correctRounds, totalTaps: state.totalTaps, maxRounds: state.maxRounds, onPlayAgain: playAgain, onHome: onExit };
  const equationLabel = t('{a} plus {b} sa rovná koľko?', { a: round.a.value, b: round.b.value });

  return (
    <GameShell gameId="ADDITION" state={state} onBack={onExit} prompt={<GamePrompt instruction={t(INSTRUCTION)} replaying={replaying} onReplay={handleReplay} />} feedback={feedback} completion={completion}>
      <div className="flex min-h-0 flex-1 flex-col gap-2 [@media(max-height:480px)]:gap-1">
        <section
          key={roundSeq}
          data-testid="addition-equation"
          data-addition-merging={isMerging ? 'true' : 'false'}
          aria-label={equationLabel}
          className="flex h-[min(29vh,168px)] min-h-[92px] shrink-0 items-stretch justify-center gap-2 overflow-hidden rounded-[28px] border border-shadow/15 bg-bg-light/35 p-2 [@media(max-height:480px)]:min-h-[76px] [@media(max-height:480px)]:p-1"
        >
          <QuantityTray
            count={round.a.value}
            emoji={round.emoji}
            mode={effectiveRepresentation}
            label={t('Prvý sčítanec: {count} predmetov', { count: round.a.value })}
            className={cn(
              'min-w-0 flex-1 rounded-2xl bg-white/60 transition-transform duration-500 ease-out',
              isMerging && 'motion-safe:translate-x-2.5 sm:motion-safe:translate-x-4',
            )}
          />
          <span
            data-testid="addition-plus"
            aria-hidden="true"
            className={cn(
              'grid shrink-0 place-items-center font-spline text-3xl font-black text-text-main/60 transition-transform duration-500 sm:text-5xl',
              isMerging && 'scale-125',
            )}
          >
            +
          </span>
          <QuantityTray
            count={round.b.value}
            emoji={round.emoji}
            mode={effectiveRepresentation}
            label={t('Druhý sčítanec: {count} predmetov', { count: round.b.value })}
            className={cn(
              'min-w-0 flex-1 rounded-2xl bg-white/60 transition-transform duration-500 ease-out',
              isMerging && 'motion-safe:-translate-x-2.5 sm:motion-safe:-translate-x-4',
            )}
          />
        </section>
        <PlayTray label={t('Odpovede')} density="compact" sizing="content">
          <AnswerGroup key={roundSeq} label={t(ANSWER_GROUP_LABEL)} disabled={!canAnswer || isMerging} orientation="horizontal" choiceLayout="tiles">
            {round.options.map(option => {
              const answerId = String(option.value);
              return <TactilePiece key={answerId} as="button" material="wood" visualRole="answer" label={answerId} data-answer-id={answerId} state={activeConfirmedId === answerId ? 'settled' : getAnswerPieceState(state, answerId)} onPress={() => void chooseAnswer(option)}><span className="font-spline text-[clamp(1.5rem,calc(var(--tile-size)*0.55),4rem)] leading-none">{option.value}</span></TactilePiece>;
            })}
          </AnswerGroup>
        </PlayTray>
      </div>
    </GameShell>
  );
}

export function AdditionGame({ settings, onExit }: GameRuntimeProps) {
  return <AdditionPlayfield sumRange={settings.additionSumRange} representation={settings.additionRepresentation} onExit={onExit} />;
}
