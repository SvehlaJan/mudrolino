/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { PwaContext, type PwaInstallPlatform, type PwaInstallState } from './PwaContext';
import { attachPwaUpdateTracking, type PwaUpdateStatus } from './pwaUpdateTracker';

declare global {
  interface Navigator {
    standalone?: boolean;
  }
}

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

function isStandaloneDisplay(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches
    || window.matchMedia('(display-mode: fullscreen)').matches
    || window.navigator.standalone === true;
}

function isIosLike(): boolean {
  return /iphone|ipad|ipod/i.test(window.navigator.userAgent)
    || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
}

function hasServiceWorkerSupport(): boolean {
  return 'serviceWorker' in navigator;
}

/**
 * Owns Service Worker registration and install-prompt state for the entire app lifetime
 * so update checks survive screen navigation and report `installing` updates immediately.
 */
export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(() => isStandaloneDisplay());
  const [registrationError, setRegistrationError] = useState<string | null>(null);
  const [updateStatus, setUpdateStatus] = useState<PwaUpdateStatus>('idle');
  const isIos = useMemo(() => isIosLike(), []);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const trackerCleanupRef = useRef<(() => void) | null>(null);
  const activeWorkerRef = useRef<ServiceWorker | null>(null);
  const dismissedWorkerRef = useRef<ServiceWorker | null>(null);
  const autoApplyPendingRef = useRef(false);
  const updateServiceWorkerRef = useRef<(reloadPage?: boolean) => Promise<void>>(async () => undefined);
  const setNeedRefreshRef = useRef<((value: boolean) => void) | null>(null);

  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_swUrl, registration) {
      trackerCleanupRef.current?.();
      trackerCleanupRef.current = null;
      registrationRef.current = registration ?? null;
      if (!registration) return;

      if (
        registration.waiting &&
        navigator.serviceWorker?.controller &&
        registration.waiting !== dismissedWorkerRef.current
      ) {
        activeWorkerRef.current = registration.waiting;
        setUpdateStatus(autoApplyPendingRef.current ? 'applying' : 'ready');
      }

      trackerCleanupRef.current = attachPwaUpdateTracking(registration, {
        onUpdateInstalling(worker) {
          if (worker === dismissedWorkerRef.current) return;
          activeWorkerRef.current = worker;
          setUpdateStatus(current => (current === 'ready' || current === 'applying' ? current : 'installing'));
        },
        onUpdateInstallEnded(worker) {
          if (activeWorkerRef.current === worker && !registration.waiting) {
            activeWorkerRef.current = null;
            autoApplyPendingRef.current = false;
            setUpdateStatus('idle');
          }
        },
      });
    },
    onNeedRefresh() {
      const waiting = registrationRef.current?.waiting ?? activeWorkerRef.current;
      if (waiting && waiting === dismissedWorkerRef.current) {
        setNeedRefreshRef.current?.(false);
        return;
      }

      activeWorkerRef.current = waiting ?? activeWorkerRef.current;
      if (autoApplyPendingRef.current) {
        setUpdateStatus('applying');
        void updateServiceWorkerRef.current(true);
        return;
      }
      setUpdateStatus('ready');
    },
    onRegisterError(error) {
      setRegistrationError(error instanceof Error ? error.message : 'Registrácia offline režimu zlyhala.');
    },
  });

  useEffect(() => {
    updateServiceWorkerRef.current = updateServiceWorker;
  }, [updateServiceWorker]);

  useEffect(() => {
    setNeedRefreshRef.current = setNeedRefresh;
  }, [setNeedRefresh]);

  useEffect(() => () => {
    trackerCleanupRef.current?.();
    trackerCleanupRef.current = null;
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };

    const handleDisplayModeChange = () => {
      setIsStandalone(isStandaloneDisplay());
    };

    const standaloneQuery = window.matchMedia('(display-mode: standalone)');
    const fullscreenQuery = window.matchMedia('(display-mode: fullscreen)');
    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    standaloneQuery.addEventListener('change', handleDisplayModeChange);
    fullscreenQuery.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      standaloneQuery.removeEventListener('change', handleDisplayModeChange);
      fullscreenQuery.removeEventListener('change', handleDisplayModeChange);
    };
  }, []);

  const promptInstall = useCallback(async () => {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      await installPrompt.userChoice;
    } finally {
      setInstallPrompt(null);
    }
  }, [installPrompt]);

  const updateApp = useCallback(async () => {
    if (updateStatus === 'applying') return;
    if (needRefresh || updateStatus === 'ready') {
      setUpdateStatus('applying');
      await updateServiceWorker(true);
      return;
    }
    if (updateStatus === 'installing') {
      autoApplyPendingRef.current = true;
      setUpdateStatus('applying');
    }
  }, [needRefresh, updateServiceWorker, updateStatus]);

  const dismissOfflineReady = useCallback(() => {
    setOfflineReady(false);
  }, [setOfflineReady]);

  const dismissUpdate = useCallback(() => {
    dismissedWorkerRef.current =
      registrationRef.current?.waiting ??
      registrationRef.current?.installing ??
      activeWorkerRef.current;
    autoApplyPendingRef.current = false;
    setUpdateStatus('idle');
    setNeedRefresh(false);
  }, [setNeedRefresh]);

  const platform: PwaInstallPlatform = installPrompt
    ? 'chromium'
    : isIos && !isStandalone
      ? 'ios'
      : 'unsupported';

  const swSupported = hasServiceWorkerSupport();

  const value = useMemo<PwaInstallState>(() => ({
    canInstall: Boolean(installPrompt) || (isIos && !isStandalone),
    isStandalone,
    isIos,
    platform,
    offlineReady: swSupported && offlineReady,
    needRefresh: swSupported && (needRefresh || updateStatus === 'ready'),
    updateStatus: swSupported ? updateStatus : 'idle',
    registrationError,
    promptInstall,
    updateApp,
    dismissOfflineReady,
    dismissUpdate,
  }), [
    installPrompt,
    isIos,
    isStandalone,
    platform,
    swSupported,
    offlineReady,
    needRefresh,
    updateStatus,
    registrationError,
    promptInstall,
    updateApp,
    dismissOfflineReady,
    dismissUpdate,
  ]);

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}
