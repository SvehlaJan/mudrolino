/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useDeferredValue, useLayoutEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation, useNavigationType } from 'react-router-dom';
import { audioManager } from './shared/services/audioManager';
import { loadSettings, saveSettings } from './shared/services/settingsService';
import { loadAppSettings, saveAppSettings, AppSettings, applyFontFamily } from './shared/services/appSettingsStore';
import { GameSettings } from './shared/types';
import { ProtectedParentRoute } from './shared/components/ProtectedParentRoute';
import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { GameRoute } from './shared/components/GameRoute';
import { useParentAccess } from './shared/contexts/useParentAccess';
import { resolveDocumentTitle } from './shared/navigation/documentTitle';
import { navigationHistory, readHistoryIdx } from './shared/navigation/navigationHistory';
import { useScrollRestoration } from './shared/navigation/useScrollRestoration';
import { ParentLayout } from './parent/ParentLayout';
import { ParentDashboardScreen } from './parent/ParentDashboardScreen';
import { GameSettingsOverviewScreen } from './parent/GameSettingsOverviewScreen';
import { GameSettingsScreen } from './parent/GameSettingsScreen';
import { AppSettingsScreen } from './parent/AppSettingsScreen';
import { HelpFeedbackScreen } from './parent/HelpFeedbackScreen';
import { ContentProvider } from './shared/contexts/ContentContext';
import { GAME_DEFINITIONS } from './shared/gameCatalog';
import { GroupedHomeScreen } from './home/GroupedHomeScreen';
import { AvatarPreviewScreen } from './avatar/AvatarPreviewScreen';
import { AVATAR_POC_ENABLED } from './avatar/avatarConstants';
import { CompanionStageProvider } from './avatar/CompanionStageContext';
import { CustomContentScreen } from './content/CustomContentScreen';
import { PwaProvider } from './pwa/PwaProvider';
import { useAutosaveStatus, type AutosaveStatus } from './shared/hooks/useAutosaveStatus';
import { useT } from './shared/hooks/useT';

// Keep all gallery code and metadata outside the production dependency graph.
const UiKitScreen = import.meta.env.DEV || import.meta.env.MODE === 'test'
  ? React.lazy(() => import('./shared/ui/UiKitScreen').then(module => ({ default: module.UiKitScreen })))
  : null;

// Worksheets are a print-only tool; keep their layout and CSS out of the main bundle.
const WorksheetScreen = React.lazy(() => import('./worksheets/WorksheetScreen').then(module => ({ default: module.WorksheetScreen })));

// Initialize font attribute immediately on boot
applyFontFamily(loadAppSettings().fontFamily);

function AutosaveNotice({ status }: { status: AutosaveStatus }) {
  const t = useT();
  if (status === 'idle') return null;

  const message = status === 'saving'
    ? t('Ukladám nastavenia…')
    : status === 'saved'
      ? t('Nastavenia sú uložené.')
      : t('Nastavenia sa nepodarilo uložiť. Skontrolujte úložisko prehliadača.');

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 flex justify-center">
      <p
        aria-live="polite"
        className={status === 'error'
          ? 'max-w-md rounded-2xl bg-action-danger px-4 py-2.5 text-center text-sm font-bold text-white shadow-modal'
          : 'max-w-md rounded-2xl bg-text-main px-4 py-2.5 text-center text-sm font-bold text-white shadow-modal'}
        data-testid="autosave-status"
        role="status"
      >
        {message}
      </p>
    </div>
  );
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(loadSettings);
  const [appSettings, setAppSettings] = useState<AppSettings>(loadAppSettings);
  const locale = appSettings.locale;
  const location = useLocation();
  const navigationType = useNavigationType();
  const renderedLocation = useDeferredValue(location);
  const rawNavigate = useNavigate();
  const { unlocked } = useParentAccess();

  const navigate = useCallback((to: string) => {
    rawNavigate(to);
  }, [rawNavigate]);
  const saveGameSettings = useCallback((nextSettings: GameSettings) => saveSettings(nextSettings), []);
  const saveApplicationSettings = useCallback((nextSettings: AppSettings) => saveAppSettings(nextSettings), []);
  const gameSettingsAutosaveStatus = useAutosaveStatus(settings, saveGameSettings);
  const appSettingsAutosaveStatus = useAutosaveStatus(appSettings, saveApplicationSettings);
  const autosaveStatus: AutosaveStatus = gameSettingsAutosaveStatus === 'error' || appSettingsAutosaveStatus === 'error'
    ? 'error'
    : gameSettingsAutosaveStatus === 'saving' || appSettingsAutosaveStatus === 'saving'
      ? 'saving'
      : gameSettingsAutosaveStatus === 'saved' || appSettingsAutosaveStatus === 'saved'
        ? 'saved'
        : 'idle';

  // Apply font family on mount / layout
  useLayoutEffect(() => {
    applyFontFamily(appSettings.fontFamily);
  }, [appSettings.fontFamily]);

  // Mirror React Router's session history for this tab so Back buttons pop safely.
  useLayoutEffect(() => {
    navigationHistory.recordLocation(
      {
        key: location.key,
        idx: readHistoryIdx(),
        pathname: location.pathname,
        search: location.search,
      },
      navigationType,
    );
  }, [location.key, location.pathname, location.search, navigationType]);

  // Manage scroll restoration manually after deferred route commits.
  useScrollRestoration(location, renderedLocation);

  // Sync locale with AudioManager and the document, so screen readers and
  // hyphenation use the family's language.
  useEffect(() => {
    audioManager.updateLocale(appSettings.locale);
  }, [appSettings.locale]);
  useLayoutEffect(() => {
    document.documentElement.lang = appSettings.locale;
  }, [appSettings.locale]);
  useEffect(() => {
    document.title = resolveDocumentTitle(renderedLocation.pathname, locale, unlocked);
  }, [renderedLocation.pathname, locale, unlocked]);

  // Audio unlocker for browsers that require a user gesture
  useEffect(() => {
    const unlockAudio = () => {
      if (
        typeof window !== 'undefined' &&
        'speechSynthesis' in window &&
        window.speechSynthesis &&
        typeof SpeechSynthesisUtterance !== 'undefined'
      ) {
        try {
          const utterance = new SpeechSynthesisUtterance('');
          window.speechSynthesis.speak(utterance);
        } catch {
          // Ignore WebView speech synthesis restrictions; MP3 playback does not depend on it.
        }
      }
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };

    window.addEventListener('click', unlockAudio);
    window.addEventListener('touchstart', unlockAudio);

    return () => {
      window.removeEventListener('click', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
    };
  }, []);

  const handleDataRestored = useCallback(() => {
    setSettings(loadSettings());
    setAppSettings(loadAppSettings());
  }, []);

  const handleOpenSettings = useCallback(() => {
    navigate('/settings');
  }, [navigate]);

  return (
    <PwaProvider locale={locale}>
    <ContentProvider locale={locale}>
    <CompanionStageProvider companionMode={appSettings.companionMode}>
    <div className="min-h-screen bg-bg-light font-app text-text-main relative">
      <div className="w-full min-h-screen">
        <React.Suspense fallback={null}>
        <Routes location={renderedLocation}>
          <Route
            path="/"
            element={
              <GroupedHomeScreen
                settings={settings}
                onOpenSettings={handleOpenSettings}
                locale={locale}
              />
            }
          />
          {GAME_DEFINITIONS.map(game => (
            <Route
              key={game.id}
              path={game.path}
              element={<GameRoute key={game.id} gameId={game.id} settings={settings} />}
            />
          ))}
          <Route element={<ProtectedParentRoute />}>
            <Route element={<ParentLayout />}>
              <Route path="/settings" element={<ParentDashboardScreen />} />
              <Route path="/settings/games" element={<GameSettingsOverviewScreen settings={settings} />} />
              <Route
                path="/settings/games/:gameId"
                element={<GameSettingsScreen settings={settings} onUpdate={setSettings} />}
              />
              <Route
                path="/settings/app"
                element={<AppSettingsScreen appSettings={appSettings} onUpdate={setAppSettings} onDataRestored={handleDataRestored} />}
              />
              <Route path="/settings/help" element={<HelpFeedbackScreen />} />
              <Route
                path="/settings/worksheets"
                element={
                  <ErrorBoundary>
                    <React.Suspense fallback={null}>
                      <WorksheetScreen settings={settings} />
                    </React.Suspense>
                  </ErrorBoundary>
                }
              />
              <Route
                path="/content"
                element={
                  <ErrorBoundary>
                    <CustomContentScreen />
                  </ErrorBoundary>
                }
              />
              <Route path="/recordings" element={<Navigate to="/content" replace />} />
            </Route>
          </Route>
          <Route
            path="/avatar-preview"
            element={
              <ErrorBoundary>
                {AVATAR_POC_ENABLED || import.meta.env.DEV ? <AvatarPreviewScreen /> : <Navigate to="/" replace />}
              </ErrorBoundary>
            }
          />
          <Route
            path="/ui-kit"
            element={
              <ErrorBoundary>
                {UiKitScreen ? (
                  <React.Suspense fallback={<p role="status" className="p-6">Načítavam knižnicu komponentov…</p>}>
                    <UiKitScreen />
                  </React.Suspense>
                ) : <Navigate to="/" replace />}
              </ErrorBoundary>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </React.Suspense>
        {renderedLocation.pathname.startsWith('/settings') && unlocked && <AutosaveNotice status={autosaveStatus} />}
      </div>
    </div>
    </CompanionStageProvider>
    </ContentProvider>
    </PwaProvider>
  );
}
