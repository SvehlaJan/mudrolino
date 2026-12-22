import { test, expect, type Page } from './support/fixtures';
import {
  expectNoConsoleErrors,
  expectNoFailedRequests,
  trackConsoleErrors,
  trackFailedRequests,
} from './support/assertions';
import { startGame, expectHomeScreen } from './support/gameEntry';
import { completeCurrentRound, pressAnswerById, readGamePhase, stubSpeechSynthesis, waitForGamePhase } from './support/gameHarness';
import {
  expectMinimumTarget,
  expectNoHorizontalOverflow,
  expectNoPairwiseOverlap,
  expectWithinViewport,
} from './support/layoutAssertions';
import { unlockParentGate } from './support/parentGate';
import { RELEASE_VIEWPORTS } from './support/releaseMatrix';

interface LogicE2EState {
  gameId: string;
  difficulty: 'easy' | 'medium' | 'hard';
  correctItemId: string;
  optionIds: string[];
  hintLevel: 0 | 1 | 2 | 3;
  missCount: number;
  eliminatedIds: string[];
  spotlightCorrect: boolean;
}

async function readLogicState(page: Page): Promise<LogicE2EState> {
  const state = await page.evaluate(() => (window as unknown as { __E2E__?: LogicE2EState }).__E2E__);
  expect(state).toBeDefined();
  return state!;
}

test.describe('Logic Wave 1 (PATTERNS, ODD_ONE_OUT, MATRICES)', () => {
  test('enforces the 3rd-miss progressive hint escalation without failing', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await stubSpeechSynthesis(page);

    await startGame(page, '/odd-one-out');
    await waitForGamePhase(page, 'awaiting-answer');

    const initial = await readLogicState(page);
    const wrongs = initial.optionIds.filter(id => id !== initial.correctItemId);
    expect(wrongs).toHaveLength(3);

    // Miss 1: retry only, zero hint or elimination
    await pressAnswerById(page, wrongs[0]);
    await waitForGamePhase(page, 'awaiting-answer');
    let after = await readLogicState(page);
    expect(after.missCount).toBe(1);
    expect(after.hintLevel).toBe(0);
    expect(after.eliminatedIds).toEqual([]);
    await expect(page.locator('[data-hint-role="eliminated"]')).toHaveCount(0);

    // Miss 2: still retry only, zero hint or elimination
    await pressAnswerById(page, wrongs[1]);
    await waitForGamePhase(page, 'awaiting-answer');
    after = await readLogicState(page);
    expect(after.missCount).toBe(2);
    expect(after.hintLevel).toBe(0);
    expect(after.eliminatedIds).toEqual([]);
    await expect(page.locator('[data-hint-role="eliminated"]')).toHaveCount(0);

    // Miss 3: tapped wrong card is eliminated and hintLevel becomes 1
    await pressAnswerById(page, wrongs[0]);
    await waitForGamePhase(page, 'awaiting-answer');
    after = await readLogicState(page);
    expect(after.missCount).toBe(3);
    expect(after.hintLevel).toBe(1);
    expect(after.eliminatedIds).toEqual([wrongs[0]]);
    await expect(page.locator(`[data-answer-id="${wrongs[0]}"]`)).toHaveAttribute('data-hint-role', 'eliminated');
    await expect(page.locator(`[data-answer-id="${wrongs[0]}"]`)).toBeDisabled();

    // Miss 4: 2nd wrong card eliminated and hintLevel becomes 2 (with trait cue shown)
    await pressAnswerById(page, wrongs[1]);
    await waitForGamePhase(page, 'awaiting-answer');
    after = await readLogicState(page);
    expect(after.missCount).toBe(4);
    expect(after.hintLevel).toBe(2);
    expect(after.eliminatedIds).toEqual([wrongs[0], wrongs[1]]);
    await expect(page.getByTestId('odd-one-out-trait-cue')).toBeVisible();

    // Miss 5: spotlight appears on the correct card (no failure screen)
    await pressAnswerById(page, wrongs[2]);
    await waitForGamePhase(page, 'awaiting-answer');
    after = await readLogicState(page);
    expect(after.missCount).toBe(5);
    expect(after.spotlightCorrect).toBe(true);
    await expect(page.locator(`[data-answer-id="${initial.correctItemId}"]`)).toHaveAttribute('data-hint-role', 'spotlight');
    await expect(page.getByText('Nevadí, poďme ďalej')).toHaveCount(0);

    // Child can still tap the correct card and resolve the round
    await pressAnswerById(page, initial.correctItemId);
    await waitForGamePhase(page, 'answered-correctly');

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('scales MATRICES across easy (2x2, 3 options) and hard (3x3, 4 options) via Parent settings', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await stubSpeechSynthesis(page);

    // Default easy -> 2x2 matrix with 3 answer tiles
    await startGame(page, '/matrices');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('matrix-grid')).toHaveAttribute('data-matrix-size', '2');
    await expect(page.locator('[data-answer-id]')).toHaveCount(3);

    // Switch MATRICES difficulty to hard in Parent area
    await page.goto('/settings/games/MATRICES');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Ťažká/ }).click();
    await expect(page.getByTestId('autosave-status')).toContainText('uložené');

    await startGame(page, '/matrices');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('matrix-grid')).toHaveAttribute('data-matrix-size', '3');
    await expect(page.locator('[data-answer-id]')).toHaveCount(4);

    // Play full 5-round session on PATTERNS to completion and back home
    await startGame(page, '/patterns');
    await waitForGamePhase(page, 'awaiting-answer');
    for (let round = 0; round < 5; round += 1) {
      await completeCurrentRound(page, 'PATTERNS', round === 4 ? 'session-complete' : 'answered-correctly');
      if (round < 4) {
        await page.getByRole('button', { name: 'Pokračovať' }).click({ timeout: 2_000 }).catch(() => {});
        await waitForGamePhase(page, 'awaiting-answer');
      }
    }
    await expect.poll(() => readGamePhase(page)).toBe('session-complete');
    await page.getByRole('button', { name: 'Domov' }).click();
    await expectHomeScreen(page);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('@geometry MATRICES stage layout enlarges 2x2 and 3x3 grids without clipping or overflow', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await stubSpeechSynthesis(page);

    const checkCurrentMatrix = async (label: string) => {
      await expectNoHorizontalOverflow(page);
      const scroll = await page.evaluate(() => ({
        scrollHeight: document.documentElement.scrollHeight,
        clientHeight: document.documentElement.clientHeight,
      }));
      expect(scroll.scrollHeight, `${label}: no document scrolling`).toBeLessThanOrEqual(scroll.clientHeight + 1);

      const grid = page.getByTestId('matrix-grid');
      const tray = page.getByTestId('play-tray');
      await expect(grid).toBeVisible();
      await expect(tray).toBeVisible();
      await expectWithinViewport(page, grid);
      await expectWithinViewport(page, tray);
      await expectNoPairwiseOverlap([grid, tray]);

      const gridBox = await grid.boundingBox();
      expect(gridBox).not.toBeNull();
      expect(gridBox!.width, `${label}: enlarged grid width`).toBeGreaterThanOrEqual(175);
      expect(gridBox!.height, `${label}: enlarged grid height`).toBeGreaterThanOrEqual(175);

      const answers = page.locator('[data-answer-id]');
      const count = await answers.count();
      for (let i = 0; i < count; i += 1) {
        const answer = answers.nth(i);
        await expectMinimumTarget(page, answer, 48);
        await expectWithinViewport(page, answer);
      }
      await expectNoPairwiseOverlap(answers);

      const vp = page.viewportSize();
      console.log(
        `[MATRICES] ${vp?.width}x${vp?.height} ${label}: grid=${Math.round(gridBox!.width)}x${Math.round(gridBox!.height)}`,
      );
    };

    await startGame(page, '/matrices');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('matrix-grid')).toHaveAttribute('data-matrix-size', '2');
    await checkCurrentMatrix('easy-2x2');

    await page.goto('/settings/games/MATRICES');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Ťažká/ }).click();
    await expect(page.getByTestId('autosave-status')).toContainText('uložené');

    await startGame(page, '/matrices');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('matrix-grid')).toHaveAttribute('data-matrix-size', '3');
    await checkCurrentMatrix('hard-3x3');

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('MATRICES renders large grids on phonePortrait (390x844)', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await stubSpeechSynthesis(page);
    await page.setViewportSize(RELEASE_VIEWPORTS.phonePortrait);

    await startGame(page, '/matrices');
    await waitForGamePhase(page, 'awaiting-answer');
    const easyBox = await page.getByTestId('matrix-grid').boundingBox();
    expect(easyBox).not.toBeNull();
    expect(easyBox!.width).toBeGreaterThanOrEqual(280);
    expect(easyBox!.height).toBeGreaterThanOrEqual(280);
    await expectNoHorizontalOverflow(page);
    await expectNoPairwiseOverlap([page.getByTestId('matrix-grid'), page.getByTestId('play-tray')]);
    console.log(`[MATRICES] 390x844 easy-2x2: grid=${Math.round(easyBox!.width)}x${Math.round(easyBox!.height)}`);

    await page.goto('/settings/games/MATRICES');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Ťažká/ }).click();
    await expect(page.getByTestId('autosave-status')).toContainText('uložené');

    await startGame(page, '/matrices');
    await waitForGamePhase(page, 'awaiting-answer');
    const hardBox = await page.getByTestId('matrix-grid').boundingBox();
    expect(hardBox).not.toBeNull();
    expect(hardBox!.width).toBeGreaterThanOrEqual(300);
    expect(hardBox!.height).toBeGreaterThanOrEqual(300);
    await expectNoHorizontalOverflow(page);
    await expectNoPairwiseOverlap([page.getByTestId('matrix-grid'), page.getByTestId('play-tray')]);
    console.log(`[MATRICES] 390x844 hard-3x3: grid=${Math.round(hardBox!.width)}x${Math.round(hardBox!.height)}`);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });
});
