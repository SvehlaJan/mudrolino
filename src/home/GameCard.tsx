/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useId } from 'react';
import { Link } from 'react-router-dom';
import { GAME_DEFINITIONS, type GameCategoryId, type GameDefinition, type GameIconId } from '../shared/gameCatalog';
import { getUiCopy } from '../shared/uiCopy';
import { preloadGameModule } from '../shared/gameModuleRegistry';
import { armSessionEntry } from '../shared/sessionEntry';
import { cn } from '../shared/ui/utils';

// Large glyphs and simple silhouettes stay legible in the small home-card badges.
const gameGlyphs: Record<GameIconId, React.ReactNode> = {
  letters: <text x="24" y="36" fontSize="36">A</text>,
  syllables: <><rect x="4" y="9" width="40" height="30" rx="7" /><text x="24" y="30" fontSize="23">MA</text></>,
  numbers: <><rect x="3" y="6" width="19" height="25" rx="5" /><rect x="17" y="17" width="19" height="25" rx="5" fill="var(--color-success-surface)" /><rect x="31" y="3" width="14" height="21" rx="4" /><text x="12" y="24" fontSize="20">1</text><text x="26" y="35" fontSize="20">2</text><text x="38" y="18" fontSize="14">3</text></>,
  counting: <><g fill="currentColor" stroke="none"><circle cx="10" cy="12" r="4" /><circle cx="25" cy="9" r="4" /><circle cx="13" cy="28" r="4" /><circle cx="29" cy="24" r="4" /></g><path d="M5 38h29m-29-3v6m29-6v6" /><text x="42" y="33" fontSize="19">4</text></>,
  compare: <><rect x="2" y="9" width="14" height="30" rx="5" /><rect x="32" y="9" width="14" height="30" rx="5" /><g fill="currentColor" stroke="none"><circle cx="9" cy="24" r="3" /><circle cx="39" cy="16" r="3" /><circle cx="39" cy="24" r="3" /><circle cx="39" cy="32" r="3" /></g><path d="m27 17-7 7 7 7" /></>,
  addition: <><text x="9" y="19" fontSize="18">2</text><path d="M20 11h8m-4-4v8" /><text x="39" y="19" fontSize="18">1</text><path d="M7 26h34" /><g fill="currentColor" stroke="none"><circle cx="12" cy="37" r="4" /><circle cx="24" cy="37" r="4" /><circle cx="36" cy="37" r="4" /></g></>,
  words: <><path d="M24 11c-7-5-14-5-20-3v30c7-2 14-1 20 3 6-4 13-5 20-3V8c-6-2-13-2-20 3Z" /><path d="M24 11v30" /></>,
  'first-letter': <><text x="16" y="35" fontSize="32">A</text><path d="M4 41h24m5-23h11m-11 9h8m-8 9h5" /></>,
  assembly: <><path d="M5 11h13v5a5 5 0 0 0 10 0v-5h15v27H28v-5a5 5 0 0 0-10 0v5H5Z" /></>,
  'complete-syllable': <><rect x="4" y="10" width="17" height="28" rx="5" strokeDasharray="4 4" /><rect x="27" y="10" width="17" height="28" rx="5" fill="currentColor" fillOpacity=".15" /></>,
  'complete-letter': <><text x="18" y="34" fontSize="32">?</text><path d="M33 19h11m-11 10h11M6 41h24" /></>,
  patterns: <><circle cx="10" cy="24" r="5" /><rect x="19" y="19" width="10" height="10" rx="2" /><circle cx="38" cy="24" r="5" strokeDasharray="3 3" /></>,
  'odd-one-out': <><circle cx="14" cy="14" r="6" /><circle cx="34" cy="14" r="6" /><circle cx="14" cy="34" r="6" /><path d="M34 27 41 40H27Z" /></>,
  matrices: <><rect x="6" y="6" width="16" height="16" rx="4" /><circle cx="34" cy="14" r="7" /><rect x="6" y="26" width="16" height="16" rx="4" fill="currentColor" fillOpacity=".2" /><rect x="26" y="26" width="16" height="16" rx="4" strokeDasharray="4 3" /></>,
  maze: <><rect x="5" y="5" width="38" height="38" rx="6" /><path d="M5 17h18v14h12M23 5v6M35 17v14m0 0v12" /><circle cx="11" cy="11" r="3" fill="currentColor" stroke="none" /><circle cx="37" cy="11" r="3" fill="currentColor" stroke="none" /></>,
  mirror: <><path d="M24 5v38" strokeDasharray="3 3" /><path d="M20 12 9 24l11 12Z" fill="currentColor" fillOpacity=".2" /><path d="M28 12 39 24 28 36Z" /></>,
  'code-path': <><rect x="6" y="8" width="14" height="14" rx="4" /><path d="M9 15h8m-3-3 3 3-3 3" /><rect x="28" y="8" width="14" height="14" rx="4" /><path d="M35 11v8m-3-3 3 3 3-3" /><rect x="17" y="27" width="14" height="14" rx="4" fill="currentColor" fillOpacity=".2" /><path d="m21 30 7 4-7 4Z" fill="currentColor" stroke="none" /></>,
  rotation: <><path d="M12 14h10v10h10v10H12Z" fill="currentColor" fillOpacity=".15" /><path d="M36 20a14 14 0 0 0-16-11" /><path d="m24 5-5 4 4 5" /></>,
  'rule-switch': <><circle cx="13" cy="14" r="7" /><path d="m35 7 7 12H28Z" /><path d="M17 31h14m-4-4 4 4-4 4m-6-4-4 4 4 4" /></>,
  detective: <><circle cx="21" cy="21" r="11" /><path d="m29 29 11 11" strokeWidth="3.5" /><circle cx="21" cy="21" r="4" fill="currentColor" stroke="none" /></>,
  sequence: <><rect x="7" y="25" width="9" height="14" rx="2.5" /><rect x="19.5" y="18" width="9" height="21" rx="2.5" fill="currentColor" fillOpacity=".2" /><rect x="32" y="10" width="9" height="29" rx="2.5" /></>,
};

export function GameIcon({ icon, className }: { icon: GameIconId; className?: string }) {
  return <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false" className={cn('[&_text]:fill-current [&_text]:stroke-0 [&_text]:font-black', className)}
    fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" textAnchor="middle">
    {gameGlyphs[icon]}
  </svg>;
}

export interface GameCardProps {
  game: GameDefinition;
  title?: string;
  locale?: string;
  /**
   * Already translated. Set when the game has nothing to ask: the card then looks inactive, says why
   * for the parent, and does nothing when tapped.
   */
  unplayableReason?: string;
  onClick?: () => void;
  className?: string;
}

const CATEGORY_BADGE_CLASSES: Record<GameCategoryId, string> = {
  literacy: 'bg-selected-surface text-focus',
  numeracy: 'bg-success-surface text-[#1f4e3d]',
  logic: 'bg-amber-100 text-amber-950',
};

/** Warms the game's chunk. A failed download surfaces later, when the route renders it. */
function warmGameModule(gameId: GameDefinition['id']) {
  preloadGameModule(gameId).catch(() => undefined);
}

export function GameCard({
  game,
  title,
  locale = 'sk',
  unplayableReason,
  onClick,
  className,
}: GameCardProps) {
  const resolvedTitle = title ?? getUiCopy(locale, game.titleKey);
  const titleId = useId();
  const reasonId = useId();

  const badge = (
    <div
      className={cn(
        'w-12 h-12 sm:w-14 sm:h-14 rounded-2xl flex items-center justify-center shrink-0 transition-transform',
        unplayableReason
          ? 'bg-border-subtle/50 text-text-muted'
          : cn('group-hover:scale-105', CATEGORY_BADGE_CLASSES[game.categoryId]),
      )}
      aria-hidden="true"
    >
      <GameIcon icon={game.icon} className="size-9 sm:size-10" />
    </div>
  );

  if (unplayableReason) {
    // No href, no navigation, no arming and no preloading: a child tapping here must not reach a
    // game with nothing to ask. A disabled link stays in the accessibility tree, so a screen reader
    // announces the title as unavailable and reads the reason. It is not a colour change alone.
    return (
      <div
        role="link"
        aria-disabled="true"
        tabIndex={0}
        aria-labelledby={titleId}
        aria-describedby={reasonId}
        data-testid="game-card"
        data-game-id={game.id}
        data-unplayable="true"
        className={cn(
          'relative flex flex-col justify-between h-full p-4 sm:p-5 rounded-[24px] sm:rounded-[28px]',
          'bg-canvas border border-dashed border-text-muted/40 text-left min-w-0 cursor-default',
          'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus outline-offset-2',
          className,
        )}
      >
        <div className="flex flex-col gap-3 min-w-0">
          {badge}
          <div className="min-w-0 flex flex-col gap-1">
            <h3 id={titleId} className="text-base sm:text-lg font-black text-text-muted leading-tight tracking-tight">
              {resolvedTitle}
            </h3>
            <p id={reasonId} className="text-xs sm:text-sm font-semibold text-text-muted leading-snug break-words">
              {unplayableReason}
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <Link
      to={game.path}
      state={{ fromHome: true }}
      data-testid="game-card"
      data-game-id={game.id}
      // The lazy game chunk starts downloading as soon as a pointer hovers/touches or focuses the card,
      // so it is usually ready by the time the tap completes.
      onPointerEnter={() => warmGameModule(game.id)}
      onFocus={() => warmGameModule(game.id)}
      onPointerDown={() => warmGameModule(game.id)}
      onClick={(event) => {
        // Once the URL is a game's, a repeat tap on a card still on screen (the pushState-to-commit
        // window, or Enter auto-repeat on a focused card) would push a second game entry and Back
        // would land on it. window.location is current the moment pushState runs.
        if (GAME_DEFINITIONS.some(({ path }) => path === window.location.pathname)) {
          event.preventDefault();
          return;
        }
        // A tap is the only way into a Session: browsers allow no sound before one.
        armSessionEntry(game.id);
        warmGameModule(game.id);
        onClick?.();
      }}
      className={cn(
        'group relative flex flex-col justify-between h-full p-4 sm:p-5 rounded-[24px] sm:rounded-[28px]',
        'bg-white border border-border-subtle shadow-sm',
        'hover:shadow-md hover:border-border-subtle/80',
        'active:translate-y-0.5 transition-all text-left min-w-0',
        'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus outline-offset-2',
        className,
      )}
    >
      <div className="flex flex-col gap-3 min-w-0">
        {badge}
        <div className="min-w-0 flex flex-col gap-1">
          <h3 className="text-base sm:text-lg font-black text-text-main leading-tight tracking-tight">
            {resolvedTitle}
          </h3>
        </div>
      </div>
    </Link>
  );
}
