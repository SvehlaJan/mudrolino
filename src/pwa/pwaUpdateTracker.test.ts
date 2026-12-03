import { describe, expect, it, vi } from 'vitest';
import {
  attachPwaUpdateTracking,
  PERIODIC_UPDATE_CHECK_MS,
  UPDATE_CHECK_THROTTLE_MS,
  type TrackableRegistration,
  type TrackableWorker,
} from './pwaUpdateTracker';

class FakeWorker extends EventTarget implements TrackableWorker {
  state: ServiceWorkerState;

  constructor(initialState: ServiceWorkerState = 'installing') {
    super();
    this.state = initialState;
  }

  transitionTo(nextState: ServiceWorkerState): void {
    this.state = nextState;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget implements TrackableRegistration {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  update = vi.fn<() => Promise<unknown>>().mockResolvedValue(undefined);
}

class FakeDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = 'visible';
}

function createHarness(options?: {
  onLine?: boolean;
  controller?: object | null;
  visibilityState?: DocumentVisibilityState;
}) {
  let currentNow = 100_000;
  const win = new EventTarget();
  const doc = new FakeDocument();
  doc.visibilityState = options?.visibilityState ?? 'visible';
  const nav = {
    onLine: options?.onLine ?? true,
    serviceWorker: {
      controller: options && 'controller' in options ? options.controller : {},
    },
  };
  const registration = new FakeRegistration();
  const onUpdateInstalling = vi.fn();
  const onUpdateInstallEnded = vi.fn();

  let intervalCallback: (() => void) | null = null;
  let intervalTimeout = 0;
  const clearIntervalFn = vi.fn();
  const setIntervalFn = vi.fn((handler: () => void, timeoutMs: number) => {
    intervalCallback = handler;
    intervalTimeout = timeoutMs;
    return 42;
  });

  const cleanup = attachPwaUpdateTracking(registration, {
    onUpdateInstalling,
    onUpdateInstallEnded,
    env: {
      win,
      doc,
      nav,
      now: () => currentNow,
      setIntervalFn,
      clearIntervalFn,
    },
  });

  return {
    win,
    doc,
    nav,
    registration,
    onUpdateInstalling,
    onUpdateInstallEnded,
    clearIntervalFn,
    setIntervalFn,
    getIntervalTimeout: () => intervalTimeout,
    tickInterval: () => intervalCallback?.(),
    advanceBy: (ms: number) => {
      currentNow += ms;
    },
    cleanup,
  };
}

describe('attachPwaUpdateTracking', () => {
  it('does not trigger a duplicate update() immediately on attach', () => {
    const harness = createHarness();
    expect(harness.registration.update).not.toHaveBeenCalled();
    expect(harness.getIntervalTimeout()).toBe(PERIODIC_UPDATE_CHECK_MS);
    harness.cleanup();
  });

  it('checks for updates on foreground visibilitychange after the throttle window and skips when hidden or offline', () => {
    const harness = createHarness();

    // Within throttle window -> ignored
    harness.advanceBy(UPDATE_CHECK_THROTTLE_MS - 1);
    harness.doc.dispatchEvent(new Event('visibilitychange'));
    expect(harness.registration.update).not.toHaveBeenCalled();

    // Hidden tab -> ignored even after throttle elapsed
    harness.advanceBy(1);
    harness.doc.visibilityState = 'hidden';
    harness.doc.dispatchEvent(new Event('visibilitychange'));
    expect(harness.registration.update).not.toHaveBeenCalled();

    // Offline -> skipped so offline sessions generate zero failed /sw.js requests
    harness.doc.visibilityState = 'visible';
    harness.nav.onLine = false;
    harness.doc.dispatchEvent(new Event('visibilitychange'));
    expect(harness.registration.update).not.toHaveBeenCalled();

    // Online + visible after throttle -> calls registration.update() once
    harness.nav.onLine = true;
    harness.doc.dispatchEvent(new Event('visibilitychange'));
    expect(harness.registration.update).toHaveBeenCalledTimes(1);

    // Immediate second foreground switch is throttled
    harness.doc.dispatchEvent(new Event('visibilitychange'));
    expect(harness.registration.update).toHaveBeenCalledTimes(1);

    harness.cleanup();
  });

  it('forces an immediate update check when coming back online even within the throttle window', () => {
    const harness = createHarness();
    harness.advanceBy(500);
    harness.win.dispatchEvent(new Event('online'));
    expect(harness.registration.update).toHaveBeenCalledTimes(1);
    harness.cleanup();
  });

  it('runs periodic checks only when visible and online', () => {
    const harness = createHarness();

    harness.doc.visibilityState = 'hidden';
    harness.advanceBy(PERIODIC_UPDATE_CHECK_MS);
    harness.tickInterval();
    expect(harness.registration.update).not.toHaveBeenCalled();

    harness.doc.visibilityState = 'visible';
    harness.tickInterval();
    expect(harness.registration.update).toHaveBeenCalledTimes(1);

    harness.cleanup();
  });

  it('reports updatefound immediately when controlled, and ignores first-time installs', () => {
    // First-time install (no controller yet) -> no update popup
    const firstInstall = createHarness({ controller: null });
    const firstWorker = new FakeWorker('installing');
    firstInstall.registration.installing = firstWorker;
    firstInstall.registration.dispatchEvent(new Event('updatefound'));
    expect(firstInstall.onUpdateInstalling).not.toHaveBeenCalled();
    firstInstall.cleanup();

    // Controlled session -> immediate installing callback
    const controlled = createHarness({ controller: { scriptURL: '/sw.js' } });
    const nextWorker = new FakeWorker('installing');
    controlled.registration.installing = nextWorker;
    controlled.registration.dispatchEvent(new Event('updatefound'));
    expect(controlled.onUpdateInstalling).toHaveBeenCalledTimes(1);
    expect(controlled.onUpdateInstalling).toHaveBeenCalledWith(nextWorker);
    controlled.cleanup();
  });

  it('watches an already-installing worker on attach and reports redundant failures', () => {
    const registration = new FakeRegistration();
    const preExistingWorker = new FakeWorker('installing');
    registration.installing = preExistingWorker;

    const onUpdateInstalling = vi.fn();
    const onUpdateInstallEnded = vi.fn();
    const cleanup = attachPwaUpdateTracking(registration, {
      onUpdateInstalling,
      onUpdateInstallEnded,
      env: {
        win: new EventTarget(),
        doc: new FakeDocument(),
        nav: { onLine: true, serviceWorker: { controller: {} } },
        now: () => 1_000,
        setIntervalFn: () => 1,
        clearIntervalFn: () => undefined,
      },
    });

    expect(onUpdateInstalling).toHaveBeenCalledWith(preExistingWorker);

    preExistingWorker.transitionTo('redundant');
    expect(onUpdateInstallEnded).toHaveBeenCalledWith(preExistingWorker);
    cleanup();
  });

  it('swallows rejected update() promises silently and removes all listeners on cleanup', async () => {
    const harness = createHarness();
    harness.registration.update.mockRejectedValueOnce(new Error('network down'));

    harness.win.dispatchEvent(new Event('online'));
    await Promise.resolve();
    expect(harness.registration.update).toHaveBeenCalledTimes(1);

    const worker = new FakeWorker('installing');
    harness.registration.installing = worker;
    harness.registration.dispatchEvent(new Event('updatefound'));

    harness.cleanup();
    expect(harness.clearIntervalFn).toHaveBeenCalledWith(42);

    harness.advanceBy(UPDATE_CHECK_THROTTLE_MS);
    harness.doc.dispatchEvent(new Event('visibilitychange'));
    harness.win.dispatchEvent(new Event('online'));
    harness.registration.dispatchEvent(new Event('updatefound'));
    worker.transitionTo('redundant');

    expect(harness.registration.update).toHaveBeenCalledTimes(1);
    expect(harness.onUpdateInstalling).toHaveBeenCalledTimes(1);
    expect(harness.onUpdateInstallEnded).not.toHaveBeenCalled();
  });
});
