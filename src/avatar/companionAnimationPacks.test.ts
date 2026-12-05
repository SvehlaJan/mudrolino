import { describe, expect, it } from 'vitest';
import { resolveCompanionClipName } from './avatarFrameloop';
import { COMPANION_CLIP_NAMES } from './companionCelebration';
import {
  COMPANION_ANIMATION_PACK_CLIPS,
  COMPANION_ANIMATION_PACK_IDS,
  CORE_COMPANION_CLIPS,
  getAnimationPackForClip,
} from './companionAnimationPacks';

describe('companionAnimationPacks', () => {
  it('partitions all 35 companion clips across core and the 3 lazy packs without duplicates or omissions', () => {
    expect(COMPANION_ANIMATION_PACK_IDS).toEqual(['prompts', 'games', 'rewards']);
    expect(CORE_COMPANION_CLIPS).toHaveLength(6);
    expect(COMPANION_ANIMATION_PACK_CLIPS.prompts).toHaveLength(10);
    expect(COMPANION_ANIMATION_PACK_CLIPS.games).toHaveLength(9);
    expect(COMPANION_ANIMATION_PACK_CLIPS.rewards).toHaveLength(10);

    const partitioned = [
      ...CORE_COMPANION_CLIPS,
      ...COMPANION_ANIMATION_PACK_CLIPS.prompts,
      ...COMPANION_ANIMATION_PACK_CLIPS.games,
      ...COMPANION_ANIMATION_PACK_CLIPS.rewards,
    ];

    expect(new Set(partitioned).size).toBe(COMPANION_CLIP_NAMES.length);
    expect([...partitioned].sort()).toEqual([...COMPANION_CLIP_NAMES].sort());
  });

  it('maps each clip name to its owning pack or core, and returns null for unknown names', () => {
    expect(getAnimationPackForClip('celebrate')).toBe('core');
    expect(getAnimationPackForClip('listen')).toBe('prompts');
    expect(getAnimationPackForClip('rule_surprise')).toBe('games');
    expect(getAnimationPackForClip('march')).toBe('rewards');
    expect(getAnimationPackForClip('unknown')).toBeNull();
    expect(getAnimationPackForClip('')).toBeNull();
    expect(getAnimationPackForClip('toString')).toBeNull();

    for (const clip of CORE_COMPANION_CLIPS) {
      expect(getAnimationPackForClip(clip)).toBe('core');
    }
    for (const packId of COMPANION_ANIMATION_PACK_IDS) {
      for (const clip of COMPANION_ANIMATION_PACK_CLIPS[packId]) {
        expect(getAnimationPackForClip(clip)).toBe(packId);
      }
    }
  });

  it('resolves every clip cleanly to a core clip via resolveCompanionClipName when no lazy packs are loaded', () => {
    const coreSet = new Set<string>(CORE_COMPANION_CLIPS);
    for (const clip of COMPANION_CLIP_NAMES) {
      const resolved = resolveCompanionClipName(clip, CORE_COMPANION_CLIPS);
      expect(resolved).toBeDefined();
      expect(coreSet.has(resolved!)).toBe(true);
    }

    expect(resolveCompanionClipName('happy_spin', CORE_COMPANION_CLIPS)).toBe('celebrate');
    expect(resolveCompanionClipName('high_five', CORE_COMPANION_CLIPS)).toBe('wave');
    expect(resolveCompanionClipName('tickle_giggle', CORE_COMPANION_CLIPS)).toBe('tickle_giggle');
    expect(resolveCompanionClipName('listen', CORE_COMPANION_CLIPS)).toBe('idle');
  });
});
