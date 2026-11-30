/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { msg, type Translate } from '../../i18n';

export type LogicColorId = 'blue' | 'amber' | 'teal' | 'berry' | 'purple';

export interface LogicColorSpec {
  id: LogicColorId;
  fill: string;
  stroke: string;
  tint: string;
  label: string;
}

/** Okabe-Ito-inspired colorblind-safe high-contrast palette for young children. */
export const LOGIC_COLORS: Record<LogicColorId, LogicColorSpec> = {
  blue: {
    id: 'blue',
    fill: '#2563EB',
    stroke: '#1E3A8A',
    tint: '#DBEAFE',
    label: msg('modrá'),
  },
  amber: {
    id: 'amber',
    fill: '#F59E0B',
    stroke: '#92400E',
    tint: '#FEF3C7',
    label: msg('žltá'),
  },
  teal: {
    id: 'teal',
    fill: '#0D9488',
    stroke: '#115E59',
    tint: '#CCFBF1',
    label: msg('zelená'),
  },
  berry: {
    id: 'berry',
    fill: '#DB2777',
    stroke: '#831843',
    tint: '#FCE7F3',
    label: msg('ružová'),
  },
  purple: {
    id: 'purple',
    fill: '#7C3AED',
    stroke: '#4C1D95',
    tint: '#EDE9FE',
    label: msg('fialová'),
  },
};

export const LOGIC_COLOR_IDS: readonly LogicColorId[] = ['blue', 'amber', 'teal', 'berry', 'purple'];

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

export function serializeLogicToken(token: LogicToken): string {
  return `${token.shape}:${token.color}:${token.size ?? 'lg'}:${token.dots ?? 0}:${token.rotationDeg ?? 0}`;
}

export function formatLogicTokenLabel(token: LogicToken, t: Translate): string {
  const base = `${t(LOGIC_COLORS[token.color].label)} ${t(LOGIC_SHAPE_LABELS[token.shape])}`;
  return token.dots ? `${base} (${token.dots})` : base;
}
