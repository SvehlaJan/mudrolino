/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { transparentShadowMatch } from '../motion/tileTransfer';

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
  /** Fade out gently at the destination instead of popping out abruptly. */
  fadeOutOnLand?: boolean;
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
  fadeOutOnLand = false,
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
  wrapper.style.filter = 'drop-shadow(0 4px 8px rgba(15, 23, 42, 0.14))';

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
    const keyframes: Keyframe[] = fadeOutOnLand
      ? [
          {
            transform: `translate(${metrics.dx}px, ${metrics.dy}px) scale(${startScale})`,
            opacity: 0.96,
            filter: 'drop-shadow(0 4px 8px rgba(15, 23, 42, 0.14))',
          },
          {
            transform: `translate(${metrics.midDx}px, ${metrics.midDy}px) scale(${midScale})`,
            opacity: 1,
            filter: 'drop-shadow(0 10px 16px rgba(15, 23, 42, 0.24))',
            offset: 0.48,
          },
          {
            transform: 'translate(0px, 0px) scale(1)',
            opacity: 1,
            filter: 'drop-shadow(0 2px 4px rgba(15, 23, 42, 0.08))',
            offset: 0.78,
          },
          {
            transform: 'translate(0px, 0px) scale(0.72)',
            opacity: 0,
            filter: 'drop-shadow(0 0 0 rgba(15, 23, 42, 0))',
          },
        ]
      : [
          {
            transform: `translate(${metrics.dx}px, ${metrics.dy}px) scale(${startScale})`,
            opacity: 0.96,
            filter: 'drop-shadow(0 4px 8px rgba(15, 23, 42, 0.14))',
          },
          {
            transform: `translate(${metrics.midDx}px, ${metrics.midDy}px) scale(${midScale})`,
            opacity: 1,
            filter: 'drop-shadow(0 10px 16px rgba(15, 23, 42, 0.24))',
            offset: 0.48,
          },
          {
            transform: 'translate(0px, 0px) scale(1)',
            opacity: 1,
            filter: 'drop-shadow(0 0 0 rgba(15, 23, 42, 0))',
          },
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

export interface MorphTileTargetStyle {
  borderRadius?: string;
  borderWidth?: string;
  borderColor?: string;
  backgroundColor?: string;
  boxShadow?: string;
}

export interface MorphTileOptions {
  sourceEl: HTMLElement | null;
  targetEl: HTMLElement | null;
  startRectOverride?: BoxRect | null;
  targetStyle?: MorphTileTargetStyle;
  targetContentFontSize?: string;
  useContainerSize?: boolean;
  reducedMotion: boolean;
  durationMs?: number;
  arcLiftPx?: number;
  signal?: AbortSignal;
  /** Called synchronously right before the floating overlay is removed so callers can flushSync. */
  onLand?: () => void;
}

/**
 * Morphs a tile shell (box dimensions, border, background, shadow, and inner emoji/SVG scale)
 * smoothly along an arc from `sourceEl` into `targetEl`. Calls `onLand()` synchronously before
 * removing the floating overlay so the committed destination renders with zero blank frames.
 */
export function morphTileToTarget({
  sourceEl,
  targetEl,
  startRectOverride,
  targetStyle,
  targetContentFontSize,
  useContainerSize = false,
  reducedMotion,
  durationMs = 520,
  arcLiftPx = 18,
  signal,
  onLand,
}: MorphTileOptions): Promise<boolean> {
  if (
    reducedMotion ||
    signal?.aborted ||
    typeof document === 'undefined' ||
    !sourceEl ||
    !targetEl
  ) {
    return Promise.resolve(false);
  }

  const sourceRect = startRectOverride ?? sourceEl.getBoundingClientRect();
  const targetRect = targetEl.getBoundingClientRect();
  if (sourceRect.width <= 0 || sourceRect.height <= 0 || targetRect.width <= 0 || targetRect.height <= 0) {
    return Promise.resolve(false);
  }

  const sourceCS = getComputedStyle(sourceEl);
  const targetCS = getComputedStyle(targetEl);
  const sourceShadow = sourceCS.boxShadow || 'none';
  const endShadow =
    targetStyle?.boxShadow ??
    (targetCS.boxShadow && targetCS.boxShadow !== 'none'
      ? targetCS.boxShadow
      : transparentShadowMatch(sourceShadow));

  const wrapper = document.createElement('div');
  wrapper.setAttribute('data-visual-cue-flight', 'true');
  wrapper.setAttribute('aria-hidden', 'true');
  Object.assign(wrapper.style, {
    position: 'fixed',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    pointerEvents: 'none',
    zIndex: '50',
    borderStyle: 'solid',
    left: `${sourceRect.left}px`,
    top: `${sourceRect.top}px`,
    width: `${sourceRect.width}px`,
    height: `${sourceRect.height}px`,
    borderRadius: sourceCS.borderRadius || '22px',
    borderWidth: sourceCS.borderWidth || '1px',
    borderColor: sourceCS.borderColor || 'rgba(255, 255, 255, 0.7)',
    backgroundColor: sourceCS.backgroundColor || '#FFFFFF',
    boxShadow: sourceShadow,
    overflow: 'visible',
  });
  if (useContainerSize) {
    wrapper.style.containerType = 'size';
  }

  let sourceSpanFontSize: string | undefined;
  const originalFirstSpan = targetContentFontSize ? sourceEl.querySelector<HTMLElement>('span') : null;
  if (originalFirstSpan) {
    sourceSpanFontSize = getComputedStyle(originalFirstSpan).fontSize || undefined;
  }

  for (const child of Array.from(sourceEl.childNodes)) {
    const clonedChild = child.cloneNode(true);
    if (clonedChild instanceof HTMLElement) {
      clonedChild.removeAttribute('id');
      clonedChild.style.opacity = '1';
      clonedChild.style.visibility = 'visible';
      clonedChild.style.transition = 'none';
      for (const desc of clonedChild.querySelectorAll<HTMLElement>('*')) {
        desc.removeAttribute('id');
        desc.style.opacity = '1';
        desc.style.visibility = 'visible';
        desc.style.transition = 'none';
      }
    }
    wrapper.appendChild(clonedChild);
  }

  document.body.appendChild(wrapper);

  const midLeft = (sourceRect.left + targetRect.left) / 2;
  const midTop = (sourceRect.top + targetRect.top) / 2 - arcLiftPx;
  const midWidth = (sourceRect.width + targetRect.width) / 2;
  const midHeight = (sourceRect.height + targetRect.height) / 2;
  const endRadius = targetStyle?.borderRadius ?? (targetCS.borderRadius || '16px');
  const endBorderWidth = targetStyle?.borderWidth ?? (targetCS.borderWidth || '2px');
  const endBorderColor = targetStyle?.borderColor ?? (targetCS.borderColor || '#DED3C6');
  const endBg = targetStyle?.backgroundColor ?? (targetCS.backgroundColor || '#FFFFFF');

  const shellKeyframes: Keyframe[] = [
    {
      left: `${sourceRect.left}px`,
      top: `${sourceRect.top}px`,
      width: `${sourceRect.width}px`,
      height: `${sourceRect.height}px`,
      borderRadius: sourceCS.borderRadius || '22px',
      borderWidth: sourceCS.borderWidth || '1px',
      borderColor: sourceCS.borderColor || 'rgba(255, 255, 255, 0.7)',
      backgroundColor: sourceCS.backgroundColor || '#FFFFFF',
      boxShadow: sourceShadow,
      filter: 'drop-shadow(0 2px 4px rgba(15, 23, 42, 0.06))',
    },
    {
      left: `${midLeft}px`,
      top: `${midTop}px`,
      width: `${midWidth}px`,
      height: `${midHeight}px`,
      filter: 'drop-shadow(0 10px 18px rgba(15, 23, 42, 0.18))',
      offset: 0.48,
    },
    {
      left: `${targetRect.left}px`,
      top: `${targetRect.top}px`,
      width: `${targetRect.width}px`,
      height: `${targetRect.height}px`,
      borderRadius: endRadius,
      borderWidth: endBorderWidth,
      borderColor: endBorderColor,
      backgroundColor: endBg,
      boxShadow: endShadow,
      filter: 'drop-shadow(0 0 0 rgba(15, 23, 42, 0))',
    },
  ];

  const easing = 'cubic-bezier(0.22, 1, 0.36, 1)';

  return new Promise<boolean>(resolve => {
    let settled = false;
    let shellAnim: Animation | undefined;
    let contentAnim: Animation | undefined;

    const cleanup = (completed: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(fallbackTimer);
      signal?.removeEventListener('abort', onAbort);
      if (completed) {
        onLand?.();
      }
      shellAnim?.cancel();
      contentAnim?.cancel();
      wrapper.remove();
      resolve(completed);
    };

    const onAbort = () => cleanup(false);
    signal?.addEventListener('abort', onAbort, { once: true });

    if (typeof wrapper.animate === 'function') {
      shellAnim = wrapper.animate(shellKeyframes, { duration: durationMs, easing, fill: 'forwards' });
      shellAnim.onfinish = () => cleanup(true);
      shellAnim.oncancel = () => cleanup(false);
    }

    if (targetContentFontSize && sourceSpanFontSize) {
      const clonedSpan = wrapper.querySelector<HTMLElement>('span');
      if (clonedSpan && typeof clonedSpan.animate === 'function') {
        contentAnim = clonedSpan.animate(
          [{ fontSize: sourceSpanFontSize }, { fontSize: targetContentFontSize }],
          { duration: durationMs, easing, fill: 'forwards' },
        );
      }
    }

    const fallbackTimer = setTimeout(() => cleanup(true), durationMs + 90);
  });
}
