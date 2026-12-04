import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bone,
  Footprints,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import { AvatarPresenter } from './AvatarPresenter';
import { resolveCompanionClipName } from './avatarFrameloop';
import {
  BEAR_PREVIEW_CATEGORIES,
  BEAR_PREVIEW_CLIPS,
  BEAR_PREVIEW_VIEWS,
  filterBearPreviewClips,
  resolveBearPreviewView,
  type BearPreviewCategory,
  type BearPreviewView,
} from './bearPreviewCatalog';
import { getPublishedCompanionConfig, LOCAL_COMPANION_MODEL_URL } from './companionConfig';
import type { CompanionClipName } from './companionCelebration';

type ModelSource = 'local' | 'published';

const DEFAULT_CLIP: CompanionClipName = 'celebrate';
const SPEEDS: readonly (0.25 | 0.5 | 1)[] = [0.25, 0.5, 1];

export function BearCompanionStudio() {
  const [params, setParams] = useSearchParams();
  const publishedConfig = useMemo(() => getPublishedCompanionConfig(), []);

  const initialClip =
    BEAR_PREVIEW_CLIPS.find((clip) => clip.name === params.get('clip'))?.name ?? DEFAULT_CLIP;
  const initialView = resolveBearPreviewView(params.get('view'));

  const [modelSource, setModelSource] = useState<ModelSource>('local');
  const [activeClip, setActiveClip] = useState<CompanionClipName>(initialClip);
  const [view, setView] = useState<BearPreviewView>(initialView);
  const [category, setCategory] = useState<BearPreviewCategory>('all');
  const [query, setQuery] = useState('');

  const [paused, setPaused] = useState(false);
  const [scrubProgress, setScrubProgress] = useState(0);
  const [timeScale, setTimeScale] = useState<0.25 | 0.5 | 1>(1);
  const [playbackMode, setPlaybackMode] = useState<'loop' | 'once'>('loop');
  const [playNonce, setPlayNonce] = useState(0);
  const [showSkeleton, setShowSkeleton] = useState(false);

  const [walkDemo, setWalkDemo] = useState<{ active: boolean; dir: 1 | -1 }>({
    active: false,
    dir: 1,
  });
  const walkTimerRef = useRef<number | null>(null);
  const cameraResetRef = useRef<(() => void) | null>(null);

  const [animations, setAnimations] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const activeModelUrl =
    modelSource === 'published' && publishedConfig ? publishedConfig.modelUrl : LOCAL_COMPANION_MODEL_URL;

  const updateUrl = useCallback(
    (nextClip: CompanionClipName, nextView: BearPreviewView) => {
      const next = new URLSearchParams(params);
      if (nextClip === DEFAULT_CLIP && !next.has('clip')) {
        // Keep clean default URLs unless user explicitly navigates away or already has ?clip=
      } else {
        next.set('clip', nextClip);
      }
      if (nextView === 'front' && !next.has('view')) {
        // Keep clean default view URLs
      } else {
        next.set('view', nextView);
      }
      if (next.toString() !== params.toString()) {
        setParams(next, { replace: true });
      }
    },
    [params, setParams],
  );

  const selectClip = useCallback(
    (clipName: CompanionClipName) => {
      setActiveClip(clipName);
      setPaused(false);
      setScrubProgress(0);
      setPlayNonce((n) => n + 1);
      updateUrl(clipName, view);
    },
    [updateUrl, view],
  );

  const selectView = useCallback(
    (nextView: BearPreviewView) => {
      setView(nextView);
      updateUrl(activeClip, nextView);
    },
    [activeClip, updateUrl],
  );

  const switchModelSource = useCallback(
    (nextSource: ModelSource) => {
      if (nextSource === modelSource) return;
      if (nextSource === 'published' && !publishedConfig) return;
      setModelSource(nextSource);
      setReady(false);
      setLoadError(null);
      setAnimations([]);
    },
    [modelSource, publishedConfig],
  );

  const retryLoad = useCallback(() => {
    setReady(false);
    setLoadError(null);
    setAnimations([]);
    setReloadNonce((n) => n + 1);
  }, []);

  const triggerWalkDemo = useCallback(() => {
    if (walkTimerRef.current !== null) {
      window.clearTimeout(walkTimerRef.current);
      walkTimerRef.current = null;
    }
    setPaused(false);
    setWalkDemo((prev) => ({ active: true, dir: prev.dir === 1 ? -1 : 1 }));
    walkTimerRef.current = window.setTimeout(() => {
      setWalkDemo((prev) => ({ ...prev, active: false }));
      walkTimerRef.current = null;
    }, 1100);
  }, []);

  useEffect(() => {
    return () => {
      if (walkTimerRef.current !== null) {
        window.clearTimeout(walkTimerRef.current);
      }
    };
  }, []);

  const visibleClips = useMemo(() => filterBearPreviewClips(category, query), [category, query]);
  const categoryCounts = useMemo(
    () =>
      Object.fromEntries(
        BEAR_PREVIEW_CATEGORIES.map((item) => [item.id, filterBearPreviewClips(item.id).length]),
      ) as Record<BearPreviewCategory, number>,
    [],
  );

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        setPaused((prev) => !prev);
        return;
      }
      if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && visibleClips.length > 0) {
        event.preventDefault();
        const currentIndex = visibleClips.findIndex((clip) => clip.name === activeClip);
        const step = event.key === 'ArrowRight' ? 1 : -1;
        const nextIndex =
          currentIndex < 0
            ? 0
            : (currentIndex + step + visibleClips.length) % visibleClips.length;
        selectClip(visibleClips[nextIndex].name);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeClip, selectClip, visibleClips]);

  const activeMeta = useMemo(
    () => BEAR_PREVIEW_CLIPS.find((clip) => clip.name === activeClip) ?? BEAR_PREVIEW_CLIPS[0],
    [activeClip],
  );

  const requestedClip = walkDemo.active ? 'walk' : activeClip;
  const resolvedClip =
    animations.length > 0 ? (resolveCompanionClipName(requestedClip, animations) ?? requestedClip) : requestedClip;
  const isFallbackClip = animations.length > 0 && resolvedClip !== requestedClip;

  const inspection = useMemo(
    () => ({
      paused,
      progress: paused ? scrubProgress : undefined,
      timeScale,
      view,
    }),
    [paused, scrubProgress, timeScale, view],
  );

  const playback = useMemo(
    () =>
      walkDemo.active
        ? { mode: 'loop' as const, eventKey: `walk-demo:${walkDemo.dir}`, timeScale }
        : { mode: playbackMode, eventKey: `${activeClip}:${playNonce}`, timeScale },
    [activeClip, playNonce, playbackMode, timeScale, walkDemo.active, walkDemo.dir],
  );

  const handleModelReady = useCallback(() => {
    setReady(true);
    setLoadError(null);
  }, []);

  const handleModelError = useCallback((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Nepodarilo sa načítať 3D model medvedíka.';
    setLoadError(message);
    setReady(false);
  }, []);

  const handleAnimationsChange = useCallback((names: string[]) => {
    setAnimations(names);
  }, []);

  const handleRegisterCameraReset = useCallback((reset: () => void) => {
    cameraResetRef.current = reset;
  }, []);

  return (
    <main
      data-testid="bear-companion-studio"
      className="min-h-[100svh] bg-[#f7f7f2] px-4 py-4 text-text-main sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-[1440px]">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-shadow/10 bg-white px-4 py-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-bg-light px-3 py-1.5 text-sm font-bold text-text-main transition hover:bg-accent-blue/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-blue"
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Domov
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-black tracking-tight sm:text-xl">Medvedík — 3D štúdio</h1>
              <span
                data-testid="bear-studio-clip-count"
                className="rounded-full bg-accent-blue/15 px-2.5 py-0.5 text-xs font-black text-text-main"
              >
                {ready ? `${animations.length} klipov` : 'Načítavam…'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Zdroj 3D modelu"
              className="inline-flex rounded-xl bg-bg-light p-1"
            >
              <button
                type="button"
                aria-pressed={modelSource === 'local'}
                onClick={() => switchModelSource('local')}
                className={`min-h-9 rounded-lg px-3 py-1 text-xs font-extrabold transition ${
                  modelSource === 'local'
                    ? 'bg-accent-blue text-text-main shadow-xs'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                Lokálny kandidát
              </button>
              <button
                type="button"
                aria-pressed={modelSource === 'published'}
                disabled={!publishedConfig}
                onClick={() => switchModelSource('published')}
                className={`min-h-9 rounded-lg px-3 py-1 text-xs font-extrabold transition disabled:opacity-45 ${
                  modelSource === 'published'
                    ? 'bg-accent-blue text-text-main shadow-xs'
                    : 'text-text-muted hover:text-text-main'
                }`}
              >
                Produkcia (Blob)
              </button>
            </div>

            <Link
              to="/avatar-preview?view=catalog"
              className="inline-flex min-h-10 items-center rounded-xl border border-shadow/10 px-3 py-1.5 text-xs font-bold text-text-muted transition hover:border-accent-blue/40 hover:text-text-main focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-blue"
            >
              Ľudský katalóg →
            </Link>
          </div>
        </header>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
          <section className="flex min-w-0 flex-col gap-3 lg:h-[calc(100svh-112px)]">
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-shadow/10 bg-white shadow-chip">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-shadow/8 bg-white/95 px-4 py-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-black text-text-main">{activeMeta.title}</span>
                    <code className="rounded-md bg-bg-light px-1.5 py-0.5 text-[11px] font-bold text-text-muted">
                      {activeMeta.name}
                    </code>
                    {activeMeta.isNewV10 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-900">
                        <Sparkles size={11} aria-hidden="true" />
                        v10
                      </span>
                    )}
                    {activeMeta.propLabel && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-900">
                        {activeMeta.propLabel}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-text-muted">{activeMeta.usage}</p>
                </div>

                {isFallbackClip && (
                  <span
                    data-testid="bear-studio-fallback-note"
                    className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-extrabold text-amber-900"
                  >
                    Fallback v produkcii: {requestedClip} → {resolvedClip}
                  </span>
                )}
              </div>

              <div
                data-testid="bear-studio-stage"
                className="relative h-[44svh] min-h-[300px] flex-1 overflow-hidden bg-gradient-to-b from-[#fbfaf6] to-[#f1efe7]"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-[6%] left-1/2 h-8 w-52 -translate-x-1/2 rounded-full bg-slate-900/12 blur-sm"
                />

                <div
                  className="h-full w-full transition-transform duration-1000 ease-in-out"
                  style={
                    walkDemo.active
                      ? { transform: `translate3d(${walkDemo.dir * 84}px, 0, 0)` }
                      : undefined
                  }
                >
                  <AvatarPresenter
                    key={`${modelSource}:${activeModelUrl}:${reloadNonce}`}
                    className="h-full w-full"
                    label={`3D medvedík — ${activeMeta.title}`}
                    modelUrl={activeModelUrl}
                    animationName={requestedClip}
                    preserveHipsPosition
                    cameraDistance={5.85}
                    interactive
                    showSkeleton={showSkeleton}
                    inspection={inspection}
                    playback={playback}
                    assetStatusOverride="available"
                    onModelReady={handleModelReady}
                    onAnimationsChange={handleAnimationsChange}
                    onError={handleModelError}
                    onRegisterCameraReset={handleRegisterCameraReset}
                  />
                </div>

                {!ready && !loadError && (
                  <div
                    role="status"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center"
                  >
                    <span className="rounded-2xl bg-white/90 px-4 py-2 text-sm font-bold text-text-muted shadow-xs">
                      Načítavam 3D medvedíka…
                    </span>
                  </div>
                )}

                {loadError && (
                  <div
                    role="alert"
                    className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[#f7f7f2]/95 p-6 text-center"
                  >
                    <p className="text-base font-black text-text-main">
                      Model sa nepodarilo načítať
                    </p>
                    <p className="max-w-md text-sm text-text-muted">{loadError}</p>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={retryLoad}
                        className="min-h-10 rounded-xl bg-accent-blue px-4 py-2 text-sm font-bold text-text-main shadow-xs"
                      >
                        Skúsiť znova
                      </button>
                      {modelSource === 'local' && publishedConfig && (
                        <button
                          type="button"
                          onClick={() => switchModelSource('published')}
                          className="min-h-10 rounded-xl border border-shadow/15 bg-white px-4 py-2 text-sm font-bold text-text-main"
                        >
                          Prepnúť na Produkciu
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-2xl border border-shadow/10 bg-white px-3.5 py-2.5 text-sm shadow-xs">
              <button
                type="button"
                onClick={() => setPaused((prev) => !prev)}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-bg-light px-3 py-1.5 font-bold text-text-main transition hover:bg-accent-blue/20"
              >
                {paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}
                {paused ? 'Prehrať' : 'Pauza'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaused(false);
                  setScrubProgress(0);
                  setPlayNonce((n) => n + 1);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-bg-light px-3 py-1.5 font-bold text-text-main transition hover:bg-accent-blue/20"
              >
                <RotateCcw size={15} aria-hidden="true" />
                Znova
              </button>

              <div role="group" aria-label="Režim prehrávania" className="inline-flex rounded-xl bg-bg-light p-1">
                {(
                  [
                    ['loop', 'Slučka'],
                    ['once', 'Raz'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={playbackMode === mode}
                    onClick={() => {
                      setPlaybackMode(mode);
                      setPaused(false);
                      setPlayNonce((n) => n + 1);
                    }}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                      playbackMode === mode
                        ? 'bg-accent-blue text-text-main shadow-xs'
                        : 'text-text-muted hover:text-text-main'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div role="group" aria-label="Rýchlosť prehrávania" className="inline-flex rounded-xl bg-bg-light p-1">
                {SPEEDS.map((speed) => (
                  <button
                    key={speed}
                    type="button"
                    aria-pressed={timeScale === speed}
                    onClick={() => setTimeScale(speed)}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                      timeScale === speed
                        ? 'bg-accent-blue text-text-main shadow-xs'
                        : 'text-text-muted hover:text-text-main'
                    }`}
                  >
                    {speed}×
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={triggerWalkDemo}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold transition ${
                  walkDemo.active
                    ? 'bg-accent-green text-white shadow-xs'
                    : 'bg-bg-light text-text-main hover:bg-accent-green/20'
                }`}
              >
                <Footprints size={15} aria-hidden="true" />
                Chôdza
              </button>

              <div role="group" aria-label="Pohľad kamery" className="inline-flex rounded-xl bg-bg-light p-1">
                {BEAR_PREVIEW_VIEWS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={view === item.id}
                    onClick={() => selectView(item.id)}
                    className={`min-h-8 rounded-lg px-2.5 py-1 text-xs font-extrabold transition ${
                      view === item.id
                        ? 'bg-accent-blue text-text-main shadow-xs'
                        : 'text-text-muted hover:text-text-main'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => cameraResetRef.current?.()}
                className="min-h-10 rounded-xl bg-bg-light px-3 py-1.5 text-xs font-extrabold text-text-main transition hover:bg-accent-blue/20"
              >
                Reset kamery
              </button>

              <button
                type="button"
                aria-pressed={showSkeleton}
                onClick={() => setShowSkeleton((prev) => !prev)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                  showSkeleton
                    ? 'bg-accent-blue text-text-main shadow-xs'
                    : 'bg-bg-light text-text-muted hover:text-text-main'
                }`}
              >
                <Bone size={15} aria-hidden="true" />
                Kostra
              </button>

              <label className="flex min-w-44 flex-1 items-center gap-2 font-bold text-text-muted">
                <span className="shrink-0 text-xs uppercase tracking-wider">
                  Čas {scrubProgress.toFixed(2)}
                </span>
                <input
                  type="range"
                  aria-label="Časová os animácie"
                  min={0}
                  max={1}
                  step={0.01}
                  value={scrubProgress}
                  onChange={(event) => {
                    setPaused(true);
                    setScrubProgress(Number(event.target.value));
                  }}
                  className="w-full accent-accent-blue"
                />
              </label>
            </div>
          </section>

          <aside
            aria-label="Knižnica animácií medvedíka"
            className="flex min-w-0 flex-col rounded-3xl border border-shadow/10 bg-white p-4 shadow-xs lg:h-[calc(100svh-112px)]"
          >
            <div className="relative">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
              />
              <input
                type="search"
                aria-label="Hľadať animáciu medvedíka"
                placeholder="Hľadať klip, hru alebo rekvizitu…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="min-h-11 w-full rounded-xl border border-shadow/15 bg-[#fbfaf6] pl-9 pr-3 text-sm font-medium outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent-blue"
              />
            </div>

            <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Kategórie animácií">
              {BEAR_PREVIEW_CATEGORIES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={category === item.id}
                  onClick={() => setCategory(item.id)}
                  className={`rounded-xl px-2.5 py-1.5 text-xs font-extrabold transition ${
                    category === item.id
                      ? 'bg-accent-blue text-text-main shadow-xs'
                      : 'bg-bg-light text-text-muted hover:text-text-main'
                  }`}
                >
                  {item.label} ({categoryCounts[item.id]})
                </button>
              ))}
            </div>

            <div
              data-testid="bear-studio-clip-list"
              className="mt-3 flex-1 space-y-1.5 overflow-y-auto pr-1 max-lg:max-h-[45svh]"
            >
              {visibleClips.length === 0 ? (
                <p className="rounded-2xl bg-bg-light p-4 text-center text-sm font-medium text-text-muted">
                  Žiadny klip nezodpovedá hľadaniu.
                </p>
              ) : (
                visibleClips.map((clip) => {
                  const selected = clip.name === activeClip;
                  return (
                    <button
                      key={clip.name}
                      type="button"
                      data-testid="bear-studio-clip-item"
                      data-clip={clip.name}
                      aria-pressed={selected}
                      onClick={() => selectClip(clip.name)}
                      className={`w-full rounded-2xl border px-3 py-2.5 text-left transition ${
                        selected
                          ? 'border-accent-blue/50 bg-accent-blue/15 shadow-xs'
                          : 'border-shadow/8 bg-[#fbfaf6] hover:border-shadow/20 hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black text-text-main">{clip.title}</span>
                        <span className="flex shrink-0 items-center gap-1">
                          {clip.isNewV10 && (
                            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-900">
                              v10
                            </span>
                          )}
                          {clip.propLabel && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-black text-amber-900">
                              {clip.propLabel}
                            </span>
                          )}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-bold text-text-muted">
                        <code>{clip.name}</code>
                      </div>
                      {selected && (
                        <p className="mt-1.5 text-xs leading-relaxed text-text-main/80">
                          {clip.usage}
                        </p>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
