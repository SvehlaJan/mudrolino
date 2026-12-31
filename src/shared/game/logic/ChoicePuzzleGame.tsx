/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AudioSpec, GameId, LogicDifficulty, PraiseEntry, SuccessSpec } from '../../types';
import { useContent } from '../../contexts/ContentContext';
import { pickPraise } from '../../praise';
import { getSuccessOverlayAudioSpec } from '../../components/successOverlayAudio';
import { getPhraseClip } from '../../contentRegistry';
import { setE2EState } from '../../services/e2eState';
import { playBumpSound, playChimeSound, playTapSound } from '../../services/gameSfx';
import { getUiCopy } from '../../uiCopy';
import { AnswerGroup } from '../AnswerGroup';
import { GamePrompt } from '../GamePrompt';
import { GameShell, type GameShellCompletion, type GameShellFeedback } from '../GameShell';
import { PlayTray } from '../materials/PlayTray';
import { TactilePiece, type TactileMaterial } from '../materials/TactilePiece';
import { getAnswerPieceState } from '../pieceState';
import { useGameSession } from '../useGameSession';
import { useGameSessionAudio } from '../useGameSessionAudio';
import { cn } from '../../ui';
import { getChoiceCardHintRole, createChoiceHintState, type ChoiceHintState } from './logicHint';
import { createChoicePuzzleRoundManager } from './choicePuzzleState';
import { createSessionSeedOffset } from './gridUtils';

export interface ChoicePuzzleGameProps<TRound, TOption> {
  gameId: GameId;
  difficulty: LogicDifficulty;
  maxRounds?: number;
  material?: TactileMaterial;
  layout?: 'prompt' | 'stage';
  instruction: string | ((round: TRound) => string);
  answerGroupLabel?: string;
  buildRound(roundIndex: number, difficulty: LogicDifficulty, seedOffset: number): TRound;
  getOptions(round: TRound): readonly TOption[];
  getOptionId(option: TOption): string;
  getCorrectId(round: TRound): string;
  getOptionLabel(option: TOption, locale: string): string;
  renderPromptVisual(round: TRound, hint: ChoiceHintState, isCorrectResolved: boolean): React.ReactNode;
  renderOption(
    option: TOption,
    round: TRound,
    hint: ChoiceHintState,
    role: 'active' | 'eliminated' | 'spotlight',
  ): React.ReactNode;
  getPromptAudio(round: TRound, locale: string): AudioSpec;
  getReplayAudio?: (round: TRound, locale: string) => AudioSpec;
  getCorrectAudio?: (round: TRound, option: TOption, locale: string) => AudioSpec;
  getWrongAudio?: (round: TRound, option: TOption, locale: string) => AudioSpec;
  getSuccessSpec?: (round: TRound, locale: string) => SuccessSpec;
  onBeforeCorrectResolve?: (
    round: TRound,
    option: TOption,
    sourceEl: HTMLElement | null,
  ) => Promise<boolean | void> | boolean | void;
  retryTitle?: string;
  retryDetail?: string;
  onExit(): void;
}

export function ChoicePuzzleGame<TRound, TOption>(props: ChoicePuzzleGameProps<TRound, TOption>) {
  return <ChoicePuzzlePlayfield key={props.difficulty} {...props} />;
}

function ChoicePuzzlePlayfield<TRound, TOption>({
  gameId,
  difficulty,
  maxRounds = 5,
  material = 'wood',
  layout = 'prompt',
  instruction,
  answerGroupLabel,
  buildRound,
  getOptions,
  getOptionId,
  getCorrectId,
  getOptionLabel,
  renderPromptVisual,
  renderOption,
  getPromptAudio,
  getReplayAudio,
  getCorrectAudio,
  getWrongAudio,
  getSuccessSpec,
  onBeforeCorrectResolve,
  retryTitle,
  retryDetail,
  onExit,
}: ChoicePuzzleGameProps<TRound, TOption>) {
  const { locale, praiseEntries } = useContent();
  const roundIndexRef = useRef(1);
  const answerLockRef = useRef(false);
  const optionButtonRefs = useRef(new Map<string, HTMLElement>());
  const mountedRef = useRef(true);
  const activeRoundRef = useRef<TRound | null>(null);

  const [sessionSeed, setSessionSeed] = useState(createSessionSeedOffset);
  const [roundSeq, setRoundSeq] = useState(0);
  const sessionSeedRef = useRef<number | null>(null);
  const [resolvingPreview, setResolvingPreview] = useState(false);

  const manager = useMemo(
    () => createChoicePuzzleRoundManager(() => buildRound(0, difficulty, sessionSeed)),
    [buildRound, difficulty, sessionSeed],
  );

  const [managed, setManaged] = useState(() => manager.startRound());
  const { round, hint } = managed;
  const [completionPraise, setCompletionPraise] = useState<PraiseEntry>(() => pickPraise(praiseEntries));
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    sessionSeedRef.current = sessionSeed;
    activeRoundRef.current = round;
  }, [round, sessionSeed]);

  const options = getOptions(round);
  const correctId = getCorrectId(round);
  const optionIds = useMemo(() => options.map(opt => getOptionId(opt)), [options, getOptionId]);

  const startNextRound = useCallback(() => {
    const index = roundIndexRef.current;
    roundIndexRef.current += 1;
    setRoundSeq((prev) => prev + 1);
    setRoundPraise(null);
    setManaged({
      round: buildRound(index, difficulty, sessionSeedRef.current ?? sessionSeed),
      hint: createChoiceHintState(),
    });
  }, [buildRound, difficulty, sessionSeed]);

  const startNewSession = useCallback(() => {
    roundIndexRef.current = 1;
    const nextSeed = createSessionSeedOffset();
    sessionSeedRef.current = nextSeed;
    setSessionSeed(nextSeed);
    setRoundSeq((prev) => prev + 1);
    setRoundPraise(null);
    setCompletionPraise(pickPraise(praiseEntries));
    setManaged({
      round: buildRound(0, difficulty, nextSeed),
      hint: createChoiceHintState(),
    });
  }, [buildRound, difficulty, praiseEntries]);

  const session = useGameSession({
    maxRounds,
    maxAttempts: null,
    onNextRound: startNextRound,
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
  } = session;

  useEffect(() => {
    setE2EState({
      gameId,
      difficulty,
      gamePhase: state.phase,
      paused: state.paused,
      correctItemId: correctId,
      optionIds,
      hintLevel: hint.hintLevel,
      missCount: hint.missCount,
      eliminatedIds: hint.eliminatedIds,
      spotlightCorrect: hint.spotlightCorrect,
      wrongAttempts: state.wrongAttempts,
      roundsPlayed: state.roundsPlayed,
      replaying,
    });
  }, [gameId, difficulty, state, correctId, optionIds, hint, replaying]);

  useGameSessionAudio({
    session,
    roundKey: round,
    enabled: true,
    getPromptAudio: () => getPromptAudio(round, locale),
    locale,
    completionPraise,
  });

  const handleReplay = useCallback(() => {
    const spec = getReplayAudio ? getReplayAudio(round, locale) : getPromptAudio(round, locale);
    void replayPrompt(spec);
  }, [getPromptAudio, getReplayAudio, locale, replayPrompt, round]);

  const chooseOption = useCallback(
    async (option: TOption) => {
      if (!canAnswer || answerLockRef.current) return;
      const optionId = getOptionId(option);
      if (hint.eliminatedIds.includes(optionId)) return;

      answerLockRef.current = true;
      try {
        if (optionId === correctId) {
          playTapSound();
          if (onBeforeCorrectResolve) {
            setResolvingPreview(true);
            let proceed: boolean | void = true;
            try {
              proceed = await onBeforeCorrectResolve(
                round,
                option,
                optionButtonRefs.current.get(optionId) ?? null,
              );
            } finally {
              if (mountedRef.current) setResolvingPreview(false);
            }
            if (proceed === false || !mountedRef.current || activeRoundRef.current !== round) {
              return;
            }
          }
          playChimeSound();
          const praise = pickPraise(praiseEntries);
          setRoundPraise(praise);
          const successSpec = getSuccessSpec?.(round, locale) ?? { echoLine: '' };
          await resolveAnswer({
            answerId: optionId,
            outcome: 'correct',
            selectionAudio: getCorrectAudio?.(round, option, locale) ?? { clips: [] },
            verdictAudio: getSuccessOverlayAudioSpec(locale, praise, successSpec),
          });
          return;
        }

        playBumpSound();
        setManaged(prev => manager.registerMiss(prev, optionId, optionIds));
        await resolveAnswer({
          answerId: optionId,
          outcome: 'wrong',
          selectionAudio:
            getWrongAudio?.(round, option, locale) ?? {
              clips: [getPhraseClip(locale, 'retry')],
            },
        });
      } finally {
        answerLockRef.current = false;
      }
    },
    [
      canAnswer,
      correctId,
      getCorrectAudio,
      getOptionId,
      getSuccessSpec,
      getWrongAudio,
      hint.eliminatedIds,
      locale,
      manager,
      onBeforeCorrectResolve,
      optionIds,
      praiseEntries,
      resolveAnswer,
      round,
    ],
  );

  const feedback: GameShellFeedback | null =
    state.feedback === 'success'
      ? {
          kind: 'success',
          title: roundPraise?.text ?? getUiCopy(locale, 'game.successTitle'),
          emoji: roundPraise?.emoji,
          detail: getSuccessSpec?.(round, locale).echoLine || undefined,
          onContinue: continueAfterFeedback,
        }
      : state.phase === 'answered-incorrectly'
        ? {
            kind: 'retry',
            title: retryTitle ?? getUiCopy(locale, 'game.retryPrompt'),
            detail: retryDetail ?? getUiCopy(locale, 'game.retry.detail'),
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

  const isCorrectResolved = state.phase === 'answered-correctly' || state.feedback === 'success';
  const resolvedInstruction = typeof instruction === 'function' ? instruction(round) : instruction;
  const promptVisual = renderPromptVisual(round, hint, isCorrectResolved);
  const answerGroup = (
    <AnswerGroup
      key={roundSeq}
      label={answerGroupLabel ?? getUiCopy(locale, 'game.answerGroup')}
      disabled={!canAnswer || resolvingPreview}
    >
      {options.map(option => {
        const optionId = getOptionId(option);
        const role = getChoiceCardHintRole(hint, optionId, correctId);
        const isEliminated = role === 'eliminated';
        const isSpotlight = role === 'spotlight';
        return (
          <TactilePiece
            key={optionId}
            ref={el => {
              if (el) optionButtonRefs.current.set(optionId, el);
              else optionButtonRefs.current.delete(optionId);
            }}
            as="button"
            material={material}
            visualRole="answer"
            label={getOptionLabel(option, locale)}
            data-answer-id={optionId}
            data-hint-role={role}
            disabled={isEliminated}
            state={getAnswerPieceState(state, optionId)}
            onPress={() => void chooseOption(option)}
            className={cn(
              isEliminated && 'opacity-35 grayscale-[45%] scale-95',
              isSpotlight && 'ring-4 ring-accent-orange motion-safe:animate-pulse',
            )}
          >
            {renderOption(option, round, hint, role)}
          </TactilePiece>
        );
      })}
    </AnswerGroup>
  );

  return (
    <GameShell
      gameId={gameId}
      state={state}
      onBack={onExit}
      onRetryError={playAgain}
      prompt={
        <GamePrompt
          instruction={resolvedInstruction}
          visual={layout === 'prompt' ? promptVisual : undefined}
          replaying={replaying}
          onReplay={handleReplay}
        />
      }
      feedback={feedback}
      completion={completion}
    >
      {layout === 'stage' ? (
        <div className="flex min-h-0 flex-1 flex-col items-center gap-2 sm:gap-3 [@media(max-width:380px)]:gap-1.5 [@media(max-height:480px)_and_(min-width:480px)]:flex-row [@media(max-height:480px)_and_(min-width:480px)]:items-stretch [@media(max-height:480px)_and_(min-width:480px)]:justify-center [@media(max-height:480px)_and_(min-width:480px)]:gap-3">
          <div className="flex min-h-0 min-w-0 w-full flex-1 items-center justify-center [container-type:size] [@media(max-height:480px)_and_(min-width:480px)]:h-full [@media(max-height:480px)_and_(min-width:480px)]:w-auto">
            {promptVisual}
          </div>
          <PlayTray
            label={getUiCopy(locale, 'game.playArea')}
            density="compact"
            className="h-[clamp(96px,15svh,148px)] flex-none [@media(max-height:480px)_and_(min-width:480px)]:h-full [@media(max-height:480px)_and_(min-width:480px)]:w-[min(46%,280px)]"
          >
            {answerGroup}
          </PlayTray>
        </div>
      ) : (
        <PlayTray label={getUiCopy(locale, 'game.playArea')}>
          {answerGroup}
        </PlayTray>
      )}
    </GameShell>
  );
}
