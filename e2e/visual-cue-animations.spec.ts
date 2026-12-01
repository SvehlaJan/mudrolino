import { expect, test, type Page } from './support/fixtures';
import {
  expectNoConsoleErrors,
  expectNoFailedRequests,
  trackConsoleErrors,
  trackFailedRequests,
} from './support/assertions';
import { startGame } from './support/gameEntry';
import { completeCurrentRound, pressAnswerById, stubSpeechSynthesis, waitForGamePhase } from './support/gameHarness';
import { unlockParentGate } from './support/parentGate';

interface CueE2EState {
  correctItemId?: string | null;
  optionIds?: string[];
  correctSide?: 'left' | 'right' | null;
  correctSum?: number | null;
  targetCells?: Array<{ r: number; c: number; color: string }>;
  correctTileOrder?: string[];
  lockedSlots?: boolean[];
  hasKey?: boolean;
}

async function readCueState(page: Page): Promise<CueE2EState> {
  return page.evaluate(() => (window as unknown as { __E2E__?: CueE2EState }).__E2E__ ?? {});
}

test.describe('Visual-aid pedagogical animations', () => {
  test('PATTERNS, MATRICES, and ODD_ONE_OUT play completion visual cues without leaking overlays', async ({ page }) => {
    test.setTimeout(60_000);
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await stubSpeechSynthesis(page);

    // PATTERNS: choice flies into missing slot and lands cleanly
    await startGame(page, '/patterns');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.locator('[data-pattern-landed="false"]')).toHaveCount(1);
    await completeCurrentRound(page, 'PATTERNS', 'answered-correctly');
    await expect(page.locator('[data-pattern-landed="true"]')).toHaveCount(1);
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    // MATRICES: choice flies into missing bottom-right cell and lands cleanly
    await startGame(page, '/matrices');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.locator('[data-matrix-landed="false"]')).toHaveCount(1);
    await completeCurrentRound(page, 'MATRICES', 'answered-correctly');
    await expect(page.locator('[data-matrix-landed="true"]')).toHaveCount(1);
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    // ODD_ONE_OUT: belonging items bond and odd item celebrates
    await startGame(page, '/odd-one-out');
    await waitForGamePhase(page, 'awaiting-answer');
    await completeCurrentRound(page, 'ODD_ONE_OUT', 'answered-correctly');
    expect(await page.locator('[data-group-bond="true"]').count()).toBeGreaterThanOrEqual(2);
    await expect(page.locator('[data-odd-celebrate="true"]')).toHaveCount(1);
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('MIRROR, RULE_SWITCH, DETECTIVE, SEQUENCE, and MAZE visual cues resolve cleanly without leaked flights', async ({ page }) => {
    test.setTimeout(90_000);
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await stubSpeechSynthesis(page);

    // MIRROR: wrong tap fires mirror reflection bead and cleans up; solve triggers celebrate pop
    await startGame(page, '/mirror');
    await waitForGamePhase(page, 'awaiting-answer');
    const mirrorState = await readCueState(page);
    const targetSet = new Set((mirrorState.targetCells ?? []).map(t => `${t.r}-${t.c}`));
    for (let r = 0; r < 3; r += 1) {
      let clickedWrong = false;
      for (let c = 2; c < 4; c += 1) {
        if (!targetSet.has(`${r}-${c}`)) {
          await page.locator(`[data-grid-cell="${r}-${c}"]`).click();
          clickedWrong = true;
          break;
        }
      }
      if (clickedWrong) break;
    }
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0, { timeout: 2_000 });
    await completeCurrentRound(page, 'MIRROR', 'answered-correctly');
    await expect(page.locator('[data-mirror-celebrate="true"]')).toHaveCount(1);
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    // RULE_SWITCH: chosen card flies up into stimulus and marks matched
    await startGame(page, '/rule-switch');
    await waitForGamePhase(page, 'awaiting-answer');
    await completeCurrentRound(page, 'RULE_SWITCH', 'answered-correctly');
    await expect(page.locator('[data-rule-matched="true"]')).toHaveCount(1);
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    // DETECTIVE: 3rd miss dims non-matching suspects and highlights matching ones
    await page.goto('/settings/games/DETECTIVE');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Stredná/ }).click();
    await startGame(page, '/detective');
    await waitForGamePhase(page, 'awaiting-answer');
    const detState = await readCueState(page);
    const detWrongs = (detState.optionIds ?? []).filter(id => id !== detState.correctItemId);
    for (let i = 0; i < 3; i += 1) {
      await pressAnswerById(page, detWrongs[i]!);
      await waitForGamePhase(page, 'awaiting-answer');
    }
    expect(await page.locator('[data-detective-match="true"]').count()).toBeGreaterThanOrEqual(1);
    expect(await page.locator('[data-detective-match="false"]').count()).toBeGreaterThanOrEqual(1);
    await completeCurrentRound(page, 'DETECTIVE', 'answered-correctly');
    await expect(page.locator('[data-detective-found="true"]')).toHaveCount(1);

    // SEQUENCE: partial wrong submission locks correct slots and returns misplaced tiles cleanly, then solves
    await startGame(page, '/sequence');
    await waitForGamePhase(page, 'awaiting-answer');
    const seqState = await readCueState(page);
    const [a, b, c] = seqState.correctTileOrder as [string, string, string];
    await page.getByTestId('play-tray').locator(`[data-tile-id=${JSON.stringify(a)}]`).click();
    await page.getByTestId('play-tray').locator(`[data-tile-id=${JSON.stringify(c)}]`).click();
    await page.getByTestId('play-tray').locator(`[data-tile-id=${JSON.stringify(b)}]`).click();
    await expect.poll(async () => (await readCueState(page)).lockedSlots).toEqual([true, false, false]);
    await waitForGamePhase(page, 'awaiting-answer');
    await completeCurrentRound(page, 'SEQUENCE', 'answered-correctly');
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    // MAZE (hard): key pickup unlocks gate and leaves no leaked flights
    await page.goto('/settings/games/MAZE');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Ťažká/ }).click();
    await startGame(page, '/maze');
    await waitForGamePhase(page, 'awaiting-answer');
    await completeCurrentRound(page, 'MAZE', 'answered-correctly');
    expect((await readCueState(page)).hasKey).toBe(true);
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('ADDITION merge cue, COMPARE scale tilt, and prefers-reduced-motion instant path all work cleanly', async ({ page }) => {
    test.setTimeout(60_000);
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await stubSpeechSynthesis(page);

    // ADDITION merge cue (normal motion)
    await startGame(page, '/addition');
    await waitForGamePhase(page, 'awaiting-answer');
    const addState = await readCueState(page);
    await page.getByRole('button', { name: String(addState.correctSum), exact: true }).click();
    await waitForGamePhase(page, 'answered-correctly');
    await expect(page.getByTestId('addition-equation')).toHaveAttribute('data-addition-merging', 'true');

    // COMPARE_QUANTITIES scale tilt (normal motion)
    await startGame(page, '/compare');
    await waitForGamePhase(page, 'awaiting-answer');
    const cmpState = await readCueState(page);
    await page.locator(`[data-answer-side=${cmpState.correctSide}]:visible`).click();
    await waitForGamePhase(page, 'answered-correctly');
    await expect(page.getByTestId('compare-scale')).toHaveAttribute('data-compare-tilt', cmpState.correctSide!);

    // Reduced-motion mode resolves immediately with zero flight clones
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await startGame(page, '/patterns');
    await waitForGamePhase(page, 'awaiting-answer');
    await completeCurrentRound(page, 'PATTERNS', 'answered-correctly');
    await expect(page.locator('[data-pattern-landed="true"]')).toHaveCount(1);
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    await startGame(page, '/rule-switch');
    await waitForGamePhase(page, 'awaiting-answer');
    await completeCurrentRound(page, 'RULE_SWITCH', 'answered-correctly');
    await expect(page.locator('[data-visual-cue-flight]')).toHaveCount(0);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });
});
