import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class Media {
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  currentTime = 0;
  muted = false;
  preload?: string;
  error?: unknown;
  load = vi.fn();
  pause = vi.fn();
  play = vi.fn(() => Promise.resolve());
}
class Utterance {
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  volume = 1;
  lang = '';
  rate = 1;
  pitch = 1;
  voice: SpeechSynthesisVoice | null = null;
  constructor(readonly text: string) {}
}
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { resolve, promise };
}
const synth = {
  cancel: vi.fn(), getVoices: () => [], paused: false, resume: vi.fn(), speak: vi.fn(), onvoiceschanged: null,
};
vi.stubGlobal('window', { speechSynthesis: synth });
vi.stubGlobal('localStorage', { getItem: () => null });
const { AudioManager, SPEECH_UTTERANCE_TIMEOUT_MS } = await import('./audioManager');

function setup(overrides: { isBundledPath?: (path: string) => boolean; getOverrideVersion?: () => number } = {}) {
  const media: Media[] = [];
  const spoken: Utterance[] = [];
  const events: string[] = [];
  const getOverride = vi.fn(async (): Promise<Blob | null> => null);
  const revokeObjectURL = vi.fn();
  const manager = new AudioManager({
    initialLocale: 'sk',
    synth,
    createAudio: () => { const clip = new Media(); media.push(clip); return clip; },
    createUtterance: text => { const utterance = new Utterance(text); spoken.push(utterance); return utterance; },
    getOverride,
    getOverrideVersion: overrides.getOverrideVersion ?? (() => 0),
    isBundledPath: overrides.isBundledPath ?? (() => true),
    createObjectURL: () => 'blob:override',
    revokeObjectURL,
    recordEvent: event => events.push(event),
    clock: { setTimeout: (callback, ms) => setTimeout(callback, ms), clearTimeout: timer => clearTimeout(timer) },
  });
  return { manager, media, spoken, events, getOverride, revokeObjectURL };
}
const clip = (path: string) => ({ path, fallbackText: path });
async function flush() { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); }

describe('audio playback cancellation and fallback', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.spyOn(console, 'warn').mockImplementation(() => undefined); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

  it('does not create media after a cancelled override lookup', async () => {
    const { manager, getOverride, media } = setup();
    const lookup = deferred<Blob | null>();
    getOverride.mockReturnValue(lookup.promise);
    const play = manager.play({ clips: [clip('old')] });
    manager.stop();
    lookup.resolve(null);
    await play;
    expect(media).toHaveLength(0);
  });

  it('plays clips serially and revokes override URLs after completion', async () => {
    const { manager, getOverride, media, events, revokeObjectURL } = setup();
    getOverride.mockResolvedValue(new Blob(['audio']));
    const play = manager.play({ clips: [clip('first'), clip('second')] });
    await flush();
    expect(media).toHaveLength(1);
    media[0].onended?.();
    await flush();
    expect(media).toHaveLength(2);
    expect(events).toEqual(['start:first', 'finish:first', 'start:second']);
    media[1].onended?.();
    await play;
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(events.at(-1)).toBe('finish:second');
  });

  it('settles stopped media and ignores a stale ended callback', async () => {
    const { manager, media } = setup();
    const first = manager.play({ clips: [clip('first'), clip('never')] });
    await flush();
    const staleEnd = media[0].onended;
    const second = manager.play({ clips: [clip('second')] });
    await flush();
    staleEnd?.();
    manager.stop();
    await Promise.all([first, second]);
    expect(media).toHaveLength(2);
    expect(media[1].pause).toHaveBeenCalledOnce();
    expect(media[1].onended).toBeNull();
  });

  it('cancels the 50ms fallback delay without starting speech or leaving timers', async () => {
    const { manager, media, spoken } = setup();
    const play = manager.play({ clips: [clip('missing')] });
    await flush();
    media[0].onerror?.();
    await flush();
    await vi.advanceTimersByTimeAsync(49);
    expect(spoken).toHaveLength(0);
    manager.stop();
    await play;
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(spoken).toHaveLength(0);
  });

  it('bounds silent speech and starts the next clip only after the timeout', async () => {
    const { manager, media, spoken, events } = setup();
    const play = manager.play({ clips: [clip('missing'), clip('next')] });
    await flush();
    media[0].onerror?.();
    await flush();
    await vi.advanceTimersByTimeAsync(50);
    expect(spoken[0]).toMatchObject({ lang: 'sk-SK', rate: 0.9 });
    await vi.advanceTimersByTimeAsync(SPEECH_UTTERANCE_TIMEOUT_MS - 1);
    expect(media).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(spoken[0].onend).toBeNull();
    expect(events).toEqual(['start:missing', 'finish:missing', 'start:next']);
    media[1].onended?.();
    await play;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('cleans up normal speech completion and cancellation', async () => {
    const { manager, media, spoken } = setup();
    for (let i = 0; i < 2; i++) {
      const play = manager.play({ clips: [clip('missing')] });
      await flush();
      media[i].onerror?.();
      await flush();
      await vi.advanceTimersByTimeAsync(50);
      if (i === 0) spoken[i].onend?.();
      else manager.stop();
      await play;
      expect(spoken[i].onend).toBeNull();
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it('constructs, stops, and resolves failed clips cleanly when speechSynthesis is missing', async () => {
    const media: Media[] = [];
    const manager = new AudioManager({
      initialLocale: 'sk',
      synth: undefined,
      createAudio: () => { const clip = new Media(); media.push(clip); return clip; },
      getOverride: async () => null,
      recordEvent: () => undefined,
    });
    expect(() => manager.stop()).not.toThrow();
    const play = manager.play({ clips: [clip('missing')] });
    await flush();
    media[0].onerror?.();
    await expect(play).resolves.toBeUndefined();
  });

  it('plays preloaded bundled clips synchronously without re-querying overrides and resets currentTime', async () => {
    const { manager, media, events, getOverride } = setup({ isBundledPath: () => true });
    manager.preload(['sk/syllables/ma']);
    await flush();
    expect(media).toHaveLength(1);
    expect(media[0].preload).toBe('auto');
    expect(media[0].load).toHaveBeenCalledOnce();
    expect(media[0].play).not.toHaveBeenCalled();

    getOverride.mockClear();
    media[0].currentTime = 0.42;
    const play = manager.play({ clips: [clip('sk/syllables/ma')] });
    // Before ANY microtask flush, playback must already have started synchronously.
    expect(media[0].currentTime).toBe(0);
    expect(media[0].play).toHaveBeenCalledOnce();
    expect(events).toEqual(['start:sk/syllables/ma']);
    expect(getOverride).not.toHaveBeenCalled();
    media[0].onended?.();
    await play;
    expect(events).toEqual(['start:sk/syllables/ma', 'finish:sk/syllables/ma']);
  });

  it('skips creating media when preloading an unbundled path with no override', async () => {
    const { manager, media, getOverride } = setup({ isBundledPath: () => false });
    manager.preload(['sk/syllables/nonexistent']);
    await flush();
    expect(getOverride).toHaveBeenCalledWith('sk/syllables/nonexistent');
    expect(media).toHaveLength(0);
  });

  it('invalidates preloaded entries and revokes object URLs when override version changes', async () => {
    let version = 1;
    const { manager, media, getOverride, revokeObjectURL } = setup({
      isBundledPath: () => true,
      getOverrideVersion: () => version,
    });
    getOverride.mockResolvedValueOnce(new Blob(['old']));
    manager.preload(['sk/syllables/ma']);
    await flush();
    expect(media).toHaveLength(1);

    version = 2;
    getOverride.mockResolvedValueOnce(new Blob(['new']));
    const play = manager.play({ clips: [clip('sk/syllables/ma')] });
    await flush();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:override');
    expect(getOverride).toHaveBeenCalledTimes(2);
    expect(media).toHaveLength(2);
    media[1].onended?.();
    await play;
  });

  it('evicts a preloaded clip on play error and falls back to TTS cleanly', async () => {
    const { manager, media, spoken } = setup({ isBundledPath: () => true });
    manager.preload(['sk/syllables/bad']);
    await flush();
    media[0].play.mockRejectedValueOnce(new Error('decode failed'));

    const play = manager.play({ clips: [clip('sk/syllables/bad')] });
    await flush();
    await vi.advanceTimersByTimeAsync(50);
    expect(spoken).toHaveLength(1);
    spoken[0].onend?.();
    await play;

    // Subsequent play must create a fresh element instead of reusing the evicted one.
    const replay = manager.play({ clips: [clip('sk/syllables/bad')] });
    await flush();
    expect(media).toHaveLength(2);
    media[1].onended?.();
    await replay;
  });
});
