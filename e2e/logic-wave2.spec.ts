import { expect, test, type Page } from './support/fixtures';
import { startGame } from './support/gameEntry';
import { completeCurrentRound, stubSpeechSynthesis, waitForGamePhase } from './support/gameHarness';
import { expectNoHorizontalOverflow } from './support/layoutAssertions';
import { unlockParentGate } from './support/parentGate';
import { seedLocalStorage } from './support/persistenceFixtures';
import { CANONICAL_VIEWPORTS } from './support/viewports';

interface Wave2E2EState {
  playerPos?: { r: number; c: number };
  keyPos?: { r: number; c: number } | null;
  gateEdge?: { from: { r: number; c: number }; dir: string } | null;
  hasKey?: boolean;
  solutionDirs?: string[];
  targetCells?: Array<{ r: number; c: number; color: string }>;
  lastWrongCell?: { r: number; c: number } | null;
  lastCounterpartCell?: { r: number; c: number } | null;
  selectedColor?: string;
  commands?: string[];
  failedStepIndex?: number | null;
  isRunning?: boolean;
}

async function readWave2State(page: Page): Promise<Wave2E2EState> {
  return page.evaluate(() => (window as unknown as { __E2E__?: Wave2E2EState }).__E2E__ ?? {});
}

test.describe('Logic Wave 2 (MAZE, MIRROR, CODE_PATH)', () => {
  test('MAZE supports D-pad & corridor dragging on easy 4x4 and key-before-gate 6x6 on hard', async ({ page }) => {
    await stubSpeechSynthesis(page);
    await startGame(page, '/maze');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('grid-board')).toHaveAttribute('data-grid-rows', '4');
    await expect(page.getByTestId('grid-board')).toHaveAttribute('data-grid-cols', '4');

    // Global keyboard arrow control works immediately without focusing the grid first
    const initial = await readWave2State(page);
    const firstDir = initial.solutionDirs?.[0];
    expect(firstDir).toBeTruthy();
    const arrowKey =
      firstDir === 'right'
        ? 'ArrowRight'
        : firstDir === 'down'
          ? 'ArrowDown'
          : firstDir === 'left'
            ? 'ArrowLeft'
            : 'ArrowUp';
    await page.keyboard.press(arrowKey);
    await expect.poll(async () => (await readWave2State(page)).playerPos).not.toEqual({ r: 0, c: 0 });

    // Drag across the next optimal step from current cell to adjacent neighbor
    const afterKey = await readWave2State(page);
    const startPos = afterKey.playerPos!;
    const nextDir = afterKey.solutionDirs?.[0];
    if (nextDir) {
      const dr = nextDir === 'down' ? 1 : nextDir === 'up' ? -1 : 0;
      const dc = nextDir === 'right' ? 1 : nextDir === 'left' ? -1 : 0;
      const startBox = await page.locator(`[data-grid-cell="${startPos.r}-${startPos.c}"]`).boundingBox();
      const nextBox = await page
        .locator(`[data-grid-cell="${startPos.r + dr}-${startPos.c + dc}"]`)
        .boundingBox();
      expect(startBox && nextBox).toBeTruthy();

      await page.mouse.move(startBox!.x + startBox!.width / 2, startBox!.y + startBox!.height / 2);
      await page.mouse.down();
      await page.mouse.move(nextBox!.x + nextBox!.width / 2, nextBox!.y + nextBox!.height / 2, { steps: 6 });
      await page.mouse.up();
      await expect.poll(async () => (await readWave2State(page)).playerPos).not.toEqual(startPos);
    }

    // Switch MAZE to hard (6x6 + key/edge-gate) via Parent settings
    await page.goto('/settings/games/MAZE');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Ťažká/ }).click();

    await startGame(page, '/maze');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('grid-board')).toHaveAttribute('data-grid-rows', '6');
    await expect(page.getByTestId('grid-board')).toHaveAttribute('data-grid-cols', '6');
    await expect(page.getByTestId('maze-key')).toHaveCount(1);
    await expect(page.getByTestId('maze-gate')).toHaveCount(1);

    await completeCurrentRound(page, 'MAZE', 'answered-correctly');
    await expect.poll(async () => (await readWave2State(page)).hasKey).toBe(true);
  });

  test('MAZE hard 6x6 board and D-pad stay completely unclipped inside PlayTray at 320x568', async ({ page }) => {
    await stubSpeechSynthesis(page);
    await seedLocalStorage(page, { 'hrave-ucenie-settings': { mazeDifficulty: 'hard' } });
    await page.setViewportSize(CANONICAL_VIEWPORTS.narrowPhone);
    await startGame(page, '/maze');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('grid-board')).toHaveAttribute('data-grid-rows', '6');

    const trayBox = await page.getByTestId('play-tray').boundingBox();
    const boardBox = await page.getByTestId('grid-board').boundingBox();
    const dpadBox = await page.getByTestId('maze-dpad').boundingBox();
    expect(trayBox && boardBox && dpadBox).toBeTruthy();

    expect(boardBox!.width).toBeGreaterThanOrEqual(150);
    expect(boardBox!.height).toBeGreaterThanOrEqual(150);
    expect(boardBox!.y).toBeGreaterThanOrEqual(trayBox!.y - 1);
    expect(boardBox!.y + boardBox!.height).toBeLessThanOrEqual(dpadBox!.y + 1);
    expect(dpadBox!.y + dpadBox!.height).toBeLessThanOrEqual(trayBox!.y + trayBox!.height + 1);
    await expectNoHorizontalOverflow(page);
  });

  test('MAZE D-pad provides child-sized targets and highlights open vs blocked directions at 390x844', async ({ page }) => {
    await stubSpeechSynthesis(page);
    await page.setViewportSize(CANONICAL_VIEWPORTS.phonePortrait);
    await startGame(page, '/maze');
    await waitForGamePhase(page, 'awaiting-answer');

    const initial = await readWave2State(page);
    const firstDir = initial.solutionDirs?.[0];
    expect(firstDir).toBeTruthy();

    for (const dir of ['up', 'left', 'down', 'right'] as const) {
      const box = await page.locator(`[data-maze-dir="${dir}"]`).boundingBox();
      expect(box).toBeTruthy();
      expect(box!.width).toBeGreaterThanOrEqual(72);
      expect(box!.height).toBeGreaterThanOrEqual(72);
    }

    await expect(page.locator('[data-maze-dir="up"]')).toHaveAttribute('data-maze-open', 'false');
    await expect(page.locator('[data-maze-dir="left"]')).toHaveAttribute('data-maze-open', 'false');
    await expect(page.locator(`[data-maze-dir="${firstDir}"]`)).toHaveAttribute('data-maze-open', 'true');

    // Blocked directions stay pressable for bump feedback without moving the player.
    await page.locator('[data-maze-dir="up"]').click();
    await expect.poll(async () => (await readWave2State(page)).playerPos).toEqual({ r: 0, c: 0 });

    await page.locator(`[data-maze-dir="${firstDir}"]`).click();
    await expect.poll(async () => (await readWave2State(page)).playerPos).not.toEqual({ r: 0, c: 0 });
    await expectNoHorizontalOverflow(page);
  });

  test('MIRROR flashes wrong cell + left counterpart without failing, supports color picker, and completes round', async ({ page }) => {
    await stubSpeechSynthesis(page);
    await startGame(page, '/mirror');
    await waitForGamePhase(page, 'awaiting-answer');

    const easyState = await readWave2State(page);
    const targets = easyState.targetCells ?? [];
    expect(targets.length).toBeGreaterThanOrEqual(3);

    // Find an empty cell on right half (cols 2..3, rows 0..2) to test wrong-tap counterpart highlight
    const targetSet = new Set(targets.map(t => `${t.r}-${t.c}`));
    let wrongCoord: { r: number; c: number } | null = null;
    for (let r = 0; r < 3; r += 1) {
      for (let c = 2; c < 4; c += 1) {
        if (!targetSet.has(`${r}-${c}`)) {
          wrongCoord = { r, c };
          break;
        }
      }
      if (wrongCoord) break;
    }
    if (wrongCoord) {
      await page.locator(`[data-grid-cell="${wrongCoord.r}-${wrongCoord.c}"]`).click();
      await expect.poll(async () => (await readWave2State(page)).lastWrongCell).toEqual(wrongCoord);
      const afterWrong = await readWave2State(page);
      expect(afterWrong.lastCounterpartCell?.r).toBe(wrongCoord.r);
      await waitForGamePhase(page, 'awaiting-answer');
    }

    await completeCurrentRound(page, 'MIRROR', 'answered-correctly');
    await page
      .getByRole('button', { name: 'Pokračovať' })
      .click({ timeout: 2_000 })
      .catch(() => {});
    await expect
      .poll(async () =>
        page.evaluate(() => (window as unknown as { __E2E__?: { gamePhase?: string } }).__E2E__?.gamePhase),
      )
      .toMatch(/^(?:ready|awaiting-answer)$/);

    // Switch MIRROR to medium (2 colors) in Parent settings
    await page.goto('/settings/games/MIRROR');
    await unlockParentGate(page);
    await page.getByRole('radio', { name: /Stredná/ }).click();

    await startGame(page, '/mirror');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('mirror-color-picker')).toBeVisible();
    await expect(page.locator('[data-mirror-color]')).toHaveCount(2);
  });

  test('CODE_PATH highlights exact failedStepIndex on collision while keeping arrows intact, then solves', async ({ page }) => {
    await stubSpeechSynthesis(page);
    await startGame(page, '/code-path');
    await waitForGamePhase(page, 'awaiting-answer');
    await expect(page.getByTestId('code-path-bear')).toBeVisible();

    // Step 0 moving 'up' from (0,0) collides immediately out of bounds while preserving arrows
    await page.locator('[data-code-dir="up"]').click();
    await page.locator('[data-code-dir="right"]').click();
    await page.getByTestId('code-run').click();

    await expect.poll(async () => (await readWave2State(page)).failedStepIndex).toBe(0);
    await expect(page.locator('[data-command-index="0"][data-command-failed="true"]')).toHaveCount(1);
    await expect.poll(async () => (await readWave2State(page)).isRunning).toBe(false);
    // Bear resets to start AND command strip remains intact so child can edit
    expect((await readWave2State(page)).playerPos).toEqual({ r: 0, c: 0 });
    expect((await readWave2State(page)).commands).toEqual(['up', 'right']);

    // Clear and run optimal BFS solution; verify smooth glide & celebration pause before success overlay
    await page.getByTestId('code-clear').click();
    const { solutionDirs = [] } = await readWave2State(page);
    for (const dir of solutionDirs) {
      await page.locator(`[data-code-dir=${JSON.stringify(dir)}]:visible`).click();
    }
    await page.getByTestId('code-run').click();
    await expect(page.locator('[data-code-goal-reached="true"]')).toHaveCount(1);
    // Goal celebration must be visible before the success overlay takes over
    const phaseDuringCelebrate = await page.evaluate(
      () => (window as unknown as { __E2E__?: { gamePhase?: string } }).__E2E__?.gamePhase,
    );
    expect(phaseDuringCelebrate).toBe('awaiting-answer');
    await waitForGamePhase(page, 'answered-correctly');
  });
});
