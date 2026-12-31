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
import { GridBoard } from '../../shared/game/logic/GridBoard';
import { LOGIC_COLORS, type LogicColorId } from '../../shared/game/logic/logicPalette';
import { createSessionSeedOffset, samePos, type GridPos } from '../../shared/game/logic/gridUtils';
import { flyVisualClone, waitCueDelay } from '../../shared/game/logic/visualCueMotion';
import { PlayTray } from '../../shared/game/materials/PlayTray';
import { TactilePiece } from '../../shared/game/materials/TactilePiece';
import { useGameSession } from '../../shared/game/useGameSession';
import { useGameSessionAudio } from '../../shared/game/useGameSessionAudio';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { getUiCopy } from '../../shared/uiCopy';
import { setE2EState } from '../../shared/services/e2eState';
import { playBumpSound, playChimeSound, playPopSound, playTapSound } from '../../shared/services/gameSfx';
import type { LogicDifficulty, PraiseEntry } from '../../shared/types';
import { cn } from '../../shared/ui';
import {
  buildMirrorPuzzle,
  createEmptyRightHalf,
  evaluateMirrorTap,
  getMirrorSolutionRightHalf,
  type MirrorCell,
  type MirrorPuzzle,
} from './mirrorLogic';

const MAX_ROUNDS = 3;
const INSTRUCTION = msg('Doplň obrázok ako v zrkadle!');

interface MirrorPlayState {
  seedOffset: number;
  puzzle: MirrorPuzzle;
  rightHalf: MirrorCell[][];
  selectedColor: LogicColorId;
  wrongCell: GridPos | null;
  counterpartCell: GridPos | null;
}

function createMirrorPlayState(difficulty: LogicDifficulty, roundIndex: number, seedOffset: number): MirrorPlayState {
  const puzzle = buildMirrorPuzzle(difficulty, roundIndex, seedOffset);
  return {
    seedOffset,
    puzzle,
    rightHalf: createEmptyRightHalf(puzzle),
    selectedColor: puzzle.palette[0]!,
    wrongCell: null,
    counterpartCell: null,
  };
}

export function MirrorGame({ settings, onExit }: GameRuntimeProps) {
  return <MirrorPlayfield key={settings.mirrorDifficulty} difficulty={settings.mirrorDifficulty} onExit={onExit} />;
}

function MirrorPlayfield({ difficulty, onExit }: { difficulty: LogicDifficulty; onExit(): void }) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const roundIndexRef = useRef(1);
  const flashTimerRef = useRef<number | null>(null);
  const completingRef = useRef(false);
  const cueAbortRef = useRef<AbortController | null>(null);

  const [playState, setPlayState] = useState<MirrorPlayState>(() =>
    createMirrorPlayState(difficulty, 0, createSessionSeedOffset()),
  );
  const [celebratingComplete, setCelebratingComplete] = useState(false);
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
    setCelebratingComplete(false);
    const idx = roundIndexRef.current;
    roundIndexRef.current += 1;
    setRoundPraise(null);
    setPlayState(prev => createMirrorPlayState(difficulty, idx, prev.seedOffset));
  }, [difficulty]);

  const startNewSession = useCallback(() => {
    cueAbortRef.current?.abort();
    completingRef.current = false;
    setCelebratingComplete(false);
    roundIndexRef.current = 1;
    setRoundPraise(null);
    setCompletionPraise(pickPraise(praiseEntries));
    setPlayState(createMirrorPlayState(difficulty, 0, createSessionSeedOffset()));
  }, [difficulty, praiseEntries]);

  const session = useGameSession({
    maxRounds: MAX_ROUNDS,
    maxAttempts: null,
    onNextRound: startNextRound,
    onPlayAgain: startNewSession,
  });
  const { state, canAnswer, replaying, replayPrompt, resolveAnswer, continueAfterFeedback, playAgain } = session;

  const { puzzle, rightHalf, selectedColor, wrongCell, counterpartCell } = playState;
  const halfCols = puzzle.cols / 2;

  const targetCells = useMemo(() => {
    const solution = getMirrorSolutionRightHalf(puzzle);
    const list: Array<{ r: number; c: number; color: string }> = [];
    for (let r = 0; r < puzzle.rows; r += 1) {
      for (let rightCol = 0; rightCol < halfCols; rightCol += 1) {
        const color = solution[r]![rightCol];
        if (color) {
          list.push({ r, c: halfCols + rightCol, color });
        }
      }
    }
    return list;
  }, [halfCols, puzzle]);

  useEffect(() => {
    setE2EState({
      gameId: 'MIRROR',
      difficulty,
      gamePhase: state.phase,
      paused: state.paused,
      targetCells,
      selectedColor,
      lastWrongCell: wrongCell,
      lastCounterpartCell: counterpartCell,
      roundsPlayed: state.roundsPlayed,
      replaying,
    });
  }, [counterpartCell, difficulty, replaying, selectedColor, state, targetCells, wrongCell]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  useGameSessionAudio({
    session,
    roundKey: puzzle.id,
    enabled: true,
    getPromptAudio: () => ({ clips: [getPhraseClip(locale, 'mirrorPrompt')] }),
    locale,
    completionPraise,
  });

  useEffect(() => {
    if (state.paused) {
      cueAbortRef.current?.abort();
      completingRef.current = false;
    }
  }, [state.paused]);

  const handleReplay = useCallback(() => {
    cueAbortRef.current?.abort();
    completingRef.current = false;
    setCelebratingComplete(false);
    void replayPrompt({ clips: [getPhraseClip(locale, 'mirrorPrompt')] });
  }, [locale, replayPrompt]);

  const finishMirror = useCallback(async () => {
    if (completingRef.current) return;
    completingRef.current = true;
    cueAbortRef.current?.abort();
    const controller = new AbortController();
    cueAbortRef.current = controller;

    setCelebratingComplete(true);
    playChimeSound();
    const waited = await waitCueDelay(650, shouldReduceMotion, controller.signal);
    if (!waited || controller.signal.aborted) {
      setCelebratingComplete(false);
      return;
    }

    const praise = pickPraise(praiseEntries);
    setRoundPraise(praise);
    await resolveAnswer({
      answerId: 'mirror-complete',
      outcome: 'correct',
      selectionAudio: { clips: [] },
      verdictAudio: getSuccessOverlayAudioSpec(locale, praise, { echoLine: '' }),
    });
  }, [locale, praiseEntries, resolveAnswer, shouldReduceMotion]);

  const handleCellTap = useCallback(
    (pos: GridPos) => {
      if (!canAnswer || completingRef.current) return;
      if (pos.c < halfCols) return;
      const rightCol = pos.c - halfCols;
      const res = evaluateMirrorTap({
        puzzle,
        rightHalf,
        r: pos.r,
        rightCol,
        selectedColor,
      });

      if (!res.isValid) {
        playBumpSound();
        setPlayState(prev => ({
          ...prev,
          wrongCell: pos,
          counterpartCell: { r: pos.r, c: res.mirroredLeftCol },
        }));

        if (!shouldReduceMotion && typeof document !== 'undefined') {
          cueAbortRef.current?.abort();
          const controller = new AbortController();
          cueAbortRef.current = controller;
          const leftEl = document.querySelector<HTMLElement>(
            `[data-testid="mirror-cell-${pos.r}-${res.mirroredLeftCol}"]`,
          );
          const rightEl = document.querySelector<HTMLElement>(
            `[data-testid="mirror-cell-${pos.r}-${pos.c}"]`,
          );
          const bead = document.createElement('span');
          bead.style.display = 'block';
          bead.style.width = '18px';
          bead.style.height = '18px';
          bead.style.borderRadius = '9999px';
          bead.style.background = '#F59E0B';
          bead.style.border = '3px solid #FFFBEB';
          bead.style.boxShadow = '0 0 12px rgba(245, 158, 11, 0.85)';
          void flyVisualClone({
            sourceEl: leftEl,
            targetEl: rightEl,
            contentNode: bead,
            badgeSizePx: 20,
            fadeOutOnLand: true,
            reducedMotion: false,
            durationMs: 680,
            arcLiftPx: 26,
            signal: controller.signal,
          });
        }

        if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(() => {
          setPlayState(prev => ({ ...prev, wrongCell: null, counterpartCell: null }));
        }, 1150);
        return;
      }

      playPopSound();
      setPlayState(prev => ({
        ...prev,
        rightHalf: res.nextRightHalf,
        wrongCell: null,
        counterpartCell: null,
      }));
      if (res.isSolved) {
        void finishMirror();
      }
    },
    [canAnswer, finishMirror, halfCols, puzzle, rightHalf, selectedColor, shouldReduceMotion],
  );

  const cellSizeClass =
    difficulty === 'easy'
      ? 'h-13 w-13 min-h-[48px] min-w-[48px] sm:h-16 sm:w-16 [@media(max-height:480px)]:h-12 [@media(max-height:480px)]:w-12'
      : difficulty === 'medium'
        ? 'h-12 w-12 min-h-[48px] min-w-[48px] sm:h-14 sm:w-14 [@media(max-height:480px)]:h-10 [@media(max-height:480px)]:w-10'
        : 'h-11 w-11 sm:h-13 sm:w-13 [@media(max-height:480px)]:h-8 [@media(max-height:480px)]:w-8';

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

  const mirrorFilledCount = targetCells.reduce(
    (count, cell) => count + (rightHalf[cell.r]?.[cell.c - halfCols] === cell.color ? 1 : 0),
    0,
  );

  return (
    <GameShell
      gameId="MIRROR"
      state={state}
      companionStepProgress={mirrorFilledCount < targetCells.length ? mirrorFilledCount : 0}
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
        label={t('Zrkadlová mriežka')}
        className="[@media(max-height:480px)]:flex-row [@media(max-height:480px)]:gap-4"
      >
        <div
          key={puzzle.id}
          data-testid="game-answer-region"
          data-mirror-celebrate={celebratingComplete ? 'true' : 'false'}
          className="flex flex-col items-center justify-center gap-2 [@media(max-height:480px)]:flex-row [@media(max-height:480px)]:gap-4"
        >
        <GridBoard
          rows={puzzle.rows}
          cols={puzzle.cols}
          label={t('Zrkadlová mriežka')}
          mirrorAxis
          className={cn(
            celebratingComplete && 'border-emerald-400 bg-emerald-50/70 ring-4 ring-emerald-300/70 motion-safe:animate-cue-pop',
          )}
          isCellButton={pos => pos.c >= halfCols}
          cellButtonDisabled={() => !canAnswer}
          onCellTap={handleCellTap}
          cellDataTestId={pos => `mirror-cell-${pos.r}-${pos.c}`}
          cellAriaLabel={pos =>
            pos.c < halfCols
              ? t('Vzorové políčko {row}-{col}', { row: pos.r + 1, col: pos.c + 1 })
              : t('Zrkadlové políčko {row}-{col}', { row: pos.r + 1, col: pos.c + 1 })
          }
          cellClassName={pos => {
            const isLeft = pos.c < halfCols;
            const color = isLeft ? puzzle.leftHalf[pos.r]?.[pos.c] ?? null : rightHalf[pos.r]?.[pos.c - halfCols] ?? null;
            const isWrong = Boolean(wrongCell && samePos(wrongCell, pos));
            const isCounterpart = Boolean(counterpartCell && samePos(counterpartCell, pos));
            return cn(
              cellSizeClass,
              color
                ? 'border-2 shadow-sm'
                : isLeft
                  ? 'border border-border-subtle/50 bg-canvas/60'
                  : 'border-2 border-dashed border-focus/40 bg-white hover:bg-selected-surface/30',
              isWrong && 'ring-4 ring-red-500 bg-red-100 motion-safe:animate-pulse',
              isCounterpart && 'ring-4 ring-accent-orange motion-safe:animate-pulse',
            );
          }}
          renderCell={pos => {
            const isLeft = pos.c < halfCols;
            const colorId = isLeft ? puzzle.leftHalf[pos.r]?.[pos.c] ?? null : rightHalf[pos.r]?.[pos.c - halfCols] ?? null;
            const isWrong = Boolean(wrongCell && samePos(wrongCell, pos));
            const isCounterpart = Boolean(counterpartCell && samePos(counterpartCell, pos));
            if (isWrong) {
              return <span className="text-lg font-black text-red-700" aria-hidden="true">×</span>;
            }
            if (!colorId) {
              return isCounterpart ? <span className="h-3 w-3 rounded-full border-2 border-accent-orange" aria-hidden="true" /> : null;
            }
            const token = LOGIC_COLORS[colorId];
            return (
              <span
                className="block h-[76%] w-[76%] rounded-lg border-2 shadow-inner"
                style={{ backgroundColor: token.fill, borderColor: token.stroke }}
                aria-hidden="true"
              />
            );
          }}
        />

        {puzzle.palette.length > 1 && (
          <div
            data-testid="mirror-color-picker"
            className="flex flex-wrap items-center justify-center gap-2 [@media(max-height:480px)]:flex-col"
            role="group"
            aria-label={t('Výber farby')}
          >
            {puzzle.palette.map(colorId => {
              const colorDef = LOGIC_COLORS[colorId];
              const isSelected = selectedColor === colorId;
              return (
                <TactilePiece
                  key={colorId}
                  as="button"
                  material="wood"
                  visualRole="answer"
                  label={t(colorDef.label)}
                  state={isSelected ? 'pressed' : 'idle'}
                  aria-pressed={isSelected}
                  disabled={!canAnswer}
                  data-mirror-color={colorId}
                  onPress={() => {
                    playTapSound();
                    setPlayState(prev => ({ ...prev, selectedColor: colorId }));
                  }}
                  className={cn(
                    'h-12 w-12 min-h-[48px] min-w-[48px] p-1.5',
                    isSelected && 'ring-4 ring-focus',
                  )}
                >
                  <span
                    className="block h-full w-full rounded-xl border-2"
                    style={{ backgroundColor: colorDef.fill, borderColor: colorDef.stroke }}
                    aria-hidden="true"
                  />
                </TactilePiece>
              );
            })}
          </div>
        )}
        </div>
      </PlayTray>
    </GameShell>
  );
}
