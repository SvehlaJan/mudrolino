import { describe, expect, it } from 'vitest';
import { AUDIO_CACHE_NAME, pwaPluginOptions } from './pwaConfig';

describe('pwaConfig workbox precache rules', () => {
  it('precaches hashed bear-still fallback PNGs while keeping 3D GLBs and AvatarScene chunk excluded', () => {
    expect(pwaPluginOptions.workbox?.globPatterns).toContain('assets/bear-still-*.png');
    expect(pwaPluginOptions.workbox?.globPatterns).not.toContain('audio/**/*.{mp3,ogg,wav}');
    expect(pwaPluginOptions.workbox?.globIgnores).toEqual(
      expect.arrayContaining(['avatar/**/*.glb', 'assets/AvatarScene-*.js']),
    );
    expect(pwaPluginOptions.workbox?.runtimeCaching).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          handler: 'CacheFirst',
          options: expect.objectContaining({
            cacheName: AUDIO_CACHE_NAME,
            rangeRequests: true,
          }),
        }),
      ]),
    );
  });
});
