/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeArcFlightMetrics, flyVisualClone, morphTileToTarget, waitCueDelay } from './visualCueMotion';

afterEach(() => vi.unstubAllGlobals());

describe('visualCueMotion', () => {
  it('computes exact center deltas, arc midpoint lift, and scale ratio', () => {
    const metrics = computeArcFlightMetrics(
      { left: 100, top: 300, width: 80, height: 80 },
      { left: 20, top: 100, width: 40, height: 40 },
      20,
    );

    // Source center: (140, 340), target center: (40, 120) -> dx = 100, dy = 220
    expect(metrics.dx).toBe(100);
    expect(metrics.dy).toBe(220);
    expect(metrics.midDx).toBeCloseTo(48);
    expect(metrics.midDy).toBeCloseTo(220 * 0.48 - 20);
    expect(metrics.startScale).toBe(2);
  });

  it('resolves waitCueDelay immediately under reduced motion and cancels cleanly on abort', async () => {
    const start = Date.now();
    const ok = await waitCueDelay(500, true);
    expect(ok).toBe(true);
    expect(Date.now() - start).toBeLessThan(100);

    const controller = new AbortController();
    const pending = waitCueDelay(500, false, controller.signal);
    controller.abort();
    expect(await pending).toBe(false);

    expect(await waitCueDelay(10, false, controller.signal)).toBe(false);
  });

  it('returns false immediately from flyVisualClone under reduced motion or missing elements', async () => {
    expect(
      await flyVisualClone({
        sourceEl: null,
        targetEl: null,
        reducedMotion: false,
      }),
    ).toBe(false);

    expect(
      await flyVisualClone({
        sourceEl: null,
        targetEl: null,
        reducedMotion: true,
      }),
    ).toBe(false);
  });

  it('returns false immediately from morphTileToTarget under reduced motion or missing elements', async () => {
    expect(
      await morphTileToTarget({
        sourceEl: null,
        targetEl: null,
        reducedMotion: false,
      }),
    ).toBe(false);

    expect(
      await morphTileToTarget({
        sourceEl: null,
        targetEl: null,
        reducedMotion: true,
      }),
    ).toBe(false);
  });

  it('invokes onLand before removing the floating wrapper in morphTileToTarget', async () => {
    const events: string[] = [];
    let finishAnim!: () => void;
    const anim = {
      onfinish: null as null | (() => void),
      oncancel: null as null | (() => void),
      cancel: vi.fn(),
    };
    const wrapper = {
      style: {} as Record<string, string>,
      setAttribute: vi.fn(),
      appendChild: vi.fn(),
      querySelector: () => null,
      animate: vi.fn((_frames: Keyframe[], _options: KeyframeAnimationOptions) => {
        finishAnim = () => anim.onfinish?.();
        return anim;
      }),
      remove: vi.fn(() => events.push('remove')),
    };
    const sourceEl = {
      childNodes: [],
      getBoundingClientRect: () => ({ left: 100, top: 400, width: 120, height: 120 }),
      querySelector: () => null,
    } as unknown as HTMLElement;
    const targetEl = {
      getBoundingClientRect: () => ({ left: 200, top: 100, width: 64, height: 64 }),
    } as unknown as HTMLElement;

    vi.stubGlobal('getComputedStyle', (el: unknown) => ({
      borderRadius: '22px',
      borderWidth: '1px',
      borderColor: 'rgba(255, 255, 255, 0.7)',
      backgroundColor: 'rgb(255, 255, 255)',
      boxShadow: el === sourceEl ? 'rgb(213, 202, 189) 0px 5px 0px 0px' : 'none',
    }));
    vi.stubGlobal('document', {
      createElement: () => wrapper,
      body: { appendChild: vi.fn() },
    });

    const promise = morphTileToTarget({
      sourceEl,
      targetEl,
      reducedMotion: false,
      targetStyle: { borderRadius: '16px', borderWidth: '2px', borderColor: '#10b981', backgroundColor: '#ecfdf5' },
      onLand: () => events.push('onLand'),
    });

    expect(wrapper.animate).toHaveBeenCalledOnce();
    const frames = wrapper.animate.mock.calls[0][0] as Keyframe[];
    expect(frames.at(-1)).toMatchObject({
      borderRadius: '16px',
      borderWidth: '2px',
      borderColor: '#10b981',
      backgroundColor: '#ecfdf5',
      boxShadow: '0px 0px 0px 0px rgba(0, 0, 0, 0)',
    });

    finishAnim();
    expect(await promise).toBe(true);
    expect(events).toEqual(['onLand', 'remove']);
  });
});
