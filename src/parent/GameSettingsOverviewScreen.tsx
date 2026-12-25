/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { Link, useNavigationType } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import type { GameSettings } from '../shared/types';
import { GAME_CATEGORIES, GAME_DEFINITIONS } from '../shared/gameCatalog';
import {
  consumeReturnFocusGameSetting,
  hasReturnFocusGameSetting,
} from '../shared/navigation/navigationHistory';
import { useSafeBack } from '../shared/navigation/useSafeBack';
import { SETTINGS_BY_ID } from '../shared/settings/settingsRegistry';
import { getUiCopy } from '../shared/uiCopy';
import { useContentLocale } from '../shared/contexts/ContentContext';
import { GameThumbnail } from '../shared/components/GameThumbnail';
import { AppScreen, BackButton, PageHeader, TopBar, cn, uiTokens } from '../shared/ui';
import { MethodologyOverviewSection } from './GameGuideSection';
import { getGameGuide } from './gameGuideData';
import { useT } from '../shared/hooks/useT';

const GAMES_BY_CATEGORY = [...GAME_CATEGORIES]
  .sort((a, b) => a.order - b.order)
  .map(category => ({
    category,
    games: GAME_DEFINITIONS.filter(game => game.categoryId === category.id).sort((a, b) => a.order - b.order),
  }));

interface GameSettingsListProps {
  settings: GameSettings;
  navRef: React.RefObject<HTMLElement | null>;
}

/** Categorized list of all 21 games linking to each game's unified settings + guide screen. */
function GameSettingsList({ settings, navRef }: GameSettingsListProps) {
  const locale = useContentLocale();
  const t = useT();

  return (
    <nav ref={navRef} aria-label={t('Nastavenia hier')} className="space-y-6">
      {GAMES_BY_CATEGORY.map(({ category, games }) => (
        <section key={category.id} aria-labelledby={`parent-category-${category.id}`} className="space-y-2.5">
          <h2
            id={`parent-category-${category.id}`}
            className="px-1 text-xs font-extrabold uppercase tracking-wide text-text-muted sm:text-sm"
          >
            {getUiCopy(locale, category.titleKey)}
          </h2>
          {games.map(game => {
            const guide = getGameGuide(game.id);
            const summary =
              game.settings.length > 0
                ? game.settings
                    .map(id => `${t(SETTINGS_BY_ID[id].label)}: ${t(SETTINGS_BY_ID[id].summarize(settings))}`)
                    .join(' · ')
                : t(guide.skill);

            return (
              <Link
                key={game.id}
                to={`/settings/games/${game.id}`}
                data-game-id={game.id}
                className={cn(
                  uiTokens.card,
                  'flex items-center justify-between gap-3 text-text-main transition-all hover:scale-[1.01] active:translate-y-1 active:shadow-block-pressed focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus',
                )}
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <GameThumbnail gameId={game.id} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-lg font-bold leading-tight sm:text-xl">
                        {getUiCopy(locale, game.titleKey)}
                      </span>
                      <span className="rounded-full bg-selected-surface px-2.5 py-0.5 text-xs font-extrabold text-focus">
                        {t(guide.ageRange)}
                      </span>
                    </div>
                    <span className="mt-0.5 block truncate text-sm font-medium text-text-muted">{summary}</span>
                  </div>
                </div>
                <ChevronRight size={22} className="shrink-0 text-text-muted" aria-hidden="true" />
              </Link>
            );
          })}
        </section>
      ))}
    </nav>
  );
}

interface GameSettingsOverviewScreenProps {
  settings: GameSettings;
}

export function GameSettingsOverviewScreen({ settings }: GameSettingsOverviewScreenProps) {
  const handleBack = useSafeBack('/settings');
  const navigationType = useNavigationType();
  const navRef = useRef<HTMLElement | null>(null);
  const t = useT();

  useEffect(() => {
    if (!hasReturnFocusGameSetting()) return;
    const gameId = consumeReturnFocusGameSetting();
    if (navigationType === 'POP' && gameId) {
      navRef.current
        ?.querySelector<HTMLAnchorElement>(`a[data-game-id="${CSS.escape(gameId)}"]`)
        ?.focus({ preventScroll: true });
    }
  }, [navigationType]);

  return (
    <AppScreen mode="parent" height="content" scroll="vertical" maxWidth="narrow">
      <TopBar left={<BackButton onClick={handleBack} />} />
      <PageHeader
        title={t('Nastavenia hier')}
        description={t('Obtiažnosť, ako jednotlivé hry rozvíjajú dieťa a overené vedecké zdroje.')}
      />
      <div className="mt-5 space-y-6 sm:mt-6">
        <GameSettingsList settings={settings} navRef={navRef} />
        <MethodologyOverviewSection />
      </div>
    </AppScreen>
  );
}
