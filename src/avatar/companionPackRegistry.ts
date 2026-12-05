import type { AnimationClip } from 'three';
import { resolveCompanionClipName } from './avatarFrameloop';
import {
  COMPANION_ANIMATION_PACK_CLIPS,
  CORE_COMPANION_CLIPS,
  getAnimationPackForClip,
  type CompanionAnimationPackId,
} from './companionAnimationPacks';
import type { CompanionConfig } from './companionConfig';

export interface MergeSanitizedAnimationClipsResult {
  merged: AnimationClip[];
  addedClips: AnimationClip[];
  addedNames: string[];
}

export interface SelectedAnimationPack {
  packId: CompanionAnimationPackId;
  url: string;
}

export interface PackArrivalTransitionDecision {
  kind: 'noop' | 'crossfade';
  targetClipName?: string;
}

const PREWARM_PACK_IDS: readonly CompanionAnimationPackId[] = ['prompts', 'rewards'];

/**
 * Append non-duplicate incoming clips onto `existingClips` without cloning or
 * replacing existing `AnimationClip` instances, so active `AnimationAction`s on
 * the mixer are never reset or interrupted.
 */
export function mergeSanitizedAnimationClips(
  existingClips: readonly AnimationClip[],
  incomingClips: readonly AnimationClip[],
  sanitize: (clips: AnimationClip[]) => AnimationClip[],
): MergeSanitizedAnimationClipsResult {
  const seenNames = new Set(existingClips.map((clip) => clip.name));
  const pendingClips: AnimationClip[] = [];

  for (const clip of incomingClips) {
    if (!clip.name || seenNames.has(clip.name)) continue;
    seenNames.add(clip.name);
    pendingClips.push(clip);
  }

  if (pendingClips.length === 0) {
    return {
      merged: [...existingClips],
      addedClips: [],
      addedNames: [],
    };
  }

  const existingNames = new Set(existingClips.map((clip) => clip.name));
  const addedClips: AnimationClip[] = [];
  const addedNames: string[] = [];

  for (const clip of sanitize(pendingClips)) {
    if (!clip.name || existingNames.has(clip.name)) continue;
    existingNames.add(clip.name);
    addedClips.push(clip);
    addedNames.push(clip.name);
  }

  if (addedClips.length === 0) {
    return {
      merged: [...existingClips],
      addedClips: [],
      addedNames: [],
    };
  }

  return {
    merged: [...existingClips, ...addedClips],
    addedClips,
    addedNames,
  };
}

/**
 * Select the configured lazy pack to fetch when `requestedClip` is missing from
 * `availableNames`, returning `null` for core/available clips or monolithic GLBs.
 */
export function selectPackToFetch(
  requestedClip: string | null | undefined,
  availableNames: readonly string[],
  configuredPacks?: CompanionConfig['animationPacks'],
): SelectedAnimationPack | null {
  if (!requestedClip || !configuredPacks) return null;
  if (availableNames.includes(requestedClip)) return null;

  const packId = getAnimationPackForClip(requestedClip);
  if (!packId || packId === 'core') return null;

  const pack = configuredPacks[packId];
  if (!pack?.url) return null;

  return { packId, url: pack.url };
}

/**
 * Select `'prompts'` / `'rewards'` packs for background prewarming only when a
 * split core clip set is mounted (all core clips present, pack clips missing).
 */
export function selectPrewarmPacks(
  availableNames: readonly string[],
  configuredPacks?: CompanionConfig['animationPacks'],
): SelectedAnimationPack[] {
  if (!configuredPacks) return [];

  const availableSet = new Set(availableNames);
  if (!CORE_COMPANION_CLIPS.every((clip) => availableSet.has(clip))) {
    return [];
  }

  const selected: SelectedAnimationPack[] = [];
  for (const packId of PREWARM_PACK_IDS) {
    const pack = configuredPacks[packId];
    if (!pack?.url) continue;
    const expectedClips = pack.clips.length > 0 ? pack.clips : COMPANION_ANIMATION_PACK_CLIPS[packId];
    if (expectedClips.some((clip) => availableSet.has(clip))) continue;
    selected.push({ packId, url: pack.url });
  }
  return selected;
}

/**
 * Decide whether a newly merged pack should cross-fade over an active fallback
 * clip, leaving finished one-shots, idle handoffs, and matching clips untouched.
 */
export function decidePackArrivalTransition(params: {
  requestedClip: string | null | undefined;
  availableNames: readonly string[];
  activeClipName: string | null | undefined;
  isInspection: boolean;
  playbackMode?: 'loop' | 'once' | 'still';
  idleHandoffActive: boolean;
  completionNotified: boolean;
  activeActionFinishedOnce: boolean;
}): PackArrivalTransitionDecision {
  if (!params.isInspection) {
    if (params.idleHandoffActive) {
      return { kind: 'noop' };
    }
    if (
      params.playbackMode === 'once' &&
      (params.completionNotified || params.activeActionFinishedOnce)
    ) {
      return { kind: 'noop' };
    }
  }

  const nextClipName = resolveCompanionClipName(params.requestedClip, params.availableNames);
  if (!nextClipName || nextClipName === params.activeClipName) {
    return { kind: 'noop' };
  }

  return { kind: 'crossfade', targetClipName: nextClipName };
}
