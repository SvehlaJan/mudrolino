import { GAME_DEFINITIONS } from '../../src/shared/gameCatalog';
import type { GameId } from '../../src/shared/types';

export const RELEASE_VIEWPORTS = {
  narrowPhone: { width: 320, height: 568 },
  smallPhone: { width: 360, height: 640 },
  phonePortrait: { width: 390, height: 844 },
  shortLandscape: { width: 667, height: 375 },
  phoneLandscape: { width: 844, height: 390 },
  tabletPortrait: { width: 768, height: 1024 },
  tabletLandscape: { width: 1024, height: 768 },
  desktop: { width: 1280, height: 900 },
  desktopLarge: { width: 1440, height: 900 },
  desktopWide: { width: 1920, height: 1080 },
} as const;

export interface ReleaseGameCase {
  id: GameId;
  path: string;
  title: string;
  category: 'literacy' | 'numeracy' | 'logic';
  answerPattern: 'grid' | 'sequence' | 'counting' | 'comparison' | 'addition';
  maxRounds: number;
}

export const RELEASE_GAME_CASES: readonly ReleaseGameCase[] = [
  { id: 'ALPHABET', path: '/alphabet', title: 'Čítaj písmenká', category: 'literacy', answerPattern: 'grid', maxRounds: 5 },
  { id: 'SYLLABLES', path: '/syllables', title: 'Čítaj slabiky', category: 'literacy', answerPattern: 'grid', maxRounds: 5 },
  { id: 'NUMBERS', path: '/numbers', title: 'Čítaj čísla', category: 'numeracy', answerPattern: 'grid', maxRounds: 5 },
  { id: 'WORDS', path: '/words', title: 'Čítaj slová', category: 'literacy', answerPattern: 'grid', maxRounds: 5 },
  { id: 'FIRST_LETTER', path: '/first-letter', title: 'Prvé písmenko', category: 'literacy', answerPattern: 'grid', maxRounds: 5 },
  { id: 'ASSEMBLY', path: '/assembly', title: 'Skladaj slabiky', category: 'literacy', answerPattern: 'sequence', maxRounds: 5 },
  { id: 'COMPLETE_SYLLABLE', path: '/complete-syllable', title: 'Doplň slabiku', category: 'literacy', answerPattern: 'grid', maxRounds: 5 },
  { id: 'COMPLETE_LETTER', path: '/complete-letter', title: 'Doplň písmeno', category: 'literacy', answerPattern: 'sequence', maxRounds: 5 },
  { id: 'COUNTING_ITEMS', path: '/counting', title: 'Spočítaj predmety', category: 'numeracy', answerPattern: 'counting', maxRounds: 5 },
  { id: 'COMPARE_QUANTITIES', path: '/compare', title: 'Viac alebo Menej', category: 'numeracy', answerPattern: 'comparison', maxRounds: 5 },
  { id: 'ADDITION', path: '/addition', title: 'Sčítaj', category: 'numeracy', answerPattern: 'addition', maxRounds: 5 },
  { id: 'PATTERNS', path: '/patterns', title: 'Dokonči rad', category: 'logic', answerPattern: 'grid', maxRounds: 5 },
  { id: 'ODD_ONE_OUT', path: '/odd-one-out', title: 'Čo nepatrí?', category: 'logic', answerPattern: 'grid', maxRounds: 5 },
  { id: 'MATRICES', path: '/matrices', title: 'Čo patrí do okienka?', category: 'logic', answerPattern: 'grid', maxRounds: 5 },
  { id: 'MAZE', path: '/maze', title: 'Bludisko', category: 'logic', answerPattern: 'grid', maxRounds: 3 },
  { id: 'MIRROR', path: '/mirror', title: 'Zrkadlo', category: 'logic', answerPattern: 'grid', maxRounds: 3 },
  { id: 'CODE_PATH', path: '/code-path', title: 'Naviguj medvedíka', category: 'logic', answerPattern: 'grid', maxRounds: 3 },
  { id: 'ROTATION', path: '/rotation', title: 'Otoč diel', category: 'logic', answerPattern: 'grid', maxRounds: 5 },
  { id: 'RULE_SWITCH', path: '/rule-switch', title: 'Zmeň pravidlo!', category: 'logic', answerPattern: 'comparison', maxRounds: 6 },
  { id: 'DETECTIVE', path: '/detective', title: 'Detektív', category: 'logic', answerPattern: 'grid', maxRounds: 5 },
  { id: 'SEQUENCE', path: '/sequence', title: 'Zoraď postupnosť', category: 'logic', answerPattern: 'sequence', maxRounds: 3 },
] as const;

export const PROTECTED_GAME_SETTINGS_PATHS = GAME_DEFINITIONS
  .filter(game => game.settings.length > 0)
  .map(game => `/settings/games/${game.id}`);

export const PROTECTED_RELEASE_PATHS = [
  '/settings',
  '/settings/games',
  ...PROTECTED_GAME_SETTINGS_PATHS,
  '/settings/app',
  '/settings/help',
  '/content',
  '/recordings',
] as const;
