/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { getSuccessOverlayAudioSpec } from '../../shared/components/successOverlayAudio';
import { getPhraseClip } from '../../shared/contentRegistry';
import { useContent } from '../../shared/contexts/ContentContext';
import { pickPraise } from '../../shared/praise';
import { GamePrompt } from '../../shared/game/GamePrompt';
import { GameShell, type GameShellCompletion, type GameShellFeedback } from '../../shared/game/GameShell';
import { GridDirectionArrow } from '../../shared/game/logic/GridBoard';
import {
  createSessionSeedOffset,
  samePos,
  type GridDir,
  type GridPos,
} from '../../shared/game/logic/gridUtils';
import { flyVisualClone } from '../../shared/game/logic/visualCueMotion';
import { PlayTray } from '../../shared/game/materials/PlayTray';
import { TactilePiece } from '../../shared/game/materials/TactilePiece';
import { useGameSession } from '../../shared/game/useGameSession';
import { useGameSessionAudio } from '../../shared/game/useGameSessionAudio';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { getUiCopy } from '../../shared/uiCopy';
import { setE2EState } from '../../shared/services/e2eState';
import { playBumpSound, playChimeSound, playStepSound } from '../../shared/services/gameSfx';
import type { LogicDifficulty, PraiseEntry } from '../../shared/types';
import { cn } from '../../shared/ui';
import { MazeBoard } from './MazeBoard';
import {
  buildMazePuzzle,
  canStepMaze,
  getMazeHintPath,
  getMazeSolutionDirs,
  moveMazePlayer,
  stepMazeToTarget,
  type MazeEdge,
  type MazePuzzle,
} from './mazeLogic';

const MAX_ROUNDS = 3;
const INSTRUCTION = msg('Pomôž medvedíkovi nájsť cestu do cieľa!');

interface MazePlayState {
  seedOffset: number;
  puzzle: MazePuzzle;
  playerPos: GridPos;
  hasKey: boolean;
  gateVisuallyUnlocked: boolean;
  visited: Set<string>;
  trail: GridPos[];
  hintPath: GridPos[];
  bumpedEdge: MazeEdge | null;
}

function createMazePlayState(difficulty: LogicDifficulty, roundIndex: number, seedOffset: number): MazePlayState {
  const puzzle = buildMazePuzzle(difficulty, roundIndex, seedOffset);
  return {
    seedOffset,
    puzzle,
    playerPos: puzzle.start,
    hasKey: false,
    gateVisuallyUnlocked: false,
    visited: new Set([`${puzzle.start.r},${puzzle.start.c}`]),
    trail: [puzzle.start],
    hintPath: [],
    bumpedEdge: null,
  };
}

function advanceTrail(trail: readonly GridPos[], step: GridPos): GridPos[] {
  if (trail.length >= 2 && samePos(trail[trail.length - 2]!, step)) {
    return trail.slice(0, -1);
  }
  return [...trail, step];
}

export function MazeGame({ settings, onExit }: GameRuntimeProps) {
  return <MazePlayfield key={settings.mazeDifficulty} difficulty={settings.mazeDifficulty} onExit={onExit} />;
}

function MazePlayfield({ difficulty, onExit }: { difficulty: LogicDifficulty; onExit(): void }) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const roundIndexRef = useRef(1);
  const bumpTimerRef = useRef<number | null>(null);
  const completingRef = useRef(false);
  const cueAbortRef = useRef<AbortController | null>(null);

  const [playState, setPlayState] = useState<MazePlayState>(() =>
    createMazePlayState(difficulty, 0, createSessionSeedOffset()),
  );
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);
  const [completionPraise, setCompletionPraise] = useState<PraiseEntry>(() => pickPraise(praiseEntries));

  useEffect(() => {
    return () => {
      cueAbortRef.current?.abort();
    };
  }, []);

  const startNextRound = useCallback(() => {
    cueAbortRef.current?.abort();
    completingRef.current = false;
    const nextIdx = roundIndexRef.current;
    roundIndexRef.current += 1;
    setRoundPraise(null);
    setPlayState(prev => createMazePlayState(difficulty, nextIdx, prev.seedOffset));
  }, [difficulty]);

  const startNewSession = useCallback(() => {
    cueAbortRef.current?.abort();
    completingRef.current = false;
    roundIndexRef.current = 1;
    setRoundPraise(null);
    setCompletionPraise(pickPraise(praiseEntries));
    setPlayState(createMazePlayState(difficulty, 0, createSessionSeedOffset()));
  }, [difficulty, praiseEntries]);

  const session = useGameSession({
    maxRounds: MAX_ROUNDS,
    maxAttempts: null,
    onNextRound: startNextRound,
    onPlayAgain: startNewSession,
  });
  const { state, canAnswer, replaying, replayPrompt, resolveAnswer, continueAfterFeedback, playAgain } = session;

  const { puzzle, playerPos, hasKey, gateVisuallyUnlocked, visited, trail, hintPath, bumpedEdge } = playState;

  useEffect(() => {
    const solutionDirs = getMazeSolutionDirs(puzzle, playerPos, hasKey);
    setE2EState({
      gameId: 'MAZE',
      difficulty,
      gamePhase: state.phase,
      paused: state.paused,
      playerPos,
      goalPos: puzzle.goal,
      keyPos: puzzle.keyPos,
      gateEdge: puzzle.gateEdge,
      hasKey,
      hintPath,
      solutionDirs,
      roundsPlayed: state.roundsPlayed,
      replaying,
    });
  }, [difficulty, hasKey, hintPath, playerPos, puzzle, replaying, state]);

  useEffect(() => {
    return () => {
      if (bumpTimerRef.current !== null) window.clearTimeout(bumpTimerRef.current);
    };
  }, []);

  // Show gentle 2-3 BFS step path glow after 12s of idle time in an active round.
  useEffect(() => {
    if (!canAnswer) return;
    const timer = window.setTimeout(() => {
      setPlayState(prev => ({
        ...prev,
        hintPath: getMazeHintPath(prev.puzzle, prev.playerPos, prev.hasKey, 3),
      }));
    }, 12_000);
    return () => window.clearTimeout(timer);
  }, [canAnswer, playerPos, hasKey, puzzle.id]);

  useGameSessionAudio({
    session,
    roundKey: puzzle.id,
    enabled: true,
    getPromptAudio: () => ({ clips: [getPhraseClip(locale, 'mazePrompt')] }),
    locale,
    completionPraise,
  });

  const handleReplay = useCallback(() => {
    setPlayState(prev => ({
      ...prev,
      hintPath: getMazeHintPath(prev.puzzle, prev.playerPos, prev.hasKey, 3),
    }));
    void replayPrompt({ clips: [getPhraseClip(locale, 'mazePrompt')] });
  }, [locale, replayPrompt]);

  const completeMaze = useCallback(async () => {
    if (completingRef.current) return;
    completingRef.current = true;
    setPlayState(prev => (prev.gateVisuallyUnlocked ? prev : { ...prev, gateVisuallyUnlocked: true }));
    playChimeSound();
    const praise = pickPraise(praiseEntries);
    setRoundPraise(praise);
    await resolveAnswer({
      answerId: 'goal',
      outcome: 'correct',
      selectionAudio: { clips: [] },
      verdictAudio: getSuccessOverlayAudioSpec(locale, praise, { echoLine: '' }),
    });
  }, [locale, praiseEntries, resolveAnswer]);

  const triggerBump = useCallback((edge: MazeEdge | null) => {
    playBumpSound();
    setPlayState(prev => ({ ...prev, bumpedEdge: edge }));
    if (bumpTimerRef.current !== null) window.clearTimeout(bumpTimerRef.current);
    bumpTimerRef.current = window.setTimeout(() => {
      setPlayState(prev => ({ ...prev, bumpedEdge: null }));
    }, 260);
  }, []);

  const triggerKeyUnlockFlight = useCallback(() => {
    if (shouldReduceMotion || typeof document === 'undefined') {
      setPlayState(prev => ({ ...prev, gateVisuallyUnlocked: true }));
      return;
    }
    cueAbortRef.current?.abort();
    const controller = new AbortController();
    cueAbortRef.current = controller;
    const keyEl = document.querySelector<HTMLElement>('[data-testid="maze-key"]');
    const gateEl = document.querySelector<HTMLElement>('[data-testid="maze-gate"]');
    if (!keyEl || !gateEl) {
      setPlayState(prev => ({ ...prev, gateVisuallyUnlocked: true }));
      return;
    }
    const keyNode = document.createElement('span');
    keyNode.textContent = '🗝️';
    keyNode.style.fontSize = '1.5rem';
    keyNode.style.lineHeight = '1';
    void flyVisualClone({
      sourceEl: keyEl,
      targetEl: gateEl,
      contentNode: keyNode,
      badgeSizePx: 32,
      fadeOutOnLand: true,
      reducedMotion: false,
      durationMs: 520,
      arcLiftPx: 24,
      signal: controller.signal,
    }).then(() => {
      if (!controller.signal.aborted) {
        setPlayState(prev => (prev.hasKey ? { ...prev, gateVisuallyUnlocked: true } : prev));
      }
    });
  }, [shouldReduceMotion]);

  const stepDirection = useCallback(
    (dir: GridDir) => {
      if (!canAnswer || completingRef.current) return;
      const result = moveMazePlayer(puzzle, playerPos, hasKey, dir);
      if (result.bumped) {
        triggerBump(result.bumpedEdge);
        return;
      }
      if (result.pickedKey) {
        playChimeSound();
        triggerKeyUnlockFlight();
      } else {
        playStepSound();
      }
      setPlayState(prev => {
        const nextVisited = new Set(prev.visited);
        nextVisited.add(`${result.pos.r},${result.pos.c}`);
        return {
          ...prev,
          playerPos: result.pos,
          hasKey: result.hasKey,
          visited: nextVisited,
          trail: advanceTrail(prev.trail, result.pos),
          hintPath: [],
          bumpedEdge: null,
        };
      });
      if (samePos(result.pos, puzzle.goal)) {
        void completeMaze();
      }
    },
    [canAnswer, completeMaze, hasKey, playerPos, puzzle, triggerBump, triggerKeyUnlockFlight],
  );

  const handleGridMoveTo = useCallback(
    (target: GridPos) => {
      if (!canAnswer || completingRef.current) return;
      if (samePos(target, playerPos)) return;
      const result = stepMazeToTarget(puzzle, playerPos, hasKey, target);
      if (result.steps.length === 0) {
        if (result.bumpedEdge) {
          triggerBump(result.bumpedEdge);
        }
        return;
      }
      if (result.pickedKey) {
        playChimeSound();
        triggerKeyUnlockFlight();
      } else {
        playStepSound();
      }
      const finalPos = result.steps[result.steps.length - 1]!;
      setPlayState(prev => {
        const nextVisited = new Set(prev.visited);
        let nextTrail = prev.trail;
        for (const step of result.steps) {
          nextVisited.add(`${step.r},${step.c}`);
          nextTrail = advanceTrail(nextTrail, step);
        }
        return {
          ...prev,
          playerPos: finalPos,
          hasKey: result.hasKey,
          visited: nextVisited,
          trail: nextTrail,
          hintPath: [],
          bumpedEdge: null,
        };
      });
      if (samePos(finalPos, puzzle.goal)) {
        void completeMaze();
      }
    },
    [canAnswer, completeMaze, hasKey, playerPos, puzzle, triggerBump, triggerKeyUnlockFlight],
  );

  useEffect(() => {
    if (!canAnswer || state.paused) return;
    const keyToDir: Record<string, GridDir | undefined> = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
    };
    const onWindowKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      const dir = keyToDir[event.key];
      if (!dir) return;
      event.preventDefault();
      stepDirection(dir);
    };
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
  }, [canAnswer, state.paused, stepDirection]);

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

  const dirLabels: Record<GridDir, string> = {
    up: t('Hore'),
    down: t('Dole'),
    left: t('Doľava'),
    right: t('Doprava'),
  };

  return (
    <GameShell
      gameId="MAZE"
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
        label={t('Bludisko')}
        className="gap-3 p-3.5 sm:gap-6 sm:p-6 lg:flex-row lg:gap-10 [@media(max-width:380px)]:gap-2 [@media(max-width:380px)]:p-2 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:gap-5 [@media(max-height:480px)]:p-2"
      >
        <div
          className={cn(
            'flex min-h-0 min-w-0 w-full flex-1 items-center justify-center [container-type:size] lg:h-full [@media(max-height:480px)]:h-full',
            puzzle.rows === 4 &&
              'max-h-[280px] max-w-[280px] sm:max-h-[380px] sm:max-w-[380px] [@media(max-width:380px)]:max-h-[240px] [@media(max-width:380px)]:max-w-[240px] [@media(max-height:480px)]:max-h-[172px] [@media(max-height:480px)]:max-w-[172px]',
            puzzle.rows === 5 &&
              'max-h-[306px] max-w-[306px] sm:max-h-[400px] sm:max-w-[400px] [@media(max-width:380px)]:max-h-[248px] [@media(max-width:380px)]:max-w-[248px] [@media(max-height:480px)]:max-h-[176px] [@media(max-height:480px)]:max-w-[176px]',
            puzzle.rows === 6 &&
              'max-h-[328px] max-w-[328px] sm:max-h-[420px] sm:max-w-[420px] [@media(max-width:380px)]:max-h-[252px] [@media(max-width:380px)]:max-w-[252px] [@media(max-height:480px)]:max-h-[180px] [@media(max-height:480px)]:max-w-[180px]',
          )}
        >
          <MazeBoard
            puzzle={puzzle}
            playerPos={playerPos}
            hasKey={hasKey}
            gateUnlocked={gateVisuallyUnlocked}
            visited={visited}
            trail={trail}
            hintPath={hintPath}
            bumpedEdge={bumpedEdge}
            shouldReduceMotion={shouldReduceMotion}
            label={t('Bludisko')}
            onCellTap={handleGridMoveTo}
            onCellDragEnter={handleGridMoveTo}
            className="h-[100cqmin] w-[100cqmin]"
          />
        </div>

        <div data-testid="game-answer-region" className="shrink-0">
          <div
            data-testid="maze-dpad"
            className="grid grid-cols-3 gap-3 sm:gap-4 [@media(max-width:380px)]:gap-2 [@media(max-height:480px)]:gap-2"
            aria-label={t('Šípky na pohyb')}
          >
            <div />
            {(['up', 'left', 'down', 'right'] as const).map((dir, index) => {
              const isOpen = canStepMaze(puzzle, playerPos, dir, hasKey);
              return (
                <React.Fragment key={dir}>
                  {index === 1 && <div />}
                  <TactilePiece
                    as="button"
                    material="wood"
                    visualRole="answer"
                    label={dirLabels[dir]}
                    disabled={!canAnswer}
                    data-maze-dir={dir}
                    data-maze-open={isOpen ? 'true' : 'false'}
                    onPress={() => stepDirection(dir)}
                    className={cn(
                      'h-[76px] w-[76px] min-h-[76px] min-w-[76px] rounded-[24px] sm:h-[88px] sm:w-[88px] sm:min-h-[88px] sm:min-w-[88px] [@media(max-width:380px)]:h-[56px] [@media(max-width:380px)]:w-[56px] [@media(max-width:380px)]:min-h-[56px] [@media(max-width:380px)]:min-w-[56px] [@media(max-height:480px)]:h-14 [@media(max-height:480px)]:w-14 [@media(max-height:480px)]:min-h-14 [@media(max-height:480px)]:min-w-14',
                      isOpen
                        ? '!border-2 !border-amber-400/90 !bg-white !text-text-main hover:!bg-amber-50/70'
                        : '!border !border-[#d7c8b2] !bg-[#e9dfd0]/85 !text-text-muted/55 opacity-65',
                    )}
                  >
                    <GridDirectionArrow
                      dir={dir}
                      className="h-9 w-9 sm:h-11 sm:w-11 [@media(max-width:380px)]:h-7 [@media(max-width:380px)]:w-7 [@media(max-height:480px)]:h-7 [@media(max-height:480px)]:w-7"
                    />
                  </TactilePiece>
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </PlayTray>
    </GameShell>
  );
}
