/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const UPDATE_CHECK_THROTTLE_MS = 30_000;
export const PERIODIC_UPDATE_CHECK_MS = 15 * 60_000;

export type PwaUpdateStatus = 'idle' | 'installing' | 'ready' | 'applying';

export interface TrackableWorker {
  readonly state: ServiceWorkerState;
  addEventListener(type: 'statechange', listener: () => void): void;
  removeEventListener(type: 'statechange', listener: () => void): void;
}

export interface TrackableRegistration {
  readonly installing: TrackableWorker | null;
  readonly waiting: TrackableWorker | null;
  update(): Promise<unknown>;
  addEventListener(type: 'updatefound', listener: () => void): void;
  removeEventListener(type: 'updatefound', listener: () => void): void;
}

export interface PwaUpdateTrackerEnv {
  win?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null;
  doc?: (Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'>) | null;
  nav?: {
    onLine?: boolean;
    serviceWorker?: { controller?: unknown } | null;
  } | null;
  now?: () => number;
  setIntervalFn?: (handler: () => void, timeoutMs: number) => number;
  clearIntervalFn?: (id: number) => void;
}

export interface PwaUpdateTrackingOptions<W extends TrackableWorker = TrackableWorker> {
  onUpdateInstalling: (worker: W) => void;
  onUpdateInstallEnded: (worker: W) => void;
  env?: PwaUpdateTrackerEnv;
}

/**
 * Keeps an existing ServiceWorkerRegistration checking for updates whenever a user
 * returns to the installed PWA or regains connectivity, and reports `installing`
 * workers immediately once an active controller is already present.
 */
export function attachPwaUpdateTracking<W extends TrackableWorker = ServiceWorker>(
  registration: TrackableRegistration & { readonly installing: W | null },
  { onUpdateInstalling, onUpdateInstallEnded, env }: PwaUpdateTrackingOptions<W>,
): () => void {
  const win = env?.win !== undefined ? env.win : (typeof window !== 'undefined' ? window : null);
  const doc = env?.doc !== undefined ? env.doc : (typeof document !== 'undefined' ? document : null);
  const nav = env?.nav !== undefined ? env.nav : (typeof navigator !== 'undefined' ? navigator : null);
  const now = env?.now ?? (() => Date.now());
  const setIntervalFn =
    env?.setIntervalFn ?? ((handler, timeoutMs) => window.setInterval(handler, timeoutMs));
  const clearIntervalFn =
    env?.clearIntervalFn ?? ((id) => window.clearInterval(id));

  // Initial wb.register() already fetched the script; skip duplicate checks right after boot.
  let lastCheckAt = now();
  let trackedWorker: W | null = null;
  let trackedStateListener: (() => void) | null = null;

  const detachWorkerListener = () => {
    if (trackedWorker && trackedStateListener) {
      trackedWorker.removeEventListener('statechange', trackedStateListener);
    }
    trackedWorker = null;
    trackedStateListener = null;
  };

  const requestUpdate = (force = false) => {
    if (nav?.onLine === false) return;
    const current = now();
    if (!force && current - lastCheckAt < UPDATE_CHECK_THROTTLE_MS) return;
    lastCheckAt = current;
    Promise.resolve(registration.update()).catch(() => undefined);
  };

  const watchInstallingWorker = (worker: W | null | undefined) => {
    if (!worker || !nav?.serviceWorker?.controller) return;
    if (worker === trackedWorker) return;

    detachWorkerListener();
    trackedWorker = worker;
    onUpdateInstalling(worker);

    const handleStateChange = () => {
      if (worker.state === 'redundant') {
        detachWorkerListener();
        onUpdateInstallEnded(worker);
      } else if (worker.state === 'installed' || worker.state === 'activated') {
        detachWorkerListener();
      }
    };

    trackedStateListener = handleStateChange;
    worker.addEventListener('statechange', handleStateChange);
  };

  const handleVisibilityChange = () => {
    if (doc?.visibilityState === 'visible') {
      requestUpdate(false);
    }
  };

  const handleOnline = () => {
    requestUpdate(true);
  };

  const handleUpdateFound = () => {
    watchInstallingWorker(registration.installing);
  };

  watchInstallingWorker(registration.installing);
  registration.addEventListener('updatefound', handleUpdateFound);
  doc?.addEventListener('visibilitychange', handleVisibilityChange);
  win?.addEventListener('online', handleOnline);

  const intervalId = win
    ? setIntervalFn(() => {
        if (doc?.visibilityState === 'visible') {
          requestUpdate(false);
        }
      }, PERIODIC_UPDATE_CHECK_MS)
    : null;

  return () => {
    detachWorkerListener();
    registration.removeEventListener('updatefound', handleUpdateFound);
    doc?.removeEventListener('visibilitychange', handleVisibilityChange);
    win?.removeEventListener('online', handleOnline);
    if (intervalId !== null) {
      clearIntervalFn(intervalId);
    }
  };
}
