export interface AvatarFrameloopPauseOptions {
  mode?: 'loop' | 'once' | 'still';
  isInspection: boolean;
  actionPaused: boolean;
  actionTime: number;
  duration: number;
  settledFramesRendered: number;
  documentHidden?: boolean;
  hasIdleAfterOnce?: boolean;
}

const CLIP_FALLBACKS: Record<string, string> = {
  idle_breathe: 'idle',
  walk: 'march',
  point_down: 'search',
  gentle_try_again: 'encourage',
  talk_explain: 'listen',
  count_one_two_three: 'clap',
  sleepy_yawn: 'stretch',
  hint_spotlight: 'point_down',
  compare_tilt: 'think',
  navigate_step: 'march',
  rule_surprise: 'peekaboo',
  sort_sequence: 'count_one_two_three',
  perfect_crown: 'finale',
  happy_spin: 'celebrate',
  high_five: 'wave',
  warm_hug: 'encourage',
  tickle_giggle: 'wiggle',
  mini_nod: 'clap',
};

export function shouldPauseAvatarFrameloop({
  mode,
  isInspection,
  actionPaused,
  actionTime,
  duration,
  settledFramesRendered,
  documentHidden = false,
  hasIdleAfterOnce = false,
}: AvatarFrameloopPauseOptions): boolean {
  if (documentHidden) return true;
  if (isInspection) return false;
  if (mode === 'once' && hasIdleAfterOnce) return false;
  if (mode !== 'once' && mode !== 'still') return false;
  const settled = mode === 'still' || actionPaused || actionTime >= Math.max(1e-6, duration) - 1e-6;
  return settled && settledFramesRendered >= 1;
}

export function resolveCompanionClipName(
  requested: string | null | undefined,
  available: readonly string[],
): string | undefined {
  if (available.length === 0) return undefined;
  if (requested && available.includes(requested)) return requested;
  if (requested) {
    let candidate = requested;
    for (let hop = 0; hop < 4; hop += 1) {
      const fallback = CLIP_FALLBACKS[candidate];
      if (!fallback) break;
      if (available.includes(fallback)) return fallback;
      candidate = fallback;
    }
  }
  return (
    available.find((name) => name.toLowerCase() === 'idle') ??
    available.find((name) => name.toLowerCase().includes('idle')) ??
    available[0]
  );
}

export const CALM_IDLE_BASE_INTERVAL_MS = 50;
export const CALM_IDLE_MAX_INTERVAL_MS = 90;

/** Pace calm living-idle frames from ~20 fps down to ~11 fps under slow software WebGL. */
export function computeCalmIdleIntervalMs(frameCostMs: number): number {
  if (!Number.isFinite(frameCostMs) || frameCostMs <= 0) return CALM_IDLE_BASE_INTERVAL_MS;
  return Math.max(
    CALM_IDLE_BASE_INTERVAL_MS,
    Math.min(CALM_IDLE_MAX_INTERVAL_MS, Math.round(frameCostMs * 1.5)),
  );
}
