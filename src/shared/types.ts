/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ReactNode } from 'react';

export type GameId = 'ALPHABET' | 'SYLLABLES' | 'NUMBERS' | 'COUNTING_ITEMS' | 'WORDS' | 'FIRST_LETTER' | 'ASSEMBLY' | 'COMPLETE_SYLLABLE' | 'COMPLETE_LETTER' | 'COMPARE_QUANTITIES' | 'ADDITION' | 'PATTERNS' | 'ODD_ONE_OUT' | 'MATRICES' | 'MAZE' | 'MIRROR' | 'CODE_PATH' | 'ROTATION' | 'RULE_SWITCH' | 'DETECTIVE' | 'SEQUENCE';
export type SettingsTarget = 'home' | GameId;

export type LogicDifficulty = 'easy' | 'medium' | 'hard';
export type CompleteLetterMissingCount = 1 | 2 | 'adaptive';

export interface GameSettings {
  alphabetGridSize: 4 | 6 | 8;
  alphabetAccents: boolean;
  syllablesGridSize: 4 | 6;
  numbersRange: { start: number; end: number };
  countingRange: { start: number; end: number };
  completeLetterMissingCount: CompleteLetterMissingCount;
  compareRange: { start: number; end: number };
  compareMode: 'objects' | 'numerals';
  additionSumRange: 5 | 10 | 20 | 100;
  additionRepresentation: 'objects' | 'numerals';
  patternsDifficulty: LogicDifficulty;
  oddOneOutDifficulty: LogicDifficulty;
  matricesDifficulty: LogicDifficulty;
  mazeDifficulty: LogicDifficulty;
  mirrorDifficulty: LogicDifficulty;
  codePathDifficulty: LogicDifficulty;
  rotationDifficulty: LogicDifficulty;
  ruleSwitchDifficulty: LogicDifficulty;
  detectiveDifficulty: LogicDifficulty;
  sequenceDifficulty: LogicDifficulty;
}

// ---------------------------------------------------------------------------
// Domain models — pure data, no game logic, no optional cross-game fields
// ---------------------------------------------------------------------------

export interface Letter {
  symbol: string;    // "A", "Š", "DŽ"
  label: string;     // "Auto"
  emoji: string;     // "🚗"
  audioKey: string;  // "a", "s-caron", "dz-caron"
}

export interface Syllable {
  symbol: string;       // "JA"
  audioKey: string;     // "ja"
  sourceWords: Word[];  // used for success echo line
}

export interface Word {
  word: string;       // "Jahoda"
  syllables: string;  // "ja-ho-da"
  emoji: string;      // "🍓"
  audioKey: string;   // "jahoda" (lowercase ASCII, no diacritics)
}

export interface NumberItem {
  value: number;    // 3
  audioKey: string; // "3"
}

// ---------------------------------------------------------------------------
// Shared spec types — describe behavior, not domain
// ---------------------------------------------------------------------------

/** A single audio clip with its own TTS fallback if the file is missing. */
export interface AudioClip {
  /** Path relative to /audio/, without .mp3 — e.g. "phrases/najdi", "letters/a" */
  path: string;
  /** Spoken by TTS if this specific file fails to load or play. */
  fallbackText: string;
}

/** Describes a sequence of audio clips to play. */
export interface AudioSpec {
  clips: AudioClip[];
  // Extendable: add global fields here (volume, rate, etc.) without touching call sites
}

/** Describes the correct answer shown in shared session feedback. */
export interface SuccessSpec {
  echoLine: string; // e.g. "ja-ho-da 🍓" or "A ako Auto 🚗"
  /** Optional extra audio played after praise (e.g. the target word). */
  audioSpec?: AudioSpec;
}

/** Describes the correct answer revealed when a child exhausts their attempts. */
export interface FailureSpec {
  echoLine: string;   // e.g. "A ako Auto 🚗" — the correct answer announcement
  audioSpec: AudioSpec; // correct-answer audio for exhausted attempts
}

// ---------------------------------------------------------------------------
// GameDescriptor — registered per "find it in a grid" game type
// ---------------------------------------------------------------------------

export interface GameDescriptor<T> {
  /** Total cards in the grid including the target. */
  gridSize: number;
  /** Maximum correct answers before session ends. Defaults to 5 if omitted. */
  maxRounds?: number;
  /** Maximum wrong attempts per round before the failure overlay shows. Defaults to 3 if omitted. */
  maxAttempts?: number;
  /** Always-visible instruction shown above the answer group (the universal a11y contract). */
  instruction: string;
  /** Tactile material used to render this game's answer tiles. */
  material: 'wood' | 'magnet' | 'picture';
  /** Returns all items in the pool for this game. */
  getItems(): T[];
  /** Returns a stable unique string id for an item — used for dedup and comparison. */
  getItemId(item: T): string;
  /** Accessible name for an answer tile, read by assistive tech (e.g. "Písmeno A"). */
  getAccessibleLabel(item: T): string;
  /** Renders the card face shown in the grid. */
  renderCard(item: T): ReactNode;
  /**
   * Renders the prompt shown above the grid (e.g. syllabified word for Words game).
   * Return null for audio-only prompts (Alphabet, Syllables, Numbers).
   */
  renderPrompt(target: T): ReactNode;
  /** Audio to play at round start and when the replay button is tapped. */
  getPromptAudio(target: T): AudioSpec;
  /**
   * Audio played when the speaker button is tapped.
   * If omitted, falls back to getPromptAudio (existing behavior).
   */
  getReplayAudio?: (target: T) => AudioSpec;
  /** Audio to play immediately when the child taps the correct card, before the success overlay appears. */
  getCorrectAudio(target: T): AudioSpec;
  /** Audio to play when the child taps a wrong card. */
  getWrongAudio(target: T, selected: T): AudioSpec;
  /** Success overlay content for the correct answer. */
  getSuccessSpec(target: T): SuccessSpec;
  /** Failure overlay content — announces the correct answer the child missed. */
  getFailureSpec(target: T): FailureSpec;
}

// ---------------------------------------------------------------------------
// Praise
// ---------------------------------------------------------------------------

export interface PraiseEntry {
  emoji: string;    // "🌟"
  text: string;     // "Výborne!"
  audioKey: string; // "vyborne" → praise/vyborne.mp3
}

export interface AudioPhrase {
  text: string;     // "Nájdi"
  audioKey: string; // "najdi" → phrases/najdi.mp3
}

export type AudioPhraseKey =
  | 'find' | 'countItems' | 'orderSyllables'
  | 'retry' | 'neverMind' | 'itIs'
  | 'whereIsMore' | 'howManyTogether' | 'whichLetterStarts'
  | 'completePattern' | 'oddOneOut' | 'completeMatrix' | 'mazePrompt' | 'mirrorPrompt' | 'codePathPrompt' | 'rotationPrompt' | 'ruleSwitchColor' | 'ruleSwitchShape' | 'ruleSwitchAlert'
  | 'detectivePrompt' | 'clueHasHat' | 'clueNoHat' | 'clueHasGlasses' | 'clueNoGlasses'
  | 'clueIsBear' | 'clueNotBear' | 'clueIsBunny' | 'clueNotBunny' | 'clueIsCat' | 'clueNotCat'
  | 'clueColorBlue' | 'clueNotColorBlue' | 'clueColorAmber' | 'clueNotColorAmber'
  | 'clueColorTeal' | 'clueNotColorTeal' | 'clueColorBerry' | 'clueNotColorBerry'
  | 'sequenceSizePrompt' | 'sequenceStoryPrompt';

// ---------------------------------------------------------------------------
// User-managed content — stored in LocalContentRepository, seeded from defaults
// ---------------------------------------------------------------------------

export interface UserWord {
  id: string;
  word: string;       // "Jahoda"
  syllables: string;  // "ja-ho-da"
  emoji: string;      // required
  imageUrl?: string;  // reserved — future photo support
  audioKey: string;   // defaults keep original key; custom words use "custom-{id}"
  status: 'draft' | 'ready'; // ready = audio exists; only ready words appear in games
  enabled: boolean;
  isDefault: boolean;
  locale: string;
  order: number;
  updatedAt?: number; // epoch ms of the last change; absent on data saved before change stamps
}

export interface UserPraise {
  id: string;
  text: string;       // "Výborne!"
  emoji: string;      // required
  imageUrl?: string;  // reserved — future photo support
  audioKey: string;
  status: 'draft' | 'ready';
  enabled: boolean;
  isDefault: boolean;
  locale: string;
  order: number;
  updatedAt?: number;
}

export interface LocaleContent {
  letterItems: Letter[];
  wordItems: Word[];
  syllableItems: Syllable[];  // derived from wordItems
  numberItems: NumberItem[];
  audioPhrases: Record<AudioPhraseKey, AudioPhrase>;
  praiseEntries: PraiseEntry[];
}
