/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { RefreshCw } from 'lucide-react';
import { pwaBrand } from '../pwa/pwaConfig';
import { LOGIC_COLORS } from '../shared/game/logic/logicPalette';
import { LogicShapeToken } from '../shared/game/logic/logicShapes';
import { msg, type Translate } from '../shared/i18n';
import type { MatrixCell } from '../games/matrices/matricesLogic';
import type { MazePuzzle } from '../games/maze/mazeLogic';
import type { MirrorPuzzle } from '../games/mirror/mirrorLogic';
import type { OddOneOutItem } from '../games/odd-one-out/oddOneOutLogic';
import type { PatternItem } from '../games/patterns/patternsLogic';
import {
  type AdditionTask,
  type AssemblyTask,
  type CompareTask,
  type CompleteLetterTask,
  type CompleteSyllableTask,
  type CountingTask,
  type FirstLetterTask,
  type MatricesTask,
  type MazeTask,
  type MirrorTask,
  type OddOneOutTask,
  type PatternsTask,
  type WordsMatchTask,
  type WorksheetAnswerMode,
  type WorksheetPage,
  type WorksheetRepresentation,
  type WorksheetSlot,
  type WorksheetTask,
} from './worksheetLogic';

interface SheetContext {
  answerMode: WorksheetAnswerMode;
  representation: WorksheetRepresentation;
  t: Translate;
}

function getSlotInstruction(slot: WorksheetSlot, answerMode: WorksheetAnswerMode): string {
  const { task, representation } = slot;
  switch (task.kind) {
    case 'counting':
      return answerMode === 'write'
        ? msg('Spočítaj a napíš číslo.')
        : msg('Spočítaj a zakrúžkuj číslo.');
    case 'compare':
      return answerMode === 'write' && representation === 'numerals'
        ? msg('Doplň znamienko < alebo >.')
        : msg('Zakrúžkuj stranu, kde je viac.');
    case 'addition':
      return answerMode === 'write'
        ? msg('Spočítaj a napíš výsledok.')
        : msg('Spočítaj a zakrúžkuj výsledok.');
    case 'first-letter':
      return answerMode === 'write'
        ? msg('Napíš prvé písmeno.')
        : msg('Zakrúžkuj prvé písmeno.');
    case 'words':
      return msg('Spoj obrázok so správnym slovom.');
    case 'assembly':
      return answerMode === 'write'
        ? msg('Poskladaj slabiky a napíš slovo.')
        : msg('Poskladaj slabiky a zakrúžkuj slovo.');
    case 'complete-syllable':
      return answerMode === 'write'
        ? msg('Doplň chýbajúcu slabiku.')
        : msg('Zakrúžkuj chýbajúcu slabiku.');
    case 'complete-letter':
      if (task.answers.length === 1) {
        return answerMode === 'write'
          ? msg('Doplň chýbajúce písmeno.')
          : msg('Zakrúžkuj chýbajúce písmeno.');
      }
      return answerMode === 'write'
        ? msg('Doplň chýbajúce písmená.')
        : msg('Zakrúžkuj chýbajúce písmená.');
    case 'patterns':
      return answerMode === 'write'
        ? msg('Dokresli, čo patrí do prázdneho okienka.')
        : msg('Zakrúžkuj, čo patrí do prázdneho okienka.');
    case 'odd-one-out':
      return msg('Zakrúžkuj, čo sem nepatrí.');
    case 'matrices':
      return msg('Zakrúžkuj chýbajúci obrázok.');
    case 'maze':
      return task.puzzle.keyPos
        ? msg('Nájdi kľúč a doveď medvedíka k medu.')
        : msg('Doveď medvedíka k medu.');
    case 'mirror':
      return msg('Vyfarbi druhú polovicu ako v zrkadle.');
  }
}

type EmojiSetVariant = 'counting' | 'compare' | 'addition' | 'addition-dense';

const EMOJI_COLUMNS: Record<EmojiSetVariant, number> = {
  counting: 5,
  compare: 5,
  addition: 4,
  'addition-dense': 5,
};

function EmojiSet({ emoji, count, variant }: { emoji: string; count: number; variant: EmojiSetVariant }) {
  const variantClass = variant === 'addition-dense'
    ? 'ws-emoji-set--addition ws-emoji-set--addition-dense'
    : `ws-emoji-set--${variant}`;
  const columns = Math.max(1, Math.min(count, EMOJI_COLUMNS[variant]));
  return (
    <span
      className={`ws-emoji-set ${variantClass}`}
      style={{ '--ws-cols': columns } as React.CSSProperties}
      aria-label={String(count)}
    >
      {Array.from({ length: count }, (_, index) => <span key={index} aria-hidden="true">{emoji}</span>)}
    </span>
  );
}

function Choices({ values }: { values: readonly (string | number)[] }) {
  return (
    <span className="ws-choices">
      {values.map((value, idx) => <span key={`${value}-${idx}`} className="ws-choice">{value}</span>)}
    </span>
  );
}

function Answer({ mode, choices }: { mode: WorksheetAnswerMode; choices: readonly (string | number)[] }) {
  return mode === 'circle'
    ? <Choices values={choices} />
    : <span className="ws-write-box" data-testid="ws-write-box" />;
}

function CountingTaskView({ task, context }: { task: CountingTask; context: SheetContext }) {
  return (
    <div className="ws-stack">
      <EmojiSet emoji={task.emoji} count={task.count} variant="counting" />
      <Answer mode={context.answerMode} choices={task.choices} />
    </div>
  );
}

function CompareSide({ value, emoji, representation }: { value: number; emoji: string; representation: WorksheetRepresentation }) {
  return (
    <span className="ws-compare-side">
      {representation === 'numerals'
        ? <span className="ws-numeral ws-numeral--lg">{value}</span>
        : <EmojiSet emoji={emoji} count={value} variant="compare" />}
    </span>
  );
}

function CompareTaskView({ task, context }: { task: CompareTask; context: SheetContext }) {
  const writeSign = context.answerMode === 'write' && context.representation === 'numerals';
  return (
    <div className="ws-row-inline ws-row-inline--compare">
      <CompareSide value={task.left} emoji={task.emoji} representation={context.representation} />
      {writeSign
        ? <span className="ws-write-box ws-write-box--sign" data-testid="ws-write-box" />
        : <span className="ws-compare-divider" aria-hidden="true" />}
      <CompareSide value={task.right} emoji={task.emoji} representation={context.representation} />
    </div>
  );
}

function AdditionTaskView({ task, context }: { task: AdditionTask; context: SheetContext }) {
  const variant = Math.max(task.a, task.b) > 4 ? 'addition-dense' : 'addition';
  const addend = (value: number) => (context.representation === 'numerals'
    ? <span className="ws-numeral ws-numeral--lg">{value}</span>
    : <EmojiSet emoji={task.emoji} count={value} variant={variant} />);
  return (
    <div className="ws-row-inline ws-row-inline--addition">
      {addend(task.a)}
      <span className="ws-operator">+</span>
      {addend(task.b)}
      <span className="ws-operator">=</span>
      <Answer mode={context.answerMode} choices={task.choices} />
    </div>
  );
}

function FirstLetterTaskView({ task, context }: { task: FirstLetterTask; context: SheetContext }) {
  return (
    <div className="ws-stack">
      <span className="ws-picture" role="img" aria-label={task.word.word}>{task.word.emoji}</span>
      <Answer mode={context.answerMode} choices={task.choices} />
    </div>
  );
}

function WordTaskView({ task, context }: { task: CompleteSyllableTask | CompleteLetterTask; context: SheetContext }) {
  const isSyllable = task.kind === 'complete-syllable';
  const dense = !isSyllable && task.slots.length > 7;
  return (
    <div className="ws-word-task">
      <span className="ws-picture ws-picture--side" role="img" aria-label={task.word.word}>{task.word.emoji}</span>
      <span className="ws-word-body">
        <span className={`ws-slots${dense ? ' ws-slots--dense' : ''}`}>
          {task.slots.map((slot, index) => (
            <span
              key={index}
              className={`ws-slot${isSyllable ? ' ws-slot--syllable' : ''}${slot === null ? ' ws-slot--blank' : ''}`}
              data-testid={slot === null ? 'ws-blank' : undefined}
            >
              {slot ?? ''}
            </span>
          ))}
        </span>
        {context.answerMode === 'circle' && <Choices values={task.choices} />}
      </span>
    </div>
  );
}

function WordsMatchTaskView({ task }: { task: WordsMatchTask }) {
  return (
    <div className="ws-match-grid" style={{ '--ws-match-cols': task.pairs.length } as React.CSSProperties}>
      <div className="ws-match-row">
        {task.pairs.map((pair, idx) => (
          <div key={`${pair.audioKey}-${idx}`} className="ws-match-item">
            <span className="ws-match-emoji" role="img" aria-label={pair.word}>{pair.emoji}</span>
            <span className="ws-match-dot" aria-hidden="true" />
          </div>
        ))}
      </div>
      <div className="ws-match-space" aria-hidden="true" />
      <div className="ws-match-row">
        {task.shuffledWords.map((word, idx) => (
          <div key={`${word}-${idx}`} className="ws-match-item">
            <span className="ws-match-dot" aria-hidden="true" />
            <span className="ws-match-word">{word}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AssemblyTaskView({ task, context }: { task: AssemblyTask; context: SheetContext }) {
  return (
    <div className="ws-word-task">
      <span className="ws-picture ws-picture--side" role="img" aria-label={task.word.word}>{task.word.emoji}</span>
      <span className="ws-word-body">
        <span className="ws-syllable-tiles">
          {task.shuffledSyllables.map((syllable, idx) => (
            <span key={`${syllable}-${idx}`} className="ws-syllable-tile">{syllable}</span>
          ))}
        </span>
        {context.answerMode === 'write' ? (
          <span className="ws-slots">
            {task.correctSyllables.map((_, idx) => (
              <span
                key={idx}
                className="ws-slot ws-slot--syllable ws-slot--blank"
                data-testid="ws-write-box"
              />
            ))}
          </span>
        ) : (
          <span className="ws-choices ws-choices--words">
            {task.choices.map((choice, idx) => (
              <span key={`${choice}-${idx}`} className="ws-choice ws-choice--pill">{choice}</span>
            ))}
          </span>
        )}
      </span>
    </div>
  );
}

function LogicGlyph({ item, className }: { item: PatternItem | OddOneOutItem | MatrixCell; className: string }) {
  if (item.kind === 'shape') {
    return <LogicShapeToken token={item.token} className={className} />;
  }
  return <span className="ws-logic-emoji" aria-hidden="true">{item.emoji}</span>;
}

function PatternsTaskView({ task, context }: { task: PatternsTask; context: SheetContext }) {
  const { round } = task;
  const isWrite = context.answerMode === 'write';
  return (
    <div className="ws-stack ws-stack--tight">
      {round.referenceSequence && (
        <div className="ws-pattern-row ws-pattern-row--ref">
          <span className="ws-pattern-tag">{context.t('Rovnaký vzor:')}</span>
          {round.referenceSequence.map((item, idx) => (
            <span key={`${item.id}-${idx}`} className="ws-pattern-cell ws-pattern-cell--ref">
              <LogicGlyph item={item} className="ws-logic-svg ws-logic-svg--sm" />
            </span>
          ))}
        </div>
      )}
      <div className="ws-pattern-row">
        {round.sequence.map((item, idx) => (
          <span
            key={idx}
            className={`ws-pattern-cell${item === null ? (isWrite ? ' ws-pattern-cell--write' : ' ws-pattern-cell--blank') : ''}`}
            data-testid={item === null && isWrite ? 'ws-write-box' : undefined}
          >
            {item === null
              ? (isWrite ? '' : <span className="ws-question">?</span>)
              : <LogicGlyph item={item} className="ws-logic-svg" />}
          </span>
        ))}
      </div>
      {!isWrite && (
        <div className="ws-logic-choices">
          {round.options.map(option => (
            <span key={option.id} className="ws-logic-choice">
              <LogicGlyph item={option} className="ws-logic-svg ws-logic-svg--sm" />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function OddOneOutTaskView({ task }: { task: OddOneOutTask }) {
  return (
    <div className="ws-odd-row">
      {task.round.items.map(item => (
        <span key={item.id} className="ws-odd-item">
          <LogicGlyph item={item} className="ws-logic-svg ws-logic-svg--lg" />
        </span>
      ))}
    </div>
  );
}

function MatricesTaskView({ task }: { task: MatricesTask }) {
  const { round } = task;
  const isThree = round.size === 3;
  return (
    <div className="ws-stack ws-stack--tight">
      <div
        className={`ws-matrix-grid${isThree ? ' ws-matrix-grid--3' : ''}`}
        style={{ '--ws-matrix-size': round.size } as React.CSSProperties}
      >
        {round.cells.flatMap((row, r) => row.map((cell, c) => (
          <span
            key={`${r}-${c}`}
            className={`ws-matrix-cell${cell === null ? ' ws-matrix-cell--blank' : ''}`}
          >
            {cell === null
              ? <span className="ws-question">?</span>
              : <LogicGlyph item={cell} className={isThree ? 'ws-logic-svg ws-logic-svg--xs' : 'ws-logic-svg ws-logic-svg--sm'} />}
          </span>
        )))}
      </div>
      <div className="ws-logic-choices ws-logic-choices--compact">
        {round.options.map(option => (
          <span key={option.id} className="ws-logic-choice ws-logic-choice--sm">
            <LogicGlyph item={option} className="ws-logic-svg ws-logic-svg--xs" />
          </span>
        ))}
      </div>
    </div>
  );
}

function MazeSvg({ puzzle }: { puzzle: MazePuzzle }) {
  const cellSize = 40;
  const pad = 10;
  const width = puzzle.cols * cellSize + pad * 2;
  const height = puzzle.rows * cellSize + pad * 2;

  const walls: React.ReactNode[] = [];
  let gateLine: React.ReactNode = null;

  for (let r = 0; r < puzzle.rows; r += 1) {
    for (let c = 0; c < puzzle.cols; c += 1) {
      const cell = puzzle.walls[r][c];
      const x = pad + c * cellSize;
      const y = pad + r * cellSize;
      if (cell.up) {
        walls.push(<line key={`u-${r}-${c}`} x1={x} y1={y} x2={x + cellSize} y2={y} />);
      }
      if (cell.left) {
        walls.push(<line key={`l-${r}-${c}`} x1={x} y1={y} x2={x} y2={y + cellSize} />);
      }
      if (r === puzzle.rows - 1 && cell.down) {
        walls.push(<line key={`d-${r}-${c}`} x1={x} y1={y + cellSize} x2={x + cellSize} y2={y + cellSize} />);
      }
      if (c === puzzle.cols - 1 && cell.right) {
        walls.push(<line key={`r-${r}-${c}`} x1={x + cellSize} y1={y} x2={x + cellSize} y2={y + cellSize} />);
      }
    }
  }

  if (puzzle.gateEdge) {
    const { from, dir } = puzzle.gateEdge;
    const x = pad + from.c * cellSize;
    const y = pad + from.r * cellSize;
    let x1 = x;
    let y1 = y;
    let x2 = x;
    let y2 = y;
    if (dir === 'right') {
      x1 = x + cellSize; x2 = x + cellSize; y1 = y; y2 = y + cellSize;
    } else if (dir === 'left') {
      x1 = x; x2 = x; y1 = y; y2 = y + cellSize;
    } else if (dir === 'down') {
      x1 = x; x2 = x + cellSize; y1 = y + cellSize; y2 = y + cellSize;
    } else {
      x1 = x; x2 = x + cellSize; y1 = y; y2 = y;
    }
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    gateLine = (
      <g>
        <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#d97706" strokeWidth={5} strokeDasharray="5 4" strokeLinecap="round" />
        <text x={mx} y={my} textAnchor="middle" dominantBaseline="central" fontSize={14}>🔒</text>
      </g>
    );
  }

  const cx = (col: number) => pad + col * cellSize + cellSize / 2;
  const cy = (row: number) => pad + row * cellSize + cellSize / 2;

  return (
    <svg
      className="ws-maze-svg"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={puzzle.keyPos ? 'Bludisko s kľúčom' : 'Bludisko'}
    >
      <rect x={pad} y={pad} width={puzzle.cols * cellSize} height={puzzle.rows * cellSize} rx={6} fill="#fffbeb" />
      <g stroke="#334155" strokeWidth={4.2} strokeLinecap="round">
        {walls}
      </g>
      {gateLine}
      <text x={cx(puzzle.start.c)} y={cy(puzzle.start.r)} textAnchor="middle" dominantBaseline="central" fontSize={22}>🐻</text>
      {puzzle.keyPos && (
        <text x={cx(puzzle.keyPos.c)} y={cy(puzzle.keyPos.r)} textAnchor="middle" dominantBaseline="central" fontSize={18}>🔑</text>
      )}
      <text x={cx(puzzle.goal.c)} y={cy(puzzle.goal.r)} textAnchor="middle" dominantBaseline="central" fontSize={22}>🍯</text>
    </svg>
  );
}

function MazeTaskView({ task }: { task: MazeTask }) {
  return <MazeSvg puzzle={task.puzzle} />;
}

function MirrorSvg({ puzzle }: { puzzle: MirrorPuzzle }) {
  const cellSize = 36;
  const pad = 8;
  const halfCols = puzzle.cols / 2;
  const width = puzzle.cols * cellSize + pad * 2;
  const height = puzzle.rows * cellSize + pad * 2;
  const axisX = pad + halfCols * cellSize;

  return (
    <div className="ws-mirror-wrap">
      <svg
        className="ws-mirror-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Zrkadlová mriežka"
      >
        {puzzle.leftHalf.flatMap((row, r) => [
          ...row.map((color, c) => (
            <rect
              key={`l-${r}-${c}`}
              x={pad + c * cellSize}
              y={pad + r * cellSize}
              width={cellSize}
              height={cellSize}
              fill={color ? LOGIC_COLORS[color].fill : '#ffffff'}
              stroke="#94a3b8"
              strokeWidth={1.6}
            />
          )),
          ...Array.from({ length: halfCols }, (_, rc) => (
            <rect
              key={`r-${r}-${rc}`}
              x={axisX + rc * cellSize}
              y={pad + r * cellSize}
              width={cellSize}
              height={cellSize}
              fill="#ffffff"
              stroke="#94a3b8"
              strokeWidth={1.6}
            />
          )),
        ])}
        <line
          x1={axisX}
          y1={pad - 4}
          x2={axisX}
          y2={height - pad + 4}
          stroke="#e11d48"
          strokeWidth={4}
          strokeDasharray="6 4"
          strokeLinecap="round"
        />
      </svg>
      <div className="ws-mirror-palette" aria-hidden="true">
        {puzzle.palette.map(color => (
          <span
            key={color}
            className="ws-mirror-swatch"
            style={{ backgroundColor: LOGIC_COLORS[color].fill, borderColor: LOGIC_COLORS[color].stroke }}
          />
        ))}
      </div>
    </div>
  );
}

function MirrorTaskView({ task }: { task: MirrorTask }) {
  return <MirrorSvg puzzle={task.puzzle} />;
}

function TaskView({ task, context }: { task: WorksheetTask; context: SheetContext }) {
  switch (task.kind) {
    case 'counting':
      return <CountingTaskView task={task} context={context} />;
    case 'compare':
      return <CompareTaskView task={task} context={context} />;
    case 'addition':
      return <AdditionTaskView task={task} context={context} />;
    case 'first-letter':
      return <FirstLetterTaskView task={task} context={context} />;
    case 'complete-syllable':
    case 'complete-letter':
      return <WordTaskView task={task} context={context} />;
    case 'words':
      return <WordsMatchTaskView task={task} />;
    case 'assembly':
      return <AssemblyTaskView task={task} context={context} />;
    case 'patterns':
      return <PatternsTaskView task={task} context={context} />;
    case 'odd-one-out':
      return <OddOneOutTaskView task={task} />;
    case 'matrices':
      return <MatricesTaskView task={task} />;
    case 'maze':
      return <MazeTaskView task={task} />;
    case 'mirror':
      return <MirrorTaskView task={task} />;
  }
}

interface CardProps {
  slot: WorksheetSlot;
  taskNumber: number;
  answerMode: WorksheetAnswerMode;
  isFull: boolean;
  t: Translate;
  onRerollSlot?: (slotId: string) => void;
}

function WorksheetCard({ slot, taskNumber, answerMode, isFull, t, onRerollSlot }: CardProps) {
  const context: SheetContext = { answerMode, representation: slot.representation, t };
  return (
    <article
      className={`ws-card ws-card--${slot.task.kind}${isFull ? ' ws-card--full' : ' ws-card--square'}`}
      data-testid="worksheet-task"
      data-game={slot.gameId}
      data-slot={slot.slotId}
    >
      <div className="ws-card-head">
        <span className="ws-task-number">{taskNumber}</span>
        <h3 className="ws-card-instruction">{t(getSlotInstruction(slot, answerMode))}</h3>
        {onRerollSlot && (
          <button
            type="button"
            className="ws-reroll-btn"
            data-testid="worksheet-reroll-slot"
            aria-label={t('Vymeniť túto úlohu')}
            title={t('Vymeniť túto úlohu')}
            onClick={() => onRerollSlot(slot.slotId)}
          >
            <RefreshCw size={13} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="ws-card-body">
        <TaskView task={slot.task} context={context} />
      </div>
    </article>
  );
}

interface WorksheetSheetProps {
  page: WorksheetPage;
  answerMode: WorksheetAnswerMode;
  levelLabel: string;
  locale: string;
  t: Translate;
  onRerollSlot?: (slotId: string) => void;
}

export function WorksheetSheet({ page, answerMode, levelLabel, locale, t, onRerollSlot }: WorksheetSheetProps) {
  const numberBySlotId = new Map<string, number>();
  page.slots.forEach((slot, index) => {
    numberBySlotId.set(slot.slotId, index + 1);
  });

  const firstLetterHints = page.slots
    .filter((slot): slot is WorksheetSlot & { task: FirstLetterTask } => slot.task.kind === 'first-letter')
    .map(slot => `${numberBySlotId.get(slot.slotId)}. ${slot.task.word.word.toLocaleLowerCase(locale)}`);

  return (
    <section
      className="ws-sheet"
      data-testid="worksheet-sheet"
      data-page={page.pageNumber}
    >
      <header className="ws-head">
        <span className="ws-level-tag">{levelLabel}</span>
        <span className="ws-name">{t('Meno:')}<span className="ws-name-line" /></span>
      </header>
      <div className="ws-bands">
        {page.bands.map((band, bandIndex) => (
          band.layout === 'pair' ? (
            <div key={bandIndex} className="ws-band ws-band--pair">
              {band.slots.map(slot => (
                <WorksheetCard
                  key={slot.slotId}
                  slot={slot}
                  taskNumber={numberBySlotId.get(slot.slotId) ?? 1}
                  answerMode={answerMode}
                  isFull={false}
                  t={t}
                  onRerollSlot={onRerollSlot}
                />
              ))}
            </div>
          ) : (
            <div key={bandIndex} className="ws-band ws-band--full">
              <WorksheetCard
                slot={band.slot}
                taskNumber={numberBySlotId.get(band.slot.slotId) ?? 1}
                answerMode={answerMode}
                isFull
                t={t}
                onRerollSlot={onRerollSlot}
              />
            </div>
          )
        ))}
      </div>
      <footer className="ws-foot">
        {firstLetterHints.length > 0 && (
          <div className="ws-parent-hints" data-testid="ws-parent-hints">
            {t('Obrázky: {items}', { items: firstLetterHints.join(' · ') })}
          </div>
        )}
        <div className="ws-foot-page">
          {`${pwaBrand.appName} · ${t('Strana {current} / {total}', { current: page.pageNumber, total: page.totalPages })}`}
        </div>
      </footer>
    </section>
  );
}

interface WorksheetDocumentProps {
  pages: readonly WorksheetPage[];
  answerMode: WorksheetAnswerMode;
  levelLabel: string;
  locale: string;
  t: Translate;
  onRerollSlot?: (slotId: string) => void;
}

export function WorksheetDocument({ pages, answerMode, levelLabel, locale, t, onRerollSlot }: WorksheetDocumentProps) {
  return (
    <>
      {pages.map(page => (
        <WorksheetSheet
          key={page.pageNumber}
          page={page}
          answerMode={answerMode}
          levelLabel={levelLabel}
          locale={locale}
          t={t}
          onRerollSlot={onRerollSlot}
        />
      ))}
    </>
  );
}
