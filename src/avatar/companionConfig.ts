import publishedManifest from './companions/bear-v1.json';
import {
  COMPANION_ANIMATION_PACK_CLIPS,
  COMPANION_ANIMATION_PACK_IDS,
  type CompanionAnimationPackId,
} from './companionAnimationPacks';

export interface CompanionAnimationPackConfig {
  url: string;
  sha256?: string;
  bytes?: number;
  clips: readonly string[];
}

export interface CompanionManifest {
  schemaVersion: 1;
  id: 'bear-v1';
  accepted: boolean;
  modelUrl: string | null;
  sha256: string | null;
  bytes: number | null;
  animationName: 'celebrate';
  durationMs: 1400;
  animationPacks?: Partial<Record<CompanionAnimationPackId, CompanionAnimationPackConfig>>;
}

export interface CompanionConfig {
  id: 'bear-v1';
  modelUrl: string;
  animationName: 'celebrate';
  durationMs: 1400;
  animationPacks?: Partial<Record<CompanionAnimationPackId, CompanionAnimationPackConfig>>;
}

export const LOCAL_COMPANION_MODEL_URL = '/__avatar_fixture/bear-v1.glb';

export function localCompanionAnimationPackUrl(packId: CompanionAnimationPackId): string {
  return `/__avatar_fixture/anim-${packId}.glb`;
}

const fixtureConfig: CompanionConfig = {
  id: 'bear-v1',
  modelUrl: LOCAL_COMPANION_MODEL_URL,
  animationName: 'celebrate',
  durationMs: 1400,
};

function isValidHttpsUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidSha256(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

function isPositiveSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function resolveAnimationPacks(
  rawPacks: unknown,
): Partial<Record<CompanionAnimationPackId, CompanionAnimationPackConfig>> | null {
  if (!isPlainObject(rawPacks)) return null;
  const entries = Object.entries(rawPacks);
  if (entries.length === 0) return null;

  const allowedKeys = new Set<string>(COMPANION_ANIMATION_PACK_IDS);
  const packs: Partial<Record<CompanionAnimationPackId, CompanionAnimationPackConfig>> = {};

  for (const [key, rawEntry] of entries) {
    if (!allowedKeys.has(key) || !isPlainObject(rawEntry)) return null;
    if (!isValidHttpsUrl(rawEntry.url) || !isValidSha256(rawEntry.sha256) || !isPositiveSafeInt(rawEntry.bytes)) {
      return null;
    }
    const { clips } = rawEntry;
    if (!Array.isArray(clips) || clips.length === 0 || !clips.every(clip => typeof clip === 'string' && clip.length > 0)) {
      return null;
    }
    packs[key as CompanionAnimationPackId] = {
      url: rawEntry.url,
      sha256: rawEntry.sha256,
      bytes: rawEntry.bytes,
      clips: [...clips],
    };
  }

  return packs;
}

export function resolveCompanionConfig(manifest: unknown, fixtureEnabled = false): CompanionConfig | null {
  if (fixtureEnabled) return fixtureConfig;
  if (!manifest || typeof manifest !== 'object') return null;
  const candidate = manifest as Partial<CompanionManifest>;
  if (
    candidate.schemaVersion !== 1 ||
    candidate.id !== 'bear-v1' ||
    candidate.accepted !== true ||
    !isValidHttpsUrl(candidate.modelUrl) ||
    !isValidSha256(candidate.sha256) ||
    !isPositiveSafeInt(candidate.bytes) ||
    candidate.animationName !== 'celebrate' ||
    candidate.durationMs !== 1400
  ) {
    return null;
  }

  if (candidate.animationPacks === undefined) {
    return { id: 'bear-v1', modelUrl: candidate.modelUrl, animationName: 'celebrate', durationMs: 1400 };
  }

  const animationPacks = resolveAnimationPacks(candidate.animationPacks);
  if (!animationPacks) return null;

  return {
    id: 'bear-v1',
    modelUrl: candidate.modelUrl,
    animationName: 'celebrate',
    durationMs: 1400,
    animationPacks,
  };
}

/** Resolve lazy animation pack entries for `modelUrl` without prop-drilling through intermediate wrappers. */
export function resolveCompanionAnimationPacksForModelUrl(
  modelUrl: string,
  manifest: unknown = publishedManifest,
): Partial<Record<CompanionAnimationPackId, CompanionAnimationPackConfig>> | undefined {
  if (modelUrl === LOCAL_COMPANION_MODEL_URL) {
    return Object.fromEntries(
      COMPANION_ANIMATION_PACK_IDS.map((packId) => [
        packId,
        {
          url: localCompanionAnimationPackUrl(packId),
          clips: [...COMPANION_ANIMATION_PACK_CLIPS[packId]],
        },
      ]),
    );
  }
  const resolved = resolveCompanionConfig(manifest);
  if (resolved && modelUrl === resolved.modelUrl) {
    return resolved.animationPacks;
  }
  return undefined;
}

export function getPublishedCompanionConfig(): CompanionConfig | null {
  return resolveCompanionConfig(publishedManifest);
}

/**
 * Test builds opt into a fixed local asset; published builds never read fixture globals.
 * `npm run dev` shows the approved bear from this checkout before it is published when
 * VITE_AVATAR_LOCAL_COMPANION is "true"; the dev server serves the same fixture URL.
 */
export function getCompanionConfig(): CompanionConfig | null {
  if (import.meta.env.MODE === 'test') {
    return typeof window !== 'undefined' && window.__E2E__?.companionFixture === true
      ? resolveCompanionConfig(null, true)
      : null;
  }
  if (import.meta.env.MODE === 'development' && import.meta.env.VITE_AVATAR_LOCAL_COMPANION === 'true') {
    return resolveCompanionConfig(null, true);
  }
  return getPublishedCompanionConfig();
}
