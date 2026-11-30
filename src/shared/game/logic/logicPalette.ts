/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { msg } from '../../i18n';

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
