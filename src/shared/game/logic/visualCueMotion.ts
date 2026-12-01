/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface BoxRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ArcFlightMetrics {
  dx: number;
  dy: number;
  midDx: number;
  midDy: number;
  startScale: number;
}

export function computeArcFlightMetrics(
  sourceRect: BoxRect,
  targetRect: BoxRect,
  arcLiftPx = 18,
): ArcFlightMetrics {
  const sourceCx = sourceRect.left + sourceRect.width / 2;
  const sourceCy = sourceRect.top + sourceRect.height / 2;
  const targetCx = targetRect.left + targetRect.width / 2;
  const targetCy = targetRect.top + targetRect.height / 2;
  const dx = sourceCx - targetCx;
  const dy = sourceCy - targetCy;
  const startScale = targetRect.width > 0 ? sourceRect.width / targetRect.width : 1;

  return {
    dx,
    dy,
    midDx: dx * 0.48,
    midDy: dy * 0.48 - arcLiftPx,
    startScale,
  };
}

/**
 * Waits for a short pedagogical visual cue unless reduced motion is active or aborted.
 * Returns false if aborted before completing.
 */
export function waitCueDelay(
  ms: number,
  reducedMotion: boolean,
  signal?: AbortSignal,
): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  if (reducedMotion || ms <= 0) return Promise.resolve(true);

  return new Promise<boolean>(resolve => {
    const onAbort = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve(true);
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export interface FlyVisualCloneOptions {
  sourceEl?: HTMLElement | null;
  targetEl: HTMLElement | null;
  /** Optional custom node to fly instead of cloning `sourceEl`. */
  contentNode?: HTMLElement;
  /** Optional fixed box size override (e.g. small glowing reflection bead or key). */
  badgeSizePx?: number;
  reducedMotion: boolean;
  durationMs?: number;
  arcLiftPx?: number;
  signal?: AbortSignal;
}

/**
 * Flies a non-interactive visual clone along a gentle parabolic arc from `sourceEl`
 * to `targetEl` using Web Animations API, always removing its overlay node on completion
 * or abort. Returns false immediately under reduced motion or invalid geometry.
 */
export function flyVisualClone({
  sourceEl,
  targetEl,
  contentNode,
  badgeSizePx,
  reducedMotion,
  durationMs = 580,
  arcLiftPx = 18,
  signal,
}: FlyVisualCloneOptions): Promise<boolean> {
  if (
    reducedMotion ||
    signal?.aborted ||
    typeof document === 'undefined' ||
    !sourceEl ||
    !targetEl
  ) {
    return Promise.resolve(false);
  }

  const sourceRect = sourceEl.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();
  if (sourceRect.width <= 0 || sourceRect.height <= 0 || targetRect.width <= 0 || targetRect.height <= 0) {
    return Promise.resolve(false);
  }

  const boxWidth = badgeSizePx ?? targetRect.width;
  const boxHeight = badgeSizePx ?? targetRect.height;
  const targetLeft = targetRect.left + (targetRect.width - boxWidth) / 2;
  const targetTop = targetRect.top + (targetRect.height - boxHeight) / 2;

  const metrics = computeArcFlightMetrics(
    badgeSizePx
      ? {
          left: sourceRect.left + (sourceRect.width - badgeSizePx) / 2,
          top: sourceRect.top + (sourceRect.height - badgeSizePx) / 2,
          width: badgeSizePx,
          height: badgeSizePx,
        }
      : sourceRect,
    { left: targetLeft, top: targetTop, width: boxWidth, height: boxHeight },
    arcLiftPx,
  );

  const wrapper = document.createElement('div');
  wrapper.setAttribute('data-visual-cue-flight', 'true');
  wrapper.setAttribute('aria-hidden', 'true');
  wrapper.style.position = 'fixed';
  wrapper.style.pointerEvents = 'none';
  wrapper.style.zIndex = '50';
  wrapper.style.left = `${targetLeft}px`;
  wrapper.style.top = `${targetTop}px`;
  wrapper.style.width = `${boxWidth}px`;
  wrapper.style.height = `${boxHeight}px`;
  wrapper.style.display = 'flex';
  wrapper.style.alignItems = 'center';
  wrapper.style.justifyContent = 'center';
  wrapper.style.transformOrigin = 'center center';
  wrapper.style.filter = 'drop-shadow(0 8px 14px rgba(15, 23, 42, 0.24))';

  if (contentNode) {
    wrapper.appendChild(contentNode);
  } else {
    const clone = sourceEl.cloneNode(true) as HTMLElement;
    clone.removeAttribute('id');
    clone.style.width = '100%';
    clone.style.height = '100%';
    clone.style.margin = '0';
    clone.style.opacity = '1';
    wrapper.appendChild(clone);
  }

  document.body.appendChild(wrapper);

  return new Promise<boolean>(resolve => {
    let settled = false;
    let anim: Animation | undefined;

    const cleanup = (completed: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);
      signal?.removeEventListener('abort', onAbort);
      anim?.cancel();
      wrapper.remove();
      resolve(completed);
    };

    const onAbort = () => cleanup(false);
    signal?.addEventListener('abort', onAbort, { once: true });

    const startScale = Math.max(0.45, Math.min(2.2, metrics.startScale));
    const midScale = (startScale + 1) / 2 + 0.08;
    const keyframes: Keyframe[] = [
      { transform: `translate(${metrics.dx}px, ${metrics.dy}px) scale(${startScale})`, opacity: 0.96 },
      { transform: `translate(${metrics.midDx}px, ${metrics.midDy}px) scale(${midScale})`, opacity: 1, offset: 0.48 },
      { transform: 'translate(0px, 0px) scale(1)', opacity: 1 },
    ];

    if (typeof wrapper.animate === 'function') {
      anim = wrapper.animate(keyframes, {
        duration: durationMs,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      });
      anim.onfinish = () => cleanup(true);
      anim.oncancel = () => cleanup(false);
    }

    const fallbackTimer = setTimeout(() => cleanup(true), durationMs + 90);
  });
}
