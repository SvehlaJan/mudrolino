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
import { GamePrompt } from '../../shared/game/GamePrompt';
import { GameShell, type GameShellCompletion, type GameShellFeedback } from '../../shared/game/GameShell';
import { GridBoard, GridDirectionArrow } from '../../shared/game/logic/GridBoard';
import {
  createSessionSeedOffset,
  deltaToDir,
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
import {
  buildMazePuzzle,
  getMazeHintPath,
  getMazeSolutionDirs,
  isMazeBlocked,
  moveMazePlayer,
  stepMazeAlongCorridor,
  type MazePuzzle,
} from './mazeLogic';

const MAX_ROUNDS = 3;
const INSTRUCTION = msg('Pomôž medvedíkovi nájsť cestu do cieľa!');

interface MazePlayState {
  seedOffset: number;
  puzzle: MazePuzzle;
  playerPos: GridPos;
  hasKey: boolean;
  visited: Set<string>;
  hintPath: GridPos[];
  bumped: boolean;
}

function createMazePlayState(difficulty: LogicDifficulty, roundIndex: number, seedOffset: number): MazePlayState {
  const puzzle = buildMazePuzzle(difficulty, roundIndex, seedOffset);
  return {
    seedOffset,
    puzzle,
    playerPos: puzzle.start,
    hasKey: false,
    visited: new Set([`${puzzle.start.r},${puzzle.start.c}`]),
    hintPath: [],
    bumped: false,
  };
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

  const { puzzle, playerPos, hasKey, visited, hintPath, bumped } = playState;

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
      gatePos: puzzle.gatePos,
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

  const triggerBump = useCallback(() => {
    playBumpSound();
    setPlayState(prev => ({ ...prev, bumped: true }));
    if (bumpTimerRef.current !== null) window.clearTimeout(bumpTimerRef.current);
    bumpTimerRef.current = window.setTimeout(() => {
      setPlayState(prev => ({ ...prev, bumped: false }));
    }, 240);
  }, []);

  const triggerKeyUnlockFlight = useCallback(() => {
    if (shouldReduceMotion || typeof document === 'undefined') return;
    cueAbortRef.current?.abort();
    const controller = new AbortController();
    cueAbortRef.current = controller;
    const keyEl = document.querySelector<HTMLElement>('[data-testid="maze-key"]');
    const gateEl = document.querySelector<HTMLElement>('[data-testid="maze-gate"]');
    if (!keyEl || !gateEl) return;
    const keyNode = document.createElement('span');
    keyNode.textContent = '🗝️';
    keyNode.style.fontSize = '1.5rem';
    keyNode.style.lineHeight = '1';
    void flyVisualClone({
      sourceEl: keyEl,
      targetEl: gateEl,
      contentNode: keyNode,
      badgeSizePx: 32,
      reducedMotion: false,
      durationMs: 700,
      arcLiftPx: 24,
      signal: controller.signal,
    });
  }, [shouldReduceMotion]);

  const stepDirection = useCallback(
    (dir: GridDir) => {
      if (!canAnswer || completingRef.current) return;
      const result = moveMazePlayer(puzzle, playerPos, hasKey, dir);
      if (result.bumped) {
        triggerBump();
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
          hintPath: [],
          bumped: false,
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
      const adjDir = deltaToDir(playerPos, target);
      if (adjDir) {
        stepDirection(adjDir);
        return;
      }
      const lineResult = stepMazeAlongCorridor(puzzle, playerPos, hasKey, target);
      if (lineResult.steps.length === 0) {
        if (isMazeBlocked(puzzle, target, hasKey)) {
          triggerBump();
        }
        return;
      }
      if (lineResult.pickedKey) {
        playChimeSound();
        triggerKeyUnlockFlight();
      } else {
        playStepSound();
      }
      const finalPos = lineResult.steps[lineResult.steps.length - 1]!;
      setPlayState(prev => {
        const nextVisited = new Set(prev.visited);
        for (const step of lineResult.steps) {
          nextVisited.add(`${step.r},${step.c}`);
        }
        return {
          ...prev,
          playerPos: finalPos,
          hasKey: lineResult.hasKey,
          visited: nextVisited,
          hintPath: [],
          bumped: false,
        };
      });
      if (samePos(finalPos, puzzle.goal)) {
        void completeMaze();
      }
    },
    [canAnswer, completeMaze, hasKey, playerPos, puzzle, stepDirection, triggerBump, triggerKeyUnlockFlight],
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

  const wallSet = new Set(puzzle.walls.map(w => `${w.r},${w.c}`));
  const hintSet = new Set(hintPath.map(h => `${h.r},${h.c}`));
  const hintIndexMap = useMemo(
    () => new Map(hintPath.map((h, idx) => [`${h.r},${h.c}`, idx])),
    [hintPath],
  );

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
        className="[@media(max-height:480px)]:flex-row [@media(max-height:480px)]:gap-4"
      >
        <div
          className={cn(
            'transition-transform duration-150',
            bumped && 'motion-safe:translate-x-1',
          )}
        >
          <GridBoard
            rows={puzzle.rows}
            cols={puzzle.cols}
            label={t('Bludisko')}
            tabIndex={0}
            onCellTap={handleGridMoveTo}
            onCellDragEnter={handleGridMoveTo}
            className={cn(
              'aspect-square',
              puzzle.rows === 5 && 'h-[min(56vw,40vh,260px)] w-[min(56vw,40vh,260px)] [@media(max-height:480px)]:h-[168px] [@media(max-height:480px)]:w-[168px]',
              puzzle.rows === 7 && 'h-[min(68vw,42vh,300px)] w-[min(68vw,42vh,300px)] [@media(max-height:480px)]:h-[176px] [@media(max-height:480px)]:w-[176px]',
              puzzle.rows === 9 && 'h-[min(78vw,44vh,330px)] w-[min(78vw,44vh,330px)] [@media(max-height:480px)]:h-[180px] [@media(max-height:480px)]:w-[180px]',
            )}
            cellDataTestId={pos => {
              if (samePos(pos, playerPos)) return 'maze-player';
              if (samePos(pos, puzzle.goal)) return 'maze-goal';
              if (puzzle.keyPos && !hasKey && samePos(pos, puzzle.keyPos)) return 'maze-key';
              if (puzzle.gatePos && samePos(pos, puzzle.gatePos)) return 'maze-gate';
              return undefined;
            }}
            cellAriaLabel={pos => {
              if (samePos(pos, playerPos)) return t('Medvedík');
              if (samePos(pos, puzzle.goal)) return t('Cieľ');
              if (puzzle.keyPos && !hasKey && samePos(pos, puzzle.keyPos)) return t('Kľúč');
              if (puzzle.gatePos && samePos(pos, puzzle.gatePos)) return hasKey ? t('Otvorená brána') : t('Zamknutá brána');
              return wallSet.has(`${pos.r},${pos.c}`) ? t('Stena') : t('Chodba');
            }}
            cellClassName={pos => {
              const key = `${pos.r},${pos.c}`;
              const isWall = wallSet.has(key);
              const isGoal = samePos(pos, puzzle.goal);
              const isPlayer = samePos(pos, playerPos);
              const isHint = hintSet.has(key);
              const isVisited = visited.has(key);
              const isGate = Boolean(puzzle.gatePos && samePos(pos, puzzle.gatePos));
              if (isWall) return 'bg-[#8d6b53] border border-[#6e523e]';
              if (isGate && !hasKey) return 'bg-amber-100 border-2 border-amber-500';
              if (isGoal) return 'bg-emerald-50 border-2 border-emerald-400';
              if (isPlayer) return 'bg-selected-surface border-2 border-focus shadow-sm';
              if (isHint) return 'bg-sky-100 ring-2 ring-focus motion-safe:animate-pulse';
              if (isVisited) return 'bg-amber-50/70';
              return 'bg-[#fbf7f0] border border-border-subtle/50';
            }}
            renderCell={pos => {
              const isPlayer = samePos(pos, playerPos);
              const isGoal = samePos(pos, puzzle.goal);
              const isKey = Boolean(puzzle.keyPos && !hasKey && samePos(pos, puzzle.keyPos));
              const isGate = Boolean(puzzle.gatePos && samePos(pos, puzzle.gatePos));
              const iconSize =
                puzzle.rows === 5
                  ? 'text-[clamp(1.1rem,3.6vw,1.7rem)] [@media(max-height:480px)]:text-base'
                  : puzzle.rows === 7
                    ? 'text-[clamp(0.95rem,2.9vw,1.35rem)] [@media(max-height:480px)]:text-sm'
                    : 'text-[clamp(0.75rem,2.3vw,1.1rem)] [@media(max-height:480px)]:text-xs';

              if (isPlayer) {
                return (
                  <span
                    key={`bear-${pos.r}-${pos.c}`}
                    className={cn('leading-none select-none motion-safe:animate-toggle-pop', iconSize)}
                    aria-hidden="true"
                  >
                    🐻
                  </span>
                );
              }
              if (isGoal) {
                return <span className={cn('leading-none select-none', iconSize)} aria-hidden="true">🍓</span>;
              }
              if (isKey) {
                return <span className={cn('leading-none select-none', iconSize)} aria-hidden="true">🗝️</span>;
              }
              if (isGate) {
                return (
                  <span
                    key={hasKey ? 'gate-open' : 'gate-locked'}
                    className={cn(
                      'leading-none select-none',
                      hasKey && 'motion-safe:animate-cue-pop',
                      iconSize,
                    )}
                    aria-hidden="true"
                  >
                    {hasKey ? '✨' : '🔒'}
                  </span>
                );
              }
              const hintIdx = hintIndexMap.get(`${pos.r},${pos.c}`);
              if (hintIdx !== undefined) {
                return (
                  <span
                    style={{ '--cue-delay': `${hintIdx * 160}ms` } as React.CSSProperties}
                    className="h-2.5 w-2.5 rounded-full bg-focus/80 motion-safe:animate-cue-wave"
                    aria-hidden="true"
                  />
                );
              }
              return null;
            }}
          />
        </div>

        <div data-testid="game-answer-region">
          <div
            data-testid="maze-dpad"
            className="grid grid-cols-3 gap-1.5 [@media(max-height:480px)]:gap-1"
            aria-label={t('Šípky na pohyb')}
          >
            <div />
            {(['up', 'left', 'down', 'right'] as const).map((dir, index) => (
              <React.Fragment key={dir}>
                {index === 1 && <div />}
                <TactilePiece
                  as="button"
                  material="wood"
                  visualRole="answer"
                  label={dirLabels[dir]}
                  disabled={!canAnswer}
                  data-maze-dir={dir}
                  onPress={() => stepDirection(dir)}
                  className="h-12 w-12 min-h-[48px] min-w-[48px]"
                >
                  <GridDirectionArrow dir={dir} className="h-6 w-6" />
                </TactilePiece>
              </React.Fragment>
            ))}
          </div>
        </div>
      </PlayTray>
    </GameShell>
  );
}
