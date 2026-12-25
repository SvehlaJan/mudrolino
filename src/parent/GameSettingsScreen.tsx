/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import type { GameId, GameSettings } from '../shared/types';
import { isWorksheetGame } from '../worksheets/worksheetCatalog';
import { GAME_DEFINITIONS_BY_ID } from '../shared/gameCatalog';
import { getUiCopy } from '../shared/uiCopy';
import { useContentLocale } from '../shared/contexts/ContentContext';
import { useParentAccess } from '../shared/contexts/useParentAccess';
import {
  markReturnFocusGameSetting,
  navigationHistory,
  normalizePath,
} from '../shared/navigation/navigationHistory';
import {
  armSessionEntry,
  clearInGameParentReturn,
  consumeInGameParentReturn,
  getInGameParentReturn,
} from '../shared/sessionEntry';
import { getSettingsSubtitle } from '../shared/settings/settingsRegistry';
import { AppScreen, BackButton, PageHeader, TopBar, cn, uiTokens } from '../shared/ui';
import { SettingsRenderer } from './SettingsRenderer';
import { GameGuideSection } from './GameGuideSection';
import { getGameGuide } from './gameGuideData';
import { useT } from '../shared/hooks/useT';

interface GameSettingsScreenProps {
  settings: GameSettings;
  onUpdate(next: GameSettings): void;
}

/**
 * Route component for /settings/games/:gameId, reached from the games overview
 * or directly from inside a game (behind ParentsGate). Shows the game's settings
 * first, followed by its developmental guide and verified research links.
 */
export function GameSettingsScreen({ settings, onUpdate }: GameSettingsScreenProps) {
  const { gameId } = useParams<{ gameId: string }>();
  const navigate = useNavigate();
  const { lock } = useParentAccess();
  const locale = useContentLocale();
  const t = useT();
  const [notice, setNotice] = useState<string | null>(null);

  const definition = gameId ? GAME_DEFINITIONS_BY_ID[gameId as GameId] : undefined;
  const pendingReturn = getInGameParentReturn();
  const canReturnToGame = Boolean(definition && pendingReturn && pendingReturn.gameId === definition.id);

  const handleBack = () => {
    const ret = getInGameParentReturn();
    if (definition && ret && ret.gameId === definition.id) {
      const prev = navigationHistory.getPreviousEntry();
      if (prev && prev.pathname === normalizePath(ret.path)) {
        // Defer lock to ParentAccessProvider on route exit so ParentsGate never flashes mid-popstate.
        navigate(-1);
        return;
      }
      consumeInGameParentReturn();
      lock();
      armSessionEntry(ret.gameId);
      navigate(ret.path, { replace: true });
      return;
    }
    if (definition) {
      markReturnFocusGameSetting(definition.id);
    }
    const prev = navigationHistory.getPreviousEntry();
    if (prev && prev.pathname === '/settings/games') {
      navigate(-1);
      return;
    }
    navigate('/settings/games', { replace: true });
  };

  if (!definition) {
    return (
      <AppScreen mode="parent" height="content" scroll="vertical" maxWidth="wide">
        <TopBar left={<BackButton onClick={handleBack} />} />
        <div data-testid="game-settings-not-found">
          <PageHeader title={t('Rodičovská zóna')} description={t('Nastavenia hry sa nenašli')} />
          <div className="mt-6 rounded-[28px] border-2 border-dashed border-border-subtle p-6 text-center text-text-muted">
            <p className="text-base font-medium">
              {t('Požadovaná hra neexistuje alebo nemá žiadne nastaviteľné parametre.')}
            </p>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center">
              <Link
                to="/settings/games"
                replace
                className={cn(
                  uiTokens.pressable,
                  'inline-flex items-center justify-center rounded-[20px] bg-accent-blue px-6 py-3 text-base font-bold text-text-main shadow-block hover:scale-[1.02] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus',
                )}
              >
                {t('Prehľad nastavení hier')}
              </Link>
              <Link
                to="/settings"
                replace
                className={cn(
                  uiTokens.pressable,
                  'inline-flex items-center justify-center rounded-[20px] bg-white px-6 py-3 text-base font-bold text-text-main shadow-block hover:scale-[1.02] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus',
                )}
              >
                {t('Rodičovská zóna')}
              </Link>
            </div>
          </div>
        </div>
      </AppScreen>
    );
  }

  const guide = getGameGuide(definition.id);
  const hasSettings = definition.settings.length > 0;
  const headerDescription = hasSettings ? t(getSettingsSubtitle(definition.id)) : t(guide.skill);

  return (
    <AppScreen mode="parent" height="content" scroll="vertical" maxWidth="narrow">
      <TopBar left={<BackButton onClick={handleBack} />} />
      <div data-testid="game-settings-detail" className="space-y-5 sm:space-y-6">
        <div>
          <p className="mb-1 text-xs font-bold uppercase tracking-wide text-text-muted">
            {t('Nastavenia hry')}
          </p>
          <PageHeader title={getUiCopy(locale, definition.titleKey)} description={headerDescription} />
        </div>

        {hasSettings ? (
          <div className="space-y-3">
            <SettingsRenderer
              gameId={definition.id}
              settings={settings}
              onUpdate={(next, noticeText) => {
                onUpdate(next);
                setNotice(noticeText ?? null);
              }}
            />
            {notice && (
              <p
                role="status"
                aria-live="polite"
                data-testid="setting-dependency-notice"
                className="rounded-2xl bg-accent-blue/15 px-4 py-3 text-sm font-bold text-text-main"
              >
                {t(notice)}
              </p>
            )}
          </div>
        ) : (
          <div className={cn(uiTokens.card, 'space-y-2')}>
            <p className="text-sm font-semibold text-text-muted sm:text-base">
              {t('Táto hra nemá dodatočné nastavenia obtiažnosti — používa slová a nahrávky zo sekcie Vlastný obsah.')}
            </p>
            <Link
              to="/content?section=words"
              className="inline-flex text-sm font-bold text-focus underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              {t('Upraviť slová vo Vlastnom obsahu')}
            </Link>
          </div>
        )}

        {isWorksheetGame(definition.id) && (
          <Link
            to={`/settings/worksheets?game=${definition.id}`}
            data-testid="game-settings-worksheet-link"
            className={cn(
              uiTokens.card,
              'flex items-center gap-3 text-sm font-bold text-text-main transition hover:scale-[1.01] focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus sm:text-base',
            )}
          >
            <Printer size={20} className="shrink-0 text-text-muted" aria-hidden="true" />
            <span>{t('Vytlačiť pracovný list k tejto hre')}</span>
          </Link>
        )}

        <GameGuideSection gameId={definition.id} />

        {canReturnToGame && (
          <div className="flex justify-center pt-1">
            <Link
              to="/settings/games"
              replace
              onClick={() => clearInGameParentReturn()}
              className="text-sm font-bold text-focus underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
            >
              {t('Zobraziť prehľad všetkých hier')}
            </Link>
          </div>
        )}
      </div>
    </AppScreen>
  );
}
