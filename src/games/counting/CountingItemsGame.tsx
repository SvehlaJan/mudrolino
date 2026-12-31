/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FailureSpec, NumberItem, PraiseEntry, SuccessSpec } from '../../shared/types';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useContent } from '../../shared/contexts/ContentContext';
import { pickPraise } from '../../shared/praise';
import { getSuccessOverlayAudioSpec } from '../../shared/components/successOverlayAudio';
import { COUNTING_EMOJIS, getItemAnnouncementAudio, getPhraseClip, getWrongAnswerAudio } from '../../shared/contentRegistry';
import { audioManager } from '../../shared/services/audioManager';
import { setE2EState } from '../../shared/services/e2eState';
import { getUiCopy } from '../../shared/uiCopy';
import { useT } from '../../shared/hooks/useT';
import { msg, translate } from '../../shared/i18n';
import { fisherYatesShuffle } from '../../shared/utils';
import {
  AnswerGroup,
  GamePrompt,
  GameShell,
  PlayTray,
  QuantityTray,
  TactilePiece,
  getAnswerPieceState,
  useGameSession,
  useGameSessionAudio,
  type GameShellCompletion,
  type GameShellFeedback,
} from '../../shared/game';
import { generateGridItems } from './countingGridLogic';
import { playPopSound } from './countingSfx';

const INSTRUCTION = msg('Spočítaj predmety.');
const ANSWER_GROUP_LABEL = msg('Vyber počet');
interface CountingRound {
  target: NumberItem | null;
  emoji: string;
  options: NumberItem[];
}

function createRound(target: NumberItem | undefined, allNumbers: NumberItem[]): CountingRound {
  if (!target) return { target: null, emoji: '⭐', options: [] };
  const emoji = generateGridItems(1, COUNTING_EMOJIS)[0]?.emoji ?? '⭐';
  const distractors = fisherYatesShuffle(allNumbers.filter(item => item.value !== target.value)).slice(0, 3);
  return { target, emoji, options: fisherYatesShuffle([...distractors, target]) };
}

interface CountingPlayfieldProps {
  availableItems: NumberItem[];
  allNumbers: NumberItem[];
  onExit(): void;
}

function CountingPlayfield({ availableItems, allNumbers, onExit }: CountingPlayfieldProps) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const isEmpty = availableItems.length === 0 || allNumbers.length < 4;
  const [{ round }, setRoundSession] = useState<{ round: CountingRound; queue: NumberItem[] }>(() => {
    const pool = fisherYatesShuffle(availableItems);
    const [target, ...rest] = pool;
    return { round: createRound(target, allNumbers), queue: rest };
  });
  const [completionPraise, setCompletionPraise] = useState(() => pickPraise(praiseEntries));
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);
  const [confirmedAnswerId, setConfirmedAnswerId] = useState<string | null>(null);
  const [roundSeq, setRoundSeq] = useState(0);
  const { target, emoji, options } = round;

  const startNewRound = useCallback(() => {
    setConfirmedAnswerId(null);
    setRoundSeq((prev) => prev + 1);
    setRoundSession((previous) => {
      const pool = previous.queue.length > 0 ? previous.queue : fisherYatesShuffle(availableItems);
      const [nextTarget, ...rest] = pool;
      return { round: createRound(nextTarget, allNumbers), queue: rest };
    });
  }, [availableItems, allNumbers]);

  const startNewSession = useCallback(() => {
    setConfirmedAnswerId(null);
    setRoundSeq((prev) => prev + 1);
    setCompletionPraise(pickPraise(praiseEntries));
    const pool = fisherYatesShuffle(availableItems);
    const [nextTarget, ...rest] = pool;
    setRoundSession({ round: createRound(nextTarget, allNumbers), queue: rest });
  }, [allNumbers, availableItems, praiseEntries]);

  const session = useGameSession({ maxRounds: 5, maxAttempts: 3, onNextRound: startNewRound, onPlayAgain: startNewSession });
  const { state, canAnswer, replaying, replayPrompt, resolveAnswer, continueAfterFeedback, playAgain, fail } = session;

  useEffect(() => {
    if (isEmpty) fail(getUiCopy(locale, 'game.error.emptyPool'));
  }, [fail, isEmpty, locale]);

  useEffect(() => {
    setE2EState({
      gameId: 'COUNTING_ITEMS',
      phase: state.phase,
      gamePhase: state.phase,
      paused: state.paused,
      correctItemId: target ? String(target.value) : null,
      optionValues: options.map(option => option.value),
      wrongAttempts: state.wrongAttempts,
      roundsPlayed: state.roundsPlayed,
      replaying,
      overlay: state.phase === 'session-complete' ? 'session-complete' : state.feedback === 'success' ? 'success' : state.feedback === 'failure' ? 'failure' : null,
    });
  }, [options, replaying, state, target]);

  useGameSessionAudio({
    session, roundKey: target, enabled: !isEmpty && !!target,
    getPromptAudio: () => ({ clips: [getPhraseClip(locale, 'countItems')] }), locale, completionPraise,
  });

  useEffect(() => {
    if (options.length === 0) return;
    audioManager.preload(options.map((n) => `${locale}/numbers/${n.audioKey}`));
  }, [options, locale]);

  useEffect(() => {
    if (state.paused) setConfirmedAnswerId(null);
  }, [state.paused]);

  const activeConfirmedId =
    (state.phase === 'resolving-answer' || state.phase === 'answered-correctly') &&
    confirmedAnswerId !== null &&
    confirmedAnswerId === state.selectedAnswerId
      ? confirmedAnswerId
      : null;

  const handleReplay = useCallback(() => {
    if (!target) return;
    setConfirmedAnswerId(null);
    void replayPrompt({ clips: [getPhraseClip(locale, 'countItems')] });
  }, [locale, replayPrompt, target]);

  const answerLockRef = useRef(false);
  const chooseAnswer = useCallback(async (item: NumberItem) => {
    if (!target || !canAnswer || answerLockRef.current) return;
    answerLockRef.current = true;
    try {
      const answerId = String(item.value);
      if (item.value === target.value) {
        const praise = pickPraise(praiseEntries);
        setRoundPraise(praise);
        setConfirmedAnswerId(answerId);
        const successSpec: SuccessSpec = { echoLine: translate(locale, 'Správne, je ich {count} ⭐', { count: target.value }) };
        await resolveAnswer({ answerId, outcome: 'correct', selectionAudio: getItemAnnouncementAudio(locale, 'numbers', item.audioKey, String(item.value)), verdictAudio: getSuccessOverlayAudioSpec(locale, praise, successSpec) });
        return;
      }
      const exhausted = state.maxAttempts !== null && state.wrongAttempts + 1 >= state.maxAttempts;
      const failureSpec: FailureSpec = {
        echoLine: `${target.value} ⭐`,
        audioSpec: { clips: [getPhraseClip(locale, 'neverMind'), getPhraseClip(locale, 'itIs'), { path: `${locale}/numbers/${target.audioKey}`, fallbackText: String(target.value) }] },
      };
      await resolveAnswer({ answerId, outcome: 'wrong', selectionAudio: getWrongAnswerAudio(locale, 'numbers', item.audioKey, String(item.value)), verdictAudio: exhausted ? failureSpec.audioSpec : undefined });
    } finally {
      answerLockRef.current = false;
    }
  }, [canAnswer, locale, praiseEntries, resolveAnswer, state.maxAttempts, state.wrongAttempts, target]);

  const feedback: GameShellFeedback | null = state.feedback === 'success'
    ? {
        kind: 'success',
        title: roundPraise?.text ?? getUiCopy(locale, 'game.successTitle'),
        detail: target ? translate(locale, 'Správne, je ich {count} ⭐', { count: target.value }) : undefined,
        emoji: roundPraise?.emoji,
        onContinue: continueAfterFeedback,
      }
    : state.feedback === 'failure'
    ? {
        kind: 'failure',
        title: getUiCopy(locale, 'game.failureTitle'),
        detail: target ? `${target.value} ⭐` : getUiCopy(locale, 'game.failure.detail'),
        onContinue: continueAfterFeedback,
      }
    : state.phase === 'answered-incorrectly' || (state.phase === 'awaiting-answer' && state.wrongAttempts > 0)
    ? { kind: 'retry', title: getUiCopy(locale, 'game.retryPrompt'), detail: getUiCopy(locale, 'game.retry.detail') }
    : null;
  const completion: GameShellCompletion = { praise: completionPraise, correctRounds: state.correctRounds, totalTaps: state.totalTaps, maxRounds: state.maxRounds, onPlayAgain: playAgain, onHome: onExit };

  return (
    <GameShell gameId="COUNTING_ITEMS" state={state} onBack={onExit} onRetryError={() => { if (!isEmpty) playAgain(); }} prompt={<GamePrompt instruction={t(INSTRUCTION)} replaying={replaying} onReplay={handleReplay} />} feedback={feedback} completion={completion}>
      <div className="flex min-h-0 flex-1 flex-col gap-2 [@media(max-height:480px)]:gap-1">
        <QuantityTray count={target?.value ?? 0} emoji={emoji} mode="objects" arrangement="scattered" label={t('Predmety na spočítanie')} interactiveTokens onTokenPress={() => playPopSound()} className="h-[min(30vh,156px)] min-h-[108px] shrink-0 rounded-[28px] border border-dashed border-shadow/25 bg-white/50 p-1" />
        <PlayTray label={getUiCopy(locale, 'game.playArea')} density="compact" sizing="content">
          <AnswerGroup key={roundSeq} label={t(ANSWER_GROUP_LABEL)} disabled={!canAnswer} orientation="horizontal" choiceLayout="tiles">
            {options.map((item) => (
              <TactilePiece key={item.value} as="button" material="wood" visualRole="answer" label={String(item.value)} data-answer-id={String(item.value)} state={activeConfirmedId === String(item.value) ? 'settled' : getAnswerPieceState(state, String(item.value))} onPress={() => void chooseAnswer(item)}>
                <span className="font-spline text-[clamp(1.5rem,calc(var(--tile-size)*0.55),4rem)] leading-none">{item.value}</span>
              </TactilePiece>
            ))}
          </AnswerGroup>
        </PlayTray>
      </div>
    </GameShell>
  );
}

export function CountingItemsGame({ settings, onExit }: GameRuntimeProps) {
  const { numberItems } = useContent();
  const availableItems = useMemo(() => numberItems.filter(item => item.value >= settings.countingRange.start && item.value <= settings.countingRange.end), [numberItems, settings.countingRange]);
  const allNumbers = useMemo(() => numberItems.filter(item => item.value <= Math.max(settings.countingRange.end, 10)), [numberItems, settings.countingRange.end]);
  return <CountingPlayfield availableItems={availableItems} allNumbers={allNumbers} onExit={onExit} />;
}
