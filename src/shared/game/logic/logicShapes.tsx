/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { msg } from '../../i18n';
import { LOGIC_COLORS, type LogicColorId } from './logicPalette';

export type LogicShapeKind = 'circle' | 'square' | 'triangle' | 'star' | 'diamond' | 'heart';
export type LogicSize = 'sm' | 'md' | 'lg';

export interface LogicToken {
  shape: LogicShapeKind;
  color: LogicColorId;
  size?: LogicSize;
  dots?: number;
  rotationDeg?: number;
}

export const LOGIC_SHAPE_LABELS: Record<LogicShapeKind, string> = {
  circle: msg('kruh'),
  square: msg('štvorec'),
  triangle: msg('trojuholník'),
  star: msg('hviezda'),
  diamond: msg('kosoštvorec'),
  heart: msg('srdiečko'),
};

export const LOGIC_SIZE_LABELS: Record<LogicSize, string> = {
  sm: msg('malý'),
  md: msg('stredný'),
  lg: msg('veľký'),
};

const SIZE_SCALES: Record<LogicSize, number> = {
  sm: 0.56,
  md: 0.78,
  lg: 1.0,
};

function renderShapePath(shape: LogicShapeKind, fill: string, stroke: string) {
  switch (shape) {
    case 'circle':
      return <circle cx="32" cy="32" r="24" fill={fill} stroke={stroke} strokeWidth="3.5" />;
    case 'square':
      return <rect x="10" y="10" width="44" height="44" rx="8" fill={fill} stroke={stroke} strokeWidth="3.5" />;
    case 'triangle':
      return <path d="M32 8 L56 53 L8 53 Z" strokeLinejoin="round" fill={fill} stroke={stroke} strokeWidth="3.5" />;
    case 'diamond':
      return <path d="M32 6 L56 32 L32 58 L8 32 Z" strokeLinejoin="round" fill={fill} stroke={stroke} strokeWidth="3.5" />;
    case 'star':
      return (
        <path
          d="M32 6 L39.4 21.8 L56.8 24 L44 36.1 L47.3 53.5 L32 45 L16.7 53.5 L20 36.1 L7.2 24 L24.6 21.8 Z"
          strokeLinejoin="round"
          fill={fill}
          stroke={stroke}
          strokeWidth="3.2"
        />
      );
    case 'heart':
      return (
        <path
          d="M32 54 C32 54 9 39 9 23.5 C9 15.5 15.2 10 22.3 10 C26.6 10 30.2 12.2 32 15.5 C33.8 12.2 37.4 10 41.7 10 C48.8 10 55 15.5 55 23.5 C55 39 32 54 32 54 Z"
          strokeLinejoin="round"
          fill={fill}
          stroke={stroke}
          strokeWidth="3.2"
        />
      );
  }
}

const DOT_POSITIONS: Record<number, Array<[number, number]>> = {
  1: [[32, 33]],
  2: [[24, 33], [40, 33]],
  3: [[32, 24], [24, 39], [40, 39]],
  4: [[24, 25], [40, 25], [24, 41], [40, 41]],
};

export function LogicShapeToken({
  token,
  className,
}: {
  token: LogicToken;
  className?: string;
}) {
  const palette = LOGIC_COLORS[token.color];
  const scale = SIZE_SCALES[token.size ?? 'lg'];
  const rotation = token.rotationDeg ?? 0;
  const dots = token.dots ? DOT_POSITIONS[token.dots] ?? [] : [];

  return (
    <svg
      viewBox="0 0 64 64"
      aria-hidden="true"
      focusable="false"
      className={className ?? 'h-12 w-12 sm:h-14 sm:w-14'}
    >
      <g transform={`translate(32 32) scale(${scale}) rotate(${rotation}) translate(-32 -32)`}>
        {renderShapePath(token.shape, palette.fill, palette.stroke)}
        {dots.map(([cx, cy], index) => (
          <circle
            key={index}
            cx={cx}
            cy={cy}
            r="4.2"
            fill="#FFFFFF"
            stroke={palette.stroke}
            strokeWidth="1.8"
          />
        ))}
      </g>
    </svg>
  );
}

export function serializeLogicToken(token: LogicToken): string {
  return `${token.shape}:${token.color}:${token.size ?? 'lg'}:${token.dots ?? 0}:${token.rotationDeg ?? 0}`;
}
