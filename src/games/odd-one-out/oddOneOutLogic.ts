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

export type OddOneOutItem =
  | { id: string; key: string; kind: 'shape'; token: LogicToken }
  | { id: string; key: string; kind: 'emoji'; emoji: string; label: string };

export interface OddOneOutTraitCue {
  icon: string;
  token?: LogicToken;
  label: string;
}

export interface OddOneOutRound {
  difficultyTag: LogicDifficulty;
  items: OddOneOutItem[];
  oddId: string;
  groupIds: string[];
  traitCue: OddOneOutTraitCue;
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickFrom<T>(items: readonly T[], rng: () => number): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

function makeShapeItem(id: string, token: LogicToken): OddOneOutItem {
  return { id, key: serializeLogicToken(token), kind: 'shape', token };
}

function makeEmojiItem(id: string, emoji: string, label: string): OddOneOutItem {
  return { id, key: `emoji:${emoji}`, kind: 'emoji', emoji, label };
}

interface SemanticGroupSpec {
  group: Array<{ emoji: string; label: string }>;
  outliers: Array<{ emoji: string; label: string }>;
  cueIcon: string;
  cueLabel: string;
}

const EASY_SEMANTIC_SETS: readonly SemanticGroupSpec[] = [
  {
    group: [
      { emoji: '🍎', label: msg('jablko') },
      { emoji: '🍌', label: msg('banán') },
      { emoji: '🍓', label: msg('jahoda') },
      { emoji: '🍐', label: msg('hruška') },
    ],
    outliers: [
      { emoji: '🚗', label: msg('auto') },
      { emoji: '🚌', label: msg('autobus') },
      { emoji: '⚽️', label: msg('lopta') },
    ],
    cueIcon: '🍎',
    cueLabel: msg('ovocie'),
  },
  {
    group: [
      { emoji: '🚗', label: msg('auto') },
      { emoji: '🚌', label: msg('autobus') },
      { emoji: '🚂', label: msg('vláčik') },
      { emoji: '✈️', label: msg('lietadlo') },
    ],
    outliers: [
      { emoji: '🐶', label: msg('psík') },
      { emoji: '🍌', label: msg('banán') },
      { emoji: '🌸', label: msg('kvietok') },
    ],
    cueIcon: '🚗',
    cueLabel: msg('dopravné prostriedky'),
  },
  {
    group: [
      { emoji: '🐶', label: msg('psík') },
      { emoji: '🐱', label: msg('mačička') },
      { emoji: '🐮', label: msg('kravička') },
      { emoji: '🐷', label: msg('prasiatko') },
    ],
    outliers: [
      { emoji: '🏠', label: msg('domček') },
      { emoji: '🍎', label: msg('jablko') },
      { emoji: '✏️', label: msg('ceruzka') },
    ],
    cueIcon: '🐾',
    cueLabel: msg('zvieratká'),
  },
];

const MEDIUM_SEMANTIC_SETS: readonly SemanticGroupSpec[] = [
  {
    // 3 flying creatures vs 1 swimming fish (all are animals!)
    group: [
      { emoji: '🐦', label: msg('vtáčik') },
      { emoji: '🦋', label: msg('motýľ') },
      { emoji: '🐝', label: msg('včielka') },
      { emoji: '🦉', label: msg('sova') },
    ],
    outliers: [
      { emoji: '🐟', label: msg('rybka') },
      { emoji: '🐢', label: msg('korytnačka') },
      { emoji: '🐘', label: msg('slon') },
    ],
    cueIcon: '🪽',
    cueLabel: msg('lieta'),
  },
  {
    // 3 water creatures vs 1 land/forest animal
    group: [
      { emoji: '🐟', label: msg('rybka') },
      { emoji: '🐳', label: msg('veľryba') },
      { emoji: '🐙', label: msg('chobotnica') },
      { emoji: '🦀', label: msg('krab') },
    ],
    outliers: [
      { emoji: '🦊', label: msg('líška') },
      { emoji: '🐻', label: msg('medvedík') },
      { emoji: '🦅', label: msg('orol') },
    ],
    cueIcon: '🌊',
    cueLabel: msg('žije vo vode'),
  },
  {
    // 3 round foods vs 1 long/angular object
    group: [
      { emoji: '🍕', label: msg('pizza') },
      { emoji: '🍪', label: msg('koláčik') },
      { emoji: '🍊', label: msg('pomaranč') },
      { emoji: '🍩', label: msg('šiška') },
    ],
    outliers: [
      { emoji: '🔑', label: msg('kľúč') },
      { emoji: '🪥', label: msg('kefka') },
      { emoji: '📏', label: msg('pravítko') },
    ],
    cueIcon: '⭕',
    cueLabel: msg('okrúhle jedlo'),
  },
];

const HARD_SEMANTIC_SETS: readonly SemanticGroupSpec[] = [
  {
    // 3 winter items vs 1 summer item
    group: [
      { emoji: '⛄', label: msg('snehuliak') },
      { emoji: '❄️', label: msg('vločka') },
      { emoji: '🧤', label: msg('rukavice') },
      { emoji: '🛷', label: msg('sánky') },
    ],
    outliers: [
      { emoji: '🍉', label: msg('melón') },
      { emoji: '🏖️', label: msg('pláž') },
      { emoji: '🌻', label: msg('slnečnica') },
    ],
    cueIcon: '❄️',
    cueLabel: msg('zima'),
  },
  {
    // 3 night-sky / sleep items vs 1 daytime item
    group: [
      { emoji: '🌙', label: msg('mesiac') },
      { emoji: '⭐', label: msg('hviezdička') },
      { emoji: '🦉', label: msg('sova') },
      { emoji: '🛏️', label: msg('posteľ') },
    ],
    outliers: [
      { emoji: '☀️', label: msg('slnko') },
      { emoji: '🌈', label: msg('dúha') },
    ],
    cueIcon: '🌙',
    cueLabel: msg('noc'),
  },
  {
    // 3 musical instruments vs 1 tool
    group: [
      { emoji: '🎸', label: msg('gitara') },
      { emoji: '🥁', label: msg('bubon') },
      { emoji: '🎹', label: msg('klavír') },
      { emoji: '🎺', label: msg('trúbka') },
    ],
    outliers: [
      { emoji: '🔨', label: msg('kladivo') },
      { emoji: '✂️', label: msg('nožnice') },
    ],
    cueIcon: '🎵',
    cueLabel: msg('hudba'),
  },
];

const SHAPES: readonly LogicShapeKind[] = ['circle', 'square', 'triangle', 'star', 'diamond', 'heart'];

function buildFromSemanticSet(
  difficulty: LogicDifficulty,
  spec: SemanticGroupSpec,
  rng: () => number,
): OddOneOutRound {
  const chosenGroup = shuffleWithRng(spec.group, rng).slice(0, 3);
  const outlier = pickFrom(spec.outliers, rng);
  const groupItems = chosenGroup.map((entry, idx) => makeEmojiItem(`g-${idx}-${entry.emoji}`, entry.emoji, entry.label));
  const oddItem = makeEmojiItem(`odd-${outlier.emoji}`, outlier.emoji, outlier.label);

  return {
    difficultyTag: difficulty,
    items: shuffleWithRng([...groupItems, oddItem], rng),
    oddId: oddItem.id,
    groupIds: groupItems.map(i => i.id),
    traitCue: { icon: spec.cueIcon, label: spec.cueLabel },
  };
}

function buildEasyShapeRound(rng: () => number): OddOneOutRound {
  const colors = shuffleWithRng(LOGIC_COLOR_IDS, rng);
  const shapes = shuffleWithRng(SHAPES, rng);
  const baseColor = colors[0];
  const baseShape = shapes[0];
  const oddColor = colors[1];
  const oddShape = shapes[1];

  // Vary sizes slightly or show 3 distinct shapes/colors cleanly: 3 identical shape+color vs 1 different
  const sizes: Array<'sm' | 'md' | 'lg'> = ['sm', 'md', 'lg'];
  const groupItems = sizes.map((size, idx) =>
    makeShapeItem(`g-${idx}`, { shape: baseShape, color: baseColor, size }),
  );
  const oddItem = makeShapeItem('odd', { shape: oddShape, color: oddColor, size: 'lg' });

  return {
    difficultyTag: 'easy',
    items: shuffleWithRng([...groupItems, oddItem], rng),
    oddId: oddItem.id,
    groupIds: groupItems.map(i => i.id),
    traitCue: { icon: '●', token: { shape: baseShape, color: baseColor, size: 'md' }, label: msg('rovnaký tvar') },
  };
}

function buildMediumShapeRound(rng: () => number): OddOneOutRound {
  // All 4 share color (surface distractor), 3 share shape (same or diff sizes) while 1 has different shape
  const colors = shuffleWithRng(LOGIC_COLOR_IDS, rng);
  const shapes = shuffleWithRng(SHAPES, rng);
  const sharedColor = colors[0];
  const groupShape = shapes[0];
  const oddShape = shapes[1];
  const sizes: Array<'sm' | 'md' | 'lg'> = ['sm', 'md', 'lg'];

  const groupItems = sizes.map((size, idx) =>
    makeShapeItem(`g-${idx}`, { shape: groupShape, color: sharedColor, size }),
  );
  const oddItem = makeShapeItem('odd', { shape: oddShape, color: sharedColor, size: 'md' });

  return {
    difficultyTag: 'medium',
    items: shuffleWithRng([...groupItems, oddItem], rng),
    oddId: oddItem.id,
    groupIds: groupItems.map(i => i.id),
    traitCue: { icon: '◆', token: { shape: groupShape, color: sharedColor, size: 'md' }, label: msg('rovnaký tvar') },
  };
}

function buildHardShapeRound(rng: () => number): OddOneOutRound {
  const mode = Math.floor(rng() * 2);
  const colors = shuffleWithRng(LOGIC_COLOR_IDS, rng);
  const shapes = shuffleWithRng(['circle', 'square', 'triangle', 'diamond'] as const, rng);

  if (mode === 0) {
    // Dot count: 3 cards have the same number of dots (different shapes/colors), 1 card has a different dot count
    const baseDots = pickFrom([2, 3, 4] as const, rng);
    const oddDots = baseDots === 3 ? 2 : 3;
    const groupItems = [0, 1, 2].map(idx =>
      makeShapeItem(`g-${idx}`, { shape: shapes[idx], color: colors[idx], size: 'lg', dots: baseDots }),
    );
    const oddItem = makeShapeItem('odd', { shape: shapes[0], color: colors[3], size: 'lg', dots: oddDots });

    return {
      difficultyTag: 'hard',
      items: shuffleWithRng([...groupItems, oddItem], rng),
      oddId: oddItem.id,
      groupIds: groupItems.map(i => i.id),
      traitCue: { icon: String(baseDots), token: { shape: 'circle', color: colors[0], size: 'md', dots: baseDots }, label: msg('rovnaký počet bodiek') },
    };
  }

  // 4-corner family (square + diamond + rotated square) vs 3-corner triangle
  const groupTokens: LogicToken[] = [
    { shape: 'square', color: colors[0], size: 'lg', rotationDeg: 0 },
    { shape: 'diamond', color: colors[1], size: 'lg', rotationDeg: 0 },
    { shape: 'square', color: colors[2], size: 'md', rotationDeg: 45 },
  ];
  const groupItems = groupTokens.map((token, idx) => makeShapeItem(`g-${idx}`, token));
  const oddItem = makeShapeItem('odd', { shape: 'triangle', color: colors[3], size: 'lg' });

  return {
    difficultyTag: 'hard',
    items: shuffleWithRng([...groupItems, oddItem], rng),
    oddId: oddItem.id,
    groupIds: groupItems.map(i => i.id),
    traitCue: { icon: '4', token: { shape: 'square', color: colors[0], size: 'md' }, label: msg('štyri rohy') },
  };
}

export function buildOddOneOutRound(
  difficulty: LogicDifficulty,
  roundIndex: number,
  rng: () => number = Math.random,
): OddOneOutRound {
  const useSemantic = roundIndex % 2 === 0;
  if (difficulty === 'easy') {
    return useSemantic
      ? buildFromSemanticSet('easy', pickFrom(EASY_SEMANTIC_SETS, rng), rng)
      : buildEasyShapeRound(rng);
  }
  if (difficulty === 'medium') {
    return useSemantic
      ? buildFromSemanticSet('medium', pickFrom(MEDIUM_SEMANTIC_SETS, rng), rng)
      : buildMediumShapeRound(rng);
  }
  return useSemantic
    ? buildFromSemanticSet('hard', pickFrom(HARD_SEMANTIC_SETS, rng), rng)
    : buildHardShapeRound(rng);
}
