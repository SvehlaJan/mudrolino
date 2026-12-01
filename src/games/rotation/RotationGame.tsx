/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback } from 'react';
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

  const buildRound = useCallback(
    (roundIndex: number, difficulty: GameRuntimeProps['settings']['rotationDifficulty']) =>
      buildRotationRound(difficulty, roundIndex),
    [],
  );

  const renderPromptVisual = useCallback(
    (round: RotationRound, hint: ChoiceHintState, isCorrectResolved: boolean) => {
      const colorSpec = LOGIC_COLORS[round.targetColor as LogicColorId];
      const showLandmark = hint.hintLevel >= 2;
      return (
        <div className="flex items-center justify-center gap-3">
          <div
            data-testid="rotation-cutout"
            className={cn(
              'flex h-24 w-24 items-center justify-center rounded-3xl border-2 p-2 shadow-inner sm:h-28 sm:w-28 [@media(max-height:480px)]:h-20 [@media(max-height:480px)]:w-20',
              isCorrectResolved
                ? 'border-emerald-500 bg-emerald-50'
                : 'border-dashed border-slate-500 bg-slate-200/75',
            )}
          >
            <PolyominoSvg
              cells={round.targetCells}
              landmark={round.targetLandmark}
              angle={0}
              mirrored={false}
              fill={isCorrectResolved ? colorSpec.fill : '#475569'}
              stroke={isCorrectResolved ? colorSpec.stroke : '#1E293B'}
              showLandmark={showLandmark}
              silhouette={!isCorrectResolved}
              animateRotation={!shouldReduceMotion}
              className="h-full w-full"
            />
          </div>
          {hint.hintLevel >= 1 && !isCorrectResolved && (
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
    [shouldReduceMotion],
  );

  const renderOption = useCallback(
    (option: RotationOption, round: RotationRound, hint: ChoiceHintState) => {
      const colorSpec = LOGIC_COLORS[option.color];
      const showLandmark = hint.hintLevel >= 2 && option.templateId === round.targetTemplateId;
      return (
        <div className="flex h-full w-full items-center justify-center p-2">
          <PolyominoSvg
            cells={option.cells}
            landmark={option.landmark}
            angle={option.angle}
            mirrored={option.mirrored}
            fill={colorSpec.fill}
            stroke={colorSpec.stroke}
            showLandmark={showLandmark}
            animateRotation={!shouldReduceMotion}
            className="h-[78%] w-[78%]"
          />
        </div>
      );
    },
    [shouldReduceMotion],
  );

  return (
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
      onExit={onExit}
    />
  );
}
