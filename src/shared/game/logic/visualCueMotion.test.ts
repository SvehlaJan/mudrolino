/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { computeArcFlightMetrics, flyVisualClone, waitCueDelay } from './visualCueMotion';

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
});
