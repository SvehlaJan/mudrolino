/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ReactNode } from 'react';
import { cn } from '../../ui';

export interface SyllableArcProps {
  className?: string;
  strokeWidth?: number;
}

export function SyllableArc({ className = '', strokeWidth = 2.75 }: SyllableArcProps) {
  return (
    <svg
      aria-hidden="true"
      data-syllable-arc="true"
      viewBox="0 0 100 16"
      preserveAspectRatio="none"
      className={cn('block shrink-0 text-accent-orange', className)}
    >
      <path
        d="M 6 3 Q 50 22 94 3"
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

export interface SyllableGroupProps {
  children: ReactNode;
  compact?: boolean;
  className?: string;
}

export function SyllableGroup({ children, compact = false, className = '' }: SyllableGroupProps) {
  return (
    <li
      data-syllable-group="true"
      className={cn('inline-flex flex-col items-center', className)}
    >
      <ol
        className={cn(
          'flex flex-nowrap items-center justify-center',
          compact
            ? 'gap-1 sm:gap-1.5 [@media(max-height:480px)]:gap-0.5 [@media(max-width:380px)]:gap-0.5'
            : 'gap-0',
        )}
      >
        {children}
      </ol>
      <SyllableArc className="mt-1 h-2.5 w-full sm:mt-1.5 sm:h-3 [@media(max-height:480px)]:mt-0.5 [@media(max-height:480px)]:h-1.5 [@media(max-width:380px)]:mt-0.5 [@media(max-width:380px)]:h-2" />
    </li>
  );
}
