import { test, expect } from './support/fixtures';
import {
  trackConsoleErrors,
  expectNoConsoleErrors,
  trackFailedRequests,
  expectNoFailedRequests,
} from './support/assertions';
import { readFile } from 'node:fs/promises';
import { unlockParentGate } from './support/parentGate';

test.describe('Printable worksheets v2', () => {
  test('parents generate mixed 4-card sheets, switch presets, customize games and persist selection', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings');
    await unlockParentGate(page);
    await page.getByRole('link', { name: /Pracovné listy/ }).click();
    await expect(page).toHaveURL(/\/settings\/worksheets$/);

    const preview = page.getByTestId('worksheet-preview');
    // Default: 2 mixed pages x 4 tasks = 8 tasks.
    await expect(preview.getByTestId('worksheet-sheet')).toHaveCount(2);
    await expect(preview.getByTestId('worksheet-task')).toHaveCount(8);
    await expect(page.getByTestId('worksheet-sheet-count')).toHaveText('Počet strán: 2');

    // Change page count to 4.
    await page.getByRole('radio', { name: '4', exact: true }).click();
    await expect(preview.getByTestId('worksheet-sheet')).toHaveCount(4);
    await expect(preview.getByTestId('worksheet-task')).toHaveCount(16);

    // Switch age preset to 6–7 r. (suggests write mode).
    await page.getByRole('radio', { name: '6–7 r.' }).click();
    await expect(page.getByRole('radio', { name: 'Píše' })).toBeChecked();

    // Open visual game picker and toggle one game off.
    await page.getByTestId('worksheet-picker-toggle').click();
    await expect(page.getByTestId('worksheet-picker-panel')).toBeVisible();
    const mazeCard = page.getByTestId('worksheet-game-card-MAZE');
    await expect(mazeCard).toHaveAttribute('aria-checked', 'true');
    await mazeCard.click();
    await expect(mazeCard).toHaveAttribute('aria-checked', 'false');

    // Reload preserves parent preferences.
    await page.reload();
    await unlockParentGate(page);
    await expect(preview.getByTestId('worksheet-sheet')).toHaveCount(4);
    await expect(page.getByRole('radio', { name: '6–7 r.' })).toBeChecked();
    await page.getByTestId('worksheet-picker-toggle').click();
    await expect(page.getByTestId('worksheet-game-card-MAZE')).toHaveAttribute('aria-checked', 'false');

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('shortcut from game settings focuses all 4 slots on that game and per-slot reroll changes only one task', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games/ADDITION');
    await unlockParentGate(page);
    await page.getByTestId('game-settings-worksheet-link').click();
    await expect(page).toHaveURL(/\/settings\/worksheets\?game=ADDITION$/);
    await expect(page.getByTestId('worksheet-focus-banner')).toBeVisible();

    const firstSheet = page.getByTestId('worksheet-preview').getByTestId('worksheet-sheet').first();
    const tasks = firstSheet.getByTestId('worksheet-task');
    await expect(tasks).toHaveCount(4);
    for (let i = 0; i < 4; i += 1) {
      await expect(tasks.nth(i)).toHaveAttribute('data-game', 'ADDITION');
    }

    const firstBefore = await tasks.nth(0).textContent();
    const secondBefore = await tasks.nth(1).textContent();
    await tasks.nth(0).getByTestId('worksheet-reroll-slot').click();
    await expect(tasks.nth(1)).toHaveText(secondBefore ?? '');
    await expect.poll(async () => await tasks.nth(0).textContent()).not.toBe(firstBefore);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('the same seed prints the same tasks and only the sheets reach the printer', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    await page.goto('/settings/worksheets?seed=42');
    await unlockParentGate(page);
    const firstSheet = page.getByTestId('worksheet-preview').getByTestId('worksheet-sheet').first();
    const firstText = await firstSheet.textContent() ?? '';

    await page.reload();
    await unlockParentGate(page);
    await expect(firstSheet).toHaveText(firstText);

    await page.emulateMedia({ media: 'print' });
    await expect(page.getByRole('heading', { name: 'Pracovné listy' })).toBeHidden();
    await expect(page.locator('#worksheet-print-root [data-testid="worksheet-sheet"]').first()).toBeVisible();
    // Reroll buttons stay hidden in print.
    await expect(page.locator('#worksheet-print-root .ws-reroll-btn')).toHaveCount(0);
    // Every A4 sheet fills exactly one printed page.
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
    const pageCount = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    expect(pageCount).toBe(2);
    expectNoConsoleErrors(errors);
  });

  test('a downloaded PDF holds every sheet and each download gets a new Mudrolino file name', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await page.goto('/settings/worksheets?seed=42');
    await unlockParentGate(page);
    await expect(page.getByTestId('worksheet-preview').getByTestId('worksheet-sheet').first()).toBeVisible();

    const names: string[] = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        page.getByRole('button', { name: 'Stiahnuť PDF' }).click(),
      ]);
      names.push(download.suggestedFilename());
      const pdf = (await readFile(await download.path())).toString('latin1');
      expect(pdf.startsWith('%PDF-')).toBe(true);
      expect(pdf.match(/\/Type \/Page /g)).toHaveLength(2);
      await expect(page.getByTestId('worksheet-sheet-count')).toHaveText('Počet strán: 2');
    }
    expect(names).toEqual(['Mudrolino-pracovne-listy-001.pdf', 'Mudrolino-pracovne-listy-002.pdf']);
    await expect(page.locator('#worksheet-pdf-root')).toHaveCount(0);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('renders Stage 2 logic games (CODE_PATH, ROTATION, DETECTIVE, SEQUENCE) cleanly without errors', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    for (const gameId of ['CODE_PATH', 'ROTATION', 'DETECTIVE', 'SEQUENCE']) {
      await page.goto(`/settings/worksheets?seed=42&game=${gameId}`);
      await unlockParentGate(page);
      const tasks = page.getByTestId('worksheet-preview').getByTestId('worksheet-sheet').first().getByTestId('worksheet-task');
      await expect(tasks).toHaveCount(4);
      await expect(tasks.first()).toHaveAttribute('data-game', gameId);
    }

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('renders syllable arcs on COMPLETE_LETTER, COMPLETE_SYLLABLE, WORDS, and write-mode ASSEMBLY sheets', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    for (const gameId of ['COMPLETE_LETTER', 'COMPLETE_SYLLABLE', 'WORDS', 'ASSEMBLY']) {
      await page.goto(`/settings/worksheets?seed=42&game=${gameId}`);
      await unlockParentGate(page);
      if (gameId === 'ASSEMBLY') {
        await page.getByRole('radio', { name: 'Píše' }).click();
      }
      const firstSheet = page.getByTestId('worksheet-preview').getByTestId('worksheet-sheet').first();
      await expect(firstSheet).toBeVisible();
      const arcs = firstSheet.locator('[data-syllable-arc="true"]');
      expect(await arcs.count(), `${gameId} worksheet should render syllable arcs`).toBeGreaterThan(0);
    }

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });
});
