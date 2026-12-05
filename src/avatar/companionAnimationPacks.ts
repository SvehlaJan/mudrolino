import type { CompanionClipName } from './companionCelebration';

/** Ordered list of lazy-loaded companion animation pack identifiers. */
export const COMPANION_ANIMATION_PACK_IDS = ['prompts', 'games', 'rewards'] as const;

export type CompanionAnimationPackId = (typeof COMPANION_ANIMATION_PACK_IDS)[number];

/** Startup clips bundled inside core model.glb so first paint and offline play work immediately. */
export const CORE_COMPANION_CLIPS = [
  'celebrate',
  'idle',
  'idle_breathe',
  'wave',
  'jump',
  'tickle_giggle',
] as const satisfies readonly CompanionClipName[];

/** Remaining 29 clips partitioned into 3 lazy-loaded skeleton-only animation packs. */
export const COMPANION_ANIMATION_PACK_CLIPS = {
  prompts: [
    'listen',
    'encourage',
    'shrug',
    'point_down',
    'gentle_try_again',
    'talk_explain',
    'count_one_two_three',
    'sleepy_yawn',
    'hint_spotlight',
    'mini_nod',
  ],
  games: [
    'search',
    'think',
    'peekaboo',
    'compare_tilt',
    'navigate_step',
    'rule_surprise',
    'sort_sequence',
    'walk',
    'stretch',
  ],
  rewards: [
    'clap',
    'finale',
    'flex',
    'bow',
    'march',
    'wiggle',
    'perfect_crown',
    'happy_spin',
    'high_five',
    'warm_hug',
  ],
} as const satisfies Record<CompanionAnimationPackId, readonly CompanionClipName[]>;

const CLIP_TO_PACK = new Map<string, CompanionAnimationPackId | 'core'>([
  ...CORE_COMPANION_CLIPS.map((clip): [string, 'core'] => [clip, 'core']),
  ...COMPANION_ANIMATION_PACK_IDS.flatMap((packId) =>
    COMPANION_ANIMATION_PACK_CLIPS[packId].map(
      (clip): [string, CompanionAnimationPackId] => [clip, packId],
    ),
  ),
]);

/** Return the pack owning `clipName` ('core' or a lazy pack id), or null if unknown. */
export function getAnimationPackForClip(clipName: string): CompanionAnimationPackId | 'core' | null {
  return CLIP_TO_PACK.get(clipName) ?? null;
}
