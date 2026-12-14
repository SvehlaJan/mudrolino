import { describe, expect, it, vi } from 'vitest';
import { AUDIO_CACHE_NAME } from './pwaConfig';
import {
  syncLocaleAudioCache,
  type AudioCacheHandle,
  type AudioCacheStorageApi,
  type AudioCacheStorageLike,
  type LocaleAudioManifest,
} from './localeAudioCache';

function createMemoryStorage(): AudioCacheStorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => { map.set(key, value); },
  };
}

function createMemoryCaches(): {
  caches: AudioCacheStorageApi;
  entries: Map<string, Response>;
} {
  const entries = new Map<string, Response>();
  const handle: AudioCacheHandle = {
    async keys() {
      return [...entries.keys()].map((url) => ({ url: `https://mudrolino.vercel.app${url}` }) as Request);
    },
    async match(request) {
      return entries.get(request);
    },
    async put(request, response) {
      entries.set(request, response);
    },
    async delete(request) {
      const path = new URL(request.url).pathname;
      return entries.delete(path);
    },
  };
  return {
    entries,
    caches: {
      async open(name) {
        expect(name).toBe(AUDIO_CACHE_NAME);
        return handle;
      },
    },
  };
}

const MANIFEST: LocaleAudioManifest = {
  sk: [
    { url: '/audio/sk/letters/a.mp3', revision: 'sk-a-v1' },
    { url: '/audio/sk/letters/b.mp3', revision: 'sk-b-v1' },
  ],
  cs: [
    { url: '/audio/cs/letters/a.mp3', revision: 'cs-a-v1' },
    { url: '/audio/cs/letters/r-caron.mp3', revision: 'cs-rc-v1' },
  ],
};

describe('syncLocaleAudioCache', () => {
  it('caches only the active locale and skips matching revisions on repeat runs', async () => {
    const { caches, entries } = createMemoryCaches();
    const storage = createMemoryStorage();
    const fetchMock = vi.fn(async (url: string) => new Response(`audio:${url}`, { status: 200 }));

    const first = await syncLocaleAudioCache({
      locale: 'sk',
      manifest: MANIFEST,
      caches,
      fetch: fetchMock,
      storage,
    });

    expect(first).toEqual({
      locale: 'sk',
      cachedCount: 2,
      fetchedCount: 2,
      deletedCount: 0,
      complete: true,
    });
    expect([...entries.keys()]).toEqual(['/audio/sk/letters/a.mp3', '/audio/sk/letters/b.mp3']);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const second = await syncLocaleAudioCache({
      locale: 'sk',
      manifest: MANIFEST,
      caches,
      fetch: fetchMock,
      storage,
    });

    expect(second).toEqual({
      locale: 'sk',
      cachedCount: 2,
      fetchedCount: 0,
      deletedCount: 0,
      complete: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('re-fetches only clips whose revision hash changed', async () => {
    const { caches } = createMemoryCaches();
    const storage = createMemoryStorage();
    const fetchMock = vi.fn(async (url: string) => new Response(`audio:${url}`, { status: 200 }));

    await syncLocaleAudioCache({ locale: 'sk', manifest: MANIFEST, caches, fetch: fetchMock, storage });
    fetchMock.mockClear();

    const updatedManifest: LocaleAudioManifest = {
      ...MANIFEST,
      sk: [
        { url: '/audio/sk/letters/a.mp3', revision: 'sk-a-v1' },
        { url: '/audio/sk/letters/b.mp3', revision: 'sk-b-v2' },
      ],
    };

    const result = await syncLocaleAudioCache({
      locale: 'sk',
      manifest: updatedManifest,
      caches,
      fetch: fetchMock,
      storage,
    });

    expect(result).toEqual({
      locale: 'sk',
      cachedCount: 2,
      fetchedCount: 1,
      deletedCount: 0,
      complete: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith('/audio/sk/letters/b.mp3', expect.objectContaining({ cache: 'reload' }));
  });

  it('purges previous locale clips when switching language', async () => {
    const { caches, entries } = createMemoryCaches();
    const storage = createMemoryStorage();
    const fetchMock = vi.fn(async (url: string) => new Response(`audio:${url}`, { status: 200 }));

    await syncLocaleAudioCache({ locale: 'sk', manifest: MANIFEST, caches, fetch: fetchMock, storage });
    const switched = await syncLocaleAudioCache({ locale: 'cs', manifest: MANIFEST, caches, fetch: fetchMock, storage });

    expect(switched).toEqual({
      locale: 'cs',
      cachedCount: 2,
      fetchedCount: 2,
      deletedCount: 2,
      complete: true,
    });
    expect([...entries.keys()]).toEqual(['/audio/cs/letters/a.mp3', '/audio/cs/letters/r-caron.mp3']);
  });

  it('stops cleanly on abort without corrupting already stored revisions', async () => {
    const { caches, entries } = createMemoryCaches();
    const storage = createMemoryStorage();
    const controller = new AbortController();
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/b.mp3')) {
        controller.abort();
        throw new DOMException('Aborted', 'AbortError');
      }
      return new Response(`audio:${url}`, { status: 200 });
    });

    const aborted = await syncLocaleAudioCache({
      locale: 'sk',
      manifest: MANIFEST,
      caches,
      fetch: fetchMock,
      storage,
      signal: controller.signal,
      concurrency: 1,
    });

    expect(aborted.complete).toBe(false);
    expect(entries.has('/audio/sk/letters/a.mp3')).toBe(true);
    expect(entries.has('/audio/sk/letters/b.mp3')).toBe(false);

    const retryFetch = vi.fn(async (url: string) => new Response(`audio:${url}`, { status: 200 }));
    const resumed = await syncLocaleAudioCache({
      locale: 'sk',
      manifest: MANIFEST,
      caches,
      fetch: retryFetch,
      storage,
    });
    expect(resumed).toEqual({
      locale: 'sk',
      cachedCount: 2,
      fetchedCount: 1,
      deletedCount: 0,
      complete: true,
    });
    expect(retryFetch).toHaveBeenCalledTimes(1);
    expect(retryFetch).toHaveBeenCalledWith('/audio/sk/letters/b.mp3', expect.any(Object));
  });
});
