/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Letter, PraiseEntry, SuccessSpec, FailureSpec } from '../../shared/types';
import { GameRuntimeProps } from '../../shared/gameRuntime';
import { useContent } from '../../shared/contexts/ContentContext';
import { pickPraise } from '../../shared/praise';
import { getSuccessOverlayAudioSpec } from '../../shared/components/successOverlayAudio';
import { getItemAnnouncementAudio, getItemAudioClip, getPhraseClip, getWrongAnswerAudio } from '../../shared/contentRegistry';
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
  PictureCard,
  PlayTray,
  TactilePiece,
  getAnswerPieceState,
  useGameSession,
  useGameSessionAudio,
  type GameShellCompletion,
  type GameShellFeedback,
} from '../../shared/game';
import {
  buildFirstLetterItems,
  buildLetterChoices,
  FIRST_LETTER_CHOICE_COUNT,
  FirstLetterItem,
  getActiveFirstLetterLetters,
  multiCharacterLetters,
} from './firstLetterLogic';

const INSTRUCTION = msg('Ktorým písmenom sa začína toto slovo?');
const ANSWER_GROUP_LABEL = msg('Vyber prvé písmeno');

function getPromptAudio(locale: string, item: FirstLetterItem) {
  return {
    clips: [
      { path: `${locale}/words/${item.word.audioKey}`, fallbackText: item.word.word },
      getPhraseClip(locale, 'whichLetterStarts'),
    ],
  };
}

function getRelationshipSentence(locale: string, item: FirstLetterItem): string {
  return translate(locale, '{word} začína na {letter}.', { word: item.word.word, letter: item.firstLetter.symbol });
}

function getRelationshipLine(locale: string, item: FirstLetterItem): string {
  return `${getRelationshipSentence(locale, item)} ${item.word.emoji}`;
}

function getSuccessSpec(locale: string, item: FirstLetterItem): SuccessSpec {
  return {
    echoLine: getRelationshipLine(locale, item),
    audioSpec: {
      clips: [
        getItemAudioClip(locale, 'words', item.word.audioKey, getRelationshipSentence(locale, item)),
      ],
    },
  };
}

function getFailureSpec(locale: string, item: FirstLetterItem): FailureSpec {
  return {
    echoLine: getRelationshipLine(locale, item),
    audioSpec: {
      clips: [
        getPhraseClip(locale, 'neverMind'),
        { path: `${locale}/words/${item.word.audioKey}`, fallbackText: getRelationshipSentence(locale, item) },
      ],
    },
  };
}

interface RoundState {
  targetItem: FirstLetterItem | null;
  choices: Letter[];
}

function buildRound(target: FirstLetterItem | undefined, activeLetters: Letter[]): RoundState {
  if (!target) return { targetItem: null, choices: [] };
  return { targetItem: target, choices: buildLetterChoices(target, activeLetters, FIRST_LETTER_CHOICE_COUNT) };
}

interface FirstLetterPlayfieldProps {
  eligibleItems: FirstLetterItem[];
  activeLetters: Letter[];
  onExit: () => void;
}

function FirstLetterPlayfield({ eligibleItems, activeLetters, onExit }: FirstLetterPlayfieldProps) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const isEmpty = eligibleItems.length === 0 || activeLetters.length < FIRST_LETTER_CHOICE_COUNT;

  const [{ roundState }, setSession] = useState<{ roundState: RoundState; roundQueue: FirstLetterItem[] }>(() => {
    const pool = fisherYatesShuffle(eligibleItems);
    const [first, ...rest] = pool;
    return { roundState: buildRound(first, activeLetters), roundQueue: rest };
  });
  const { targetItem, choices } = roundState;
  const [completionPraise, setCompletionPraise] = useState<PraiseEntry>(() => pickPraise(praiseEntries));
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);
  const [confirmedAnswerId, setConfirmedAnswerId] = useState<string | null>(null);
  const [roundSeq, setRoundSeq] = useState(0);

  const startNewRound = useCallback(() => {
    setConfirmedAnswerId(null);
    setRoundSeq((prev) => prev + 1);
    setSession((prev) => {
      const currentQueue = prev.roundQueue.length > 0 ? prev.roundQueue : fisherYatesShuffle(eligibleItems);
      const [target, ...rest] = currentQueue;
      return { roundState: buildRound(target, activeLetters), roundQueue: rest };
    });
  }, [eligibleItems, activeLetters]);

  const startNewSession = useCallback(() => {
    setConfirmedAnswerId(null);
    setRoundSeq((prev) => prev + 1);
    setCompletionPraise(pickPraise(praiseEntries));
    const pool = fisherYatesShuffle(eligibleItems);
    const [first, ...rest] = pool;
    setSession({ roundState: buildRound(first, activeLetters), roundQueue: rest });
  }, [eligibleItems, activeLetters, praiseEntries]);

  const session = useGameSession({
    maxRounds: 5,
    maxAttempts: 3,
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
  }, [isEmpty, fail, locale]);

  useEffect(() => {
    setE2EState({
      gameId: 'FIRST_LETTER',
      gamePhase: state.phase,
      paused: state.paused,
      correctItemId: targetItem ? targetItem.firstLetter.symbol : null,
      answerItemIds: choices.map((letter) => letter.symbol),
      wrongAttempts: state.wrongAttempts,
      roundsPlayed: state.roundsPlayed,
      replaying,
    });
  }, [state, replaying, targetItem, choices]);

  // Set synchronously inside chooseAnswer before any local state update or await — see the
  // comment there for why the React-state-derived `canAnswer` cannot stand in for it.
  const answerLockRef = useRef(false);

  useGameSessionAudio({
    session, roundKey: targetItem, enabled: !isEmpty && !!targetItem,
    getPromptAudio: () => getPromptAudio(locale, targetItem!), locale, completionPraise,
  });

  useEffect(() => {
    if (choices.length === 0) return;
    audioManager.preload(choices.map((l) => `${locale}/letters/${l.audioKey}`));
  }, [choices, locale]);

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
    if (!targetItem) return;
    setConfirmedAnswerId(null);
    void replayPrompt(getPromptAudio(locale, targetItem));
  }, [targetItem, locale, replayPrompt]);

  const retryAfterError = useCallback(() => {
    if (!isEmpty) playAgain();
  }, [isEmpty, playAgain]);

  const chooseAnswer = useCallback(async (letter: Letter) => {
    if (!targetItem || !canAnswer) return;
    // The praise entry backing this round's visible feedback is picked and committed to local
    // state before resolveAnswer is awaited, so useGameSession's own re-entrancy guard (its
    // controller answer lock, mutated synchronously at the top of resolveAnswer) runs too late to
    // protect it: a same-tick second tap can overwrite roundPraise while the first tap's
    // verdict audio is already built from the entry it replaced, leaving the spoken praise and
    // the shown praise mismatched. `canAnswer` is React-state-derived and cannot observe that
    // second invocation in time either, so this mirrors CompleteLetterGame's reviewed ref guard.
    if (answerLockRef.current) return;
    answerLockRef.current = true;
    try {
      const answerId = letter.symbol;

      if (letter.symbol === targetItem.firstLetter.symbol) {
        const praise = pickPraise(praiseEntries);
        setRoundPraise(praise);
        setConfirmedAnswerId(answerId);
        await resolveAnswer({
          answerId,
          outcome: 'correct',
          selectionAudio: getItemAnnouncementAudio(locale, 'letters', letter.audioKey, letter.symbol),
          verdictAudio: getSuccessOverlayAudioSpec(locale, praise, getSuccessSpec(locale, targetItem)),
        });
        return;
      }

      const exhausted = state.maxAttempts !== null && state.wrongAttempts + 1 >= state.maxAttempts;
      await resolveAnswer({
        answerId,
        outcome: 'wrong',
        selectionAudio: getWrongAnswerAudio(locale, 'letters', letter.audioKey, letter.symbol),
        verdictAudio: exhausted ? getFailureSpec(locale, targetItem).audioSpec : undefined,
      });
    } finally {
      answerLockRef.current = false;
    }
  }, [targetItem, canAnswer, locale, praiseEntries, resolveAnswer, state.maxAttempts, state.wrongAttempts]);

  const feedback: GameShellFeedback | null = state.feedback === 'success'
    ? {
        kind: 'success',
        title: roundPraise?.text ?? getUiCopy(locale, 'game.successTitle'),
        emoji: roundPraise?.emoji,
        onContinue: continueAfterFeedback,
      }
    : state.feedback === 'failure'
    ? {
        kind: 'failure',
        title: getUiCopy(locale, 'game.failureTitle'),
        detail: getUiCopy(locale, 'game.failure.detail'),
        onContinue: continueAfterFeedback,
      }
    : state.phase === 'answered-incorrectly'
    ? { kind: 'retry', title: getUiCopy(locale, 'game.retryPrompt'), detail: getUiCopy(locale, 'game.retry.detail') }
    : null;

  const completion: GameShellCompletion = {
    praise: completionPraise,
    correctRounds: state.correctRounds,
    totalTaps: state.totalTaps,
    maxRounds: state.maxRounds,
    onPlayAgain: playAgain,
    onHome: onExit,
  };

  return (
    <GameShell
      gameId="FIRST_LETTER"
      state={state}
      onBack={onExit}
      onRetryError={retryAfterError}
      prompt={
        <GamePrompt
          instruction={t(INSTRUCTION)}
          visual={targetItem ? <PictureCard emoji={targetItem.word.emoji} label={targetItem.word.word} /> : null}
          replaying={replaying}
          onReplay={handleReplay}
        />
      }
      feedback={feedback}
      completion={completion}
    >
      <PlayTray label={getUiCopy(locale, 'game.playArea')}>
        <AnswerGroup key={roundSeq} label={t(ANSWER_GROUP_LABEL)} disabled={!canAnswer}>
          {choices.map((letter) => (
            <TactilePiece
              key={letter.symbol}
              as="button"
              material="magnet"
              visualRole="answer"
              label={t('Písmeno {letter}', { letter: letter.symbol })}
              data-answer-id={letter.symbol}
              state={activeConfirmedId === letter.symbol ? 'settled' : getAnswerPieceState(state, letter.symbol)}
              onPress={() => void chooseAnswer(letter)}
            >
              <span className="font-spline text-[clamp(1.25rem,calc(var(--tile-size)*0.38),3rem)] font-bold leading-none">
                {letter.symbol}
              </span>
            </TactilePiece>
          ))}
        </AnswerGroup>
      </PlayTray>
    </GameShell>
  );
}

export function FirstLetterGame({ settings, onExit }: GameRuntimeProps) {
  const { wordItems, letterItems } = useContent();

  const activeLetters = useMemo(
    () => getActiveFirstLetterLetters(letterItems, settings.alphabetAccents),
    [letterItems, settings.alphabetAccents],
  );
  const eligibleItems = useMemo(
    () => buildFirstLetterItems(wordItems, activeLetters, multiCharacterLetters(letterItems)),
    [wordItems, activeLetters, letterItems],
  );

  return <FirstLetterPlayfield eligibleItems={eligibleItems} activeLetters={activeLetters} onExit={onExit} />;
}
