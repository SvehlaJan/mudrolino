/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { getPhraseClip } from '../../shared/contentRegistry';
import { ChoicePuzzleGame } from '../../shared/game/logic/ChoicePuzzleGame';
import type { ChoiceHintState } from '../../shared/game/logic/logicHint';
import { LOGIC_COLORS, type LogicColorId } from '../../shared/game/logic/logicPalette';
import type { GameRuntimeProps } from '../../shared/gameRuntime';
import { useT } from '../../shared/hooks/useT';
import { msg } from '../../shared/i18n';
import { cn } from '../../shared/ui';
import { buildRotationRound, type RotationOption, type RotationRound } from './rotationLogic';

const INSTRUCTION = msg('Ktorý diel zapadne do otvoru?');
const FIT_FLIGHT_MS = 900;
const FIT_HOLD_MS = 380;

interface FlyingPieceState {
  roundId: string;
  optionId: string;
  cells: readonly (readonly [number, number])[];
  landmark: readonly [number, number];
  color: LogicColorId;
  mirrored: boolean;
  showLandmark: boolean;
  targetRect: { left: number; top: number; width: number; height: number };
  dx: number;
  dy: number;
  startScale: number;
  startAngle: number;
  endAngle: number;
}

function PolyominoSvg({
  cells,
  landmark,
  angle,
  mirrored,
  fill,
  stroke,
  showLandmark,
  silhouette = false,
  animateRotation = false,
  className,
}: {
  cells: readonly (readonly [number, number])[];
  landmark: readonly [number, number];
  angle: number;
  mirrored: boolean;
  fill: string;
  stroke: string;
  showLandmark: boolean;
  silhouette?: boolean;
  animateRotation?: boolean;
  className?: string;
}) {
  const maxX = Math.max(...cells.map(c => c[0]));
  const maxY = Math.max(...cells.map(c => c[1]));
  const unit = 20;
  const width = (maxX + 1) * unit;
  const height = (maxY + 1) * unit;
  const offsetX = (100 - width) / 2;
  const offsetY = (100 - height) / 2;

  const transformParts: string[] = [];
  if (angle !== 0) transformParts.push(`rotate(${angle}deg)`);
  if (mirrored) transformParts.push('scaleX(-1)');

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className={cn(
        'overflow-visible select-none',
        animateRotation && 'transition-transform duration-500 ease-out',
        className,
      )}
      style={{
        transform: transformParts.length > 0 ? transformParts.join(' ') : undefined,
      }}
    >
      {cells.map(([cx, cy], idx) => {
        const x = offsetX + cx * unit;
        const y = offsetY + cy * unit;
        const isLandmark = cx === landmark[0] && cy === landmark[1];
        return (
          <g key={idx}>
            <rect
              x={x + 1}
              y={y + 1}
              width={unit - 2}
              height={unit - 2}
              rx={4.5}
              fill={fill}
              stroke={stroke}
              strokeWidth={silhouette ? 2.5 : 3}
              strokeDasharray={silhouette ? '4 2' : undefined}
            />
            {isLandmark && showLandmark && (
              <circle
                cx={x + unit / 2}
                cy={y + unit / 2}
                r={4.2}
                fill="#FDE047"
                stroke="#713F12"
                strokeWidth={1.8}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

export function RotationGame({ settings, onExit }: GameRuntimeProps) {
  const t = useT();
  const shouldReduceMotion = useReducedMotion();
  const cutoutFrameRef = useRef<HTMLDivElement | null>(null);
  const flyingOverlayRef = useRef<HTMLDivElement | null>(null);
  const animTokenRef = useRef(0);
  const holdTimerRef = useRef<number | null>(null);
  const pendingResolveRef = useRef<{ token: number; resolve: (proceed: boolean) => void } | null>(null);

  const [flyingPiece, setFlyingPiece] = useState<FlyingPieceState | null>(null);
  const [landedRoundId, setLandedRoundId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      animTokenRef.current += 1;
      if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
      if (pendingResolveRef.current) {
        pendingResolveRef.current.resolve(false);
        pendingResolveRef.current = null;
      }
    };
  }, []);

  useLayoutEffect(() => {
    if (!flyingPiece) return;
    const pending = pendingResolveRef.current;
    const el = flyingOverlayRef.current;
    if (!pending) return;

    const token = pending.token;
    let finished = false;
    const completeFlight = () => {
      if (finished || animTokenRef.current !== token) return;
      finished = true;
      setLandedRoundId(flyingPiece.roundId);
      setFlyingPiece(null);
      holdTimerRef.current = window.setTimeout(() => {
        if (animTokenRef.current !== token) return;
        const current = pendingResolveRef.current;
        pendingResolveRef.current = null;
        current?.resolve(true);
      }, FIT_HOLD_MS);
    };

    const startTransform = `translate(${flyingPiece.dx}px, ${flyingPiece.dy}px) scale(${flyingPiece.startScale}) rotate(${flyingPiece.startAngle}deg)`;
    const midTransform = `translate(${flyingPiece.dx * 0.45}px, ${flyingPiece.dy * 0.45 - 16}px) scale(${(flyingPiece.startScale + 1) / 2 + 0.08}) rotate(${(flyingPiece.startAngle + flyingPiece.endAngle) / 2}deg)`;
    const endTransform = `translate(0px, 0px) scale(1) rotate(${flyingPiece.endAngle}deg)`;

    const anim = el?.animate?.(
      [
        { transform: startTransform, opacity: 1, filter: 'drop-shadow(0 4px 8px rgba(15, 23, 42, 0.16))' },
        { transform: midTransform, opacity: 1, filter: 'drop-shadow(0 10px 16px rgba(15, 23, 42, 0.24))', offset: 0.45 },
        { transform: endTransform, opacity: 1, filter: 'drop-shadow(0 0 0 rgba(15, 23, 42, 0))' },
      ],
      {
        duration: FIT_FLIGHT_MS,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      },
    );

    if (anim) {
      anim.onfinish = completeFlight;
      anim.oncancel = completeFlight;
    }
    const fallbackTimer = window.setTimeout(completeFlight, FIT_FLIGHT_MS + 80);

    return () => {
      window.clearTimeout(fallbackTimer);
      anim?.cancel();
    };
  }, [flyingPiece]);

  const buildRound = useCallback(
    (
      roundIndex: number,
      difficulty: GameRuntimeProps['settings']['rotationDifficulty'],
      seedOffset: number,
    ) => buildRotationRound(difficulty, roundIndex, seedOffset),
    [],
  );

  const handleBeforeCorrectResolve = useCallback(
    async (round: RotationRound, option: RotationOption, sourceEl: HTMLElement | null) => {
      const token = ++animTokenRef.current;
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (pendingResolveRef.current) {
        pendingResolveRef.current.resolve(false);
        pendingResolveRef.current = null;
      }

      const sourceFrame = sourceEl?.querySelector<HTMLElement>('[data-rotation-piece-frame]') ?? null;
      const cutoutFrame = cutoutFrameRef.current;
      if (shouldReduceMotion || !sourceFrame || !cutoutFrame) {
        setLandedRoundId(round.id);
        return true;
      }

      const sourceRect = sourceFrame.getBoundingClientRect();
      const targetRect = cutoutFrame.getBoundingClientRect();
      if (targetRect.width <= 0 || sourceRect.width <= 0) {
        setLandedRoundId(round.id);
        return true;
      }

      const sourceCx = sourceRect.left + sourceRect.width / 2;
      const sourceCy = sourceRect.top + sourceRect.height / 2;
      const targetCx = targetRect.left + targetRect.width / 2;
      const targetCy = targetRect.top + targetRect.height / 2;
      const endAngle = option.angle > 180 ? 360 : 0;

      return new Promise<boolean>(resolve => {
        pendingResolveRef.current = { token, resolve };
        setFlyingPiece({
          roundId: round.id,
          optionId: option.id,
          cells: option.cells,
          landmark: option.landmark,
          color: option.color,
          mirrored: option.mirrored,
          showLandmark: Boolean(sourceFrame.querySelector('circle')),
          targetRect: {
            left: targetRect.left,
            top: targetRect.top,
            width: targetRect.width,
            height: targetRect.height,
          },
          dx: sourceCx - targetCx,
          dy: sourceCy - targetCy,
          startScale: sourceRect.width / targetRect.width,
          startAngle: option.angle,
          endAngle,
        });
      });
    },
    [shouldReduceMotion],
  );

  const renderPromptVisual = useCallback(
    (round: RotationRound, hint: ChoiceHintState, isCorrectResolved: boolean) => {
      const colorSpec = LOGIC_COLORS[round.targetColor as LogicColorId];
      const showLandmark = hint.hintLevel >= 2;
      const isFilled = isCorrectResolved || landedRoundId === round.id;
      return (
        <div className="flex items-center justify-center gap-3">
          <div
            data-testid="rotation-cutout"
            data-rotation-landed={isFilled ? 'true' : 'false'}
            className={cn(
              'flex h-24 w-24 items-center justify-center rounded-3xl border-2 p-2 shadow-inner transition-colors duration-200 sm:h-28 sm:w-28 [@media(max-height:480px)]:h-20 [@media(max-height:480px)]:w-20',
              isFilled
                ? 'border-emerald-500 bg-emerald-50'
                : 'border-dashed border-slate-500 bg-slate-200/75',
            )}
          >
            <div ref={cutoutFrameRef} className="h-full w-full">
              <PolyominoSvg
                cells={round.targetCells}
                landmark={round.targetLandmark}
                angle={0}
                mirrored={false}
                fill={isFilled ? colorSpec.fill : '#475569'}
                stroke={isFilled ? colorSpec.stroke : '#1E293B'}
                showLandmark={showLandmark}
                silhouette={!isFilled}
                animateRotation={!shouldReduceMotion}
                className="h-full w-full"
              />
            </div>
          </div>
          {hint.hintLevel >= 1 && !isFilled && (
            <div
              data-testid="rotation-hint-arrow"
              className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-focus/50 bg-selected-surface text-2xl font-black text-focus shadow-sm"
              aria-hidden="true"
            >
              ↻
            </div>
          )}
        </div>
      );
    },
    [landedRoundId, shouldReduceMotion],
  );

  const renderOption = useCallback(
    (option: RotationOption, round: RotationRound, hint: ChoiceHintState) => {
      const colorSpec = LOGIC_COLORS[option.color];
      const showLandmark = hint.hintLevel >= 2 && option.templateId === round.targetTemplateId;
      const isHiddenForFlight =
        (flyingPiece?.roundId === round.id && flyingPiece.optionId === option.id) ||
        (landedRoundId === round.id && option.id === round.correctId);
      return (
        <div className="flex h-full w-full items-center justify-center p-2">
          <div
            data-rotation-piece-frame
            className={cn(
              'flex h-[78%] w-[78%] items-center justify-center transition-opacity duration-100',
              isHiddenForFlight && 'opacity-0',
            )}
          >
            <PolyominoSvg
              cells={option.cells}
              landmark={option.landmark}
              angle={option.angle}
              mirrored={option.mirrored}
              fill={colorSpec.fill}
              stroke={colorSpec.stroke}
              showLandmark={showLandmark}
              animateRotation={!shouldReduceMotion}
              className="h-full w-full"
            />
          </div>
        </div>
      );
    },
    [flyingPiece, landedRoundId, shouldReduceMotion],
  );

  const flyingColor = flyingPiece ? LOGIC_COLORS[flyingPiece.color] : null;

  return (
    <>
      <ChoicePuzzleGame<RotationRound, RotationOption>
        gameId="ROTATION"
        difficulty={settings.rotationDifficulty}
        maxRounds={5}
        material="wood"
        instruction={t(INSTRUCTION)}
        buildRound={buildRound}
        getOptions={round => round.options}
        getOptionId={opt => opt.id}
        getCorrectId={round => round.correctId}
        getOptionLabel={opt => t('Dielik {order}', { order: opt.displayOrder })}
        renderPromptVisual={renderPromptVisual}
        renderOption={renderOption}
        getPromptAudio={(_round, locale) => ({ clips: [getPhraseClip(locale, 'rotationPrompt')] })}
        onBeforeCorrectResolve={handleBeforeCorrectResolve}
        onExit={onExit}
      />
      {flyingPiece && flyingColor && (
        <div
          ref={flyingOverlayRef}
          data-testid="rotation-flying-piece"
          aria-hidden="true"
          className="pointer-events-none fixed z-40"
          style={{
            left: flyingPiece.targetRect.left,
            top: flyingPiece.targetRect.top,
            width: flyingPiece.targetRect.width,
            height: flyingPiece.targetRect.height,
            transformOrigin: 'center center',
            filter: 'drop-shadow(0 8px 14px rgba(15, 23, 42, 0.28))',
          }}
        >
          <PolyominoSvg
            cells={flyingPiece.cells}
            landmark={flyingPiece.landmark}
            angle={0}
            mirrored={flyingPiece.mirrored}
            fill={flyingColor.fill}
            stroke={flyingColor.stroke}
            showLandmark={flyingPiece.showLandmark}
            className="h-full w-full"
          />
        </div>
      )}
    </>
  );
}
