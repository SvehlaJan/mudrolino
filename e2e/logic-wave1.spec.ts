import { test, expect, type Page } from './support/fixtures';
import {
  expectNoConsoleErrors,
  expectNoFailedRequests,
  trackConsoleErrors,
  trackFailedRequests,
} from './support/assertions';
import { startGame, expectHomeScreen } from './support/gameEntry';
import { completeCurrentRound, pressAnswerById, readGamePhase, stubSpeechSynthesis, waitForGamePhase } from './support/gameHarness';
import { unlockParentGate } from './support/parentGate';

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
    for (let round = 0; round < 5; round += 1) {
      await completeCurrentRound(page, 'PATTERNS', round === 4 ? 'session-complete' : 'answered-correctly');
      if (round < 4) {
        await expect.poll(() => readGamePhase(page)).toBe('answered-correctly');
        await page.getByRole('button', { name: 'Pokračovať' }).click();
        await expect.poll(() => readGamePhase(page)).toBe('ready');
      }
    }
    await expect.poll(() => readGamePhase(page)).toBe('session-complete');
    await page.getByRole('button', { name: 'Domov' }).click();
    await expectHomeScreen(page);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });
});
