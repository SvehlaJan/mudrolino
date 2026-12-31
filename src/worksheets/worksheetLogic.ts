/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { createAdditionProblem } from '../games/addition/additionLogic';
import { buildCodePathPuzzle, simulateCodePath, type CodePathPuzzle } from '../games/code-path/codePathLogic';
import { createComparisonRound } from '../games/compare/compareLogic';
import {
  buildEligibleCompleteLetterWords,
  chooseMissingIndexes,
  getActiveCompleteLetterLetters,
  parseWordLetterUnits,
  resolveMissingCount,
  resolveSyllableUnitCounts,
} from '../games/complete-letter/completeLetterLogic';
import {
  buildEligibleCompleteSyllableWords,
  parseWordSyllables,
} from '../games/complete-syllable/completeSyllableLogic';
import { buildDetectiveRound, type DetectiveRound } from '../games/detective/detectiveLogic';
import {
  buildFirstLetterItems,
  getActiveFirstLetterLetters,
  multiCharacterLetters,
} from '../games/first-letter/firstLetterLogic';
import { buildMatrixRound, type MatrixRound } from '../games/matrices/matricesLogic';
import { buildMazePuzzle, type MazePuzzle } from '../games/maze/mazeLogic';
import { buildMirrorPuzzle, type MirrorPuzzle } from '../games/mirror/mirrorLogic';
import { buildOddOneOutRound, type OddOneOutRound } from '../games/odd-one-out/oddOneOutLogic';
import { buildPatternRound, type PatternRound } from '../games/patterns/patternsLogic';
import { buildRotationRound, type RotationRound } from '../games/rotation/rotationLogic';
import { buildSequenceRound, type SequenceRound } from '../games/sequence/sequenceLogic';
import { COUNTING_EMOJIS } from '../shared/contentRegistry';
import { GRID_DIRS, type GridDir } from '../shared/game/logic/gridUtils';
import { getAssemblyEligibleWords, getUnplayableReason } from '../shared/gamePlayability';
import { msg } from '../shared/i18n';
import { additionRangeForcesNumerals } from '../shared/settings/settingsRegistry';
import type { GameSettings, Letter, NumberItem, Syllable, Word } from '../shared/types';
import { createSeededRandom, deriveSeed, pickWith, randomIntInclusive, shuffleWith } from './seededRandom';
import {
  PAGE_COUNT_OPTIONS,
  TASKS_PER_PAGE,
  WORKSHEET_GAME_IDS,
  WORKSHEET_GAME_META,
  type WorksheetAnswerMode,
  type WorksheetFootprint,
  type WorksheetGameId,
  type WorksheetLevelPreset,
  type WorksheetPageCount,
} from './worksheetCatalog';

export {
  PAGE_COUNT_OPTIONS,
  TASKS_PER_PAGE,
  WORKSHEET_GAME_IDS,
  WORKSHEET_GAME_META,
  type WorksheetAnswerMode,
  type WorksheetFootprint,
  type WorksheetGameId,
  type WorksheetLevelPreset,
  type WorksheetPageCount,
};

export type WorksheetRepresentation = 'objects' | 'numerals';

/** Audio-dependent words whose emoji can mean multiple words on silent paper. */
const AMBIGUOUS_EMOJI_KEYS = new Set([
  'katastrofa',
  'pero',
  'mama',
  'tata',
  'baba',
  'dede',
  'kako',
  'hasici',
  'limonada',
  'kura',
]);

export interface WorksheetContent {
  letterItems: Letter[];
  wordItems: Word[];
  syllableItems: Syllable[];
  settings: GameSettings;
}

export interface CountingTask { kind: 'counting'; emoji: string; count: number; choices: number[] }
export interface CompareTask { kind: 'compare'; emoji: string; left: number; right: number }
export interface AdditionTask { kind: 'addition'; emoji: string; a: number; b: number; sum: number; choices: number[] }
export interface FirstLetterTask { kind: 'first-letter'; word: Word; answer: string; choices: string[] }
/** `slots` holds the word in order; `null` marks a blank the child fills. */
export interface CompleteSyllableTask { kind: 'complete-syllable'; word: Word; slots: (string | null)[]; answers: string[]; choices: string[] }
export interface CompleteLetterTask { kind: 'complete-letter'; word: Word; slots: (string | null)[]; syllableGroups: (string | null)[][] | null; answers: string[]; choices: string[] }
export interface WordsMatchTask { kind: 'words'; pairs: Array<{ word: string; syllables: string[]; emoji: string; audioKey: string }>; shuffledWords: string[] }
export interface AssemblyTask { kind: 'assembly'; word: Word; correctSyllables: string[]; shuffledSyllables: string[]; choices: string[] }
export interface PatternsTask { kind: 'patterns'; round: PatternRound }
export interface OddOneOutTask { kind: 'odd-one-out'; round: OddOneOutRound }
export interface MatricesTask { kind: 'matrices'; round: MatrixRound }
export interface MazeTask { kind: 'maze'; puzzle: MazePuzzle }
export interface MirrorTask { kind: 'mirror'; puzzle: MirrorPuzzle }
export interface CodePathTask { kind: 'code-path'; puzzle: CodePathPuzzle; arrowChoices: GridDir[][] }
export interface RotationTask { kind: 'rotation'; round: RotationRound }
export interface DetectiveTask { kind: 'detective'; round: DetectiveRound }
export interface SequenceTask { kind: 'sequence'; round: SequenceRound }

export type WorksheetTask =
  | CountingTask
  | CompareTask
  | AdditionTask
  | FirstLetterTask
  | CompleteSyllableTask
  | CompleteLetterTask
  | WordsMatchTask
  | AssemblyTask
  | PatternsTask
  | OddOneOutTask
  | MatricesTask
  | MazeTask
  | MirrorTask
  | CodePathTask
  | RotationTask
  | DetectiveTask
  | SequenceTask;

export interface WorksheetSlot {
  slotId: string;
  gameId: WorksheetGameId;
  footprint: WorksheetFootprint;
  representation: WorksheetRepresentation;
  task: WorksheetTask;
}

export type WorksheetBand =
  | { layout: 'pair'; slots: [WorksheetSlot, WorksheetSlot] }
  | { layout: 'full'; slot: WorksheetSlot };

export interface WorksheetPage {
  pageNumber: number;
  totalPages: number;
  slots: WorksheetSlot[];
  bands: WorksheetBand[];
}

export interface WorksheetRequest {
  gameIds: readonly WorksheetGameId[];
  pageCount: number;
  seed: number;
  answerMode: WorksheetAnswerMode;
  content: WorksheetContent;
  slotRerolls?: Readonly<Record<string, number>>;
}

/** Slovak msg()-marked reason when the family's content cannot fill a sheet, otherwise null. */
export function getWorksheetUnavailableReason(gameId: WorksheetGameId, content: WorksheetContent): string | null {
  if (gameId === 'WORDS') {
    return content.wordItems.length >= 3
      ? null
      : msg('Pridajte aspoň 3 slová v sekcii Vlastný obsah.');
  }
  return getUnplayableReason(gameId, content);
}

export function getWorksheetRepresentation(gameId: WorksheetGameId, settings: GameSettings): WorksheetRepresentation {
  if (gameId === 'COMPARE_QUANTITIES') return settings.compareMode;
  if (gameId === 'ADDITION') {
    return additionRangeForcesNumerals(settings.additionSumRange) ? 'numerals' : settings.additionRepresentation;
  }
  return 'objects';
}

export function arrangeBands(slots: readonly WorksheetSlot[]): WorksheetBand[] {
  const squares = slots.filter(slot => slot.footprint === 'square');
  const wides = slots.filter(slot => slot.footprint === 'wide');
  const bands: WorksheetBand[] = [];

  let i = 0;
  while (i + 1 < squares.length) {
    bands.push({ layout: 'pair', slots: [squares[i], squares[i + 1]] });
    i += 2;
  }
  for (const wide of wides) {
    bands.push({ layout: 'full', slot: wide });
  }
  if (i < squares.length) {
    bands.push({ layout: 'full', slot: squares[i] });
  }
  return bands;
}

function createBalancedDeck<T>(items: readonly T[], random: () => number): () => T {
  let queue: T[] = [];
  return () => {
    if (queue.length === 0) queue = shuffleWith(items, random);
    return queue.pop() as T;
  };
}

/**
 * Picks 4 games for each page.
 * - Single game selected -> fills all 4 slots with it.
 * - Multiple games -> aims for an even number of `square` slots (preferring 2 square + 2 wide
 *   when both pools exist) and avoids repeating a game on the same page whenever 4+ are available.
 */
function pickPageGames(
  playable: readonly WorksheetGameId[],
  random: () => number,
  drawSquare: () => WorksheetGameId,
  drawWide: () => WorksheetGameId,
  drawAny: () => WorksheetGameId,
): WorksheetGameId[] {
  if (playable.length === 1) {
    return [playable[0], playable[0], playable[0], playable[0]];
  }

  const squares = playable.filter(id => WORKSHEET_GAME_META[id].footprint === 'square');
  const wides = playable.filter(id => WORKSHEET_GAME_META[id].footprint === 'wide');

  const drawUnique = (draw: () => WorksheetGameId, count: number, used: Set<WorksheetGameId>, poolSize: number): WorksheetGameId[] => {
    const picked: WorksheetGameId[] = [];
    for (let i = 0; i < count; i += 1) {
      let candidate = draw();
      if (poolSize > used.size) {
        for (let attempt = 0; attempt < 20 && used.has(candidate); attempt += 1) {
          candidate = draw();
        }
      }
      used.add(candidate);
      picked.push(candidate);
    }
    return picked;
  };

  if (squares.length >= 2 && wides.length >= 2) {
    const used = new Set<WorksheetGameId>();
    const chosenSquares = drawUnique(drawSquare, 2, used, squares.length);
    const chosenWides = drawUnique(drawWide, 2, used, wides.length);
    return [...chosenSquares, ...chosenWides];
  }

  if (squares.length === 0) {
    return drawUnique(drawWide, TASKS_PER_PAGE, new Set(), wides.length);
  }

  if (wides.length === 0) {
    return drawUnique(drawSquare, TASKS_PER_PAGE, new Set(), squares.length);
  }

  // Edge case: e.g. 1 square + N wides, or N squares + 1 wide.
  const used = new Set<WorksheetGameId>();
  const picked: WorksheetGameId[] = [];
  if (squares.length >= 2 && wides.length === 1) {
    picked.push(...drawUnique(drawSquare, 2, used, squares.length));
    picked.push(drawWide());
    picked.push(drawUnique(drawAny, 1, used, playable.length)[0]);
  } else if (wides.length >= 2 && squares.length === 1) {
    picked.push(...drawUnique(drawWide, 3, used, wides.length));
    picked.push(drawSquare());
  } else {
    // 1 square + 1 wide -> 2 square + 2 wide for a symmetric pair + 2 full page
    picked.push(squares[0], squares[0], wides[0], wides[0]);
  }

  return shuffleWith(picked, random);
}

/**
 * Builds a mixed 4-card-per-page workbook. Each game draws from its own seeded stream,
 * deduplicates tasks across the entire workbook (not just within one page), and supports
 * deterministic per-slot rerolls via `slotRerolls`.
 */
export function buildWorksheet({
  gameIds,
  pageCount,
  seed,
  answerMode,
  content,
  slotRerolls,
}: WorksheetRequest): WorksheetPage[] {
  const uniqueIds = new Set(gameIds);
  const playable = WORKSHEET_GAME_IDS.filter(
    gameId => uniqueIds.has(gameId) && getWorksheetUnavailableReason(gameId, content) === null,
  );
  if (playable.length === 0 || pageCount <= 0) return [];

  const totalPages = Math.max(1, Math.floor(pageCount));
  const layoutRandom = createSeededRandom(deriveSeed(seed, 'layout'));
  const squares = playable.filter(id => WORKSHEET_GAME_META[id].footprint === 'square');
  const wides = playable.filter(id => WORKSHEET_GAME_META[id].footprint === 'wide');
  const drawSquare = createBalancedDeck(squares.length > 0 ? squares : playable, layoutRandom);
  const drawWide = createBalancedDeck(wides.length > 0 ? wides : playable, layoutRandom);
  const drawAny = createBalancedDeck(playable, layoutRandom);

  const generators = new Map<WorksheetGameId, TaskGenerator>();
  const seenByGame = new Map<WorksheetGameId, Set<string>>();
  for (const gameId of playable) {
    const random = createSeededRandom(deriveSeed(seed, `${gameId}:${answerMode}`));
    generators.set(gameId, createTaskGenerator(gameId, content, answerMode, random));
    seenByGame.set(gameId, new Set());
  }

  const pages: WorksheetPage[] = [];
  for (let pageIndex = 0; pageIndex < totalPages; pageIndex += 1) {
    const pageNumber = pageIndex + 1;
    const pageGames = pickPageGames(playable, layoutRandom, drawSquare, drawWide, drawAny);

    // Build base slots first (in deterministic order) so toggling a reroll on one slot never shifts another.
    const slots: WorksheetSlot[] = pageGames.map((gameId, slotIndex) => {
      const slotId = `p${pageNumber}-s${slotIndex}`;
      const generator = generators.get(gameId)!;
      const seen = seenByGame.get(gameId)!;
      const task = nextDistinct(generator, seen);
      return {
        slotId,
        gameId,
        footprint: WORKSHEET_GAME_META[gameId].footprint,
        representation: getWorksheetRepresentation(gameId, content.settings),
        task,
      };
    });

    // Apply per-slot rerolls independently.
    if (slotRerolls) {
      const pageKeys = new Set(slots.map(slot => `${slot.gameId}:${taskKey(slot.task)}`));
      for (let slotIndex = 0; slotIndex < slots.length; slotIndex += 1) {
        const slot = slots[slotIndex];
        const rerollCount = slotRerolls[slot.slotId] ?? 0;
        if (rerollCount <= 0) continue;
        const originalKey = `${slot.gameId}:${taskKey(slot.task)}`;
        pageKeys.delete(originalKey);
        const rerollRandom = createSeededRandom(deriveSeed(seed, `${slot.slotId}:${rerollCount}:${answerMode}`));
        const rerollGen = createTaskGenerator(slot.gameId, content, answerMode, rerollRandom);
        let replacement = rerollGen.next();
        for (let attempt = 0; attempt < 25; attempt += 1) {
          const candidateKey = `${slot.gameId}:${taskKey(replacement)}`;
          if (candidateKey !== originalKey && !pageKeys.has(candidateKey)) break;
          replacement = rerollGen.next();
        }
        pageKeys.add(`${slot.gameId}:${taskKey(replacement)}`);
        slots[slotIndex] = { ...slot, task: replacement };
      }
    }

    const bands = arrangeBands(slots);
    const orderedSlots = bands.flatMap(band => (band.layout === 'pair' ? band.slots : [band.slot]));

    pages.push({
      pageNumber,
      totalPages,
      slots: orderedSlots,
      bands,
    });
  }

  return pages;
}

export function taskKey(task: WorksheetTask): string {
  switch (task.kind) {
    case 'counting':
      return `${task.count}`;
    case 'compare':
      return [task.left, task.right].sort((x, y) => x - y).join('-');
    case 'addition':
      return [task.a, task.b].sort((x, y) => x - y).join('+');
    case 'first-letter':
      return task.word.word;
    case 'complete-syllable':
    case 'complete-letter':
      return `${task.word.word}:${task.slots.map(slot => slot ?? '_').join('')}`;
    case 'words':
      return task.pairs.map(p => p.word).sort().join('|');
    case 'assembly':
      return task.word.word;
    case 'patterns':
      return `${task.round.ruleTag}:${task.round.sequence.map(item => item?.key ?? '?').join(',')}`;
    case 'odd-one-out':
      return `${task.round.traitCue.label}:${task.round.items.map(item => item.key).sort().join(',')}`;
    case 'matrices':
      return `${task.round.mode}:${task.round.cells.flat().map(cell => cell?.key ?? '?').join(',')}`;
    case 'maze':
      return task.puzzle.id;
    case 'mirror':
      return task.puzzle.id;
    case 'code-path':
      return task.puzzle.id;
    case 'rotation':
      return `${task.round.targetTemplateId}:${task.round.correctAngle}`;
    case 'detective':
      return `${task.round.correctId}:${task.round.clues.map(c => c.id).sort().join(',')}`;
    case 'sequence':
      return `${task.round.mode}:${task.round.correctOrder.join(',')}`;
  }
}

interface TaskGenerator {
  next(): WorksheetTask;
}

function nextDistinct(generator: TaskGenerator, seen: Set<string>): WorksheetTask {
  let task = generator.next();
  for (let attempt = 0; attempt < 30 && seen.has(taskKey(task)); attempt += 1) {
    task = generator.next();
  }
  seen.add(taskKey(task));
  return task;
}

function createTaskGenerator(
  gameId: WorksheetGameId,
  content: WorksheetContent,
  answerMode: WorksheetAnswerMode,
  random: () => number,
): TaskGenerator {
  switch (gameId) {
    case 'COUNTING_ITEMS':
      return countingGenerator(content.settings, random);
    case 'COMPARE_QUANTITIES':
      return compareGenerator(content.settings, random);
    case 'ADDITION':
      return additionGenerator(content.settings, random);
    case 'FIRST_LETTER':
      return firstLetterGenerator(content, random);
    case 'WORDS':
      return wordsMatchGenerator(content, random);
    case 'ASSEMBLY':
      return assemblyGenerator(content, random);
    case 'COMPLETE_SYLLABLE':
      return completeSyllableGenerator(content, random);
    case 'COMPLETE_LETTER':
      return completeLetterGenerator(content, answerMode, random);
    case 'PATTERNS':
      return patternsGenerator(content.settings, answerMode, random);
    case 'ODD_ONE_OUT':
      return oddOneOutGenerator(content.settings, random);
    case 'MATRICES':
      return matricesGenerator(content.settings, random);
    case 'MAZE':
      return mazeGenerator(content.settings, random);
    case 'MIRROR':
      return mirrorGenerator(content.settings, random);
    case 'CODE_PATH':
      return codePathGenerator(content.settings, random);
    case 'ROTATION':
      return rotationGenerator(content.settings, random);
    case 'DETECTIVE':
      return detectiveGenerator(content.settings, random);
    case 'SEQUENCE':
      return sequenceGenerator(content.settings, random);
  }
}

/** Three distinct choices including `target`, preferring near misses so guessing by size fails. */
export function buildNumberChoices(
  target: number,
  min: number,
  max: number,
  random: () => number,
  count = 3,
): number[] {
  const distractors = new Set<number>();
  const near = shuffleWith([-2, -1, 1, 2], random).map(offset => target + offset);
  for (const value of near) {
    if (distractors.size >= count - 1) break;
    if (value >= min && value <= max) distractors.add(value);
  }
  const rest = shuffleWith(
    Array.from({ length: max - min + 1 }, (_, index) => min + index).filter(value => value !== target),
    random,
  );
  for (const value of rest) {
    if (distractors.size >= count - 1) break;
    distractors.add(value);
  }
  return shuffleWith([target, ...distractors], random);
}

function countingGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  const { start, end } = settings.countingRange;
  return {
    next: () => {
      const count = randomIntInclusive(start, end, random);
      return { kind: 'counting', emoji: pickWith(COUNTING_EMOJIS, random), count, choices: buildNumberChoices(count, start, end, random) };
    },
  };
}

function compareGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  const { start, end } = settings.compareRange;
  const items: NumberItem[] = Array.from({ length: end - start + 1 }, (_, index) => ({
    value: start + index,
    audioKey: String(start + index),
  }));
  return {
    next: () => {
      const round = createComparisonRound(items, random);
      return { kind: 'compare', emoji: pickWith(COUNTING_EMOJIS, random), left: round.left.value, right: round.right.value };
    },
  };
}

function additionGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  const range = settings.additionSumRange;
  return {
    next: () => {
      const problem = createAdditionProblem(range, random);
      return {
        kind: 'addition',
        emoji: pickWith(COUNTING_EMOJIS, random),
        a: problem.a.value,
        b: problem.b.value,
        sum: problem.sum.value,
        choices: buildNumberChoices(problem.sum.value, 2, range, random),
      };
    },
  };
}

function uniqueSymbols(symbols: readonly string[]): string[] {
  return Array.from(new Set(symbols.map(symbol => symbol.trim().toLocaleUpperCase('sk-SK'))));
}

/** The correct answers plus distinct distractors, at least four choices in all. */
function buildTextChoices(answers: readonly string[], pool: readonly string[], random: () => number): string[] {
  const correct = uniqueSymbols(answers);
  const total = Math.max(4, correct.length + 2);
  const distractors = shuffleWith(uniqueSymbols(pool).filter(symbol => !correct.includes(symbol)), random)
    .slice(0, total - correct.length);
  return shuffleWith([...correct, ...distractors], random);
}

/** Walks a shuffled pool and reshuffles when it runs out, so a workbook uses every item before repeating. */
function createPool<T>(items: readonly T[], random: () => number): () => T {
  let queue: T[] = [];
  return () => {
    if (queue.length === 0) queue = shuffleWith(items, random);
    return queue.pop() as T;
  };
}

function derangeStrings(items: readonly string[], random: () => number): string[] {
  if (items.length < 2) return [...items];
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const candidate = shuffleWith(items, random);
    if (candidate.every((value, idx) => value !== items[idx])) return candidate;
  }
  return [...items.slice(1), items[0]];
}

function firstLetterGenerator(content: WorksheetContent, random: () => number): TaskGenerator {
  const activeLetters = getActiveFirstLetterLetters(content.letterItems, content.settings.alphabetAccents);
  const allItems = buildFirstLetterItems(content.wordItems, activeLetters, multiCharacterLetters(content.letterItems));
  const clearItems = allItems.filter(item => !AMBIGUOUS_EMOJI_KEYS.has(item.word.audioKey));
  const nextItem = createPool(clearItems.length > 0 ? clearItems : allItems, random);
  const symbols = activeLetters.map(letter => letter.symbol);
  return {
    next: () => {
      const item = nextItem();
      const answer = item.firstLetter.symbol.toLocaleUpperCase('sk-SK');
      return { kind: 'first-letter', word: item.word, answer, choices: buildTextChoices([answer], symbols, random) };
    },
  };
}

function wordsMatchGenerator(content: WorksheetContent, random: () => number): TaskGenerator {
  const clearWords = content.wordItems.filter(word => !AMBIGUOUS_EMOJI_KEYS.has(word.audioKey));
  const pool = clearWords.length >= 3 ? clearWords : content.wordItems;
  const pairCount = pool.length >= 4 ? 4 : 3;
  const nextWord = createPool(pool, random);
  return {
    next: () => {
      const picked: Word[] = [];
      const usedKeys = new Set<string>();
      for (let i = 0; i < pairCount; i += 1) {
        let candidate = nextWord();
        for (let attempt = 0; attempt < 20 && usedKeys.has(candidate.word); attempt += 1) {
          candidate = nextWord();
        }
        usedKeys.add(candidate.word);
        picked.push(candidate);
      }
      const pairs = picked.map(word => {
        const upperWord = word.word.toLocaleUpperCase('sk-SK');
        const parsed = parseWordSyllables(word.syllables).map(syllable => syllable.toLocaleUpperCase('sk-SK'));
        return {
          word: upperWord,
          syllables: parsed.length > 0 ? parsed : [upperWord],
          emoji: word.emoji,
          audioKey: word.audioKey,
        };
      });
      return {
        kind: 'words',
        pairs,
        shuffledWords: derangeStrings(pairs.map(p => p.word), random),
      };
    },
  };
}

function buildAssemblyChoices(
  correctSyllables: readonly string[],
  syllablePool: readonly string[],
  random: () => number,
): string[] {
  const correctWord = correctSyllables.join('');
  const variants = new Set<string>([correctWord]);

  // Reversed word is a classic preschool decoding check.
  const reversed = [...correctSyllables].reverse().join('');
  if (reversed !== correctWord) variants.add(reversed);

  // Swap first two or last two syllables for 3-syllable words.
  if (correctSyllables.length >= 3) {
    const swapLast = [...correctSyllables.slice(0, -2), correctSyllables[correctSyllables.length - 1], correctSyllables[correctSyllables.length - 2]].join('');
    if (swapLast !== correctWord) variants.add(swapLast);
  }

  // Fill remaining distractors by replacing one syllable from the pool.
  const poolUpper = uniqueSymbols(syllablePool);
  const shuffledPool = shuffleWith(poolUpper, random);
  for (const replacement of shuffledPool) {
    if (variants.size >= 3) break;
    if (correctSyllables.includes(replacement)) continue;
    const candidate = [...correctSyllables];
    const replaceIdx = Math.floor(random() * candidate.length);
    candidate[replaceIdx] = replacement;
    variants.add(candidate.join(''));
  }

  return shuffleWith(Array.from(variants).slice(0, 3), random);
}

function assemblyGenerator(content: WorksheetContent, random: () => number): TaskGenerator {
  const eligible = getAssemblyEligibleWords(content.wordItems);
  const varied = eligible.filter(word => {
    const parts = parseWordSyllables(word.syllables).map(s => s.toLocaleUpperCase('sk-SK'));
    return new Set(parts).size > 1;
  });
  const nextWord = createPool(varied.length > 0 ? varied : eligible, random);
  const syllablePool = content.syllableItems.map(s => s.symbol);
  return {
    next: () => {
      const word = nextWord();
      const correctSyllables = parseWordSyllables(word.syllables).map(s => s.toLocaleUpperCase('sk-SK'));
      let shuffledSyllables = shuffleWith(correctSyllables, random);
      if (new Set(correctSyllables).size > 1) {
        for (let attempt = 0; attempt < 20 && shuffledSyllables.every((s, idx) => s === correctSyllables[idx]); attempt += 1) {
          shuffledSyllables = shuffleWith(correctSyllables, random);
        }
        if (shuffledSyllables.every((s, idx) => s === correctSyllables[idx])) {
          shuffledSyllables = [...correctSyllables.slice(1), correctSyllables[0]];
        }
      }
      return {
        kind: 'assembly',
        word,
        correctSyllables,
        shuffledSyllables,
        choices: buildAssemblyChoices(correctSyllables, syllablePool, random),
      };
    },
  };
}

function completeSyllableGenerator(content: WorksheetContent, random: () => number): TaskGenerator {
  const words = buildEligibleCompleteSyllableWords(content.wordItems, content.syllableItems);
  const nextWord = createPool(words, random);
  const symbols = content.syllableItems.map(syllable => syllable.symbol);
  return {
    next: () => {
      const word = nextWord();
      const syllables = parseWordSyllables(word.syllables).map(syllable => syllable.toLocaleUpperCase('sk-SK'));
      const missingIndex = Math.floor(random() * syllables.length);
      const answers = [syllables[missingIndex]];
      return {
        kind: 'complete-syllable',
        word,
        slots: syllables.map((syllable, index) => (index === missingIndex ? null : syllable)),
        answers,
        choices: buildTextChoices(answers, symbols, random),
      };
    },
  };
}

function completeLetterGenerator(
  content: WorksheetContent,
  answerMode: WorksheetAnswerMode,
  random: () => number,
): TaskGenerator {
  const { settings, letterItems, wordItems } = content;
  const activeLetters = getActiveCompleteLetterLetters(letterItems, settings.alphabetAccents);
  const multiCharacter = multiCharacterLetters(letterItems);
  // In circle mode always blank exactly 1 letter so choices never collapse duplicates or confuse slot mapping.
  const effectiveMissingCount = answerMode === 'circle' ? 1 : settings.completeLetterMissingCount;
  const words = buildEligibleCompleteLetterWords(wordItems, letterItems, settings.alphabetAccents, effectiveMissingCount);
  const nextWord = createPool(words, random);
  const symbols = activeLetters.map(letter => letter.symbol);
  return {
    next: () => {
      const word = nextWord();
      const units = parseWordLetterUnits(word.word, activeLetters, multiCharacter) ?? [];
      const missingCount = resolveMissingCount(effectiveMissingCount, units.length);
      const missingIndexes = chooseMissingIndexes(units.length, missingCount, random);
      const answers = missingIndexes.map(index => units[index]);
      const slots = units.map((unit, index) => (missingIndexes.includes(index) ? null : unit));
      const counts = resolveSyllableUnitCounts(word, units, activeLetters, multiCharacter);
      let syllableGroups: (string | null)[][] | null = null;
      if (counts) {
        syllableGroups = [];
        let cursor = 0;
        for (const count of counts) {
          syllableGroups.push(slots.slice(cursor, cursor + count));
          cursor += count;
        }
      }
      return {
        kind: 'complete-letter',
        word,
        slots,
        syllableGroups,
        answers,
        choices: buildTextChoices(answers, symbols, random),
      };
    },
  };
}

function patternsGenerator(
  settings: GameSettings,
  answerMode: WorksheetAnswerMode,
  random: () => number,
): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      // Shape patterns (odd roundIndex) are easier to draw with a pencil in write mode.
      const roundIndex = answerMode === 'write'
        ? (settings.patternsDifficulty === 'hard' ? index * 2 : index * 2 + 1)
        : index;
      index += 1;
      const round = buildPatternRound(settings.patternsDifficulty, roundIndex, random);
      return { kind: 'patterns', round };
    },
  };
}

function oddOneOutGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      const round = buildOddOneOutRound(settings.oddOneOutDifficulty, index, random);
      index += 1;
      return { kind: 'odd-one-out', round };
    },
  };
}

function matricesGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      const round = buildMatrixRound(settings.matricesDifficulty, index, random);
      index += 1;
      return { kind: 'matrices', round };
    },
  };
}

function mazeGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      const seedOffset = Math.floor(random() * 100_000);
      const puzzle = buildMazePuzzle(settings.mazeDifficulty, index, seedOffset);
      index += 1;
      return { kind: 'maze', puzzle };
    },
  };
}

function mirrorGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      const seedOffset = Math.floor(random() * 100_000);
      const puzzle = buildMirrorPuzzle(settings.mirrorDifficulty, index, seedOffset);
      index += 1;
      return { kind: 'mirror', puzzle };
    },
  };
}

function buildCodePathArrowChoices(puzzle: CodePathPuzzle, random: () => number): GridDir[][] {
  const solution = puzzle.solutionDirs;
  const solutionKey = solution.join(',');
  const seen = new Set<string>([solutionKey]);
  const distractors: GridDir[][] = [];

  const tryAdd = (candidate: GridDir[]) => {
    if (distractors.length >= 2 || candidate.length === 0) return;
    const key = candidate.join(',');
    if (seen.has(key)) return;
    if (simulateCodePath(puzzle, candidate).reachedGoal) return;
    seen.add(key);
    distractors.push(candidate);
  };

  // Strategy 1: reverse the path.
  tryAdd([...solution].reverse());

  // Strategy 2: swap two adjacent differing steps.
  const swapIndices = shuffleWith(
    Array.from({ length: Math.max(0, solution.length - 1) }, (_, idx) => idx),
    random,
  );
  for (const idx of swapIndices) {
    if (solution[idx] !== solution[idx + 1]) {
      const copy = [...solution];
      [copy[idx], copy[idx + 1]] = [copy[idx + 1], copy[idx]];
      tryAdd(copy);
    }
  }

  // Strategy 3: replace one step with a different direction.
  const stepIndices = shuffleWith(
    Array.from({ length: solution.length }, (_, idx) => idx),
    random,
  );
  for (const idx of stepIndices) {
    for (const dir of shuffleWith(GRID_DIRS, random)) {
      if (dir === solution[idx]) continue;
      const copy = [...solution];
      copy[idx] = dir;
      tryAdd(copy);
      if (distractors.length >= 2) break;
    }
    if (distractors.length >= 2) break;
  }

  return shuffleWith([[...solution], ...distractors], random);
}

function codePathGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      const seedOffset = Math.floor(random() * 100_000);
      const puzzle = buildCodePathPuzzle(settings.codePathDifficulty, index, seedOffset);
      index += 1;
      return { kind: 'code-path', puzzle, arrowChoices: buildCodePathArrowChoices(puzzle, random) };
    },
  };
}

function rotationGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      const seedOffset = Math.floor(random() * 100_000);
      const round = buildRotationRound(settings.rotationDifficulty, index, seedOffset);
      index += 1;
      return { kind: 'rotation', round };
    },
  };
}

function detectiveGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      const seedOffset = Math.floor(random() * 100_000);
      const round = buildDetectiveRound(settings.detectiveDifficulty, index, seedOffset);
      index += 1;
      return { kind: 'detective', round };
    },
  };
}

function sequenceGenerator(settings: GameSettings, random: () => number): TaskGenerator {
  let index = 0;
  return {
    next: () => {
      const seedOffset = Math.floor(random() * 100_000);
      const round = buildSequenceRound(settings.sequenceDifficulty, index, seedOffset);
      index += 1;
      return { kind: 'sequence', round };
    },
  };
}
