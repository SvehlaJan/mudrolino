/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AUDIO_CACHE_NAME } from './pwaConfig';

export interface LocaleAudioEntry {
  url: string;
  revision: string;
}

export type LocaleAudioManifest = Record<string, ReadonlyArray<LocaleAudioEntry>>;

export interface AudioCacheStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AudioCacheHandle {
  keys(): Promise<readonly Request[]>;
  match(request: string): Promise<Response | undefined>;
  put(request: string, response: Response): Promise<void>;
  delete(request: Request): Promise<boolean>;
}

export interface AudioCacheStorageApi {
  open(name: string): Promise<AudioCacheHandle>;
}

export interface SyncLocaleAudioCacheOptions {
  locale: string;
  manifest: LocaleAudioManifest;
  caches: AudioCacheStorageApi;
  fetch: (input: string, init?: RequestInit) => Promise<Response>;
  storage?: AudioCacheStorageLike | null;
  signal?: AbortSignal;
  concurrency?: number;
}

export interface SyncLocaleAudioCacheResult {
  locale: string;
  cachedCount: number;
  fetchedCount: number;
  deletedCount: number;
  complete: boolean;
}

const AUDIO_REVISIONS_KEY = 'mudrolino-audio-cache-revs';

function readStoredRevisions(storage: AudioCacheStorageLike | null | undefined): Record<string, string> {
  if (!storage) return {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(AUDIO_REVISIONS_KEY) ?? '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(([, rev]) => typeof rev === 'string'),
    ) as Record<string, string>;
  } catch {
    return {};
  }
}

function writeStoredRevisions(
  storage: AudioCacheStorageLike | null | undefined,
  revisions: Record<string, string>,
): void {
  if (!storage) return;
  try {
    storage.setItem(AUDIO_REVISIONS_KEY, JSON.stringify(revisions));
  } catch {
    // Advisory metadata; Cache Storage remains authoritative.
  }
}

function requestPathname(requestUrl: string): string {
  try {
    const pathname = new URL(requestUrl, 'http://localhost').pathname;
    try {
      return decodeURIComponent(pathname);
    } catch {
      return pathname;
    }
  } catch {
    return requestUrl;
  }
}

/**
 * Keeps only the active device locale's built-in audio clips cached in Cache Storage,
 * purging inactive languages and updating any clip whose content hash changed.
 */
export async function syncLocaleAudioCache({
  locale,
  manifest,
  caches,
  fetch,
  storage,
  signal,
  concurrency = 10,
}: SyncLocaleAudioCacheOptions): Promise<SyncLocaleAudioCacheResult> {
  const entries = manifest[locale] ?? [];
  const desired = new Map(entries.map((entry) => [requestPathname(entry.url), entry.revision]));
  const cache = await caches.open(AUDIO_CACHE_NAME);
  const storedRevisions = readStoredRevisions(storage);
  const nextRevisions: Record<string, string> = {};

  let deletedCount = 0;
  for (const request of await cache.keys()) {
    if (signal?.aborted) {
      return { locale, cachedCount: 0, fetchedCount: 0, deletedCount, complete: false };
    }
    const pathname = requestPathname(request.url);
    if (!desired.has(pathname)) {
      if (await cache.delete(request)) deletedCount += 1;
    } else if (storedRevisions[pathname]) {
      nextRevisions[pathname] = storedRevisions[pathname];
    }
  }

  const queue: Array<{ url: string; canonicalUrl: string; revision: string; isUpdate: boolean }> = [];
  let cachedCount = 0;

  for (const entry of entries) {
    if (signal?.aborted) {
      return { locale, cachedCount, fetchedCount: 0, deletedCount, complete: false };
    }
    const canonicalUrl = requestPathname(entry.url);
    const existing = await cache.match(entry.url);
    const knownRev = storedRevisions[canonicalUrl];
    if (existing && knownRev === entry.revision) {
      nextRevisions[canonicalUrl] = entry.revision;
      cachedCount += 1;
    } else {
      queue.push({ url: entry.url, canonicalUrl, revision: entry.revision, isUpdate: Boolean(existing) });
    }
  }

  if (deletedCount > 0) writeStoredRevisions(storage, nextRevisions);

  let fetchedCount = 0;
  let failedCount = 0;
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, queue.length));

  const worker = async () => {
    while (!signal?.aborted) {
      const index = cursor;
      cursor += 1;
      if (index >= queue.length) return;
      const item = queue[index];
      try {
        const response = await fetch(item.url, {
          signal,
          cache: item.isUpdate ? 'reload' : 'default',
        });
        if (!response.ok) {
          failedCount += 1;
          continue;
        }
        await cache.put(item.url, response);
        nextRevisions[item.canonicalUrl] = item.revision;
        fetchedCount += 1;
        cachedCount += 1;
        if (fetchedCount % 20 === 0) writeStoredRevisions(storage, nextRevisions);
      } catch {
        if (signal?.aborted) return;
        failedCount += 1;
      }
    }
  };

  if (queue.length > 0) {
    try {
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
    } finally {
      writeStoredRevisions(storage, nextRevisions);
    }
  } else {
    writeStoredRevisions(storage, nextRevisions);
  }
  const complete = !signal?.aborted && failedCount === 0 && cachedCount === entries.length;
  return { locale, cachedCount, fetchedCount, deletedCount, complete };
}
