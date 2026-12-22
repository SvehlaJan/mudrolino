/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AudioPhraseKey, LogicDifficulty } from '../../shared/types';
import { createSeededRng } from '../../shared/game/logic/gridUtils';
import { msg } from '../../shared/i18n';

export type SequenceMode = 'seriation' | 'story';
export type SeriationFamily = 'tree' | 'tower' | 'star' | 'dots' | 'bear';

export interface SequenceItem {
  id: string;
  label: string;
  seriation?: {
    family: SeriationFamily;
    level: number;
    total: number;
  };
  emoji?: string;
}

export interface SequenceRound {
  id: string;
  mode: SequenceMode;
  promptKey: Extract<AudioPhraseKey, 'sequenceSizePrompt' | 'sequenceStoryPrompt'>;
  promptText: string;
  items: SequenceItem[];
  correctOrder: string[];
  shuffledTray: SequenceItem[];
}

export interface SequenceBoardState {
  correctOrder: string[];
  trayOrder: string[];
  slots: Array<string | null>;
  lockedSlots: boolean[];
  trayIds: string[];
}

export interface SequenceEvaluateResult {
  status: 'incomplete' | 'partial-retry' | 'solved';
  board: SequenceBoardState;
  returnedCount: number;
}

const SIZE_PROMPT = msg('Zoraď od najmenšieho po najväčší!');
const STORY_PROMPT = msg('Zoraď, ako to ide po sebe!');

const SERIATION_FAMILIES: readonly { family: SeriationFamily; name: string }[] = [
  { family: 'tree', name: msg('stromček') },
  { family: 'tower', name: msg('veža') },
  { family: 'star', name: msg('hviezdička') },
  { family: 'dots', name: msg('bodky') },
  { family: 'bear', name: msg('medvedík') },
];

const STORIES_3: readonly (readonly { emoji: string; label: string }[])[] = [
  [
    { emoji: '🌱', label: msg('semienko') },
    { emoji: '🌿', label: msg('rastlinka') },
    { emoji: '🌸', label: msg('kvietok') },
  ],
  [
    { emoji: '🥚', label: msg('vajíčko') },
    { emoji: '🐣', label: msg('kuriatko') },
    { emoji: '🐔', label: msg('sliepočka') },
  ],
  [
    { emoji: '🥣', label: msg('cesto') },
    { emoji: '🥐', label: msg('pečenie') },
    { emoji: '🍰', label: msg('torta') },
  ],
];

const STORIES_4: readonly (readonly { emoji: string; label: string }[])[] = [
  [
    { emoji: '🌰', label: msg('semienko') },
    { emoji: '🌱', label: msg('výhonok') },
    { emoji: '🌷', label: msg('púčik') },
    { emoji: '🌸', label: msg('kvet') },
  ],
  [
    { emoji: '☁️', label: msg('obláčik') },
    { emoji: '🌧️', label: msg('dážď') },
    { emoji: '💧', label: msg('mláka') },
    { emoji: '🌈', label: msg('dúha') },
  ],
  [
    { emoji: '🥚', label: msg('vajíčko') },
    { emoji: '🐣', label: msg('liahnutie') },
    { emoji: '🐥', label: msg('kuriatko') },
    { emoji: '🐓', label: msg('sliepka') },
  ],
  [
    { emoji: '🥣', label: msg('miska') },
    { emoji: '🥖', label: msg('bochník') },
    { emoji: '🎂', label: msg('torta') },
    { emoji: '🍽️', label: msg('prázdny tanier') },
  ],
];

function shuffleNotSolved<T extends { id: string }>(items: readonly T[], rng: () => number): T[] {
  const solvedKey = items.map(i => i.id).join('|');
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const next = [...items];
    for (let i = next.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      [next[i], next[j]] = [next[j]!, next[i]!];
    }
    if (next.map(i => i.id).join('|') !== solvedKey) {
      return next;
    }
  }
  return [...items.slice(1), items[0]!];
}

export function buildSequenceRound(
  difficulty: LogicDifficulty,
  roundIndex: number,
  seedOffset = 0,
): SequenceRound {
  const rng = createSeededRng((roundIndex + 1) * 6997 + seedOffset * 181 + difficulty.length * 433);

  const useStory =
    difficulty === 'medium'
      ? (roundIndex + seedOffset) % 2 === 1
      : difficulty === 'hard'
        ? (roundIndex + seedOffset) % 2 === 1
        : false;

  if (!useStory) {
    const count = difficulty === 'easy' ? 3 : difficulty === 'medium' ? 4 : 5;
    const fam = SERIATION_FAMILIES[(roundIndex + seedOffset) % SERIATION_FAMILIES.length]!;
    const items: SequenceItem[] = Array.from({ length: count }, (_, idx) => ({
      id: `ser-${fam.family}-${idx + 1}`,
      label: fam.name,
      seriation: {
        family: fam.family,
        level: idx + 1,
        total: count,
      },
    }));
    return {
      id: `sequence-${difficulty}-ser-${roundIndex}-${seedOffset}`,
      mode: 'seriation',
      promptKey: 'sequenceSizePrompt',
      promptText: SIZE_PROMPT,
      items,
      correctOrder: items.map(i => i.id),
      shuffledTray: shuffleNotSolved(items, rng),
    };
  }

  const storyPool = difficulty === 'medium' ? STORIES_3 : STORIES_4;
  const template = storyPool[(roundIndex + seedOffset) % storyPool.length]!;
  const items: SequenceItem[] = template.map((step, idx) => ({
    id: `story-${idx}-${step.emoji}`,
    label: step.label,
    emoji: step.emoji,
  }));

  return {
    id: `sequence-${difficulty}-story-${roundIndex}-${seedOffset}`,
    mode: 'story',
    promptKey: 'sequenceStoryPrompt',
    promptText: STORY_PROMPT,
    items,
    correctOrder: items.map(i => i.id),
    shuffledTray: shuffleNotSolved(items, rng),
  };
}

function orderTrayIds(trayOrder: readonly string[], ids: readonly string[]): string[] {
  const present = new Set(ids);
  return trayOrder.filter(id => present.has(id));
}

export function createSequenceBoard(round: SequenceRound): SequenceBoardState {
  const trayOrder = round.shuffledTray.map(i => i.id);
  return {
    correctOrder: round.correctOrder,
    trayOrder,
    slots: round.correctOrder.map(() => null),
    lockedSlots: round.correctOrder.map(() => false),
    trayIds: [...trayOrder],
  };
}

export function placeSequenceTile(
  board: SequenceBoardState,
  tileId: string,
  targetSlotIndex?: number,
): SequenceBoardState {
  if (!board.trayIds.includes(tileId)) return board;
  const idx =
    targetSlotIndex !== undefined
      ? targetSlotIndex
      : board.slots.findIndex(slot => slot === null);
  if (idx < 0 || idx >= board.slots.length) return board;
  if (board.lockedSlots[idx] || board.slots[idx] !== null) return board;

  const nextSlots = [...board.slots];
  nextSlots[idx] = tileId;
  return {
    ...board,
    slots: nextSlots,
    trayIds: board.trayIds.filter(id => id !== tileId),
  };
}

export function returnSequenceSlot(board: SequenceBoardState, slotIndex: number): SequenceBoardState {
  if (slotIndex < 0 || slotIndex >= board.slots.length) return board;
  if (board.lockedSlots[slotIndex]) return board;
  const tileId = board.slots[slotIndex];
  if (!tileId) return board;

  const nextSlots = [...board.slots];
  nextSlots[slotIndex] = null;
  return {
    ...board,
    slots: nextSlots,
    trayIds: orderTrayIds(board.trayOrder, [...board.trayIds, tileId]),
  };
}

export function evaluateSequenceBoard(board: SequenceBoardState): SequenceEvaluateResult {
  if (board.slots.some(slot => slot === null)) {
    return { status: 'incomplete', board, returnedCount: 0 };
  }

  const nextSlots = [...board.slots];
  const nextLocked = [...board.lockedSlots];
  const returned: string[] = [];

  for (let i = 0; i < board.correctOrder.length; i += 1) {
    if (nextSlots[i] === board.correctOrder[i]) {
      nextLocked[i] = true;
    } else {
      if (nextSlots[i]) returned.push(nextSlots[i]!);
      nextSlots[i] = null;
      nextLocked[i] = false;
    }
  }

  if (returned.length === 0) {
    return {
      status: 'solved',
      board: {
        ...board,
        slots: nextSlots,
        lockedSlots: nextLocked,
      },
      returnedCount: 0,
    };
  }

  return {
    status: 'partial-retry',
    board: {
      ...board,
      slots: nextSlots,
      lockedSlots: nextLocked,
      trayIds: orderTrayIds(board.trayOrder, [...board.trayIds, ...returned]),
    },
    returnedCount: returned.length,
  };
}
