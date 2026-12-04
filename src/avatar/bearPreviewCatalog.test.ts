import { describe, expect, it } from 'vitest';
import {
  BEAR_PREVIEW_CLIPS,
  filterBearPreviewClips,
  resolveAvatarPreviewMode,
  resolveBearPreviewView,
} from './bearPreviewCatalog';
import { COMPANION_CLIP_NAMES } from './companionCelebration';

describe('resolveAvatarPreviewMode', () => {
  it('always honors agent=1 fixture mode first', () => {
    expect(resolveAvatarPreviewMode(new URLSearchParams('agent=1&companion=bear'), true)).toBe('agent');
    expect(resolveAvatarPreviewMode(new URLSearchParams('agent=1&animation=walk'), false)).toBe('agent');
  });

  it('redirects non-agent preview requests to home outside development', () => {
    expect(resolveAvatarPreviewMode(new URLSearchParams('companion=bear'), false)).toBe('redirect-home');
    expect(resolveAvatarPreviewMode(new URLSearchParams(''), false)).toBe('redirect-home');
  });

  it('routes /avatar-preview and ?companion=bear to the primary bear studio in development', () => {
    expect(resolveAvatarPreviewMode(new URLSearchParams(''), true)).toBe('bear');
    expect(resolveAvatarPreviewMode(new URLSearchParams('companion=bear'), true)).toBe('bear');
    expect(resolveAvatarPreviewMode(new URLSearchParams('clip=bow&view=three-quarter'), true)).toBe('bear');
  });

  it('preserves human catalog views, asset deep links, and model redirects', () => {
    expect(resolveAvatarPreviewMode(new URLSearchParams('model=study-h01-reference-a'), true)).toBe('redirect-model');
    expect(resolveAvatarPreviewMode(new URLSearchParams('view=catalog'), true)).toBe('catalog');
    expect(resolveAvatarPreviewMode(new URLSearchParams('view=modular'), true)).toBe('catalog');
    expect(resolveAvatarPreviewMode(new URLSearchParams('item=T02&variant=female'), true)).toBe('catalog');
    expect(resolveAvatarPreviewMode(new URLSearchParams('asset=F04'), true)).toBe('catalog');
  });
});

describe('resolveBearPreviewView', () => {
  it('supports the four studio angles and falls back to front', () => {
    expect(resolveBearPreviewView('three-quarter')).toBe('three-quarter');
    expect(resolveBearPreviewView('side')).toBe('side');
    expect(resolveBearPreviewView('back')).toBe('back');
    expect(resolveBearPreviewView('catalog')).toBe('front');
    expect(resolveBearPreviewView(null)).toBe('front');
  });
});

describe('BEAR_PREVIEW_CLIPS & filterBearPreviewClips', () => {
  it('covers all 35 COMPANION_CLIP_NAMES with no duplicates or missing entries', () => {
    const metaNames = BEAR_PREVIEW_CLIPS.map((clip) => clip.name);
    expect(new Set(metaNames).size).toBe(COMPANION_CLIP_NAMES.length);
    expect([...metaNames].sort()).toEqual([...COMPANION_CLIP_NAMES].sort());
  });

  it('filters new-v10 (11), props (7), group pills, and text queries accurately', () => {
    expect(filterBearPreviewClips('all')).toHaveLength(35);
    expect(filterBearPreviewClips('new-v10')).toHaveLength(11);
    expect(filterBearPreviewClips('props')).toHaveLength(7);
    expect(filterBearPreviewClips('celebration')).toHaveLength(12);
    expect(filterBearPreviewClips('games')).toHaveLength(16);
    expect(filterBearPreviewClips('living')).toHaveLength(7);
    expect(filterBearPreviewClips('all', 'klobúk').map((c) => c.name)).toEqual(['bow']);
    expect(filterBearPreviewClips('props', 'korunka').map((c) => c.name)).toEqual(['perfect_crown']);
  });
});
