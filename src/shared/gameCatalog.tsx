/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { GameId } from './types';
import type { UiCopyKey } from './uiCopy';
import { SettingId } from './settings/settingIds';

// ---------------------------------------------------------------------------
// Catalog types (Phase 3: semantic capability registry, no Tailwind fragments)
// ---------------------------------------------------------------------------

export type GameCategoryId = 'literacy' | 'numeracy' | 'logic';
export type GameIconId =
  | 'letters'
  | 'syllables'
  | 'numbers'
  | 'counting'
  | 'compare'
  | 'addition'
  | 'words'
  | 'first-letter'
  | 'assembly'
  | 'complete-syllable'
  | 'complete-letter'
  | 'patterns'
  | 'odd-one-out'
  | 'matrices'
  | 'maze'
  | 'mirror'
  | 'code-path'
  | 'rotation'
  | 'rule-switch'
  | 'detective'
  | 'sequence';
export type TactilePreset = 'wood' | 'magnet' | 'felt' | 'picture' | 'counter' | 'tray' | 'balance';

export interface GameCategory {
  id: GameCategoryId;
  titleKey: UiCopyKey;
  order: number;
}

export interface GameDefinition {
  id: GameId;
  path: string;
  categoryId: GameCategoryId;
  order: number;
  titleKey: UiCopyKey;
  descriptionKey: UiCopyKey;
  icon: GameIconId;
  tactilePreset: TactilePreset;
  settings: readonly SettingId[];
  promptMode: 'audio-first' | 'visual-and-audio';
  answerLayout: 'grid' | 'assembly' | 'quantity' | 'comparison';
}

export const GAME_CATEGORIES: GameCategory[] = [
  { id: 'literacy', titleKey: 'category.literacy', order: 1 },
  { id: 'numeracy', titleKey: 'category.numeracy', order: 2 },
  { id: 'logic', titleKey: 'category.logic', order: 3 },
];

// Array order matches the pre-redesign GAME_DEFINITIONS order exactly, so the
// derived GAME_METADATA bridge below renders the HomeLauncher grid in the same
// order as today. Grouping/sorting by category is done via categoryId/order,
// not array position.
export const GAME_DEFINITIONS: GameDefinition[] = [
  {
    id: 'ALPHABET',
    path: '/alphabet',
    categoryId: 'literacy',
    order: 1,
    titleKey: 'game.alphabet.title',
    descriptionKey: 'game.alphabet.description',
    icon: 'letters',
    tactilePreset: 'wood',
    settings: ['alphabetAccents', 'alphabetGridSize'],
    promptMode: 'audio-first',
    answerLayout: 'grid',
  },
  {
    id: 'SYLLABLES',
    path: '/syllables',
    categoryId: 'literacy',
    order: 2,
    titleKey: 'game.syllables.title',
    descriptionKey: 'game.syllables.description',
    icon: 'syllables',
    tactilePreset: 'magnet',
    settings: ['syllablesGridSize'],
    promptMode: 'audio-first',
    answerLayout: 'grid',
  },
  {
    id: 'NUMBERS',
    path: '/numbers',
    categoryId: 'numeracy',
    order: 1,
    titleKey: 'game.numbers.title',
    descriptionKey: 'game.numbers.description',
    icon: 'numbers',
    tactilePreset: 'wood',
    settings: ['numbersRange'],
    promptMode: 'audio-first',
    answerLayout: 'grid',
  },
  {
    id: 'COUNTING_ITEMS',
    path: '/counting',
    categoryId: 'numeracy',
    order: 2,
    titleKey: 'game.counting.title',
    descriptionKey: 'game.counting.description',
    icon: 'counting',
    tactilePreset: 'counter',
    settings: ['countingRange'],
    promptMode: 'visual-and-audio',
    answerLayout: 'quantity',
  },
  {
    id: 'COMPARE_QUANTITIES',
    path: '/compare',
    categoryId: 'numeracy',
    order: 3,
    titleKey: 'game.compare.title',
    descriptionKey: 'game.compare.description',
    icon: 'compare',
    tactilePreset: 'balance',
    settings: ['compareMode', 'compareRange'],
    promptMode: 'visual-and-audio',
    answerLayout: 'comparison',
  },
  {
    id: 'ADDITION',
    path: '/addition',
    categoryId: 'numeracy',
    order: 4,
    titleKey: 'game.addition.title',
    descriptionKey: 'game.addition.description',
    icon: 'addition',
    tactilePreset: 'tray',
    settings: ['additionSumRange', 'additionRepresentation'],
    promptMode: 'visual-and-audio',
    answerLayout: 'quantity',
  },
  {
    id: 'WORDS',
    path: '/words',
    categoryId: 'literacy',
    order: 3,
    titleKey: 'game.words.title',
    descriptionKey: 'game.words.description',
    icon: 'words',
    tactilePreset: 'picture',
    settings: [],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'FIRST_LETTER',
    path: '/first-letter',
    categoryId: 'literacy',
    order: 4,
    titleKey: 'game.first-letter.title',
    descriptionKey: 'game.first-letter.description',
    icon: 'first-letter',
    tactilePreset: 'picture',
    settings: ['alphabetAccents'],
    promptMode: 'audio-first',
    answerLayout: 'grid',
  },
  {
    id: 'ASSEMBLY',
    path: '/assembly',
    categoryId: 'literacy',
    order: 5,
    titleKey: 'game.assembly.title',
    descriptionKey: 'game.assembly.description',
    icon: 'assembly',
    tactilePreset: 'felt',
    settings: [],
    promptMode: 'visual-and-audio',
    answerLayout: 'assembly',
  },
  {
    id: 'COMPLETE_SYLLABLE',
    path: '/complete-syllable',
    categoryId: 'literacy',
    order: 6,
    titleKey: 'game.complete-syllable.title',
    descriptionKey: 'game.complete-syllable.description',
    icon: 'complete-syllable',
    tactilePreset: 'felt',
    settings: [],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'COMPLETE_LETTER',
    path: '/complete-letter',
    categoryId: 'literacy',
    order: 7,
    titleKey: 'game.complete-letter.title',
    descriptionKey: 'game.complete-letter.description',
    icon: 'complete-letter',
    tactilePreset: 'magnet',
    settings: ['alphabetAccents', 'completeLetterMissingCount'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'PATTERNS',
    path: '/patterns',
    categoryId: 'logic',
    order: 1,
    titleKey: 'game.patterns.title',
    descriptionKey: 'game.patterns.description',
    icon: 'patterns',
    tactilePreset: 'wood',
    settings: ['patternsDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'ODD_ONE_OUT',
    path: '/odd-one-out',
    categoryId: 'logic',
    order: 2,
    titleKey: 'game.odd-one-out.title',
    descriptionKey: 'game.odd-one-out.description',
    icon: 'odd-one-out',
    tactilePreset: 'picture',
    settings: ['oddOneOutDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'MATRICES',
    path: '/matrices',
    categoryId: 'logic',
    order: 3,
    titleKey: 'game.matrices.title',
    descriptionKey: 'game.matrices.description',
    icon: 'matrices',
    tactilePreset: 'wood',
    settings: ['matricesDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'MAZE',
    path: '/maze',
    categoryId: 'logic',
    order: 4,
    titleKey: 'game.maze.title',
    descriptionKey: 'game.maze.description',
    icon: 'maze',
    tactilePreset: 'wood',
    settings: ['mazeDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'MIRROR',
    path: '/mirror',
    categoryId: 'logic',
    order: 5,
    titleKey: 'game.mirror.title',
    descriptionKey: 'game.mirror.description',
    icon: 'mirror',
    tactilePreset: 'wood',
    settings: ['mirrorDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'CODE_PATH',
    path: '/code-path',
    categoryId: 'logic',
    order: 6,
    titleKey: 'game.code-path.title',
    descriptionKey: 'game.code-path.description',
    icon: 'code-path',
    tactilePreset: 'wood',
    settings: ['codePathDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'ROTATION',
    path: '/rotation',
    categoryId: 'logic',
    order: 7,
    titleKey: 'game.rotation.title',
    descriptionKey: 'game.rotation.description',
    icon: 'rotation',
    tactilePreset: 'wood',
    settings: ['rotationDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'RULE_SWITCH',
    path: '/rule-switch',
    categoryId: 'logic',
    order: 8,
    titleKey: 'game.rule-switch.title',
    descriptionKey: 'game.rule-switch.description',
    icon: 'rule-switch',
    tactilePreset: 'balance',
    settings: ['ruleSwitchDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'comparison',
  },
  {
    id: 'DETECTIVE',
    path: '/detective',
    categoryId: 'logic',
    order: 9,
    titleKey: 'game.detective.title',
    descriptionKey: 'game.detective.description',
    icon: 'detective',
    tactilePreset: 'picture',
    settings: ['detectiveDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'grid',
  },
  {
    id: 'SEQUENCE',
    path: '/sequence',
    categoryId: 'logic',
    order: 10,
    titleKey: 'game.sequence.title',
    descriptionKey: 'game.sequence.description',
    icon: 'sequence',
    tactilePreset: 'wood',
    settings: ['sequenceDifficulty'],
    promptMode: 'visual-and-audio',
    answerLayout: 'assembly',
  },
];

export const GAME_DEFINITIONS_BY_ID: Record<GameId, GameDefinition> = Object.fromEntries(
  GAME_DEFINITIONS.map(game => [game.id, game])
) as Record<GameId, GameDefinition>;
