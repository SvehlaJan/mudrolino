/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { getSuccessOverlayAudioSpec } from '../../shared/components/successOverlayAudio';
import { getPhraseClip } from '../../shared/contentRegistry';
import { useContent } from '../../shared/contexts/ContentContext';
import { pickPraise } from '../../shared/praise';
import { GamePrompt } from '../../shared/game/GamePrompt';
import { GameShell, type GameShellCompletion, type GameShellFeedback } from '../../shared/game/GameShell';
import { GridBoard, GridDirectionArrow } from '../../shared/game/logic/GridBoard';
import {
  GRID_DIRS,
  createSessionSeedOffset,
  samePos,
  type GridDir,
  type GridPos,
} from '../../shared/game/logic/gridUtils';
import { PlayTray } from '../../shared/game/materials/PlayTray';
import { TactilePiece } from '../../shared/game/materials/TactilePiece';
import { useGameSession } from '../../shared/game/useGameSession';
import { useGameSessionAudio } from '../../shared/game/useGameSessionAudio';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { getUiCopy } from '../../shared/uiCopy';
import { setE2EState } from '../../shared/services/e2eState';
import { playBumpSound, playChimeSound, playPopSound, playStepSound, playTapSound } from '../../shared/services/gameSfx';
import type { LogicDifficulty, PraiseEntry } from '../../shared/types';
import { cn } from '../../shared/ui';
import { buildCodePathPuzzle, simulateCodePath, type CodePathPuzzle } from './codePathLogic';

const MAX_ROUNDS = 3;
const MAX_COMMANDS = 10;
const INSTRUCTION = msg('Poskladaj šípky, kam má medvedík ísť!');

interface CodePathPlayState {
  seedOffset: number;
  puzzle: CodePathPuzzle;
  commands: GridDir[];
  bearPos: GridPos;
  isRunning: boolean;
  goalReached: boolean;
  activeStepIndex: number | null;
  failedStepIndex: number | null;
  bumped: boolean;
}

function createCodePathState(difficulty: LogicDifficulty, roundIndex: number, seedOffset: number): CodePathPlayState {
  const puzzle = buildCodePathPuzzle(difficulty, roundIndex, seedOffset);
  return {
    seedOffset,
    puzzle,
    commands: [],
    bearPos: puzzle.start,
    isRunning: false,
    goalReached: false,
    activeStepIndex: null,
    failedStepIndex: null,
    bumped: false,
  };
}

export function CodePathGame({ settings, onExit }: GameRuntimeProps) {
  return <CodePathPlayfield key={settings.codePathDifficulty} difficulty={settings.codePathDifficulty} onExit={onExit} />;
}

function CodePathPlayfield({ difficulty, onExit }: { difficulty: LogicDifficulty; onExit(): void }) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const shouldReduceMotion = useReducedMotion();
  const roundIndexRef = useRef(1);
  const runTokenRef = useRef(0);
  const boardWrapRef = useRef<HTMLDivElement>(null);

  const [playState, setPlayState] = useState<CodePathPlayState>(() =>
    createCodePathState(difficulty, 0, createSessionSeedOffset()),
  );
  const [bearBox, setBearBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);
  const [completionPraise, setCompletionPraise] = useState<PraiseEntry>(() => pickPraise(praiseEntries));

  const cancelPlayback = useCallback(() => {
    runTokenRef.current += 1;
  }, []);

  useEffect(() => cancelPlayback, [cancelPlayback]);

  const startNextRound = useCallback(() => {
    cancelPlayback();
    const idx = roundIndexRef.current;
    roundIndexRef.current += 1;
    setRoundPraise(null);
    setPlayState(prev => createCodePathState(difficulty, idx, prev.seedOffset));
  }, [cancelPlayback, difficulty]);

  const startNewSession = useCallback(() => {
    cancelPlayback();
    roundIndexRef.current = 1;
    setRoundPraise(null);
    setCompletionPraise(pickPraise(praiseEntries));
    setPlayState(createCodePathState(difficulty, 0, createSessionSeedOffset()));
  }, [cancelPlayback, difficulty, praiseEntries]);

  const session = useGameSession({
    maxRounds: MAX_ROUNDS,
    maxAttempts: null,
    onNextRound: startNextRound,
    onPlayAgain: startNewSession,
  });
  const { state, canAnswer, replaying, replayPrompt, resolveAnswer, continueAfterFeedback, playAgain } = session;

  const { puzzle, commands, bearPos, isRunning, goalReached, activeStepIndex, failedStepIndex, bumped } = playState;

  const measureBearBox = useCallback(() => {
    const wrap = boardWrapRef.current;
    if (!wrap) return;
    const cell = wrap.querySelector<HTMLElement>(`[data-grid-cell="${bearPos.r}-${bearPos.c}"]`);
    if (!cell) return;
    const wrapRect = wrap.getBoundingClientRect();
    const cellRect = cell.getBoundingClientRect();
    if (cellRect.width <= 0 || cellRect.height <= 0) return;
    setBearBox({
      left: cellRect.left - wrapRect.left,
      top: cellRect.top - wrapRect.top,
      width: cellRect.width,
      height: cellRect.height,
    });
  }, [bearPos.c, bearPos.r]);

  useLayoutEffect(() => {
    measureBearBox();
  }, [measureBearBox, puzzle.id]);

  useEffect(() => {
    const wrap = boardWrapRef.current;
    if (!wrap || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => measureBearBox());
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [measureBearBox]);

  useEffect(() => {
    setE2EState({
      gameId: 'CODE_PATH',
      difficulty,
      gamePhase: state.phase,
      paused: state.paused,
      solutionDirs: puzzle.solutionDirs,
      commands,
      failedStepIndex,
      isRunning,
      playerPos: bearPos,
      roundsPlayed: state.roundsPlayed,
      replaying,
    });
  }, [bearPos, commands, difficulty, failedStepIndex, isRunning, puzzle.solutionDirs, replaying, state]);

  useGameSessionAudio({
    session,
    roundKey: puzzle.id,
    enabled: true,
    getPromptAudio: () => ({ clips: [getPhraseClip(locale, 'codePathPrompt')] }),
    locale,
    completionPraise,
  });

  const handleReplay = useCallback(() => {
    void replayPrompt({ clips: [getPhraseClip(locale, 'codePathPrompt')] });
  }, [locale, replayPrompt]);

  const appendDir = useCallback(
    (dir: GridDir) => {
      if (!canAnswer || isRunning) return;
      setPlayState(prev => {
        if (prev.commands.length >= MAX_COMMANDS || prev.isRunning) return prev;
        playPopSound();
        return {
          ...prev,
          commands: [...prev.commands, dir],
          failedStepIndex: null,
          bumped: false,
        };
      });
    },
    [canAnswer, isRunning],
  );

  const undoDir = useCallback(() => {
    if (!canAnswer || isRunning) return;
    playTapSound();
    setPlayState(prev => ({
      ...prev,
      commands: prev.commands.slice(0, -1),
      failedStepIndex: null,
      bumped: false,
    }));
  }, [canAnswer, isRunning]);

  const clearDirs = useCallback(() => {
    if (!canAnswer || isRunning) return;
    playTapSound();
    setPlayState(prev => ({
      ...prev,
      commands: [],
      failedStepIndex: null,
      bumped: false,
    }));
  }, [canAnswer, isRunning]);

  const runProgram = useCallback(async () => {
    if (!canAnswer || isRunning || commands.length === 0) return;
    const token = ++runTokenRef.current;
    const sim = simulateCodePath(puzzle, commands);
    const glideMs = shouldReduceMotion ? 0 : 440;
    const stepBeatMs = shouldReduceMotion ? 30 : 120;
    const stepTotalMs = glideMs + stepBeatMs;
    const goalCelebrateMs = shouldReduceMotion ? 120 : 950;
    const pauseMs = shouldReduceMotion ? 160 : 1150;

    setPlayState(prev => ({
      ...prev,
      bearPos: puzzle.start,
      isRunning: true,
      goalReached: false,
      activeStepIndex: null,
      failedStepIndex: null,
      bumped: false,
    }));

    // Let the smooth transition become active on the start square before gliding to step 0
    if (!shouldReduceMotion) {
      await new Promise(resolve => window.setTimeout(resolve, 40));
      if (runTokenRef.current !== token) return;
    }

    for (let i = 1; i < sim.path.length; i += 1) {
      playStepSound();
      setPlayState(prev => ({
        ...prev,
        bearPos: sim.path[i]!,
        activeStepIndex: i - 1,
      }));
      await new Promise(resolve => window.setTimeout(resolve, stepTotalMs));
      if (runTokenRef.current !== token) return;
    }

    if (sim.reachedGoal) {
      playChimeSound();
      setPlayState(prev => ({ ...prev, goalReached: true, activeStepIndex: null }));
      await new Promise(resolve => window.setTimeout(resolve, goalCelebrateMs));
      if (runTokenRef.current !== token) return;

      const praise = pickPraise(praiseEntries);
      setRoundPraise(praise);
      setPlayState(prev => ({ ...prev, isRunning: false, activeStepIndex: null }));
      await resolveAnswer({
        answerId: 'code-path-goal',
        outcome: 'correct',
        selectionAudio: { clips: [] },
        verdictAudio: getSuccessOverlayAudioSpec(locale, praise, { echoLine: '' }),
      });
      return;
    }

    playBumpSound();
    setPlayState(prev => ({
      ...prev,
      activeStepIndex: null,
      failedStepIndex: sim.failedStepIndex,
      bumped: true,
    }));

    await new Promise(resolve => window.setTimeout(resolve, pauseMs));
    if (runTokenRef.current !== token) return;
    setPlayState(prev => ({
      ...prev,
      bearPos: puzzle.start,
      isRunning: false,
      goalReached: false,
      activeStepIndex: null,
      bumped: false,
    }));
  }, [canAnswer, commands, isRunning, locale, praiseEntries, puzzle, resolveAnswer, shouldReduceMotion]);

  const dirLabels: Record<GridDir, string> = {
    up: t('Hore'),
    down: t('Dole'),
    left: t('Doľava'),
    right: t('Doprava'),
  };

  const feedback: GameShellFeedback | null =
    state.feedback === 'success'
      ? {
          kind: 'success',
          title: roundPraise?.text ?? getUiCopy(locale, 'game.successTitle'),
          emoji: roundPraise?.emoji,
          onContinue: continueAfterFeedback,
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

  const obstacleMap = new Map(puzzle.obstacles.map(o => [`${o.pos.r},${o.pos.c}`, o.kind]));
  const cellEmojiSize =
    puzzle.rows === 3
      ? 'text-[clamp(1.25rem,4vw,1.9rem)] [@media(max-height:480px)]:text-lg'
      : puzzle.rows === 4
        ? 'text-[clamp(1.1rem,3.4vw,1.6rem)] [@media(max-height:480px)]:text-base'
        : 'text-[clamp(0.95rem,2.9vw,1.35rem)] [@media(max-height:480px)]:text-sm';

  return (
    <GameShell
      gameId="CODE_PATH"
      state={state}
      onBack={onExit}
      onRetryError={playAgain}
      prompt={
        <GamePrompt
          instruction={t(INSTRUCTION)}
          replaying={replaying}
          onReplay={handleReplay}
        />
      }
      feedback={feedback}
      completion={completion}
    >
      <PlayTray
        label={t('Herná plocha programovania')}
        className="gap-2.5 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:gap-4"
      >
        <div
          ref={boardWrapRef}
          data-code-goal-reached={goalReached ? 'true' : 'false'}
          className={cn(
            'relative transition-transform duration-150',
            bumped && 'motion-safe:translate-x-1',
          )}
        >
          <GridBoard
            rows={puzzle.rows}
            cols={puzzle.cols}
            label={t('Mriežka cesty')}
            className={cn(
              'aspect-square',
              puzzle.rows === 3 && 'h-[min(46vw,27vh,190px)] w-[min(46vw,27vh,190px)] [@media(max-height:480px)]:h-[164px] [@media(max-height:480px)]:w-[164px]',
              puzzle.rows === 4 && 'h-[min(54vw,30vh,220px)] w-[min(54vw,30vh,220px)] [@media(max-height:480px)]:h-[172px] [@media(max-height:480px)]:w-[172px]',
              puzzle.rows === 5 && 'h-[min(60vw,32vh,240px)] w-[min(60vw,32vh,240px)] [@media(max-height:480px)]:h-[178px] [@media(max-height:480px)]:w-[178px]',
            )}
            cellAriaLabel={pos => {
              if (samePos(pos, bearPos)) return t('Medvedík');
              if (samePos(pos, puzzle.goal)) return t('Cieľ');
              const obs = obstacleMap.get(`${pos.r},${pos.c}`);
              if (obs === 'rock') return t('Skala');
              if (obs === 'puddle') return t('Mláka');
              return t('Chodba');
            }}
            cellClassName={pos => {
              const obs = obstacleMap.get(`${pos.r},${pos.c}`);
              const isBear = samePos(pos, bearPos);
              const isGoal = samePos(pos, puzzle.goal);
              if (obs) return 'bg-stone-200 border border-stone-400';
              if (isGoal && goalReached) return 'bg-emerald-100 border-2 border-emerald-500 ring-2 ring-emerald-400/70';
              if (isGoal) return 'bg-emerald-50 border-2 border-emerald-400';
              if (isBear) return bumped ? 'bg-red-100 border-2 border-red-500' : 'bg-selected-surface border-2 border-focus';
              return 'bg-[#fbf7f0] border border-border-subtle/50';
            }}
            renderCell={pos => {
              const obs = obstacleMap.get(`${pos.r},${pos.c}`);
              const isBear = samePos(pos, bearPos);
              const isGoal = samePos(pos, puzzle.goal);

              if (isBear && !bearBox) return <span className={cn('leading-none select-none', cellEmojiSize)} aria-hidden="true">🐻</span>;
              if (isGoal && !goalReached) return <span className={cn('leading-none select-none', cellEmojiSize)} aria-hidden="true">🍓</span>;
              if (obs === 'rock') return <span className={cn('leading-none select-none', cellEmojiSize)} aria-hidden="true">🪨</span>;
              if (obs === 'puddle') return <span className={cn('leading-none select-none', cellEmojiSize)} aria-hidden="true">💧</span>;
              return null;
            }}
          />

          {bearBox && (
            <div
              data-testid="code-path-bear"
              aria-hidden="true"
              style={{
                left: 0,
                top: 0,
                width: bearBox.width,
                height: bearBox.height,
                transform: `translate3d(${bearBox.left}px, ${bearBox.top}px, 0)`,
                transition:
                  isRunning && !shouldReduceMotion
                    ? 'transform 440ms cubic-bezier(0.35, 0.05, 0.25, 1)'
                    : 'none',
              }}
              className="pointer-events-none absolute z-10 flex items-center justify-center will-change-transform"
            >
              <span
                key={goalReached ? 'celebrate' : 'walk'}
                className={cn(
                  'leading-none select-none drop-shadow-sm',
                  cellEmojiSize,
                  goalReached && 'motion-safe:animate-cue-pop',
                )}
              >
                🐻
              </span>
            </div>
          )}
        </div>

        <div
          data-testid="game-answer-region"
          className="flex flex-col items-center gap-2 [@media(max-height:480px)]:gap-1.5"
        >
          <div
            data-testid="code-strip"
            aria-label={t('Príkazový riadok')}
            className="flex min-h-14 w-full min-w-[216px] max-w-[272px] flex-wrap items-center justify-center gap-1.5 rounded-2xl border-2 border-focus/50 bg-selected-surface/75 px-3 py-2 shadow-inner sm:min-h-16 sm:max-w-sm [@media(max-height:480px)]:min-h-11 [@media(max-height:480px)]:gap-1 [@media(max-height:480px)]:px-2 [@media(max-height:480px)]:py-1.5"
          >
            {commands.length === 0 ? (
              <span className="px-2 text-sm font-black text-focus/80 [@media(max-height:480px)]:text-xs">
                {t('Pridaj šípky')}
              </span>
            ) : (
              commands.map((dir, index) => {
                const isActive = activeStepIndex === index;
                const isFailed = failedStepIndex === index;
                return (
                  <div
                    key={index}
                    data-command-index={index}
                    data-command-dir={dir}
                    data-command-failed={isFailed ? 'true' : undefined}
                    className={cn(
                      'flex h-10 w-10 items-center justify-center rounded-xl border-2 transition-all sm:h-11 sm:w-11 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8',
                      isFailed
                        ? 'border-red-600 bg-red-600 text-white ring-2 ring-red-300 motion-safe:animate-pulse'
                        : isActive
                          ? 'scale-110 border-emerald-700 bg-emerald-600 text-white shadow-md ring-2 ring-emerald-300'
                          : 'border-focus bg-white text-focus shadow-[0_2px_0_rgba(59,130,246,0.28)]',
                    )}
                  >
                    <GridDirectionArrow
                      dir={dir}
                      className="h-5 w-5 sm:h-6 sm:w-6 [@media(max-height:480px)]:h-4 [@media(max-height:480px)]:w-4"
                    />
                  </div>
                );
              })
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5">
            {GRID_DIRS.map(dir => (
              <TactilePiece
                key={dir}
                as="button"
                material="wood"
                visualRole="answer"
                label={dirLabels[dir]}
                disabled={!canAnswer || isRunning || commands.length >= MAX_COMMANDS}
                data-code-dir={dir}
                onPress={() => appendDir(dir)}
                className="h-12 w-12 min-h-[48px] min-w-[48px]"
              >
                <GridDirectionArrow dir={dir} className="h-6 w-6" />
              </TactilePiece>
            ))}
          </div>

          <div className="flex items-center justify-center gap-1.5">
            <TactilePiece
              as="button"
              material="wood"
              visualRole="answer"
              label={t('Vymazať posledný krok')}
              disabled={!canAnswer || isRunning || commands.length === 0}
              data-testid="code-undo"
              onPress={undoDir}
              className="h-12 w-12 min-h-[48px] min-w-[48px] text-lg font-black"
            >
              <span aria-hidden="true">⌫</span>
            </TactilePiece>
            <TactilePiece
              as="button"
              material="wood"
              visualRole="answer"
              label={t('Vymazať všetko')}
              disabled={!canAnswer || isRunning || commands.length === 0}
              data-testid="code-clear"
              onPress={clearDirs}
              className="h-12 w-12 min-h-[48px] min-w-[48px] text-lg font-black"
            >
              <span aria-hidden="true">✕</span>
            </TactilePiece>
            <TactilePiece
              as="button"
              material="wood"
              visualRole="answer"
              label={t('Spustiť program')}
              disabled={!canAnswer || isRunning || commands.length === 0}
              data-testid="code-run"
              onPress={() => void runProgram()}
              className={cn(
                'h-12 min-h-[48px] min-w-[96px] gap-1.5 px-4 text-base font-black',
                commands.length > 0 && canAnswer && !isRunning
                  ? '!border-emerald-900 !bg-emerald-700 !text-white hover:!bg-emerald-800'
                  : '!border-stone-300 !bg-stone-200 !text-stone-700',
              )}
            >
              <span aria-hidden="true">▶</span>
              <span>{t('Štart')}</span>
            </TactilePiece>
          </div>
        </div>
      </PlayTray>
    </GameShell>
  );
}
