/**
 * Convert a CSS box-shadow string into the same number of zero-offset transparent
 * layers so WAAPI / GSAP can smoothly interpolate to invisible instead of snapping to "none".
 */
export function transparentShadowMatch(boxShadow: string): string {
  if (!boxShadow || boxShadow === 'none') return 'none';
  let layers = 1;
  let depth = 0;
  for (let i = 0; i < boxShadow.length; i += 1) {
    const ch = boxShadow[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ',' && depth === 0) layers += 1;
  }
  return Array.from({ length: layers }, () => '0px 0px 0px 0px rgba(0, 0, 0, 0)').join(', ');
}

/** Preserve the tile's inherited typography and variables when it leaves its layout tree. */
export function createFloatingTile(source: HTMLElement): HTMLElement {
  const clone = source.cloneNode(true) as HTMLElement;
  const originals = [source, ...source.querySelectorAll<HTMLElement>('*')];
  const copies = [clone, ...clone.querySelectorAll<HTMLElement>('*')];
  originals.forEach((element, index) => {
    const computed = getComputedStyle(element);
    for (const property of computed) copies[index].style.setProperty(property, computed.getPropertyValue(property));
  });
  const rect = source.getBoundingClientRect();
  clone.removeAttribute('id');
  clone.removeAttribute('data-tile-id');
  clone.removeAttribute('data-answer-id');
  clone.setAttribute('data-tile-flight', 'true');
  clone.setAttribute('aria-hidden', 'true');
  clone.setAttribute('inert', '');
  Object.assign(clone.style, {
    position: 'fixed', top: `${rect.top}px`, left: `${rect.left}px`, right: 'auto', bottom: 'auto',
    width: `${rect.width}px`, height: `${rect.height}px`,
    margin: '0', pointerEvents: 'none', zIndex: '40', transform: 'none', translate: 'none', scale: 'none', rotate: 'none',
    transition: 'none', visibility: 'visible',
    minWidth: '0', minHeight: '0', maxWidth: 'none', maxHeight: 'none', aspectRatio: 'auto', outline: 'none',
  });
  // Let label typography follow the morph, rather than freezing it at the tray's size.
  const labels = Array.from(clone.querySelectorAll<HTMLElement>('[data-tile-label]'));
  if (labels[0]) {
    clone.style.fontSize = labels[0].style.fontSize;
    clone.style.fontWeight = labels[0].style.fontWeight;
  }
  for (const label of labels) Object.assign(label.style, { fontSize: 'inherit', fontWeight: 'inherit', width: 'auto', height: 'auto', minWidth: '0', minHeight: '0', whiteSpace: 'nowrap' });
  document.body.appendChild(clone);
  return clone;
}

export function getTileFontSize(tile: HTMLElement): string {
  const label = tile.querySelectorAll<HTMLElement>('[data-tile-label]')[0] ?? tile;
  return getComputedStyle(label).fontSize || '16px';
}

export interface TileTransfer {
  finished: Promise<boolean>;
  released: Promise<void>;
  cancel(): void;
  release(): void;
  readonly previewPlacement: boolean;
}

/** Explicit cancellation aborts placement; unsupported/failed animation falls back to immediate placement. */
export function transferTile(source: HTMLElement | null, target: HTMLElement | null, reducedMotion: boolean, retainUntilRelease = false, returnToSource = false, dragPreview?: HTMLElement): TileTransfer {
  const originalVisibility = source?.style.visibility ?? '';
  if (!source || !target || reducedMotion) {
    dragPreview?.remove();
    let resolveReleased!: () => void;
    const released = new Promise<void>((resolve) => { resolveReleased = resolve; });
    if (source && retainUntilRelease && !returnToSource) source.style.visibility = 'hidden';
    const restore = () => { if (source) source.style.visibility = originalVisibility; resolveReleased(); };
    if (!retainUntilRelease || returnToSource) restore();
    return { finished: Promise.resolve(true), released, previewPlacement: !returnToSource, cancel: restore, release: restore };
  }
  const clone = dragPreview ?? createFloatingTile(source);
  const from = source.getBoundingClientRect();
  const releasedFrom = dragPreview?.getBoundingClientRect() ?? from;
  const to = target.getBoundingClientRect();
  const sourceStyle = getComputedStyle(source);
  const targetStyle = getComputedStyle(target);
  const rootStyle = typeof document !== 'undefined' && document.documentElement ? getComputedStyle(document.documentElement) : null;
  const filledBorderColor = rootStyle?.getPropertyValue?.('--color-border-subtle')?.trim() || '#DED3C6';
  const filledBg = rootStyle?.getPropertyValue?.('--color-surface')?.trim() || '#FFFFFF';
  const sourceShadow = sourceStyle?.boxShadow || 'none';
  const endShadow = transparentShadowMatch(sourceShadow);
  source.style.visibility = 'hidden';
  let resolveFinished!: (completed: boolean) => void;
  const finished = new Promise<boolean>((resolve) => { resolveFinished = resolve; });
  let resolveReleased!: () => void;
  const released = new Promise<void>((resolve) => { resolveReleased = resolve; });
  let animation: Animation | undefined;
  let labelAnimations: Animation[] = [];
  let settled = false;
  let cleaned = false;
  let floating = true;
  const removeFloating = () => { if (floating) { floating = false; clone.remove(); } };
  const release = () => {
    if (cleaned) return;
    cleaned = true;
    removeFloating();
    source.style.visibility = originalVisibility;
    resolveReleased();
  };
  const finish = (completed: boolean, retain = false) => {
    if (settled) return;
    settled = true;
    if (!retain) release();
    resolveFinished(completed);
  };
  try {
    const easing = 'cubic-bezier(0.25, 0.1, 0.25, 1)';
    const fromFontPx = parseFloat(getTileFontSize(source));
    const toFontPx = parseFloat(getTileFontSize(target));
    const shouldScaleLabel = Number.isFinite(fromFontPx) && Number.isFinite(toFontPx) && fromFontPx > 0 && Math.abs(toFontPx - fromFontPx) > 0.5;
    const fontScale = shouldScaleLabel ? toFontPx / fromFontPx : 1;
    const labelNodes = shouldScaleLabel ? Array.from(clone.querySelectorAll<HTMLElement>('[data-tile-label]')) : [];

    // Do NOT animate fontSize on the same WAAPI element as top/left/width/height: WebKit freezes
    // the geometry interpolation completely when fontSize is present alongside copied styles.
    const original: Keyframe = {
      top: `${from.top}px`,
      left: `${from.left}px`,
      width: `${from.width}px`,
      height: `${from.height}px`,
      fontWeight: sourceStyle?.fontWeight || '900',
      borderRadius: sourceStyle?.borderRadius || '22px',
      borderWidth: sourceStyle?.borderWidth || '1px',
      borderColor: sourceStyle?.borderColor || 'rgba(255, 255, 255, 0.7)',
      backgroundColor: sourceStyle?.backgroundColor || '#FFFFFF',
      boxShadow: sourceShadow,
    };
    const start: Keyframe = {
      ...original,
      top: `${releasedFrom.top}px`,
      left: `${releasedFrom.left}px`,
      width: `${releasedFrom.width}px`,
      height: `${releasedFrom.height}px`,
    };
    const end: Keyframe = {
      top: `${to.top}px`,
      left: `${to.left}px`,
      width: `${to.width}px`,
      height: `${to.height}px`,
      fontWeight: targetStyle?.fontWeight || '900',
      borderRadius: targetStyle?.borderRadius || '16px',
      borderWidth: targetStyle?.borderWidth || '3px',
      borderColor: returnToSource ? (targetStyle?.borderColor || filledBorderColor) : filledBorderColor,
      backgroundColor: returnToSource ? (targetStyle?.backgroundColor || filledBg) : filledBg,
      boxShadow: endShadow,
    };
    animation = clone.animate([start, end], { duration: 620, easing, fill: 'forwards' });
    labelAnimations = labelNodes.map((label) =>
      label.animate([{ transform: 'scale(1)' }, { transform: `scale(${fontScale})` }], { duration: 620, easing, fill: 'forwards' }),
    );
    animation.finished.then(() => {
      if (cleaned) return;
      if (!returnToSource) { finish(true, retainUntilRelease); return; }
      try {
        animation = clone.animate([end, original], { duration: 420, delay: 140, easing, fill: 'forwards' });
        labelAnimations = labelNodes.map((label) =>
          label.animate([{ transform: `scale(${fontScale})` }, { transform: 'scale(1)' }], { duration: 420, delay: 140, easing, fill: 'forwards' }),
        );
        animation.finished.then(() => finish(true), () => finish(true));
      } catch { finish(true); }
    }, () => { removeFloating(); finish(true, retainUntilRelease && !returnToSource); });
  } catch {
    // A browser without working WAAPI can still place the correct answer immediately.
    removeFloating();
    finish(true, retainUntilRelease && !returnToSource);
  }
  return {
    finished,
    released,
    release,
    get previewPlacement() { return !returnToSource && !floating; },
    cancel() {
      labelAnimations.forEach((a) => a.cancel());
      animation?.cancel();
      release();
      finish(false);
    },
  };
}
