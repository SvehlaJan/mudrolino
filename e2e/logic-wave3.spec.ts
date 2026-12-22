import { expect, test, type Page } from './support/fixtures';
import { startGame } from './support/gameEntry';
import { completeCurrentRound, pressAnswerById, stubSpeechSynthesis, waitForGamePhase } from './support/gameHarness';
import { unlockParentGate } from './support/parentGate';

interface Wave3E2EState {
  correctItemId?: string | null;
  optionIds?: string[];
  hintLevel?: number;
  missCount?: number;
  activeRule?: 'color' | 'shape';
  isSwitchRound?: boolean;
  correctTileOrder?: string[];
  lockedSlots?: boolean[];
  trayIds?: string[];
}

async function readWave3State(page: Page): Promise<Wave3E2EState> {
  return page.evaluate(() => (window as unknown as { __E2E__?: Wave3E2EState }).__E2E__ ?? {});
}

test.describe('Logic Wave 3 (ROTATION, RULE_SWITCH, DETECTIVE, SEQUENCE)', () => {
  test('ROTATION enforces 3rd-miss rotation hint escalation and resolves cleanly', async ({ page }) => {
    await stubSpeechSynthesis(page);
    await startGame(page, '/rotation');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('rotation-cutout')).toBeVisible();

    await page.goto('/settings/games/ROTATION');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Stredná/ }).click();

    await startGame(page, '/rotation');
    await waitForGamePhase(page, 'awaiting-answer');
    const state = await readWave3State(page);
    const wrongs = (state.optionIds ?? []).filter(id => id !== state.correctItemId);
    expect(wrongs.length).toBeGreaterThanOrEqual(3);

    // Misses 1-2: retry only, no hint arrow
    await pressAnswerById(page, wrongs[0]!);
    await waitForGamePhase(page, 'awaiting-answer');
    expect((await readWave3State(page)).hintLevel).toBe(0);
    await expect(page.getByTestId('rotation-hint-arrow')).toHaveCount(0);

    await pressAnswerById(page, wrongs[1]!);
    await waitForGamePhase(page, 'awaiting-answer');
    expect((await readWave3State(page)).hintLevel).toBe(0);

    // Miss 3: triggers rotation arrow hint (hintLevel >= 1)
    await pressAnswerById(page, wrongs[2]!);
    await waitForGamePhase(page, 'awaiting-answer');
    expect((await readWave3State(page)).hintLevel).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('rotation-hint-arrow')).toBeVisible();
    await expect(page.getByTestId('rotation-cutout')).toHaveAttribute('data-rotation-landed', 'false');

    await completeCurrentRound(page, 'ROTATION', 'answered-correctly');
    await expect(page.getByTestId('rotation-cutout')).toHaveAttribute('data-rotation-landed', 'true');
  });

  test('RULE_SWITCH enforces min 2-round rule runs across easy (2 cards), medium (2 cards), and hard (4 cards)', async ({ page }) => {
    test.setTimeout(120_000);
    await stubSpeechSynthesis(page);

    async function playRuleSwitchSession(): Promise<Array<{ rule: string; switched: boolean }>> {
      const rulesSeen: Array<{ rule: string; switched: boolean }> = [];
      for (let round = 0; round < 6; round += 1) {
        const s = await readWave3State(page);
        rulesSeen.push({ rule: s.activeRule!, switched: Boolean(s.isSwitchRound) });
        await completeCurrentRound(page, 'RULE_SWITCH', round === 5 ? 'session-complete' : 'answered-correctly');
        if (round < 5) {
          await page
            .getByRole('button', { name: 'Pokračovať' })
            .click({ timeout: 2_000 })
            .catch(() => {});
          await expect.poll(async () => (await page.evaluate(() => (window as unknown as { __E2E__?: { gamePhase?: string } }).__E2E__?.gamePhase))).toMatch(/^(?:ready|awaiting-answer)$/);
        }
      }
      return rulesSeen;
    }

    // Default Easy: 1 switch mid-session (round index 3), 2 square cards, natural wording
    await startGame(page, '/rule-switch');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('game-visible-instruction')).toHaveText(/^Vyber rovnak(ú farbu|ý tvar)!$/);
    await expect(page.locator('[data-answer-side]:visible')).toHaveCount(2);
    for (const side of ['left', 'right'] as const) {
      const box = await page.locator(`[data-answer-side="${side}"]:visible`).boundingBox();
      expect(box).toBeTruthy();
      expect(Math.abs(box!.width - box!.height)).toBeLessThanOrEqual(4);
    }
    const easyRules = await playRuleSwitchSession();
    expect(easyRules.map(r => r.switched)).toEqual([false, false, false, true, false, false]);
    expect(easyRules[2]!.rule).toBe(easyRules[0]!.rule);
    expect(easyRules[3]!.rule).not.toBe(easyRules[0]!.rule);

    // Medium: 2 switches (rounds 2 and 4), 2 cards
    await page.goto('/settings/games/RULE_SWITCH');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Stredná/ }).click();

    await startGame(page, '/rule-switch');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.locator('[data-answer-side]:visible')).toHaveCount(2);
    const mediumRules = await playRuleSwitchSession();
    expect(mediumRules.map(r => r.switched)).toEqual([false, false, true, false, true, false]);
    expect(mediumRules[1]!.rule).toBe(mediumRules[0]!.rule);
    expect(mediumRules[2]!.rule).not.toBe(mediumRules[0]!.rule);
    expect(mediumRules[4]!.rule).toBe(mediumRules[0]!.rule);

    // Hard: 2 switches (rounds 2 and 4, min 2-round run), 4 square cards
    await page.goto('/settings/games/RULE_SWITCH');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Ťažká/ }).click();

    await startGame(page, '/rule-switch');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.locator('[data-answer-side]:visible')).toHaveCount(4);
    for (const side of ['card-1', 'card-2', 'card-3', 'card-4'] as const) {
      const box = await page.locator(`[data-answer-side="${side}"]:visible`).boundingBox();
      expect(box).toBeTruthy();
      expect(Math.abs(box!.width - box!.height)).toBeLessThanOrEqual(4);
    }
    const hardRules = await playRuleSwitchSession();
    expect(hardRules.map(r => r.switched)).toEqual([false, false, true, false, true, false]);
    expect(hardRules[1]!.rule).toBe(hardRules[0]!.rule);
    expect(hardRules[2]!.rule).not.toBe(hardRules[0]!.rule);
    expect(hardRules[3]!.rule).toBe(hardRules[2]!.rule);
    expect(hardRules[4]!.rule).toBe(hardRules[0]!.rule);
    expect(hardRules[5]!.rule).toBe(hardRules[4]!.rule);
    await expect(page.getByRole('button', { name: 'Hrať znova' })).toBeVisible();
  });

  test('DETECTIVE renders visual clue chips, dynamic prompt, and scales to 6 suspects on hard', async ({ page }) => {
    await stubSpeechSynthesis(page);
    await startGame(page, '/detective');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('detective-clues')).toBeVisible();
    await expect(page.getByTestId('game-visible-instruction')).toHaveText(/^Nájdi toho, kto .+!$/);

    await page.goto('/settings/games/DETECTIVE');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Ťažká/ }).click();

    await startGame(page, '/detective');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('game-visible-instruction')).toHaveText(/^Nájdi toho, kto .+ a .+!$/);
    expect((await readWave3State(page)).optionIds).toHaveLength(6);
    expect(await page.locator('[data-clue-index]').count()).toBeGreaterThanOrEqual(2);
    await completeCurrentRound(page, 'DETECTIVE', 'answered-correctly');
  });

  test('SEQUENCE locks correctly placed slots on partial wrong submission and returns only misplaced tiles', async ({ page }) => {
    await stubSpeechSynthesis(page);
    await startGame(page, '/sequence');
    await waitForGamePhase(page, 'awaiting-answer');

    const initial = await readWave3State(page);
    const [a, b, c] = initial.correctTileOrder as [string, string, string];
    expect(initial.correctTileOrder).toHaveLength(3);

    // Put slot 0 correct (a), swap slots 1 and 2 (c then b)
    await page.getByTestId('play-tray').locator(`[data-tile-id=${JSON.stringify(a)}]`).click();
    await page.getByTestId('play-tray').locator(`[data-tile-id=${JSON.stringify(c)}]`).click();
    await page.getByTestId('play-tray').locator(`[data-tile-id=${JSON.stringify(b)}]`).click();

    await expect.poll(async () => (await readWave3State(page)).lockedSlots).toEqual([true, false, false]);
    expect((await readWave3State(page)).trayIds?.slice().sort()).toEqual([b, c].sort());
    await expect(page.locator('[data-sequence-slot="0"][data-slot-locked="true"]')).toHaveCount(1);
    await waitForGamePhase(page, 'awaiting-answer');

    // Finish the round by clicking remaining tiles in correct left-to-right order
    await completeCurrentRound(page, 'SEQUENCE', 'answered-correctly');
  });

  test('SEQUENCE keeps tray tile positions stable with placeholders on desktop and narrow phone', async ({ page }) => {
    const readTrayRects = async () =>
      page
        .getByTestId('play-tray')
        .locator('[data-tray-index]')
        .evaluateAll(items =>
          items.map(item => {
            const { x, y, width, height } = item.getBoundingClientRect();
            return {
              trayIndex: item.getAttribute('data-tray-index'),
              tileId: item.getAttribute('data-tile-id'),
              placeholder: item.getAttribute('data-answer-layout-placeholder'),
              x,
              y,
              width,
              height,
            };
          }),
        );

    const expectSameTrayRects = (
      actual: Awaited<ReturnType<typeof readTrayRects>>,
      expected: Awaited<ReturnType<typeof readTrayRects>>,
    ) => {
      expect(actual).toHaveLength(expected.length);
      actual.forEach((cell, index) => {
        expect(cell.trayIndex).toBe(expected[index]!.trayIndex);
        expect(cell.x).toBeCloseTo(expected[index]!.x, 0);
        expect(cell.y).toBeCloseTo(expected[index]!.y, 0);
        expect(cell.width).toBeCloseTo(expected[index]!.width, 0);
        expect(cell.height).toBeCloseTo(expected[index]!.height, 0);
      });
    };

    await stubSpeechSynthesis(page);

    // Desktop (1280x900, single flex row)
    await page.setViewportSize({ width: 1280, height: 900 });
    await startGame(page, '/sequence');
    await waitForGamePhase(page, 'awaiting-answer');

    const tray = page.getByTestId('play-tray');
    const rail = page.getByTestId('word-rail');
    const slot0 = rail.locator('[data-sequence-slot="0"]');
    const desktopInitial = await readTrayRects();
    expect(desktopInitial).toHaveLength(3);

    const firstCell = desktopInitial[0]!;
    expect(firstCell.tileId).toBeTruthy();
    await tray.locator(`[data-tile-id=${JSON.stringify(firstCell.tileId)}]`).click();
    await expect(slot0).toHaveAttribute('data-slot-state', 'filled');

    const desktopAfterPlace = await readTrayRects();
    expectSameTrayRects(desktopAfterPlace, desktopInitial);
    const placeholder = tray.locator('[data-answer-layout-placeholder="true"]');
    await expect(placeholder).toHaveCount(1);
    await expect(placeholder).toHaveAttribute('data-tray-index', firstCell.trayIndex!);
    await expect(placeholder).toHaveAttribute('aria-hidden', 'true');
    await expect(placeholder.locator('button')).toHaveCount(0);
    expect(await placeholder.evaluate(el => getComputedStyle(el).borderStyle)).toBe('dashed');

    // Clicking the placed slot returns the tile to its exact original tray slot
    await slot0.click();
    await expect(slot0).toHaveAttribute('data-slot-state', 'active');
    const desktopAfterReturn = await readTrayRects();
    expectSameTrayRects(desktopAfterReturn, desktopInitial);
    expect(desktopAfterReturn[0]!.tileId).toBe(firstCell.tileId);
    await expect(placeholder).toHaveCount(0);

    // Partial wrong submission locks `a` as a placeholder and returns `b`/`c` to their original indices
    const easyState = await readWave3State(page);
    const [a, b, c] = easyState.correctTileOrder as [string, string, string];
    const indexByTileId = new Map(desktopInitial.map(cell => [cell.tileId!, cell.trayIndex!]));
    await tray.locator(`[data-tile-id=${JSON.stringify(a)}]`).click();
    await tray.locator(`[data-tile-id=${JSON.stringify(c)}]`).click();
    await tray.locator(`[data-tile-id=${JSON.stringify(b)}]`).click();
    await expect.poll(async () => (await readWave3State(page)).lockedSlots).toEqual([true, false, false]);
    await waitForGamePhase(page, 'awaiting-answer');

    const desktopAfterPartial = await readTrayRects();
    expectSameTrayRects(desktopAfterPartial, desktopInitial);
    await expect(placeholder).toHaveCount(1);
    await expect(placeholder).toHaveAttribute('data-tray-index', indexByTileId.get(a)!);
    await expect(tray.locator(`[data-tile-id=${JSON.stringify(b)}]`)).toHaveAttribute('data-tray-index', indexByTileId.get(b)!);
    await expect(tray.locator(`[data-tile-id=${JSON.stringify(c)}]`)).toHaveAttribute('data-tray-index', indexByTileId.get(c)!);

    // Narrow phone (320x568, hard difficulty with 4-5 tiles wrapping into a grid)
    await page.setViewportSize({ width: 320, height: 568 });
    await page.goto('/settings/games/SEQUENCE');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Ťažká/ }).click();

    await startGame(page, '/sequence');
    await waitForGamePhase(page, 'awaiting-answer');

    const phoneInitial = await readTrayRects();
    expect(phoneInitial.length).toBeGreaterThanOrEqual(4);
    const phoneFirst = phoneInitial[0]!;
    await tray.locator(`[data-tile-id=${JSON.stringify(phoneFirst.tileId)}]`).click();
    await expect(slot0).toHaveAttribute('data-slot-state', 'filled');

    const phoneAfterPlace = await readTrayRects();
    expectSameTrayRects(phoneAfterPlace, phoneInitial);
    await expect(tray.locator('[data-answer-layout-placeholder="true"]')).toHaveCount(1);
  });
});
