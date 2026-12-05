import { afterEach, describe, expect, it, vi } from 'vitest';
import manifest from './companions/bear-v1.json';
import {
  COMPANION_ANIMATION_PACK_CLIPS,
  COMPANION_ANIMATION_PACK_IDS,
} from './companionAnimationPacks';
import {
  LOCAL_COMPANION_MODEL_URL,
  getCompanionConfig,
  localCompanionAnimationPackUrl,
  resolveCompanionAnimationPacksForModelUrl,
  resolveCompanionConfig,
} from './companionConfig';

const published = {
  schemaVersion: 1, id: 'bear-v1', accepted: true,
  modelUrl: 'https://assets.example.test/bear-v1.glb',
  sha256: 'a'.repeat(64), bytes: 1024,
  animationName: 'celebrate', durationMs: 1400,
};

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('companion publication configuration', () => {
  it('resolves the published manifest', () => {
    expect(resolveCompanionConfig(manifest)).toEqual({
      id: 'bear-v1', modelUrl: manifest.modelUrl,
      animationName: 'celebrate', durationMs: 1400,
    });
  });

  it('resolves accepted and complete publication metadata', () => {
    expect(resolveCompanionConfig(published)).toEqual({
      id: 'bear-v1', modelUrl: published.modelUrl,
      animationName: 'celebrate', durationMs: 1400,
    });
  });

  it.each([
    null, {}, { ...published, accepted: false }, { ...published, accepted: 'true' },
    { ...published, schemaVersion: 2 }, { ...published, id: 'other' },
    { ...published, modelUrl: null }, { ...published, modelUrl: '/bear.glb' },
    { ...published, modelUrl: 'http://assets.example.test/bear.glb' },
    { ...published, modelUrl: 'https://' },
    { ...published, sha256: null }, { ...published, sha256: 'a'.repeat(63) },
    { ...published, sha256: 'G'.repeat(64) }, { ...published, sha256: 'A'.repeat(64) },
    { ...published, bytes: null }, { ...published, bytes: 0 },
    { ...published, bytes: -1 }, { ...published, bytes: 1.5 },
    { ...published, bytes: Infinity }, { ...published, animationName: 'walk' },
    { ...published, durationMs: 0 }, { ...published, durationMs: 1401 },
  ])('rejects incomplete or malformed publication: %j', candidate => {
    expect(resolveCompanionConfig(candidate)).toBeNull();
  });

  it('uses only the known fixture URL even for a caller-supplied manifest', () => {
    expect(resolveCompanionConfig({ ...published, modelUrl: 'https://untrusted.test/a.glb' }, true))
      .toEqual({ id: 'bear-v1', modelUrl: '/__avatar_fixture/bear-v1.glb', animationName: 'celebrate', durationMs: 1400 });
  });

  it('defaults the test build to disabled and enables only a boolean fixture flag', () => {
    vi.stubEnv('MODE', 'test');
    vi.stubGlobal('window', {});
    expect(getCompanionConfig()).toBeNull();
    vi.stubGlobal('window', { __E2E__: { companionFixture: 'https://untrusted.test/a.glb' } });
    expect(getCompanionConfig()).toBeNull();
    vi.stubGlobal('window', { __E2E__: { companionFixture: true } });
    expect(getCompanionConfig()?.modelUrl).toBe('/__avatar_fixture/bear-v1.glb');
  });

  it.each(['production', 'development'])('ignores fixture globals in %s', mode => {
    vi.stubEnv('MODE', mode);
    vi.stubGlobal('window', { __E2E__: { companionFixture: true } });
    expect(getCompanionConfig()?.modelUrl).toBe(manifest.modelUrl);
  });

  it('shows the local bear in development only when asked', () => {
    vi.stubEnv('MODE', 'development');
    vi.stubEnv('VITE_AVATAR_LOCAL_COMPANION', 'false');
    expect(getCompanionConfig()?.modelUrl).toBe(manifest.modelUrl);
    vi.stubEnv('VITE_AVATAR_LOCAL_COMPANION', 'true');
    expect(getCompanionConfig()?.modelUrl).toBe('/__avatar_fixture/bear-v1.glb');
  });

  it.each([
    ['production', manifest.modelUrl],
    ['test', undefined],
  ])('ignores the local bear switch in %s', (mode, expectedUrl) => {
    vi.stubEnv('MODE', mode);
    vi.stubEnv('VITE_AVATAR_LOCAL_COMPANION', 'true');
    vi.stubGlobal('window', {});
    expect(getCompanionConfig()?.modelUrl).toBe(expectedUrl);
  });
});

const validAnimationPacks = {
  prompts: {
    url: 'https://assets.example.test/packs/prompts-111.glb',
    sha256: 'b'.repeat(64),
    bytes: 116_264,
    clips: [...COMPANION_ANIMATION_PACK_CLIPS.prompts],
  },
  games: {
    url: 'https://assets.example.test/packs/games-222.glb',
    sha256: 'c'.repeat(64),
    bytes: 128_406,
    clips: [...COMPANION_ANIMATION_PACK_CLIPS.games],
  },
  rewards: {
    url: 'https://assets.example.test/packs/rewards-333.glb',
    sha256: 'd'.repeat(64),
    bytes: 137_143,
    clips: [...COMPANION_ANIMATION_PACK_CLIPS.rewards],
  },
};

describe('companion animation packs configuration', () => {
  it('omits animationPacks on legacy manifests without packs', () => {
    const resolved = resolveCompanionConfig(published);
    expect(resolved).not.toBeNull();
    expect('animationPacks' in resolved!).toBe(false);
    expect(resolved?.animationPacks).toBeUndefined();
  });

  it('accepts valid HTTPS animationPacks metadata', () => {
    const resolved = resolveCompanionConfig({ ...published, animationPacks: validAnimationPacks });
    expect(resolved).toEqual({
      id: 'bear-v1',
      modelUrl: published.modelUrl,
      animationName: 'celebrate',
      durationMs: 1400,
      animationPacks: validAnimationPacks,
    });
  });

  it('accepts partial valid animationPacks subsets', () => {
    const partial = { prompts: validAnimationPacks.prompts };
    const resolved = resolveCompanionConfig({ ...published, animationPacks: partial });
    expect(resolved?.animationPacks).toEqual(partial);
  });

  it.each([
    null,
    [],
    {},
    { unknown: validAnimationPacks.prompts },
    { prompts: null },
    { prompts: [] },
    { prompts: { ...validAnimationPacks.prompts, url: 'http://assets.example.test/anim-prompts.glb' } },
    { prompts: { ...validAnimationPacks.prompts, url: '/__avatar_fixture/anim-prompts.glb' } },
    { prompts: { ...validAnimationPacks.prompts, url: 'https://' } },
    { prompts: { ...validAnimationPacks.prompts, url: 123 } },
    { prompts: { ...validAnimationPacks.prompts, sha256: undefined } },
    { prompts: { ...validAnimationPacks.prompts, sha256: 'b'.repeat(63) } },
    { prompts: { ...validAnimationPacks.prompts, sha256: 'B'.repeat(64) } },
    { prompts: { ...validAnimationPacks.prompts, sha256: 'g'.repeat(64) } },
    { prompts: { ...validAnimationPacks.prompts, bytes: undefined } },
    { prompts: { ...validAnimationPacks.prompts, bytes: 0 } },
    { prompts: { ...validAnimationPacks.prompts, bytes: -5 } },
    { prompts: { ...validAnimationPacks.prompts, bytes: 12.5 } },
    { prompts: { ...validAnimationPacks.prompts, bytes: Infinity } },
    { prompts: { ...validAnimationPacks.prompts, clips: [] } },
    { prompts: { ...validAnimationPacks.prompts, clips: [''] } },
    { prompts: { ...validAnimationPacks.prompts, clips: [42] } },
    { prompts: { ...validAnimationPacks.prompts, clips: 'listen' } },
    { prompts: validAnimationPacks.prompts, games: { ...validAnimationPacks.games, url: 'http://bad.test/g.glb' } },
  ])('rejects malformed animationPacks: %j', animationPacks => {
    expect(resolveCompanionConfig({ ...published, animationPacks })).toBeNull();
  });

  it('builds deterministic local fixture animation pack URLs', () => {
    expect(COMPANION_ANIMATION_PACK_IDS.map(localCompanionAnimationPackUrl)).toEqual([
      '/__avatar_fixture/anim-prompts.glb',
      '/__avatar_fixture/anim-games.glb',
      '/__avatar_fixture/anim-rewards.glb',
    ]);
  });

  it('resolves local fixture packs for LOCAL_COMPANION_MODEL_URL without prop-drilling', () => {
    const resolved = resolveCompanionAnimationPacksForModelUrl(LOCAL_COMPANION_MODEL_URL, null);
    expect(resolved).toEqual({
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
    });
  });

  it('resolves animationPacks only when modelUrl matches a valid manifest', () => {
    const withPacks = { ...published, animationPacks: validAnimationPacks };
    expect(resolveCompanionAnimationPacksForModelUrl(published.modelUrl, withPacks)).toEqual(validAnimationPacks);
    expect(resolveCompanionAnimationPacksForModelUrl(published.modelUrl, published)).toBeUndefined();
    expect(resolveCompanionAnimationPacksForModelUrl('https://other.test/bear.glb', withPacks)).toBeUndefined();
    expect(
      resolveCompanionAnimationPacksForModelUrl(published.modelUrl, {
        ...withPacks,
        animationPacks: { prompts: { ...validAnimationPacks.prompts, sha256: 'bad' } },
      }),
    ).toBeUndefined();
    expect(resolveCompanionAnimationPacksForModelUrl('https://unmatched.test/bear.glb')).toBeUndefined();
  });
});
