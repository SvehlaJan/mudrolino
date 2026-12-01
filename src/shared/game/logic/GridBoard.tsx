/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useRef } from 'react';
import { cn } from '../../ui';
import type { GridDir, GridPos } from './gridUtils';

const DIR_ROTATION_DEG: Record<GridDir, number> = {
  up: 0,
  right: 90,
  down: 180,
  left: 270,
};

/**
 * Crisp rounded SVG direction arrow shared across Maze and CodePath pads/strips.
 */
export function GridDirectionArrow({
  dir,
  className = 'h-6 w-6',
}: {
  dir: GridDir;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <g transform={`rotate(${DIR_ROTATION_DEG[dir]} 12 12)`}>
        <path d="M12 19V5" />
        <path d="M6.5 10.5L12 5l5.5 5.5" />
      </g>
    </svg>
  );
}

export interface GridBoardProps {
  rows: number;
  cols: number;
  label: string;
  renderCell: (pos: GridPos) => React.ReactNode;
  cellClassName?: (pos: GridPos) => string | undefined;
  cellAriaLabel?: (pos: GridPos) => string | undefined;
  cellDataTestId?: (pos: GridPos) => string | undefined;
  cellButtonDisabled?: (pos: GridPos) => boolean;
  isCellButton?: (pos: GridPos) => boolean;
  onCellTap?: (pos: GridPos) => void;
  onCellDragEnter?: (pos: GridPos) => void;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
  mirrorAxis?: boolean;
  tabIndex?: number;
  className?: string;
}

function parseCellElement(element: Element | null): GridPos | null {
  const cell = element?.closest<HTMLElement>('[data-grid-cell]');
  const coord = cell?.dataset.gridCell;
  if (!coord) return null;
  const [rStr, cStr] = coord.split('-');
  const r = Number(rStr);
  const c = Number(cStr);
  if (!Number.isInteger(r) || !Number.isInteger(c)) return null;
  return { r, c };
}

/**
 * Reusable N×M interactive grid surface supporting continuous pointer dragging
 * (`touch-none`), cell button clicks, keyboard navigation, and mirror axis lines.
 */
export function GridBoard({
  rows,
  cols,
  label,
  renderCell,
  cellClassName,
  cellAriaLabel,
  cellDataTestId,
  cellButtonDisabled,
  isCellButton,
  onCellTap,
  onCellDragEnter,
  onKeyDown,
  mirrorAxis = false,
  tabIndex,
  className,
}: GridBoardProps) {
  const activePointerIdRef = useRef<number | null>(null);
  const lastDragKeyRef = useRef<string | null>(null);
  const supportsDrag = Boolean(onCellDragEnter);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!supportsDrag) return;
      if (!event.isPrimary || event.button !== 0) return;
      const pos = parseCellElement(event.target as Element);
      if (!pos) return;
      activePointerIdRef.current = event.pointerId;
      lastDragKeyRef.current = `${pos.r}-${pos.c}`;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic Playwright events may not originate from an active OS pointer.
      }
      onCellTap?.(pos);
    },
    [onCellTap, supportsDrag],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!supportsDrag || activePointerIdRef.current !== event.pointerId) return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      const pos = parseCellElement(target);
      if (!pos) return;
      const key = `${pos.r}-${pos.c}`;
      if (key === lastDragKeyRef.current) return;
      lastDragKeyRef.current = key;
      onCellDragEnter?.(pos);
    },
    [onCellDragEnter, supportsDrag],
  );

  const clearPointerDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== event.pointerId) return;
    activePointerIdRef.current = null;
    lastDragKeyRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore if capture was already released.
    }
  }, []);

  return (
    <div
      role="grid"
      aria-label={label}
      data-testid="grid-board"
      data-grid-rows={rows}
      data-grid-cols={cols}
      tabIndex={tabIndex}
      onKeyDown={onKeyDown}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={clearPointerDrag}
      onPointerCancel={clearPointerDrag}
      style={{
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
      }}
      className={cn(
        'relative grid touch-none select-none gap-1 rounded-3xl border-2 border-border-subtle bg-white/90 p-1.5 shadow-sm sm:gap-1.5 sm:p-2.5 [@media(max-height:480px)]:gap-0.5 [@media(max-height:480px)]:p-1',
        onKeyDown && 'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus',
        className,
      )}
    >
      {mirrorAxis && (
        <div
          aria-hidden="true"
          data-testid="mirror-axis"
          className="pointer-events-none absolute inset-y-1 left-1/2 z-10 w-1.5 -translate-x-1/2 rounded-full bg-amber-400 shadow-sm ring-1 ring-amber-600/40"
        />
      )}

      {Array.from({ length: rows }, (_, r) =>
        Array.from({ length: cols }, (_, c) => {
          const pos = { r, c };
          const renderAsButton = Boolean(isCellButton?.(pos));
          const testId = cellDataTestId?.(pos);
          const ariaLabel = cellAriaLabel?.(pos);
          const customClass = cellClassName?.(pos);

          if (renderAsButton) {
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                data-grid-cell={`${r}-${c}`}
                data-testid={testId}
                aria-label={ariaLabel}
                disabled={cellButtonDisabled?.(pos)}
                onClick={() => onCellTap?.(pos)}
                className={cn(
                  'relative flex items-center justify-center rounded-xl transition-all focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus',
                  customClass,
                )}
              >
                {renderCell(pos)}
              </button>
            );
          }

          return (
            <div
              key={`${r}-${c}`}
              role="gridcell"
              data-grid-cell={`${r}-${c}`}
              data-testid={testId}
              aria-label={ariaLabel}
              onClick={!supportsDrag && onCellTap ? () => onCellTap(pos) : undefined}
              className={cn(
                'relative flex items-center justify-center rounded-xl transition-all',
                customClass,
              )}
            >
              {renderCell(pos)}
            </div>
          );
        }),
      )}
    </div>
  );
}
