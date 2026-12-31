/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useMemo, useRef } from 'react';
import { samePos, type GridDir, type GridPos } from '../../shared/game/logic/gridUtils';
import { useT } from '../../shared/hooks/useT';
import { cn } from '../../shared/ui';
import type { MazeEdge, MazePuzzle } from './mazeLogic';

const CELL = 100;
const PAD = 12;

export interface MazeBoardProps {
  puzzle: MazePuzzle;
  playerPos: GridPos;
  hasKey: boolean;
  gateUnlocked?: boolean;
  visited: ReadonlySet<string>;
  trail: readonly GridPos[];
  hintPath: readonly GridPos[];
  bumpedEdge: MazeEdge | null;
  shouldReduceMotion: boolean;
  label: string;
  onCellTap: (pos: GridPos) => void;
  onCellDragEnter: (pos: GridPos) => void;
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

function edgeSegmentCoords(edge: MazeEdge): { x1: number; y1: number; x2: number; y2: number } {
  const { r, c } = edge.from;
  switch (edge.dir) {
    case 'up':
      return { x1: PAD + c * CELL, y1: PAD + r * CELL, x2: PAD + (c + 1) * CELL, y2: PAD + r * CELL };
    case 'down':
      return { x1: PAD + c * CELL, y1: PAD + (r + 1) * CELL, x2: PAD + (c + 1) * CELL, y2: PAD + (r + 1) * CELL };
    case 'left':
      return { x1: PAD + c * CELL, y1: PAD + r * CELL, x2: PAD + c * CELL, y2: PAD + (r + 1) * CELL };
    case 'right':
      return { x1: PAD + (c + 1) * CELL, y1: PAD + r * CELL, x2: PAD + (c + 1) * CELL, y2: PAD + (r + 1) * CELL };
  }
}

function buildInternalWallPath(puzzle: MazePuzzle): string {
  const segments: string[] = [];

  // Merge contiguous horizontal runs between row r and row r + 1.
  for (let r = 0; r < puzzle.rows - 1; r += 1) {
    let runStart: number | null = null;
    for (let c = 0; c < puzzle.cols; c += 1) {
      const hasWall = puzzle.walls[r]![c]!.down;
      if (hasWall && runStart === null) {
        runStart = c;
      } else if (!hasWall && runStart !== null) {
        const y = PAD + (r + 1) * CELL;
        segments.push(`M ${PAD + runStart * CELL} ${y} L ${PAD + c * CELL} ${y}`);
        runStart = null;
      }
    }
    if (runStart !== null) {
      const y = PAD + (r + 1) * CELL;
      segments.push(`M ${PAD + runStart * CELL} ${y} L ${PAD + puzzle.cols * CELL} ${y}`);
    }
  }

  // Merge contiguous vertical runs between col c and col c + 1.
  for (let c = 0; c < puzzle.cols - 1; c += 1) {
    let runStart: number | null = null;
    for (let r = 0; r < puzzle.rows; r += 1) {
      const hasWall = puzzle.walls[r]![c]!.right;
      if (hasWall && runStart === null) {
        runStart = r;
      } else if (!hasWall && runStart !== null) {
        const x = PAD + (c + 1) * CELL;
        segments.push(`M ${x} ${PAD + runStart * CELL} L ${x} ${PAD + r * CELL}`);
        runStart = null;
      }
    }
    if (runStart !== null) {
      const x = PAD + (c + 1) * CELL;
      segments.push(`M ${x} ${PAD + runStart * CELL} L ${x} ${PAD + puzzle.rows * CELL}`);
    }
  }

  return segments.join(' ');
}

const BUMP_OFFSET_PX: Record<GridDir, { x: number; y: number }> = {
  up: { x: 0, y: -5 },
  down: { x: 0, y: 5 },
  left: { x: -5, y: 0 },
  right: { x: 5, y: 0 },
};

/**
 * Edge-wall labyrinth surface: gapless CSS Grid cells for pointer/a11y input,
 * one crisp SVG overlay for rounded wooden walls, breadcrumb trail, and wall-bump
 * highlights, plus a gliding bear layer and an edge-mounted gate medallion.
 */
export function MazeBoard({
  puzzle,
  playerPos,
  hasKey,
  gateUnlocked = hasKey,
  visited,
  trail,
  hintPath,
  bumpedEdge,
  shouldReduceMotion,
  label,
  onCellTap,
  onCellDragEnter,
  className,
}: MazeBoardProps) {
  const t = useT();
  const activePointerIdRef = useRef<number | null>(null);
  const lastDragKeyRef = useRef<string | null>(null);

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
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
      onCellTap(pos);
    },
    [onCellTap],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (activePointerIdRef.current !== event.pointerId) return;
      const target = document.elementFromPoint(event.clientX, event.clientY);
      const pos = parseCellElement(target);
      if (!pos) return;
      const key = `${pos.r}-${pos.c}`;
      if (key === lastDragKeyRef.current) return;
      lastDragKeyRef.current = key;
      onCellDragEnter(pos);
    },
    [onCellDragEnter],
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

  const totalW = puzzle.cols * CELL + PAD * 2;
  const totalH = puzzle.rows * CELL + PAD * 2;
  const insetX = `${(PAD / totalW) * 100}%`;
  const insetY = `${(PAD / totalH) * 100}%`;

  const internalWallPath = useMemo(() => buildInternalWallPath(puzzle), [puzzle]);
  const trailPoints = useMemo(() => {
    if (trail.length < 2) return null;
    return trail.map(pos => `${PAD + (pos.c + 0.5) * CELL},${PAD + (pos.r + 0.5) * CELL}`).join(' ');
  }, [trail]);

  const hintIndexMap = useMemo(
    () => new Map(hintPath.map((h, idx) => [`${h.r},${h.c}`, idx])),
    [hintPath],
  );

  const gateSegment = useMemo(
    () => (puzzle.gateEdge ? edgeSegmentCoords(puzzle.gateEdge) : null),
    [puzzle.gateEdge],
  );
  const bumpedSegment = useMemo(
    () => (bumpedEdge ? edgeSegmentCoords(bumpedEdge) : null),
    [bumpedEdge],
  );

  const iconSize =
    puzzle.rows <= 4
      ? 'text-[clamp(1.35rem,4.5vw,2.1rem)] [@media(max-height:480px)]:text-lg'
      : puzzle.rows === 5
        ? 'text-[clamp(1.15rem,3.8vw,1.8rem)] [@media(max-height:480px)]:text-base'
        : 'text-[clamp(1rem,3.3vw,1.55rem)] [@media(max-height:480px)]:text-sm';

  const bumpDelta = bumpedEdge && !shouldReduceMotion ? BUMP_OFFSET_PX[bumpedEdge.dir] : null;

  return (
    <div
      role="grid"
      aria-label={label}
      data-testid="grid-board"
      data-grid-rows={puzzle.rows}
      data-grid-cols={puzzle.cols}
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={clearPointerDrag}
      onPointerCancel={clearPointerDrag}
      className={cn(
        'relative aspect-square touch-none select-none rounded-3xl border-2 border-[#c8b39a] bg-[#ede3d2] p-2 shadow-sm sm:p-2.5 [@media(max-height:480px)]:p-1.5',
        'focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-focus',
        className,
      )}
    >
      <div className="relative h-full w-full">
        <div
          style={{
            left: insetX,
            right: insetX,
            top: insetY,
            bottom: insetY,
            gridTemplateColumns: `repeat(${puzzle.cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${puzzle.rows}, minmax(0, 1fr))`,
          }}
          className="absolute grid overflow-hidden rounded-xl bg-[#fbf7f0]"
        >
          {Array.from({ length: puzzle.rows }, (_, r) =>
            Array.from({ length: puzzle.cols }, (_, c) => {
              const pos = { r, c };
              const key = `${r},${c}`;
              const isPlayer = samePos(pos, playerPos);
              const isGoal = samePos(pos, puzzle.goal);
              const isKey = Boolean(puzzle.keyPos && !hasKey && samePos(pos, puzzle.keyPos));
              const isVisited = visited.has(key);
              const hintIdx = hintIndexMap.get(key);
              const isHint = hintIdx !== undefined;

              const testId = isPlayer
                ? 'maze-player'
                : isGoal
                  ? 'maze-goal'
                  : isKey
                    ? 'maze-key'
                    : undefined;

              const ariaLabel = isPlayer
                ? t('Medvedík')
                : isGoal
                  ? t('Cieľ')
                  : isKey
                    ? t('Kľúč')
                    : t('Chodba');

              return (
                <div
                  key={`${r}-${c}`}
                  role="gridcell"
                  data-grid-cell={`${r}-${c}`}
                  data-testid={testId}
                  aria-label={ariaLabel}
                  className={cn(
                    'relative flex items-center justify-center border-[0.5px] border-[#e6dac6]/60 transition-colors',
                    isGoal
                      ? isPlayer
                        ? 'bg-emerald-100'
                        : 'bg-emerald-50'
                      : isKey
                        ? 'bg-amber-50/90'
                        : isHint
                          ? 'bg-sky-100/70 ring-1 ring-inset ring-focus/40'
                          : isPlayer
                            ? 'bg-selected-surface/55'
                            : isVisited
                              ? 'bg-amber-50/55'
                              : undefined,
                  )}
                >
                  {isGoal && !isPlayer && (
                    <span className={cn('leading-none select-none', iconSize)} aria-hidden="true">
                      🍓
                    </span>
                  )}
                  {isKey && (
                    <span className={cn('leading-none select-none', iconSize)} aria-hidden="true">
                      🗝️
                    </span>
                  )}
                  {!isPlayer && !isGoal && !isKey && hintIdx !== undefined && (
                    <span
                      style={{ '--cue-delay': `${hintIdx * 160}ms` } as React.CSSProperties}
                      className="h-2.5 w-2.5 rounded-full bg-focus/80 motion-safe:animate-cue-wave"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            }),
          )}
        </div>

        <svg
          viewBox={`0 0 ${totalW} ${totalH}`}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
        >
          {trailPoints && (
            <polyline
              points={trailPoints}
              fill="none"
              stroke="#f59e0b"
              strokeOpacity="0.34"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Group opacity prevents semi-transparent double-dots where wall segments meet. */}
          <g
            transform="translate(0 3)"
            opacity="0.22"
            stroke="#6e523e"
            strokeWidth="15"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <rect x={PAD} y={PAD} width={puzzle.cols * CELL} height={puzzle.rows * CELL} rx="8" />
            {internalWallPath && <path d={internalWallPath} />}
          </g>

          <g
            stroke="#8d6b53"
            strokeWidth="14"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <rect x={PAD} y={PAD} width={puzzle.cols * CELL} height={puzzle.rows * CELL} rx="8" />
            {internalWallPath && <path d={internalWallPath} />}
          </g>

          <g
            opacity="0.45"
            stroke="#b08b6e"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          >
            <rect x={PAD} y={PAD} width={puzzle.cols * CELL} height={puzzle.rows * CELL} rx="8" />
            {internalWallPath && <path d={internalWallPath} />}
          </g>

          {gateSegment && !gateUnlocked && (
            <line
              x1={gateSegment.x1}
              y1={gateSegment.y1}
              x2={gateSegment.x2}
              y2={gateSegment.y2}
              stroke="#d97706"
              strokeWidth="11"
              strokeDasharray="14 10"
              strokeLinecap="round"
            />
          )}

          {bumpedSegment && (
            <line
              x1={bumpedSegment.x1}
              y1={bumpedSegment.y1}
              x2={bumpedSegment.x2}
              y2={bumpedSegment.y2}
              stroke="#f97316"
              strokeWidth="16"
              strokeLinecap="round"
            />
          )}
        </svg>

        <div
          key={puzzle.id}
          aria-hidden="true"
          style={{
            left: insetX,
            right: insetX,
            top: insetY,
            bottom: insetY,
          }}
          className="pointer-events-none absolute z-20"
        >
          <div
            style={{
              width: `${100 / puzzle.cols}%`,
              height: `${100 / puzzle.rows}%`,
              transform: `translate3d(${playerPos.c * 100}%, ${playerPos.r * 100}%, 0)`,
              transition: shouldReduceMotion ? 'none' : 'transform 140ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            className="flex items-center justify-center will-change-transform"
          >
            <span
              style={
                bumpDelta
                  ? { transform: `translate3d(${bumpDelta.x}px, ${bumpDelta.y}px, 0)` }
                  : undefined
              }
              className={cn(
                'leading-none select-none drop-shadow-sm transition-transform duration-150',
                iconSize,
              )}
            >
              🐻
            </span>
          </div>
        </div>

        {gateSegment && (
          <div
            data-testid="maze-gate"
            role="img"
            aria-label={gateUnlocked ? t('Otvorená brána') : t('Zamknutá brána')}
            style={{
              left: `${(((gateSegment.x1 + gateSegment.x2) / 2) / totalW) * 100}%`,
              top: `${(((gateSegment.y1 + gateSegment.y2) / 2) / totalH) * 100}%`,
            }}
            className={cn(
              'pointer-events-none absolute z-30 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-sm',
              'h-7 w-7 text-sm sm:h-8 sm:w-8 sm:text-base [@media(max-width:380px)]:h-6 [@media(max-width:380px)]:w-6 [@media(max-width:380px)]:text-xs [@media(max-height:480px)]:h-5 [@media(max-height:480px)]:w-5 [@media(max-height:480px)]:text-xs',
              gateUnlocked
                ? 'border border-emerald-400/80 bg-emerald-50/90'
                : 'border-2 border-amber-500 bg-amber-100',
            )}
          >
            <span
              key={gateUnlocked ? 'gate-open' : 'gate-locked'}
              className={cn('leading-none select-none', gateUnlocked && 'motion-safe:animate-cue-pop')}
              aria-hidden="true"
            >
              {gateUnlocked ? '✨' : '🔒'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
