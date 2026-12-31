/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useReducedMotion } from 'motion/react';
import { getSuccessOverlayAudioSpec } from '../../shared/components/successOverlayAudio';
import { getPhraseClip } from '../../shared/contentRegistry';
import { useContent } from '../../shared/contexts/ContentContext';
import { pickPraise } from '../../shared/praise';
import { AnswerGroup } from '../../shared/game/AnswerGroup';
import { GamePrompt } from '../../shared/game/GamePrompt';
import { GameShell, type GameShellCompletion, type GameShellFeedback } from '../../shared/game/GameShell';
import { InsetSlot } from '../../shared/game/materials/InsetSlot';
import { PlayTray } from '../../shared/game/materials/PlayTray';
import { TactilePiece } from '../../shared/game/materials/TactilePiece';
import { WordRail } from '../../shared/game/materials/WordRail';
import { useTileDrag } from '../../shared/game/motion/useTileDrag';
import { useGameSession } from '../../shared/game/useGameSession';
import { useGameSessionAudio } from '../../shared/game/useGameSessionAudio';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { createSessionSeedOffset } from '../../shared/game/logic/gridUtils';
import { morphTileToTarget, waitCueDelay } from '../../shared/game/logic/visualCueMotion';
import { setE2EState } from '../../shared/services/e2eState';
import { playBumpSound, playChimeSound, playPopSound, playTapSound } from '../../shared/services/gameSfx';
import type { LogicDifficulty, PraiseEntry } from '../../shared/types';
import { getUiCopy } from '../../shared/uiCopy';
import { cn } from '../../shared/ui';
import {
  buildSequenceRound,
  createSequenceBoard,
  evaluateSequenceBoard,
  placeSequenceTile,
  returnSequenceSlot,
  type SequenceBoardState,
  type SequenceItem,
  type SequenceRound,
} from './sequenceLogic';

const MAX_ROUNDS = 3;
const RAIL_LABEL = msg('Poradie');

function SequenceItemVisual({ item }: { item: SequenceItem }) {
  if (item.emoji) {
    return (
      <span
        className="leading-none select-none text-[clamp(1.2rem,52cqmin,3rem)]"
        aria-hidden="true"
      >
        {item.emoji}
      </span>
    );
  }

  const ser = item.seriation!;
  const ratio = (ser.level - 1) / Math.max(1, ser.total - 1);
  const svgSizeClass = 'h-[72%] w-[72%] select-none';

  if (ser.family === 'dots') {
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={svgSizeClass}>
        {Array.from({ length: ser.level }, (_, idx) => {
          const cols = ser.level <= 2 ? ser.level : ser.level <= 4 ? 2 : 3;
          const row = Math.floor(idx / cols);
          const col = idx % cols;
          const totalRows = Math.ceil(ser.level / cols);
          const cx = ((col + 1) / (cols + 1)) * 84 + 8;
          const cy = ((row + 1) / (totalRows + 1)) * 84 + 8;
          return <circle key={idx} cx={cx} cy={cy} r={10} fill="#2563EB" stroke="#1E3A8A" strokeWidth="2.5" />;
        })}
      </svg>
    );
  }

  if (ser.family === 'tower') {
    const blocks = ser.level;
    const blockH = 14;
    const colors = ['#2563EB', '#0D9488', '#F59E0B', '#DB2777', '#7C3AED'];
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={svgSizeClass}>
        <line x1="16" y1="90" x2="84" y2="90" stroke="#CBD5E1" strokeWidth="4" strokeLinecap="round" />
        {Array.from({ length: blocks }, (_, idx) => {
          const y = 88 - (idx + 1) * blockH;
          return (
            <rect
              key={idx}
              x="28"
              y={y}
              width="44"
              height={blockH - 2}
              rx="3"
              fill={colors[idx % colors.length]}
              stroke="#1E293B"
              strokeWidth="2"
            />
          );
        })}
      </svg>
    );
  }

  if (ser.family === 'tree') {
    const height = 26 + ratio * 56;
    const baseWidth = 22 + ratio * 46;
    const yBottom = 86;
    const yTop = yBottom - height;
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={svgSizeClass}>
        <rect x="44" y={yBottom - 6} width="12" height="10" rx="2" fill="#92400E" />
        <polygon
          points={`50,${yTop} ${50 - baseWidth / 2},${yBottom - 6} ${50 + baseWidth / 2},${yBottom - 6}`}
          fill="#0D9488"
          stroke="#115E59"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (ser.family === 'bear') {
    const r = 13 + ratio * 22;
    const cy = 84 - r;
    const earR = r * 0.36;
    return (
      <svg viewBox="0 0 100 100" aria-hidden="true" className={svgSizeClass}>
        <circle cx={50 - r * 0.72} cy={cy - r * 0.72} r={earR} fill="#B45309" stroke="#78350F" strokeWidth="2.5" />
        <circle cx={50 + r * 0.72} cy={cy - r * 0.72} r={earR} fill="#B45309" stroke="#78350F" strokeWidth="2.5" />
        <circle cx="50" cy={cy} r={r} fill="#D97706" stroke="#78350F" strokeWidth="3" />
        <circle cx={50 - r * 0.32} cy={cy - r * 0.12} r={Math.max(1.8, r * 0.11)} fill="#1E293B" />
        <circle cx={50 + r * 0.32} cy={cy - r * 0.12} r={Math.max(1.8, r * 0.11)} fill="#1E293B" />
        <ellipse cx="50" cy={cy + r * 0.28} rx={r * 0.42} ry={r * 0.28} fill="#FEF3C7" />
        <circle cx="50" cy={cy + r * 0.18} r={Math.max(2, r * 0.14)} fill="#1E293B" />
      </svg>
    );
  }

  // Scaled golden star anchored visually centered
  const scale = 0.4 + ratio * 0.6;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className={svgSizeClass}>
      <g transform={`translate(50 50) scale(${scale}) translate(-50 -50)`}>
        <polygon
          points="50,10 61,36 89,38 67,56 74,84 50,69 26,84 33,56 11,38 39,36"
          fill="#F59E0B"
          stroke="#92400E"
          strokeWidth="4"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

export function SequenceGame({ settings, onExit }: GameRuntimeProps) {
  return <SequencePlayfield key={settings.sequenceDifficulty} difficulty={settings.sequenceDifficulty} onExit={onExit} />;
}

function SequencePlayfield({ difficulty, onExit }: { difficulty: LogicDifficulty; onExit(): void }) {
  const { locale, praiseEntries } = useContent();
  const t = useT();
  const shouldReduceMotion = Boolean(useReducedMotion());
  const roundIndexRef = useRef(1);
  const evaluatingRef = useRef(false);
  const movingRef = useRef(false);
  const cueAbortRef = useRef<AbortController | null>(null);

  const [sessionSeed, setSessionSeed] = useState(createSessionSeedOffset);
  const sessionSeedRef = useRef<number | null>(null);
  useEffect(() => {
    sessionSeedRef.current = sessionSeed;
  }, [sessionSeed]);

  useEffect(() => {
    return () => {
      cueAbortRef.current?.abort();
    };
  }, []);

  const [round, setRound] = useState<SequenceRound>(() => buildSequenceRound(difficulty, 0, sessionSeed));
  const [board, setBoard] = useState<SequenceBoardState>(() => createSequenceBoard(round));
  const [flyingTileId, setFlyingTileId] = useState<string | null>(null);
  const [returningSlotIdx, setReturningSlotIdx] = useState<number | null>(null);
  const [previewLockedSlots, setPreviewLockedSlots] = useState<boolean[]>([]);
  const [wrongSlots, setWrongSlots] = useState<boolean[]>([]);
  const [waveRoundId, setWaveRoundId] = useState<string | null>(null);
  const [roundPraise, setRoundPraise] = useState<PraiseEntry | null>(null);
  const [completionPraise, setCompletionPraise] = useState<PraiseEntry>(() => pickPraise(praiseEntries));

  const itemsById = useMemo(() => new Map(round.items.map(i => [i.id, i])), [round]);
  const trayIdSet = useMemo(() => new Set(board.trayIds), [board.trayIds]);

  const startNextRound = useCallback(() => {
    cueAbortRef.current?.abort();
    evaluatingRef.current = false;
    movingRef.current = false;
    const idx = roundIndexRef.current;
    roundIndexRef.current += 1;
    const nextRound = buildSequenceRound(difficulty, idx, sessionSeedRef.current ?? sessionSeed);
    setFlyingTileId(null);
    setReturningSlotIdx(null);
    setPreviewLockedSlots([]);
    setWrongSlots([]);
    setWaveRoundId(null);
    setRoundPraise(null);
    setRound(nextRound);
    setBoard(createSequenceBoard(nextRound));
  }, [difficulty, sessionSeed]);

  const startNewSession = useCallback(() => {
    cueAbortRef.current?.abort();
    evaluatingRef.current = false;
    movingRef.current = false;
    roundIndexRef.current = 1;
    const nextSeed = createSessionSeedOffset();
    sessionSeedRef.current = nextSeed;
    setSessionSeed(nextSeed);
    const nextRound = buildSequenceRound(difficulty, 0, nextSeed);
    setFlyingTileId(null);
    setReturningSlotIdx(null);
    setPreviewLockedSlots([]);
    setWrongSlots([]);
    setWaveRoundId(null);
    setRoundPraise(null);
    setCompletionPraise(pickPraise(praiseEntries));
    setRound(nextRound);
    setBoard(createSequenceBoard(nextRound));
  }, [difficulty, praiseEntries]);

  const session = useGameSession({
    maxRounds: MAX_ROUNDS,
    maxAttempts: null,
    onNextRound: startNextRound,
    onPlayAgain: startNewSession,
  });
  const { state, canAnswer, replaying, replayPrompt, resolveAnswer, continueAfterFeedback, playAgain } = session;

  useEffect(() => {
    setE2EState({
      gameId: 'SEQUENCE',
      difficulty,
      gamePhase: state.phase,
      paused: state.paused,
      correctTileOrder: board.correctOrder,
      placedIds: board.slots,
      lockedSlots: board.lockedSlots,
      trayIds: board.trayIds,
      roundsPlayed: state.roundsPlayed,
      replaying,
    });
  }, [board, difficulty, replaying, state]);

  useGameSessionAudio({
    session,
    roundKey: round.id,
    enabled: true,
    getPromptAudio: () => ({ clips: [getPhraseClip(locale, round.promptKey)] }),
    locale,
    completionPraise,
  });

  const handleReplay = useCallback(() => {
    void replayPrompt({ clips: [getPhraseClip(locale, round.promptKey)] });
  }, [locale, replayPrompt, round.promptKey]);

  const commitBoardUpdate = useCallback(
    async (nextBoard: SequenceBoardState, alreadyCommitted = false) => {
      if (!alreadyCommitted) setBoard(nextBoard);
      if (nextBoard.slots.some(s => s === null) || evaluatingRef.current) return;

      evaluatingRef.current = true;
      cueAbortRef.current?.abort();
      const controller = new AbortController();
      cueAbortRef.current = controller;
      try {
        const res = evaluateSequenceBoard(nextBoard);
        if (res.status === 'solved') {
          setWrongSlots([]);
          setBoard(res.board);
          setWaveRoundId(round.id);
          const waited = await waitCueDelay(680, shouldReduceMotion, controller.signal);
          if (!waited || controller.signal.aborted) return;

          playChimeSound();
          const praise = pickPraise(praiseEntries);
          setRoundPraise(praise);
          await resolveAnswer({
            answerId: 'sequence-solved',
            outcome: 'correct',
            selectionAudio: { clips: [] },
            verdictAudio: getSuccessOverlayAudioSpec(locale, praise, { echoLine: '' }),
          });
          return;
        }

        if (res.status === 'partial-retry') {
          playBumpSound();
          if (!shouldReduceMotion) {
            const wrongMask = nextBoard.slots.map((_, idx) => !(res.board.lockedSlots[idx] ?? false));
            setPreviewLockedSlots(res.board.lockedSlots);
            setWrongSlots(wrongMask);
            const waited = await waitCueDelay(680, false, controller.signal);
            if (!waited || controller.signal.aborted) return;
          }
          setPreviewLockedSlots([]);
          setWrongSlots([]);
          setBoard(res.board);
          await resolveAnswer({
            answerId: 'sequence-partial',
            outcome: 'wrong',
            selectionAudio: { clips: [getPhraseClip(locale, 'retry')] },
          });
        }
      } finally {
        evaluatingRef.current = false;
      }
    },
    [locale, praiseEntries, resolveAnswer, round.id, shouldReduceMotion],
  );

  const handlePlaceTile = useCallback(
    async (tileId: string, slotIndex?: number, dragClone?: HTMLElement) => {
      if (!canAnswer || evaluatingRef.current || movingRef.current) {
        dragClone?.remove();
        return;
      }
      const next = placeSequenceTile(board, tileId, slotIndex);
      if (next === board) {
        dragClone?.remove();
        return;
      }
      const targetIdx = slotIndex ?? board.slots.findIndex(s => s === null);
      playPopSound();

      const startRectOverride = dragClone?.getBoundingClientRect() ?? null;
      dragClone?.remove();

      if (!shouldReduceMotion && typeof document !== 'undefined' && targetIdx >= 0) {
        const sourceEl = document.querySelector<HTMLElement>(
          `[data-testid="play-tray"] [data-tile-id=${JSON.stringify(tileId)}]`,
        );
        const targetEl = document.querySelector<HTMLElement>(`[data-sequence-slot="${targetIdx}"]`);
        if (sourceEl && targetEl) {
          movingRef.current = true;
          cueAbortRef.current?.abort();
          const controller = new AbortController();
          cueAbortRef.current = controller;
          setFlyingTileId(tileId);
          let committed = false;
          try {
            const completed = await morphTileToTarget({
              sourceEl,
              targetEl,
              startRectOverride,
              useContainerSize: true,
              targetStyle: {
                borderRadius: '16px',
                borderWidth: '3px',
                borderColor: '#DED3C6',
                backgroundColor: '#FFFFFF',
              },
              reducedMotion: false,
              durationMs: dragClone ? 220 : 460,
              arcLiftPx: dragClone ? 8 : 20,
              signal: controller.signal,
              onLand: () => {
                committed = true;
                flushSync(() => setBoard(next));
              },
            });
            if (!completed || controller.signal.aborted) return;
          } finally {
            setFlyingTileId(null);
            movingRef.current = false;
          }
          void commitBoardUpdate(next, committed);
          return;
        }
      }

      void commitBoardUpdate(next);
    },
    [board, canAnswer, commitBoardUpdate, shouldReduceMotion],
  );

  const handleReturnSlot = useCallback(
    async (slotIndex: number) => {
      if (!canAnswer || evaluatingRef.current || movingRef.current) return;
      const tileId = board.slots[slotIndex];
      const trayIndex = tileId ? board.trayOrder.indexOf(tileId) : -1;
      const next = returnSequenceSlot(board, slotIndex);
      if (next === board) return;
      playTapSound();

      if (!shouldReduceMotion && typeof document !== 'undefined') {
        const sourceEl = document.querySelector<HTMLElement>(`[data-sequence-slot="${slotIndex}"]`);
        const targetEl =
          (trayIndex >= 0
            ? document.querySelector<HTMLElement>(`[data-testid="play-tray"] [data-tray-index="${trayIndex}"]`)
            : null) ??
          document.querySelector<HTMLElement>('[data-testid="play-tray"] [data-testid="game-answer-region"]') ??
          document.querySelector<HTMLElement>('[data-testid="play-tray"]');
        if (sourceEl && targetEl) {
          movingRef.current = true;
          cueAbortRef.current?.abort();
          const controller = new AbortController();
          cueAbortRef.current = controller;
          setReturningSlotIdx(slotIndex);
          let committed = false;
          try {
            const completed = await morphTileToTarget({
              sourceEl,
              targetEl,
              useContainerSize: true,
              targetStyle: {
                borderRadius: '22px',
                borderWidth: '1px',
                borderColor: 'rgba(255, 255, 255, 0.7)',
                backgroundColor: '#FFFFFF',
                boxShadow: '0px 5px 0px #D5CABD, 0px 10px 16px rgba(93, 69, 62, 0.08)',
              },
              reducedMotion: false,
              durationMs: 400,
              arcLiftPx: 14,
              signal: controller.signal,
              onLand: () => {
                committed = true;
                flushSync(() => setBoard(next));
              },
            });
            if (!completed || controller.signal.aborted) return;
          } finally {
            setReturningSlotIdx(null);
            movingRef.current = false;
          }
          if (committed) return;
        }
      }

      setBoard(next);
    },
    [board, canAnswer, shouldReduceMotion],
  );

  const isTileMoving = flyingTileId !== null || returningSlotIdx !== null;

  const { handlers: dragHandlers } = useTileDrag({
    enabled: canAnswer && !isTileMoving,
    roundKey: round.id,
    targetSelector: '[data-sequence-slot]',
    onDrop: (tileId, targetEl, clone) => {
      const idxStr = targetEl.dataset.sequenceSlot;
      if (idxStr === undefined) return false;
      const idx = Number(idxStr);
      if (!Number.isInteger(idx) || board.lockedSlots[idx] || board.slots[idx] !== null) {
        return false;
      }
      void handlePlaceTile(tileId, idx, clone);
      return true;
    },
  });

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

  const firstEmptyIdx = board.slots.findIndex(s => s === null);
  const placedCount = board.slots.filter((s, idx) => Boolean(s) && !(board.lockedSlots[idx] ?? false)).length;

  return (
    <GameShell
      gameId="SEQUENCE"
      state={state}
      companionStepProgress={placedCount}
      onBack={onExit}
      onRetryError={playAgain}
      prompt={
        <GamePrompt
          instruction={t(round.promptText)}
          replaying={replaying}
          onReplay={handleReplay}
        />
      }
      feedback={feedback}
      completion={completion}
    >
      <div
        {...dragHandlers}
        className="flex min-h-0 w-full flex-1 flex-col items-center gap-3 [@media(max-height:480px)]:gap-1.5"
      >
        <WordRail label={t(RAIL_LABEL)}>
          {board.slots.map((tileId, idx) => {
            const item = tileId ? itemsById.get(tileId) : undefined;
            const locked = board.lockedSlots[idx] ?? false;
            const visuallyLocked = locked || (previewLockedSlots[idx] ?? false);
            const isWrongSlot = wrongSlots[idx] ?? false;
            const isWaving = waveRoundId === round.id;
            const slotState = item
              ? 'filled'
              : idx === firstEmptyIdx
                ? 'active'
                : 'pending';
            return (
              <InsetSlot
                key={`${idx}-${isWaving ? 'wave' : visuallyLocked ? 'locked' : isWrongSlot ? 'wrong' : 'open'}`}
                label={t('Miesto {position}', { position: idx + 1 })}
                state={slotState}
                data-sequence-slot={idx}
                data-slot-locked={locked ? 'true' : undefined}
                data-slot-wrong={isWrongSlot ? 'true' : undefined}
                style={
                  isWaving
                    ? ({ '--cue-delay': `${idx * 135}ms` } as React.CSSProperties)
                    : undefined
                }
                onClick={item && !visuallyLocked && !isWrongSlot && !isTileMoving ? () => void handleReturnSlot(idx) : undefined}
                className={cn(
                  'h-16 w-16 p-0 [container-type:size] sm:h-18 sm:w-18 [@media(max-width:380px)]:h-12 [@media(max-width:380px)]:w-12 [@media(max-width:380px)]:p-0 [@media(max-height:480px)]:h-10 [@media(max-height:480px)]:w-10 [@media(max-height:480px)]:p-0',
                  item && !visuallyLocked && !isWrongSlot && 'cursor-pointer hover:bg-selected-surface/50',
                  visuallyLocked && !isWaving && 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400/70 motion-safe:animate-cue-pop',
                  isWrongSlot && 'border-red-500 bg-red-50 ring-2 ring-red-400/80 motion-safe:animate-shake',
                  isWaving && 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400/70 motion-safe:animate-cue-wave',
                )}
              >
                {item && returningSlotIdx !== idx ? <SequenceItemVisual item={item} /> : undefined}
              </InsetSlot>
            );
          })}
        </WordRail>

        <PlayTray label={getUiCopy(locale, 'game.playArea')} density="compact">
          <AnswerGroup
            label={getUiCopy(locale, 'game.answerGroup')}
            orientation="horizontal"
            choiceLayout="tiles"
            disabled={!canAnswer || isTileMoving}
          >
            {board.trayOrder.map((tileId, trayIndex) => {
              const item = itemsById.get(tileId);
              if (!item) return null;
              if (!trayIdSet.has(tileId)) {
                return (
                  <div
                    key={`sequence-empty-${trayIndex}`}
                    data-tray-index={trayIndex}
                    data-answer-layout-placeholder="true"
                    aria-hidden="true"
                    style={{ width: 'var(--tile-size)', height: 'var(--tile-size)', flex: '0 0 auto' }}
                    className="min-h-[48px] min-w-[48px] rounded-[22px] border-2 border-dashed border-black/25 bg-white/60"
                  />
                );
              }
              return (
                <TactilePiece
                  key={item.id}
                  as="button"
                  material="wood"
                  visualRole="answer"
                  label={
                    item.seriation
                      ? `${t(item.label)} ${item.seriation.level}`
                      : t(item.label)
                  }
                  data-tile-id={item.id}
                  data-tray-index={trayIndex}
                  className={cn(
                    'touch-none select-none cursor-grab [container-type:size] transition-opacity duration-75',
                    flyingTileId === item.id && 'opacity-0',
                  )}
                  onPress={() => void handlePlaceTile(item.id)}
                >
                  <SequenceItemVisual item={item} />
                </TactilePiece>
              );
            })}
          </AnswerGroup>
        </PlayTray>
      </div>
    </GameShell>
  );
}
