/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LogicDifficulty } from '../../shared/types';
import {
  LOGIC_COLOR_IDS,
  serializeLogicToken,
  type LogicShapeKind,
  type LogicToken,
} from '../../shared/game/logic/logicPalette';
import { msg } from '../../shared/i18n';

export type MatrixCell =
  | { id: string; key: string; kind: 'shape'; token: LogicToken }
  | { id: string; key: string; kind: 'emoji'; emoji: string; label: string };

export type MatrixMode = 'matrix-1attr' | 'matrix-2attr' | 'analogy' | 'matrix-3x3';

export interface MatrixRound {
  mode: MatrixMode;
  size: 2 | 3;
  cells: Array<Array<MatrixCell | null>>;
  correctId: string;
  options: MatrixCell[];
}

const SHAPES: readonly LogicShapeKind[] = ['circle', 'square', 'triangle', 'star', 'diamond', 'heart'];
const ROTATABLE_SHAPES: readonly LogicShapeKind[] = ['triangle', 'heart'];

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeShapeCell(id: string, token: LogicToken): MatrixCell {
  return { id, key: serializeLogicToken(token), kind: 'shape', token };
}

function makeEmojiCell(id: string, emoji: string, label: string): MatrixCell {
  return { id, key: `emoji:${emoji}`, kind: 'emoji', emoji, label };
}

function buildOptions(
  correct: MatrixCell,
  candidates: MatrixCell[],
  optionCount: number,
  rng: () => number,
): MatrixCell[] {
  const chosen: MatrixCell[] = [correct];
  const seen = new Set<string>([correct.key]);
  for (const candidate of candidates) {
    if (!seen.has(candidate.key) && chosen.length < optionCount) {
      seen.add(candidate.key);
      chosen.push(candidate);
    }
  }
  return shuffleWithRng(chosen, rng);
}

interface AnalogySpec {
  a: { emoji: string; label: string };
  b: { emoji: string; label: string };
  c: { emoji: string; label: string };
  d: { emoji: string; label: string };
  distractors: Array<{ emoji: string; label: string }>;
}

const ANALOGIES: readonly AnalogySpec[] = [
  {
    // Animal -> home
    a: { emoji: '🐦', label: msg('vtáčik') },
    b: { emoji: '🪺', label: msg('hniezdo') },
    c: { emoji: '🐟', label: msg('rybka') },
    d: { emoji: '🌊', label: msg('voda') },
    distractors: [
      { emoji: '🌳', label: msg('strom') },
      { emoji: '🍎', label: msg('jablko') },
      { emoji: '🚗', label: msg('auto') },
    ],
  },
  {
    // Weather -> item
    a: { emoji: '🌧️', label: msg('dážď') },
    b: { emoji: '☂️', label: msg('dáždnik') },
    c: { emoji: '❄️', label: msg('sneh') },
    d: { emoji: '⛄', label: msg('snehuliak') },
    distractors: [
      { emoji: '🌻', label: msg('slnečnica') },
      { emoji: '🍉', label: msg('melón') },
      { emoji: '🚲', label: msg('bicykel') },
    ],
  },
  {
    // Object -> tool/partner
    a: { emoji: '🔑', label: msg('kľúč') },
    b: { emoji: '🔒', label: msg('zámok') },
    c: { emoji: '✏️', label: msg('ceruzka') },
    d: { emoji: '📖', label: msg('zošit') },
    distractors: [
      { emoji: '🍌', label: msg('banán') },
      { emoji: '🐸', label: msg('žaba') },
      { emoji: '⚽️', label: msg('lopta') },
    ],
  },
  {
    // Baby/seed -> grown
    a: { emoji: '🌱', label: msg('výhonok') },
    b: { emoji: '🌳', label: msg('strom') },
    c: { emoji: '🐣', label: msg('kuriatko') },
    d: { emoji: '🐔', label: msg('sliepka') },
    distractors: [
      { emoji: '🚌', label: msg('autobus') },
      { emoji: '🍪', label: msg('koláčik') },
      { emoji: '🌙', label: msg('mesiac') },
    ],
  },
];

function buildEasyRound(rng: () => number): MatrixRound {
  const colors = shuffleWithRng(LOGIC_COLOR_IDS, rng);
  const shapes = shuffleWithRng(SHAPES, rng);
  const varyColorByRow = rng() < 0.65;

  const t00: LogicToken = varyColorByRow
    ? { shape: shapes[0], color: colors[0], size: 'lg' }
    : { shape: shapes[0], color: colors[0], size: 'sm' };
  const t01: LogicToken = varyColorByRow
    ? { shape: shapes[1], color: colors[0], size: 'lg' }
    : { shape: shapes[1], color: colors[0], size: 'sm' };
  const t10: LogicToken = varyColorByRow
    ? { shape: shapes[0], color: colors[1], size: 'lg' }
    : { shape: shapes[0], color: colors[0], size: 'lg' };
  const target: LogicToken = varyColorByRow
    ? { shape: shapes[1], color: colors[1], size: 'lg' }
    : { shape: shapes[1], color: colors[0], size: 'lg' };

  const correct = makeShapeCell('correct', target);
  const distractors: MatrixCell[] = [
    makeShapeCell('d1', { shape: shapes[0], color: colors[1], size: target.size }),
    makeShapeCell('d2', { shape: shapes[1], color: colors[2], size: varyColorByRow ? 'lg' : 'sm' }),
    makeShapeCell('d3', { shape: shapes[2], color: colors[1], size: 'lg' }),
    makeShapeCell('d4', { shape: shapes[1], color: colors[0], size: varyColorByRow ? 'lg' : 'sm' }),
  ];

  return {
    mode: 'matrix-1attr',
    size: 2,
    cells: [
      [makeShapeCell('c00', t00), makeShapeCell('c01', t01)],
      [makeShapeCell('c10', t10), null],
    ],
    correctId: correct.id,
    options: buildOptions(correct, distractors, 3, rng),
  };
}

function buildMediumRound(roundIndex: number, rng: () => number): MatrixRound {
  if (roundIndex % 2 === 1) {
    const spec = ANALOGIES[Math.floor(rng() * ANALOGIES.length) % ANALOGIES.length];
    const correct = makeEmojiCell('correct', spec.d.emoji, spec.d.label);
    const distractors = spec.distractors.map((entry, idx) =>
      makeEmojiCell(`d-${idx}`, entry.emoji, entry.label),
    );
    return {
      mode: 'analogy',
      size: 2,
      cells: [
        [makeEmojiCell('a', spec.a.emoji, spec.a.label), makeEmojiCell('b', spec.b.emoji, spec.b.label)],
        [makeEmojiCell('c', spec.c.emoji, spec.c.label), null],
      ],
      correctId: correct.id,
      options: buildOptions(correct, distractors, 4, rng),
    };
  }

  // 2 simultaneous attributes: row = color, column = shape + size
  const colors = shuffleWithRng(LOGIC_COLOR_IDS, rng);
  const shapes = shuffleWithRng(SHAPES, rng);
  const t00: LogicToken = { shape: shapes[0], color: colors[0], size: 'sm' };
  const t01: LogicToken = { shape: shapes[1], color: colors[0], size: 'lg' };
  const t10: LogicToken = { shape: shapes[0], color: colors[1], size: 'sm' };
  const target: LogicToken = { shape: shapes[1], color: colors[1], size: 'lg' };

  const correct = makeShapeCell('correct', target);
  const distractors: MatrixCell[] = [
    makeShapeCell('d1', { shape: shapes[1], color: colors[1], size: 'sm' }),
    makeShapeCell('d2', { shape: shapes[1], color: colors[0], size: 'lg' }),
    makeShapeCell('d3', { shape: shapes[0], color: colors[1], size: 'lg' }),
    makeShapeCell('d4', { shape: shapes[2], color: colors[1], size: 'lg' }),
  ];

  return {
    mode: 'matrix-2attr',
    size: 2,
    cells: [
      [makeShapeCell('c00', t00), makeShapeCell('c01', t01)],
      [makeShapeCell('c10', t10), null],
    ],
    correctId: correct.id,
    options: buildOptions(correct, distractors, 4, rng),
  };
}

function buildHardRound(roundIndex: number, rng: () => number): MatrixRound {
  const variant = roundIndex % 3;
  const colors = shuffleWithRng(LOGIC_COLOR_IDS, rng).slice(0, 3);
  const shapes = shuffleWithRng(SHAPES, rng).slice(0, 3);

  const tokens: LogicToken[][] = [];

  if (variant === 0) {
    // 3x3 Latin square of shapes and colors
    for (let r = 0; r < 3; r += 1) {
      tokens.push([0, 1, 2].map(c => ({
        shape: shapes[(r + c) % 3],
        color: colors[(r + 2 * c) % 3],
        size: 'lg',
      })));
    }
  } else if (variant === 1) {
    // Row = shape, Col = dots 1 -> 2 -> 3
    for (let r = 0; r < 3; r += 1) {
      tokens.push([0, 1, 2].map(c => ({
        shape: shapes[r],
        color: colors[r],
        size: 'lg',
        dots: c + 1,
      })));
    }
  } else {
    // Row = asymmetric shape + color, Col = 0 -> 90 -> 180 rotation
    const rotShapes = shuffleWithRng(ROTATABLE_SHAPES, rng);
    const angles = [0, 90, 180];
    for (let r = 0; r < 3; r += 1) {
      tokens.push([0, 1, 2].map(c => ({
        shape: rotShapes[r % rotShapes.length],
        color: colors[r],
        size: 'lg',
        rotationDeg: angles[c],
      })));
    }
  }

  const target = tokens[2][2];
  const correct = makeShapeCell('correct', target);

  const cells: Array<Array<MatrixCell | null>> = tokens.map((row, r) =>
    row.map((token, c) => (r === 2 && c === 2 ? null : makeShapeCell(`c${r}${c}`, token))),
  );

  const distractorTokens: LogicToken[] = [
    { ...target, color: colors[0] === target.color ? colors[1] : colors[0] },
    { ...target, shape: shapes[0] === target.shape ? shapes[1] : shapes[0] },
    variant === 1
      ? { ...target, dots: 2 }
      : variant === 2
        ? { ...target, rotationDeg: 90 }
        : { ...target, shape: shapes[1], color: colors[2] },
    { ...target, shape: shapes[2], color: colors[0], dots: target.dots ? 1 : undefined },
    { ...target, color: LOGIC_COLOR_IDS[4] },
  ];

  const distractors = distractorTokens.map((token, idx) => makeShapeCell(`d-${idx}`, token));

  return {
    mode: 'matrix-3x3',
    size: 3,
    cells,
    correctId: correct.id,
    options: buildOptions(correct, distractors, 4, rng),
  };
}

export function buildMatrixRound(
  difficulty: LogicDifficulty,
  roundIndex: number,
  rng: () => number = Math.random,
): MatrixRound {
  if (difficulty === 'easy') return buildEasyRound(rng);
  if (difficulty === 'medium') return buildMediumRound(roundIndex, rng);
  return buildHardRound(roundIndex, rng);
}
