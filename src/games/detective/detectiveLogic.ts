/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { AudioPhraseKey, LogicDifficulty } from '../../shared/types';
import { createSeededRng } from '../../shared/game/logic/gridUtils';
import { LOGIC_COLORS, type LogicColorId } from '../../shared/game/logic/logicPalette';
import { msg } from '../../shared/i18n';

export type SuspectSpecies = 'bear' | 'bunny' | 'cat';
export type SuspectColor = Extract<LogicColorId, 'blue' | 'amber' | 'teal' | 'berry'>;

export interface DetectiveSuspect {
  id: string;
  species: SuspectSpecies;
  color: SuspectColor;
  hasHat: boolean;
  hasGlasses: boolean;
}

export type DetectiveClueTrait = 'species' | 'color' | 'hat' | 'glasses';

export interface DetectiveClue {
  id: string;
  trait: DetectiveClueTrait;
  value: string | boolean;
  negated: boolean;
  emoji: string;
  swatchColor?: SuspectColor;
  label: string;
  clause: string;
  audioKey: AudioPhraseKey;
}

export interface DetectiveRound {
  id: string;
  suspects: DetectiveSuspect[];
  clues: DetectiveClue[];
  correctId: string;
}

const SPECIES_LIST: readonly SuspectSpecies[] = ['bear', 'bunny', 'cat'];
const COLOR_LIST: readonly SuspectColor[] = ['blue', 'amber', 'teal', 'berry'];

export const ALL_DETECTIVE_SUSPECTS: readonly DetectiveSuspect[] = SPECIES_LIST.flatMap(species =>
  COLOR_LIST.flatMap(color =>
    [false, true].flatMap(hasHat =>
      [false, true].map(hasGlasses => ({
        id: `${species}-${color}-${hasHat ? 'hat' : 'nohat'}-${hasGlasses ? 'glasses' : 'noglasses'}`,
        species,
        color,
        hasHat,
        hasGlasses,
      })),
    ),
  ),
);

export function serializeSuspectTraits(suspect: DetectiveSuspect): string {
  return `${suspect.species}:${suspect.color}:${suspect.hasHat}:${suspect.hasGlasses}`;
}

export function describeSuspectParts(suspect: DetectiveSuspect): {
  speciesLabel: string;
  colorLabel: string;
  hatLabel: string | null;
  glassesLabel: string | null;
} {
  const speciesLabel =
    suspect.species === 'bear'
      ? msg('medvedík')
      : suspect.species === 'bunny'
        ? msg('zajačik')
        : msg('mačička');
  return {
    speciesLabel,
    colorLabel: LOGIC_COLORS[suspect.color].label,
    hatLabel: suspect.hasHat ? msg('klobúk') : null,
    glassesLabel: suspect.hasGlasses ? msg('okuliare') : null,
  };
}

export function matchesDetectiveClue(suspect: DetectiveSuspect, clue: DetectiveClue): boolean {
  let raw = false;
  if (clue.trait === 'species') raw = suspect.species === clue.value;
  else if (clue.trait === 'color') raw = suspect.color === clue.value;
  else if (clue.trait === 'hat') raw = suspect.hasHat === clue.value;
  else raw = suspect.hasGlasses === clue.value;
  return clue.negated ? !raw : raw;
}

export function matchesAllDetectiveClues(suspect: DetectiveSuspect, clues: readonly DetectiveClue[]): boolean {
  return clues.every(clue => matchesDetectiveClue(suspect, clue));
}

const INSTRUCTION_TEMPLATE = msg('Nájdi toho, kto {clue}!');
const CONJUNCTION_AND = msg('a');

export function formatDetectiveInstruction(
  clues: readonly DetectiveClue[],
  translate: (key: string, params?: Record<string, string | number>) => string,
): string {
  const parts = clues.map(clue => translate(clue.clause));
  const joined =
    parts.length <= 1
      ? (parts[0] ?? '')
      : `${parts.slice(0, -1).join(', ')} ${translate(CONJUNCTION_AND)} ${parts[parts.length - 1]}`;
  return translate(INSTRUCTION_TEMPLATE, { clue: joined });
}

function makeClue(trait: DetectiveClueTrait, value: string | boolean, negated: boolean): DetectiveClue {
  if (trait === 'hat') {
    return {
      id: `hat-${negated ? 'no' : 'yes'}`,
      trait,
      value: true,
      negated,
      emoji: '🎩',
      label: negated ? msg('Nemá klobúk') : msg('Má klobúk'),
      clause: negated ? msg('nemá klobúk') : msg('má klobúk'),
      audioKey: negated ? 'clueNoHat' : 'clueHasHat',
    };
  }
  if (trait === 'glasses') {
    return {
      id: `glasses-${negated ? 'no' : 'yes'}`,
      trait,
      value: true,
      negated,
      emoji: '👓',
      label: negated ? msg('Nemá okuliare') : msg('Má okuliare'),
      clause: negated ? msg('nemá okuliare') : msg('má okuliare'),
      audioKey: negated ? 'clueNoGlasses' : 'clueHasGlasses',
    };
  }
  if (trait === 'species') {
    const sp = value as SuspectSpecies;
    const map: Record<
      SuspectSpecies,
      {
        emoji: string;
        pos: string;
        neg: string;
        posClause: string;
        negClause: string;
        posKey: AudioPhraseKey;
        negKey: AudioPhraseKey;
      }
    > = {
      bear: {
        emoji: '🐻',
        pos: msg('Je to medvedík'),
        neg: msg('Nie je to medvedík'),
        posClause: msg('je medvedík'),
        negClause: msg('nie je medvedík'),
        posKey: 'clueIsBear',
        negKey: 'clueNotBear',
      },
      bunny: {
        emoji: '🐰',
        pos: msg('Je to zajačik'),
        neg: msg('Nie je to zajačik'),
        posClause: msg('je zajačik'),
        negClause: msg('nie je zajačik'),
        posKey: 'clueIsBunny',
        negKey: 'clueNotBunny',
      },
      cat: {
        emoji: '🐱',
        pos: msg('Je to mačička'),
        neg: msg('Nie je to mačička'),
        posClause: msg('je mačička'),
        negClause: msg('nie je mačička'),
        posKey: 'clueIsCat',
        negKey: 'clueNotCat',
      },
    };
    const cfg = map[sp];
    return {
      id: `species-${sp}-${negated ? 'no' : 'yes'}`,
      trait,
      value: sp,
      negated,
      emoji: cfg.emoji,
      label: negated ? cfg.neg : cfg.pos,
      clause: negated ? cfg.negClause : cfg.posClause,
      audioKey: negated ? cfg.negKey : cfg.posKey,
    };
  }

  const col = value as SuspectColor;
  const colMap: Record<
    SuspectColor,
    {
      pos: string;
      neg: string;
      posClause: string;
      negClause: string;
      posKey: AudioPhraseKey;
      negKey: AudioPhraseKey;
    }
  > = {
    blue: {
      pos: msg('Je modrý'),
      neg: msg('Nie je modrý'),
      posClause: msg('je modrý'),
      negClause: msg('nie je modrý'),
      posKey: 'clueColorBlue',
      negKey: 'clueNotColorBlue',
    },
    amber: {
      pos: msg('Je žltý'),
      neg: msg('Nie je žltý'),
      posClause: msg('je žltý'),
      negClause: msg('nie je žltý'),
      posKey: 'clueColorAmber',
      negKey: 'clueNotColorAmber',
    },
    teal: {
      pos: msg('Je zelený'),
      neg: msg('Nie je zelený'),
      posClause: msg('je zelený'),
      negClause: msg('nie je zelený'),
      posKey: 'clueColorTeal',
      negKey: 'clueNotColorTeal',
    },
    berry: {
      pos: msg('Je ružový'),
      neg: msg('Nie je ružový'),
      posClause: msg('je ružový'),
      negClause: msg('nie je ružový'),
      posKey: 'clueColorBerry',
      negKey: 'clueNotColorBerry',
    },
  };
  const cfg = colMap[col];
  return {
    id: `color-${col}-${negated ? 'no' : 'yes'}`,
    trait,
    value: col,
    negated,
    emoji: '🎨',
    swatchColor: col,
    label: negated ? cfg.neg : cfg.pos,
    clause: negated ? cfg.negClause : cfg.posClause,
    audioKey: negated ? cfg.negKey : cfg.posKey,
  };
}

function shuffled<T>(items: readonly T[], rng: () => number): T[] {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [next[i], next[j]] = [next[j]!, next[i]!];
  }
  return next;
}

function candidateCluesForCulprit(culprit: DetectiveSuspect, rng: () => number): DetectiveClue[] {
  const otherSpecies = SPECIES_LIST.filter(s => s !== culprit.species);
  const otherColors = COLOR_LIST.filter(c => c !== culprit.color);

  const list: DetectiveClue[] = [
    makeClue('hat', true, !culprit.hasHat),
    makeClue('glasses', true, !culprit.hasGlasses),
    makeClue('species', culprit.species, false),
    makeClue('species', otherSpecies[Math.floor(rng() * otherSpecies.length)]!, true),
    makeClue('color', culprit.color, false),
    makeClue('color', otherColors[Math.floor(rng() * otherColors.length)]!, true),
  ];
  return list;
}

export function buildDetectiveRound(
  difficulty: LogicDifficulty,
  roundIndex: number,
  seedOffset = 0,
): DetectiveRound {
  const rng = createSeededRng((roundIndex + 1) * 5113 + seedOffset * 167 + difficulty.length * 701);
  const culprit = ALL_DETECTIVE_SUSPECTS[Math.floor(rng() * ALL_DETECTIVE_SUSPECTS.length)]!;

  if (difficulty === 'easy') {
    const suspectCount = (roundIndex + seedOffset) % 2 === 0 ? 3 : 4;
    const pool = candidateCluesForCulprit(culprit, rng);
    const preferNegated = roundIndex % 2 === 1;
    const matchingType = pool.filter(c => c.negated === preferNegated);
    const clue = matchingType[Math.floor(rng() * matchingType.length)]!;
    const distractors = shuffled(
      ALL_DETECTIVE_SUSPECTS.filter(s => s.id !== culprit.id && !matchesDetectiveClue(s, clue)),
      rng,
    ).slice(0, suspectCount - 1);

    return {
      id: `detective-easy-${roundIndex}-${seedOffset}`,
      suspects: shuffled([culprit, ...distractors], rng),
      clues: [clue],
      correctId: culprit.id,
    };
  }

  const suspectCount = difficulty === 'medium' ? 4 : 6;
  const clueCount = difficulty === 'medium' ? 2 : (roundIndex + seedOffset) % 2 === 0 ? 2 : 3;

  const allClues = shuffled(candidateCluesForCulprit(culprit, rng), rng);
  let chosenClues: DetectiveClue[] = [];

  if (difficulty === 'medium') {
    const negs = allClues.filter(c => c.negated);
    const poss = allClues.filter(c => !c.negated);
    const negClue = negs[0]!;
    const posClue = poss.find(c => c.trait !== negClue.trait) ?? poss[0]!;
    chosenClues = [negClue, posClue];
  } else {
    const usedTraits = new Set<DetectiveClueTrait>();
    const negFirst = allClues.find(c => c.negated);
    if (negFirst) {
      chosenClues.push(negFirst);
      usedTraits.add(negFirst.trait);
    }
    for (const c of allClues) {
      if (chosenClues.length >= clueCount) break;
      if (usedTraits.has(c.trait)) continue;
      chosenClues.push(c);
      usedTraits.add(c.trait);
    }
  }

  // Ensure every clue leaves >= 2 candidates by adding 1 bridge distractor per clue
  // (passes that clue, fails another clue), then fill remaining slots with non-winners.
  const picked: DetectiveSuspect[] = [culprit];
  const usedIds = new Set<string>([culprit.id]);

  for (let i = 0; i < chosenClues.length; i += 1) {
    const passClue = chosenClues[i]!;
    const bridge = shuffled(ALL_DETECTIVE_SUSPECTS, rng).find(
      s =>
        !usedIds.has(s.id) &&
        matchesDetectiveClue(s, passClue) &&
        !matchesAllDetectiveClues(s, chosenClues),
    );
    if (bridge && picked.length < suspectCount) {
      picked.push(bridge);
      usedIds.add(bridge.id);
    }
  }

  const extraDistractors = shuffled(
    ALL_DETECTIVE_SUSPECTS.filter(s => !usedIds.has(s.id) && !matchesAllDetectiveClues(s, chosenClues)),
    rng,
  );
  for (const dist of extraDistractors) {
    if (picked.length >= suspectCount) break;
    picked.push(dist);
    usedIds.add(dist.id);
  }

  return {
    id: `detective-${difficulty}-${roundIndex}-${seedOffset}`,
    suspects: shuffled(picked, rng),
    clues: chosenClues,
    correctId: culprit.id,
  };
}
