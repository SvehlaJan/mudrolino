/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { LogicDifficulty } from '../../shared/types';
import {
  LOGIC_COLOR_IDS,
  LOGIC_COLORS,
  LOGIC_SHAPE_LABELS,
  serializeLogicToken,
  type LogicShapeKind,
  type LogicToken,
} from '../../shared/game/logic/logicPalette';
import { msg } from '../../shared/i18n';

export type PatternItem =
  | { id: string; key: string; kind: 'shape'; token: LogicToken; label: string }
  | { id: string; key: string; kind: 'emoji'; emoji: string; label: string };

export type PatternRuleTag = 'ABAB' | 'AABB' | 'AAB' | 'ABB' | 'ABC' | 'transfer' | 'growing';

export interface PatternRound {
  ruleTag: PatternRuleTag;
  sequence: Array<PatternItem | null>;
  referenceSequence?: PatternItem[];
  missingIndex: number;
  unitLength: number;
  twinIndex: number;
  correctId: string;
  options: PatternItem[];
}

const EMOJI_POOL: Array<{ emoji: string; label: string }> = [
  { emoji: '🍎', label: msg('jablko') },
  { emoji: '🍌', label: msg('banán') },
  { emoji: '🚗', label: msg('auto') },
  { emoji: '🚌', label: msg('autobus') },
  { emoji: '⭐', label: msg('hviezdička') },
  { emoji: '🌙', label: msg('mesiac') },
  { emoji: '🐸', label: msg('žaba') },
  { emoji: '🦉', label: msg('sova') },
];

const SHAPES: readonly LogicShapeKind[] = ['circle', 'square', 'triangle', 'star', 'diamond', 'heart'];

function pickFrom<T>(pool: readonly T[], rng: () => number): T {
  return pool[Math.floor(rng() * pool.length) % pool.length];
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function makeShapePool(rng: () => number): PatternItem[] {
  const shapes = shuffleWithRng(SHAPES, rng);
  const colors = shuffleWithRng(LOGIC_COLOR_IDS, rng);
  const items: PatternItem[] = [];
  for (let i = 0; i < shapes.length; i += 1) {
    const shape = shapes[i];
    const color = colors[i % colors.length];
    const token: LogicToken = { shape, color, size: 'lg' };
    items.push({
      id: `shape-${shape}-${color}`,
      key: serializeLogicToken(token),
      kind: 'shape',
      token,
      label: `${LOGIC_COLORS[color].label} ${LOGIC_SHAPE_LABELS[shape]}`,
    });
  }
  return items;
}

function makeEmojiPool(rng: () => number): PatternItem[] {
  return shuffleWithRng(EMOJI_POOL, rng).map((entry, idx) => ({
    id: `emoji-${idx}-${entry.emoji}`,
    key: `emoji:${entry.emoji}`,
    kind: 'emoji',
    emoji: entry.emoji,
    label: entry.label,
  }));
}

function makeDotToken(dots: number, colorIndex: number, shape: LogicShapeKind): PatternItem {
  const color = LOGIC_COLOR_IDS[colorIndex % LOGIC_COLOR_IDS.length];
  const token: LogicToken = { shape, color, size: 'lg', dots };
  return {
    id: `dots-${dots}-${shape}-${color}`,
    key: serializeLogicToken(token),
    kind: 'shape',
    token,
    label: `${dots}`,
  };
}

function buildOptions(
  correct: PatternItem,
  distractors: PatternItem[],
  optionCount: number,
  rng: () => number,
): PatternItem[] {
  const chosen: PatternItem[] = [correct];
  const seen = new Set<string>([correct.key]);
  for (const candidate of distractors) {
    if (!seen.has(candidate.key) && chosen.length < optionCount) {
      seen.add(candidate.key);
      chosen.push(candidate);
    }
  }
  return shuffleWithRng(chosen, rng);
}

function findTwinIndex(fullLength: number, missingIndex: number, unitLength: number): number {
  for (let i = 0; i < fullLength; i += 1) {
    if (i !== missingIndex && i % unitLength === missingIndex % unitLength) {
      return i;
    }
  }
  return 0;
}

function buildGrowingRound(rng: () => number): PatternRound {
  const shape = pickFrom(['circle', 'square', 'diamond'] as const, rng);
  const colorIdx = Math.floor(rng() * LOGIC_COLOR_IDS.length);
  const ascending = rng() > 0.35;
  const counts = ascending ? [1, 2, 3, 4] : [4, 3, 2, 1];
  const full = counts.map(dots => makeDotToken(dots, colorIdx, shape));
  const missingIndex = 3;
  const correct = full[missingIndex];
  const distractors = [1, 2, 3, 4]
    .filter(d => d !== counts[missingIndex])
    .map(d => makeDotToken(d, colorIdx, shape));
  // Also ensure a different-color distractor of the same dot count for harder visual check
  distractors.push(makeDotToken(counts[missingIndex], colorIdx + 1, shape));

  return {
    ruleTag: 'growing',
    sequence: [...full.slice(0, missingIndex), null],
    missingIndex,
    unitLength: 1,
    twinIndex: missingIndex - 1,
    correctId: correct.id,
    options: buildOptions(correct, distractors, 4, rng),
  };
}

export function buildPatternRound(
  difficulty: LogicDifficulty,
  roundIndex: number,
  rng: () => number = Math.random,
): PatternRound {
  if (difficulty === 'hard' && roundIndex % 2 === 1) {
    return buildGrowingRound(rng);
  }

  const useEmoji = roundIndex % 2 === 0;
  const pool = useEmoji ? makeEmojiPool(rng) : makeShapePool(rng);
  const altPool = useEmoji ? makeShapePool(rng) : makeEmojiPool(rng);

  if (difficulty === 'easy') {
    const ruleTag: PatternRuleTag = rng() < 0.65 ? 'ABAB' : 'AABB';
    const [a, b, c] = pool;
    const unit = ruleTag === 'ABAB' ? [a, b] : [a, a, b, b];
    const full = ruleTag === 'ABAB' ? [a, b, a, b, a, b] : [a, a, b, b, a, a];
    const missingIndex = full.length - 1;
    const correct = full[missingIndex];
    const sequence = full.map((item, idx) => (idx === missingIndex ? null : item));
    return {
      ruleTag,
      sequence,
      missingIndex,
      unitLength: unit.length,
      twinIndex: findTwinIndex(full.length, missingIndex, unit.length),
      correctId: correct.id,
      options: buildOptions(correct, [a, b, c, ...altPool].filter(i => i.key !== correct.key), 3, rng),
    };
  }

  if (difficulty === 'medium') {
    const tags: PatternRuleTag[] = ['AAB', 'ABB', 'ABC'];
    const ruleTag = tags[Math.floor(rng() * tags.length) % tags.length];
    const [a, b, c, d] = pool;
    const unit = ruleTag === 'AAB' ? [a, a, b] : ruleTag === 'ABB' ? [a, b, b] : [a, b, c];
    const full = [...unit, ...unit];
    const allowMiddle = roundIndex % 2 === 1 || rng() < 0.5;
    const missingIndex = allowMiddle ? 3 + Math.floor(rng() * 2) : full.length - 1;
    const correct = full[missingIndex];
    const sequence = full.map((item, idx) => (idx === missingIndex ? null : item));
    return {
      ruleTag,
      sequence,
      missingIndex,
      unitLength: unit.length,
      twinIndex: findTwinIndex(full.length, missingIndex, unit.length),
      correctId: correct.id,
      options: buildOptions(correct, [a, b, c, d, ...altPool].filter(i => i.key !== correct.key), 4, rng),
    };
  }

  // hard (even roundIndex): pattern transfer / abstraction — match the top reference structure with new symbols
  const structure = pickFrom(['AAB', 'ABB', 'ABC'] as const, rng);
  const [ra, rb, rc] = altPool;
  const refUnit = structure === 'AAB' ? [ra, ra, rb] : structure === 'ABB' ? [ra, rb, rb] : [ra, rb, rc];
  const referenceSequence = [...refUnit, ...refUnit];

  const [a, b, c, d] = pool;
  const targetUnit = structure === 'AAB' ? [a, a, b] : structure === 'ABB' ? [a, b, b] : [a, b, c];
  const full = [...targetUnit, ...targetUnit];
  const missingIndex = 4 + Math.floor(rng() * 2); // slot 4 or 5
  const correct = full[missingIndex];
  const sequence = full.map((item, idx) => (idx === missingIndex ? null : item));

  return {
    ruleTag: 'transfer',
    referenceSequence,
    sequence,
    missingIndex,
    unitLength: targetUnit.length,
    twinIndex: findTwinIndex(full.length, missingIndex, targetUnit.length),
    correctId: correct.id,
    options: buildOptions(correct, [a, b, c, d, ...altPool].filter(i => i.key !== correct.key), 4, rng),
  };
}
