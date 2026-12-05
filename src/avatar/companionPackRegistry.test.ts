import { describe, expect, it, vi } from 'vitest';
import {
  AnimationClip,
  AnimationMixer,
  NumberKeyframeTrack,
  Object3D,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
} from 'three';
import {
  COMPANION_ANIMATION_PACK_CLIPS,
  CORE_COMPANION_CLIPS,
} from './companionAnimationPacks';
import { COMPANION_CLIP_NAMES } from './companionCelebration';
import type { CompanionConfig } from './companionConfig';
import {
  decidePackArrivalTransition,
  mergeSanitizedAnimationClips,
  selectPackToFetch,
  selectPrewarmPacks,
} from './companionPackRegistry';

function makeClip(name: string, duration = 1): AnimationClip {
  return new AnimationClip(name, duration, [
    new QuaternionKeyframeTrack('Head.quaternion', [0, duration], [0, 0, 0, 1, 0, 0.2, 0, 0.98]),
    new VectorKeyframeTrack('Hips.position', [0, duration], [0, 1, 0, 0, 1.5, 0]),
  ]);
}

const configuredPacks: NonNullable<CompanionConfig['animationPacks']> = {
  prompts: {
    url: '/__avatar_fixture/anim-prompts.glb',
    clips: [...COMPANION_ANIMATION_PACK_CLIPS.prompts],
  },
  games: {
    url: '/__avatar_fixture/anim-games.glb',
    clips: [...COMPANION_ANIMATION_PACK_CLIPS.games],
  },
  rewards: {
    url: '/__avatar_fixture/anim-rewards.glb',
    clips: [...COMPANION_ANIMATION_PACK_CLIPS.rewards],
  },
};

describe('mergeSanitizedAnimationClips', () => {
  it('preserves exact existing clip identity, skips duplicates, and sanitizes only newly added incoming clips', () => {
    const existingIdle = makeClip('idle');
    const existingWave = makeClip('wave');
    const existingClips = [existingIdle, existingWave];

    const duplicateIdle = makeClip('idle');
    const listenRaw = makeClip('listen');
    const duplicateListen = makeClip('listen');
    const encourageRaw = makeClip('encourage');
    const emptyNameRaw = makeClip('');

    const sanitize = vi.fn((clips: AnimationClip[]) =>
      clips.map((clip) => new AnimationClip(clip.name, clip.duration, [...clip.tracks])),
    );

    const result = mergeSanitizedAnimationClips(
      existingClips,
      [duplicateIdle, listenRaw, duplicateListen, encourageRaw, emptyNameRaw],
      sanitize,
    );

    expect(sanitize).toHaveBeenCalledTimes(1);
    expect(sanitize).toHaveBeenCalledWith([listenRaw, encourageRaw]);

    expect(result.addedNames).toEqual(['listen', 'encourage']);
    expect(result.addedClips).toHaveLength(2);
    expect(result.merged).toHaveLength(4);
    expect(result.merged[0]).toBe(existingIdle);
    expect(result.merged[1]).toBe(existingWave);
    expect(result.merged[2]).toBe(result.addedClips[0]);
    expect(result.merged[3]).toBe(result.addedClips[1]);
    expect(result.merged[2]).not.toBe(listenRaw);
  });

  it('does not invoke sanitize when incoming clips are empty or already registered', () => {
    const existingCore = CORE_COMPANION_CLIPS.map((name) => makeClip(name));
    const sanitize = vi.fn((clips: AnimationClip[]) => clips);

    const emptyResult = mergeSanitizedAnimationClips(existingCore, [], sanitize);
    expect(sanitize).not.toHaveBeenCalled();
    expect(emptyResult.addedClips).toEqual([]);
    expect(emptyResult.addedNames).toEqual([]);
    expect(emptyResult.merged).toHaveLength(existingCore.length);
    existingCore.forEach((clip, idx) => expect(emptyResult.merged[idx]).toBe(clip));

    const dupResult = mergeSanitizedAnimationClips(
      existingCore,
      [makeClip('celebrate'), makeClip('idle_breathe')],
      sanitize,
    );
    expect(sanitize).not.toHaveBeenCalled();
    expect(dupResult.addedClips).toEqual([]);
    expect(dupResult.addedNames).toEqual([]);
    existingCore.forEach((clip, idx) => expect(dupResult.merged[idx]).toBe(clip));
  });

  it('keeps an active AnimationMixer action running uninterrupted when newly arrived clips are bound incrementally', () => {
    const rig = new Object3D();
    const mixer = new AnimationMixer(rig);
    const idleClip = new AnimationClip('idle_breathe', 2, [
      new NumberKeyframeTrack('.position[y]', [0, 2], [0, 2]),
    ]);
    const idleAction = mixer.clipAction(idleClip, rig);
    idleAction.play();
    mixer.update(0.5);
    expect(rig.position.y).toBeCloseTo(0.5);

    const rewardRaw = new AnimationClip('perfect_crown', 1.4, [
      new NumberKeyframeTrack('.position[x]', [0, 1.4], [0, 1.4]),
    ]);
    const merged = mergeSanitizedAnimationClips([idleClip], [rewardRaw], (clips) =>
      clips.map((c) => c.clone()),
    );

    expect(merged.merged[0]).toBe(idleClip);
    for (const added of merged.addedClips) {
      mixer.clipAction(added, rig);
    }

    mixer.update(0.4);
    expect(idleAction.isRunning()).toBe(true);
    expect(idleAction.time).toBeCloseTo(0.9);
    expect(rig.position.y).toBeCloseTo(0.9);
  });
});

describe('selectPackToFetch', () => {
  it('returns null for empty/nullish clip names, core clips, already-loaded clips, unknown clips, or absent pack configs', () => {
    expect(selectPackToFetch(null, CORE_COMPANION_CLIPS, configuredPacks)).toBeNull();
    expect(selectPackToFetch(undefined, CORE_COMPANION_CLIPS, configuredPacks)).toBeNull();
    expect(selectPackToFetch('', CORE_COMPANION_CLIPS, configuredPacks)).toBeNull();
    expect(selectPackToFetch('celebrate', CORE_COMPANION_CLIPS, configuredPacks)).toBeNull();
    expect(selectPackToFetch('idle_breathe', [], configuredPacks)).toBeNull();
    expect(selectPackToFetch('unknown_clip', CORE_COMPANION_CLIPS, configuredPacks)).toBeNull();
    expect(selectPackToFetch('listen', CORE_COMPANION_CLIPS, undefined)).toBeNull();
    expect(selectPackToFetch('listen', CORE_COMPANION_CLIPS, { rewards: configuredPacks.rewards })).toBeNull();
    // Monolithic 35-clip GLB already contains all clips -> never requests any pack
    expect(selectPackToFetch('perfect_crown', COMPANION_CLIP_NAMES, configuredPacks)).toBeNull();
    expect(selectPackToFetch('listen', COMPANION_CLIP_NAMES, configuredPacks)).toBeNull();
    expect(selectPackToFetch('search', COMPANION_CLIP_NAMES, configuredPacks)).toBeNull();
  });

  it('returns the owning pack id and url when an unloaded clip belongs to a configured pack', () => {
    expect(selectPackToFetch('listen', CORE_COMPANION_CLIPS, configuredPacks)).toEqual({
      packId: 'prompts',
      url: '/__avatar_fixture/anim-prompts.glb',
    });
    expect(selectPackToFetch('walk', CORE_COMPANION_CLIPS, configuredPacks)).toEqual({
      packId: 'games',
      url: '/__avatar_fixture/anim-games.glb',
    });
    expect(selectPackToFetch('perfect_crown', CORE_COMPANION_CLIPS, configuredPacks)).toEqual({
      packId: 'rewards',
      url: '/__avatar_fixture/anim-rewards.glb',
    });
  });
});

describe('selectPrewarmPacks', () => {
  it('prewarms prompts and rewards only for split core clip sets and never for monolithic GLBs', () => {
    expect(selectPrewarmPacks(CORE_COMPANION_CLIPS, undefined)).toEqual([]);
    expect(selectPrewarmPacks(CORE_COMPANION_CLIPS, configuredPacks)).toEqual([
      { packId: 'prompts', url: '/__avatar_fixture/anim-prompts.glb' },
      { packId: 'rewards', url: '/__avatar_fixture/anim-rewards.glb' },
    ]);

    // After prompts merges, only rewards remains to prewarm
    expect(
      selectPrewarmPacks([...CORE_COMPANION_CLIPS, ...COMPANION_ANIMATION_PACK_CLIPS.prompts], configuredPacks),
    ).toEqual([{ packId: 'rewards', url: '/__avatar_fixture/anim-rewards.glb' }]);

    // Monolithic 35-clip GLB: zero prewarms
    expect(selectPrewarmPacks(COMPANION_CLIP_NAMES, configuredPacks)).toEqual([]);

    // Legacy monolithic GLB (e.g. v6/v9 with some pack clips embedded or v1 1-clip outfit-lod.glb): zero prewarms
    expect(selectPrewarmPacks(['celebrate'], configuredPacks)).toEqual([]);
    expect(
      selectPrewarmPacks([...CORE_COMPANION_CLIPS, 'listen', 'clap'], configuredPacks),
    ).toEqual([]);
  });
});

describe('decidePackArrivalTransition', () => {
  it('cross-fades when the requested clip arrives while an active fallback is still running', () => {
    expect(
      decidePackArrivalTransition({
        requestedClip: 'perfect_crown',
        availableNames: [...CORE_COMPANION_CLIPS, ...COMPANION_ANIMATION_PACK_CLIPS.rewards],
        activeClipName: 'idle',
        isInspection: false,
        playbackMode: 'once',
        idleHandoffActive: false,
        completionNotified: false,
        activeActionFinishedOnce: false,
      }),
    ).toEqual({ kind: 'crossfade', targetClipName: 'perfect_crown' });
  });

  it('does not interrupt an idle handoff, completed one-shot, or matching active clip', () => {
    expect(
      decidePackArrivalTransition({
        requestedClip: 'search',
        availableNames: [...CORE_COMPANION_CLIPS, ...COMPANION_ANIMATION_PACK_CLIPS.prompts],
        activeClipName: 'idle_breathe',
        isInspection: false,
        playbackMode: 'once',
        idleHandoffActive: true,
        completionNotified: true,
        activeActionFinishedOnce: false,
      }),
    ).toEqual({ kind: 'noop' });

    expect(
      decidePackArrivalTransition({
        requestedClip: 'perfect_crown',
        availableNames: [...CORE_COMPANION_CLIPS, ...COMPANION_ANIMATION_PACK_CLIPS.rewards],
        activeClipName: 'idle',
        isInspection: false,
        playbackMode: 'once',
        idleHandoffActive: false,
        completionNotified: true,
        activeActionFinishedOnce: true,
      }),
    ).toEqual({ kind: 'noop' });

    expect(
      decidePackArrivalTransition({
        requestedClip: 'wave',
        availableNames: [...CORE_COMPANION_CLIPS, ...COMPANION_ANIMATION_PACK_CLIPS.prompts],
        activeClipName: 'wave',
        isInspection: false,
        playbackMode: 'once',
        idleHandoffActive: false,
        completionNotified: false,
        activeActionFinishedOnce: false,
      }),
    ).toEqual({ kind: 'noop' });
  });

  it('allows still-mode and inspection-mode updates when the requested clip arrives', () => {
    expect(
      decidePackArrivalTransition({
        requestedClip: 'listen',
        availableNames: [...CORE_COMPANION_CLIPS, ...COMPANION_ANIMATION_PACK_CLIPS.prompts],
        activeClipName: 'idle',
        isInspection: false,
        playbackMode: 'still',
        idleHandoffActive: false,
        completionNotified: false,
        activeActionFinishedOnce: false,
      }),
    ).toEqual({ kind: 'crossfade', targetClipName: 'listen' });

    expect(
      decidePackArrivalTransition({
        requestedClip: 'listen',
        availableNames: [...CORE_COMPANION_CLIPS, ...COMPANION_ANIMATION_PACK_CLIPS.prompts],
        activeClipName: 'idle',
        isInspection: true,
        playbackMode: 'once',
        idleHandoffActive: false,
        completionNotified: false,
        activeActionFinishedOnce: true,
      }),
    ).toEqual({ kind: 'crossfade', targetClipName: 'listen' });
  });
});
