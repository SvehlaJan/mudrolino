/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronUp, Download, Printer, RefreshCw, SlidersHorizontal, X } from 'lucide-react';
import { useSafeBack } from '../shared/navigation/useSafeBack';
import {
  AppScreen,
  BackButton,
  Button,
  Card,
  PageHeader,
  RadioGroupControl,
  SegmentedChoice,
  TopBar,
  cn,
} from '../shared/ui';
import { useContent } from '../shared/contexts/ContentContext';
import { GAME_CATEGORIES, GAME_DEFINITIONS_BY_ID, type GameCategoryId } from '../shared/gameCatalog';
import { useT } from '../shared/hooks/useT';
import { SETTINGS_BY_ID } from '../shared/settings/settingsRegistry';
import type { GameSettings } from '../shared/types';
import { getUiCopy } from '../shared/uiCopy';
import { createWorksheetSeed } from './seededRandom';
import {
  getCuratedGamesForPreset,
  getDefaultAnswerModeForPreset,
  isWorksheetGame,
  LEVEL_PRESET_LABELS,
  PAGE_COUNT_OPTIONS,
  resolveEffectiveSettings,
  WORKSHEET_GAME_IDS,
  WORKSHEET_GAME_META,
  type WorksheetAnswerMode,
  type WorksheetGameId,
  type WorksheetLevelPreset,
  type WorksheetPageCount,
} from './worksheetCatalog';
import { worksheetFileBaseName, takeNextWorksheetFileNumber } from './worksheetFile';
import {
  buildWorksheet,
  getWorksheetUnavailableReason,
  type WorksheetContent,
} from './worksheetLogic';
import { renderSheetsToPdf, downloadBlob } from './worksheetPdfExport';
import { loadWorksheetPrefs, saveWorksheetPrefs, type WorksheetPrefs } from './worksheetPrefs';
import { GameThumbnail } from '../shared/components/GameThumbnail';
import { WorksheetDocument } from './WorksheetSheets';
import './worksheet.css';

function readSeed(value: string | null): number | null {
  if (value === null || !/^\d{1,10}$/.test(value)) return null;
  return Number(value) >>> 0;
}

function readFocusedGame(value: string | null): WorksheetGameId | null {
  if (value === null) return null;
  return isWorksheetGame(value) ? value : null;
}

const LEVEL_PRESETS: readonly WorksheetLevelPreset[] = ['settings', 'age-3-4', 'age-4-5', 'age-6-7'];

function summarizeGameSettings(gameId: WorksheetGameId, settings: GameSettings, t: (s: string) => string): string {
  const def = GAME_DEFINITIONS_BY_ID[gameId];
  if (def.settings.length === 0) return t('Vlastné slová');
  return def.settings
    .map(settingId => t(SETTINGS_BY_ID[settingId].summarize(settings)))
    .join(' · ');
}

export function WorksheetScreen({ settings }: { settings: GameSettings }) {
  const handleBack = useSafeBack('/settings');
  const t = useT();
  const { locale, letterItems, wordItems, syllableItems } = useContent();
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedGameParam = readFocusedGame(searchParams.get('game'));

  const [seed, setSeed] = useState(() => readSeed(searchParams.get('seed')) ?? createWorksheetSeed());
  const [prefs, setPrefs] = useState<WorksheetPrefs>(() => loadWorksheetPrefs());
  const [focusedGame, setFocusedGame] = useState<WorksheetGameId | null>(focusedGameParam);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [slotRerolls, setSlotRerolls] = useState<Record<string, number>>({});
  const [pdfState, setPdfState] = useState<'idle' | 'working' | 'error'>('idle');
  const [pdfProgress, setPdfProgress] = useState<{ current: number; total: number } | null>(null);
  const pdfRootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setFocusedGame(focusedGameParam);
  }, [focusedGameParam]);

  useEffect(() => {
    saveWorksheetPrefs(prefs);
  }, [prefs]);

  const effectiveSettings = useMemo(
    () => resolveEffectiveSettings(settings, prefs.levelPreset),
    [settings, prefs.levelPreset],
  );

  const content: WorksheetContent = useMemo(
    () => ({ letterItems, wordItems, syllableItems, settings: effectiveSettings }),
    [letterItems, wordItems, syllableItems, effectiveSettings],
  );

  const unavailable = useMemo(
    () => new Map(WORKSHEET_GAME_IDS.map(gameId => [gameId, getWorksheetUnavailableReason(gameId, content)])),
    [content],
  );

  const activeGameIds: readonly WorksheetGameId[] = useMemo(() => {
    if (focusedGame) return [focusedGame];
    if (prefs.customGameIds !== null) return prefs.customGameIds;
    return getCuratedGamesForPreset(prefs.levelPreset, prefs.categories);
  }, [focusedGame, prefs.customGameIds, prefs.levelPreset, prefs.categories]);

  const playableSelectedCount = useMemo(
    () => activeGameIds.filter(id => unavailable.get(id) === null).length,
    [activeGameIds, unavailable],
  );

  const pages = useMemo(
    () => buildWorksheet({
      gameIds: activeGameIds,
      pageCount: prefs.pageCount,
      seed,
      answerMode: prefs.answerMode,
      content,
      slotRerolls,
    }),
    [activeGameIds, prefs.pageCount, seed, prefs.answerMode, content, slotRerolls],
  );

  const levelLabel = prefs.levelPreset === 'settings'
    ? t('Pracovný list')
    : t(LEVEL_PRESET_LABELS[prefs.levelPreset]);

  function clearFocusParam() {
    if (!focusedGame) return;
    setFocusedGame(null);
    const next = new URLSearchParams(searchParams);
    next.delete('game');
    setSearchParams(next, { replace: true });
  }

  function toggleCategory(categoryId: GameCategoryId) {
    clearFocusParam();
    setSlotRerolls({});
    setPrefs(current => {
      const exists = current.categories.includes(categoryId);
      const nextCategories = exists
        ? current.categories.filter(id => id !== categoryId)
        : [...current.categories, categoryId];
      return {
        ...current,
        categories: nextCategories,
        customGameIds: null,
      };
    });
  }

  function selectLevelPreset(levelPreset: WorksheetLevelPreset) {
    clearFocusParam();
    setSlotRerolls({});
    setPrefs(current => {
      const suggestedMode = getDefaultAnswerModeForPreset(levelPreset);
      return {
        ...current,
        levelPreset,
        answerMode: suggestedMode ?? current.answerMode,
        customGameIds: null,
      };
    });
  }

  function selectPageCount(pageCount: WorksheetPageCount) {
    setSlotRerolls({});
    setPrefs(current => ({ ...current, pageCount }));
  }

  function selectAnswerMode(answerMode: WorksheetAnswerMode) {
    setSlotRerolls({});
    setPrefs(current => ({ ...current, answerMode }));
  }

  function toggleGame(gameId: WorksheetGameId) {
    if (unavailable.get(gameId)) return;
    clearFocusParam();
    setSlotRerolls({});
    setPrefs(current => {
      const base = focusedGame
        ? [focusedGame]
        : (current.customGameIds ?? getCuratedGamesForPreset(current.levelPreset, current.categories));
      const next = new Set(base);
      if (next.has(gameId)) next.delete(gameId);
      else next.add(gameId);
      return {
        ...current,
        customGameIds: WORKSHEET_GAME_IDS.filter(id => next.has(id)),
      };
    });
  }

  function setCategoryAll(categoryId: GameCategoryId, checked: boolean) {
    clearFocusParam();
    setSlotRerolls({});
    setPrefs(current => {
      const base = focusedGame
        ? [focusedGame]
        : (current.customGameIds ?? getCuratedGamesForPreset(current.levelPreset, current.categories));
      const next = new Set(base);
      for (const gameId of WORKSHEET_GAME_IDS) {
        if (WORKSHEET_GAME_META[gameId].categoryId !== categoryId) continue;
        if (checked && unavailable.get(gameId) === null) next.add(gameId);
        else next.delete(gameId);
      }
      return {
        ...current,
        customGameIds: WORKSHEET_GAME_IDS.filter(id => next.has(id)),
      };
    });
  }

  function handleRerollSlot(slotId: string) {
    setSlotRerolls(current => ({ ...current, [slotId]: (current[slotId] ?? 0) + 1 }));
  }

  function handleRegenerate() {
    setSlotRerolls({});
    setSeed(createWorksheetSeed());
  }

  function nextFileBaseName(): string {
    return worksheetFileBaseName(locale, takeNextWorksheetFileNumber());
  }

  function handlePrint() {
    const previousTitle = window.document.title;
    window.document.title = nextFileBaseName();
    const restoreTitle = () => {
      window.document.title = previousTitle;
      window.removeEventListener('afterprint', restoreTitle);
    };
    window.addEventListener('afterprint', restoreTitle);
    window.print();
  }

  async function handleDownloadPdf() {
    flushSync(() => {
      setPdfState('working');
      setPdfProgress({ current: 1, total: pages.length });
    });
    try {
      const sheets = Array.from(pdfRootRef.current?.querySelectorAll<HTMLElement>('.ws-sheet') ?? []);
      const baseName = nextFileBaseName();
      const pdf = await renderSheetsToPdf(sheets, baseName, (current, total) => {
        setPdfProgress({ current, total });
      });
      downloadBlob(pdf, `${baseName}.pdf`);
      setPdfState('idle');
      setPdfProgress(null);
    } catch (error) {
      console.warn('[Worksheets] PDF export failed', error);
      setPdfState('error');
      setPdfProgress(null);
    }
  }

  const printableDocument = (
    <WorksheetDocument
      pages={pages}
      answerMode={prefs.answerMode}
      levelLabel={levelLabel}
      locale={locale}
      t={t}
    />
  );

  const previewDocument = (
    <WorksheetDocument
      pages={pages}
      answerMode={prefs.answerMode}
      levelLabel={levelLabel}
      locale={locale}
      t={t}
      onRerollSlot={handleRerollSlot}
    />
  );

  const status = pages.length === 0
    ? t('Vyberte aspoň jednu hru.')
    : pdfState === 'working' && pdfProgress
      ? t('Pripravujem PDF ({current} / {total})…', pdfProgress)
      : pdfState === 'error'
        ? t('PDF sa nepodarilo pripraviť. Skúste to znova alebo použite Vytlačiť a Uložiť ako PDF.')
        : t('Počet strán: {count}', { count: pages.length });

  const activeSet = useMemo(() => new Set(activeGameIds), [activeGameIds]);

  return (
    <AppScreen mode="parent" height="content" scroll="vertical" maxWidth="narrow">
      <TopBar left={<BackButton onClick={handleBack} />} />
      <PageHeader
        title={t('Pracovné listy')}
        description={t('Namiešajte pestrý pracovný zošit na papier — po 4 väčších úlohách na A4.')}
      />

      {focusedGame && (
        <div
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-accent-blue bg-accent-blue/15 px-4 py-3 text-sm font-bold text-text-main"
          data-testid="worksheet-focus-banner"
        >
          <span>
            {t('Zamerané na hru: {game}', { game: getUiCopy(locale, GAME_DEFINITIONS_BY_ID[focusedGame].titleKey) })}
          </span>
          <button
            type="button"
            onClick={clearFocusParam}
            className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-text-main shadow-sm transition hover:bg-slate-50 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
          >
            <X size={14} aria-hidden="true" />
            {t('Späť na celý mix')}
          </button>
        </div>
      )}

      <Card className="mt-5 space-y-5 sm:mt-6">
        <div>
          <h3 className="text-lg font-bold sm:text-xl">{t('Zameranie')}</h3>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {GAME_CATEGORIES.map(category => {
              const pressed = !focusedGame && prefs.customGameIds === null
                ? prefs.categories.includes(category.id)
                : WORKSHEET_GAME_IDS.some(id => WORKSHEET_GAME_META[id].categoryId === category.id && activeSet.has(id));
              return (
                <button
                  key={category.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => toggleCategory(category.id)}
                  className={cn(
                    'rounded-2xl border-2 px-4 py-2 text-sm font-bold transition focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus sm:text-base',
                    pressed
                      ? 'border-text-main bg-accent-blue text-text-main shadow-block'
                      : 'border-border-subtle bg-white text-text-muted hover:bg-slate-50',
                  )}
                >
                  {getUiCopy(locale, category.titleKey)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <div>
            <h3 className="text-lg font-bold sm:text-xl">{t('Počet strán')}</h3>
            <div className="mt-2.5">
              <SegmentedChoice<WorksheetPageCount>
                ariaLabel={t('Počet strán')}
                options={PAGE_COUNT_OPTIONS}
                selected={prefs.pageCount}
                onSelect={selectPageCount}
              />
            </div>
          </div>

          <div>
            <h3 className="text-lg font-bold sm:text-xl">{t('Ako dieťa odpovedá')}</h3>
            <div className="mt-2.5">
              <RadioGroupControl<WorksheetAnswerMode>
                ariaLabel={t('Ako dieťa odpovedá')}
                tone="accent"
                value={prefs.answerMode}
                onValueChange={selectAnswerMode}
                options={[
                  { value: 'circle', label: t('Krúžkuje') },
                  { value: 'write', label: t('Píše') },
                ]}
              />
            </div>
          </div>
        </div>

        <div>
          <h3 className="text-lg font-bold sm:text-xl">{t('Úroveň pre tlač')}</h3>
          <p className="mt-1 text-xs font-medium text-text-muted sm:text-sm">
            {t('Prepínač veku platí len pre tento zošit a nemení nastavenia hier.')}
          </p>
          <div className="mt-2.5">
            <RadioGroupControl<WorksheetLevelPreset>
              ariaLabel={t('Úroveň pre tlač')}
              tone="primary"
              value={prefs.levelPreset}
              onValueChange={selectLevelPreset}
              options={LEVEL_PRESETS.map(value => ({
                value,
                label: t(LEVEL_PRESET_LABELS[value]),
              }))}
            />
          </div>
        </div>
      </Card>

      <Card className="mt-5 sm:mt-6">
        <button
          type="button"
          aria-expanded={pickerOpen}
          data-testid="worksheet-picker-toggle"
          onClick={() => setPickerOpen(open => !open)}
          className="flex w-full items-center justify-between gap-3 text-left focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus"
        >
          <span className="flex items-center gap-2.5 text-lg font-bold sm:text-xl">
            <SlidersHorizontal size={20} className="text-text-muted" aria-hidden="true" />
            {t('Upraviť výber hier')}
          </span>
          <span className="flex items-center gap-2">
            <span className="rounded-full bg-accent-blue/30 px-2.5 py-0.5 text-xs font-extrabold text-text-main sm:text-sm">
              {`${playableSelectedCount} / ${WORKSHEET_GAME_IDS.length}`}
            </span>
            {pickerOpen ? <ChevronUp size={20} aria-hidden="true" /> : <ChevronDown size={20} aria-hidden="true" />}
          </span>
        </button>

        {pickerOpen && (
          <div className="mt-5 space-y-6" data-testid="worksheet-picker-panel">
            {GAME_CATEGORIES.map(category => {
              const categoryGames = WORKSHEET_GAME_IDS
                .filter(id => WORKSHEET_GAME_META[id].categoryId === category.id)
                .sort((a, b) => GAME_DEFINITIONS_BY_ID[a].order - GAME_DEFINITIONS_BY_ID[b].order);
              return (
                <section key={category.id} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-base font-extrabold text-text-main sm:text-lg">
                      {getUiCopy(locale, category.titleKey)}
                    </h4>
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setCategoryAll(category.id, true)}
                        className="rounded-lg px-2 py-1 text-focus hover:bg-accent-blue/15 focus-visible:outline focus-visible:outline-[2px] focus-visible:outline-focus"
                      >
                        {t('Všetko')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCategoryAll(category.id, false)}
                        className="rounded-lg px-2 py-1 text-text-muted hover:bg-slate-100 focus-visible:outline focus-visible:outline-[2px] focus-visible:outline-focus"
                      >
                        {t('Nič')}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {categoryGames.map(gameId => {
                      const def = GAME_DEFINITIONS_BY_ID[gameId];
                      const reason = unavailable.get(gameId);
                      const checked = !reason && activeSet.has(gameId);
                      return (
                        <div
                          key={gameId}
                          role="switch"
                          aria-checked={checked}
                          aria-disabled={Boolean(reason)}
                          tabIndex={reason ? -1 : 0}
                          data-testid={`worksheet-game-card-${gameId}`}
                          onClick={() => toggleGame(gameId)}
                          onKeyDown={event => {
                            if (event.key === ' ' || event.key === 'Enter') {
                              event.preventDefault();
                              toggleGame(gameId);
                            }
                          }}
                          className={cn(
                            'flex items-center gap-3 rounded-2xl border-2 p-2.5 transition select-none focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-focus',
                            reason
                              ? 'cursor-not-allowed border-dashed border-border-subtle bg-slate-50 opacity-60'
                              : checked
                                ? 'cursor-pointer border-text-main bg-accent-blue/15 shadow-sm'
                                : 'cursor-pointer border-border-subtle bg-white hover:bg-slate-50',
                          )}
                        >
                          <GameThumbnail gameId={gameId} variant="worksheet" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-extrabold text-text-main sm:text-base">
                              {getUiCopy(locale, def.titleKey)}
                            </div>
                            <div className="mt-0.5 text-xs font-semibold text-text-muted">
                              {reason ? t(reason) : summarizeGameSettings(gameId, effectiveSettings, t)}
                            </div>
                            {def.settings.length > 0 && prefs.levelPreset === 'settings' && (
                              <Link
                                to={`/settings/games/${gameId}`}
                                onClick={event => event.stopPropagation()}
                                className="mt-1 inline-block text-xs font-bold text-focus underline-offset-2 hover:underline"
                              >
                                {t('Nastaviť')}
                              </Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </Card>

      <div className="mt-5 flex flex-wrap items-center gap-3 sm:mt-6">
        <Button tone="primary" icon={<Printer size={20} />} disabled={pages.length === 0} onClick={handlePrint}>
          {t('Vytlačiť')}
        </Button>
        <Button
          tone="neutral"
          icon={<Download size={20} />}
          disabled={pages.length === 0 || pdfState === 'working'}
          onClick={() => void handleDownloadPdf()}
        >
          {t('Stiahnuť PDF')}
        </Button>
        <Button tone="neutral" icon={<RefreshCw size={20} />} onClick={handleRegenerate}>
          {t('Nové úlohy')}
        </Button>
        <span role="status" className="text-sm font-bold text-text-muted sm:text-base" data-testid="worksheet-sheet-count">
          {status}
        </span>
      </div>

      {pages.length > 0 && (
        <section aria-label={t('Náhľad')} className="mt-6 space-y-5 pb-10" data-testid="worksheet-preview">
          <h3 className="text-xl font-bold sm:text-2xl">{t('Náhľad')}</h3>
          <div className="space-y-5 [&>.ws-sheet]:rounded-2xl [&>.ws-sheet]:shadow-block">{previewDocument}</div>
        </section>
      )}

      {createPortal(<div id="worksheet-print-root">{printableDocument}</div>, window.document.body)}
      {pdfState === 'working' && createPortal(
        <div id="worksheet-pdf-root" ref={pdfRootRef} aria-hidden="true">{printableDocument}</div>,
        window.document.body,
      )}
    </AppScreen>
  );
}
