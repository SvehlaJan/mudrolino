/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useLayoutEffect, useRef } from 'react';
import { useNavigationType, type Location } from 'react-router-dom';
import type { RouterNavigationType } from './navigationHistory';

const MAX_SCROLL_ENTRIES = 100;

/**
 * Bounded key -> scrollY store separated from React effects for deterministic unit testing
 * and manual scroll restoration across deferred route transitions.
 */
export class ScrollPositionStore {
  private positions = new Map<string, number>();
  private navTypes = new Map<string, RouterNavigationType>();

  savePosition(key: string, y: number): void {
    if (!key) return;
    const clamped = Math.max(0, Math.round(y));
    if (this.positions.has(key)) {
      this.positions.delete(key);
    }
    this.positions.set(key, clamped);
    if (this.positions.size > MAX_SCROLL_ENTRIES) {
      const oldestKey = this.positions.keys().next().value;
      if (oldestKey !== undefined) this.positions.delete(oldestKey);
    }
  }

  getPosition(key: string): number {
    return this.positions.get(key) ?? 0;
  }

  recordNavigationType(key: string, navType: RouterNavigationType): void {
    if (!key) return;
    if (this.navTypes.has(key)) {
      this.navTypes.delete(key);
    }
    this.navTypes.set(key, navType);
    if (this.navTypes.size > MAX_SCROLL_ENTRIES) {
      const oldestKey = this.navTypes.keys().next().value;
      if (oldestKey !== undefined) this.navTypes.delete(oldestKey);
    }
  }

  getNavigationType(key: string): RouterNavigationType {
    return this.navTypes.get(key) ?? 'PUSH';
  }

  reset(): void {
    this.positions.clear();
    this.navTypes.clear();
  }
}

export const scrollPositionStore = new ScrollPositionStore();

function isBodyScrollLocked(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.body.hasAttribute('data-scroll-locked')) return true;
  return window.getComputedStyle(document.body).overflow === 'hidden';
}

function getMaxScrollY(): number {
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

function scrollWindowInstant(top: number): void {
  window.scrollTo({ top, left: 0, behavior: 'instant' });
}

function scrollToHashOrTop(hash: string): void {
  if (hash.length > 1) {
    try {
      const id = decodeURIComponent(hash.slice(1));
      const target = document.getElementById(id);
      if (target) {
        target.scrollIntoView({ behavior: 'instant' });
        return;
      }
    } catch {
      // Malformed percent-encoding in hash falls back to top.
    }
  }
  scrollWindowInstant(0);
}

/**
 * Coordinates manual window scroll restoration after React commits `renderedLocation`,
 * avoiding native browser truncation when navigating between short and tall routes
 * while `useDeferredValue(location)` holds the outgoing route during lazy loads.
 */
export function useScrollRestoration(location: Location, renderedLocation: Location): void {
  const navigationType = useNavigationType();
  const activeRenderedKeyRef = useRef<string | null>(null);
  const isRestoringRef = useRef(false);
  const currentLocationKeyRef = useRef(location.key);

  // Snapshot the latest navigation type before deferred commit swaps DOM.
  // Do NOT read window.scrollY here: React runs layout effects after committing the
  // incoming route's DOM, so a shorter target route would have already clamped scrollY.
  useLayoutEffect(() => {
    currentLocationKeyRef.current = location.key;
    scrollPositionStore.recordNavigationType(location.key, navigationType);
  }, [location.key, navigationType]);

  // Opt out of browser auto-restoration (which reads and clamps scroll before deferred routes commit).
  useEffect(() => {
    if (typeof window === 'undefined' || !('scrollRestoration' in window.history)) return undefined;
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';

    const snapshotScroll = () => {
      const activeKey = activeRenderedKeyRef.current;
      if (!activeKey || activeKey !== currentLocationKeyRef.current) return;
      if (isRestoringRef.current || isBodyScrollLocked()) return;
      scrollPositionStore.savePosition(activeKey, window.scrollY);
    };

    window.addEventListener('scroll', snapshotScroll, { passive: true });
    window.addEventListener('pointerdown', snapshotScroll, { capture: true, passive: true });
    window.addEventListener('keydown', snapshotScroll, { capture: true, passive: true });
    window.addEventListener('popstate', snapshotScroll);
    return () => {
      window.removeEventListener('scroll', snapshotScroll);
      window.removeEventListener('pointerdown', snapshotScroll, { capture: true });
      window.removeEventListener('keydown', snapshotScroll, { capture: true });
      window.removeEventListener('popstate', snapshotScroll);
      window.history.scrollRestoration = previous;
    };
  }, []);

  // Apply scroll target only once `renderedLocation` has committed to the DOM.
  useLayoutEffect(() => {
    const key = renderedLocation.key;
    const navType = scrollPositionStore.getNavigationType(key);
    activeRenderedKeyRef.current = key;
    isRestoringRef.current = true;

    let cancelled = false;
    let rafId: number | null = null;
    let releaseRafId: number | null = null;
    let timeoutId: number | null = null;
    let observer: ResizeObserver | null = null;

    const cleanupObservers = () => {
      cancelled = true;
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (releaseRafId !== null) window.cancelAnimationFrame(releaseRafId);
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      observer?.disconnect();
      window.removeEventListener('wheel', abortAsyncRestore);
      window.removeEventListener('touchstart', abortAsyncRestore);
      window.removeEventListener('pointerdown', abortAsyncRestore);
      window.removeEventListener('keydown', abortAsyncRestore);
      isRestoringRef.current = false;
    };

    const abortAsyncRestore = () => {
      cleanupObservers();
    };

    if (navType === 'POP') {
      const targetY = scrollPositionStore.getPosition(key);
      scrollWindowInstant(targetY);

      if (targetY > 0 && getMaxScrollY() < targetY) {
        const trySettle = () => {
          if (cancelled || isBodyScrollLocked()) return;
          scrollWindowInstant(targetY);
          if (Math.abs(window.scrollY - targetY) <= 2 && getMaxScrollY() >= targetY) {
            cleanupObservers();
          }
        };

        window.addEventListener('wheel', abortAsyncRestore, { passive: true, once: true });
        window.addEventListener('touchstart', abortAsyncRestore, { passive: true, once: true });
        window.addEventListener('pointerdown', abortAsyncRestore, { passive: true, once: true });
        window.addEventListener('keydown', abortAsyncRestore, { passive: true, once: true });

        rafId = window.requestAnimationFrame(trySettle);
        if (typeof ResizeObserver !== 'undefined') {
          observer = new ResizeObserver(trySettle);
          observer.observe(document.documentElement);
        }
        timeoutId = window.setTimeout(cleanupObservers, 400);
        return cleanupObservers;
      }
    } else {
      scrollToHashOrTop(renderedLocation.hash);
      if (!isBodyScrollLocked()) {
        scrollPositionStore.savePosition(key, window.scrollY);
      }
    }

    releaseRafId = window.requestAnimationFrame(() => {
      isRestoringRef.current = false;
    });

    return cleanupObservers;
  }, [renderedLocation.key, renderedLocation.hash]);
}
