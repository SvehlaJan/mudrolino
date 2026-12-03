import { expect, test } from './support/fixtures';
import {
  expectNoConsoleErrors,
  expectNoFailedRequests,
  trackConsoleErrors,
  trackFailedRequests,
} from './support/assertions';
import { expectHomeScreen, startGame } from './support/gameEntry';
import { unlockParentGate } from './support/parentGate';
import { CANONICAL_VIEWPORTS } from './support/viewports';

test.describe('Navigation stack & scroll restoration', () => {
  test('drilling through parent settings leaves zero zombie entries behind Home', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await page.setViewportSize(CANONICAL_VIEWPORTS.phonePortrait);

    await page.goto('/');
    await page.getByRole('button', { name: 'Nastavenia' }).click();
    await unlockParentGate(page);
    await page.getByRole('link', { name: /Nastavenia hier/ }).click();
    await expect(page).toHaveURL(/\/settings\/games$/);
    await page.getByRole('link', { name: /Zoraď postupnosť/ }).click();
    await expect(page).toHaveURL(/\/settings\/games\/SEQUENCE$/);

    // 3x in-app Back returns cleanly to Home at idx=0
    await page.getByRole('button', { name: 'Späť' }).click();
    await expect(page).toHaveURL(/\/settings\/games$/);
    await page.getByRole('button', { name: 'Späť' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await page.getByRole('button', { name: 'Späť' }).click();
    await expectHomeScreen(page);

    // Hardware/browser Back from Home exits the app immediately with no zombie parent gates.
    await page.goBack();
    await expect.poll(() => page.url()).toBe('about:blank');

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('visiting all parent subscreens and returning leaves zero zombie entries behind Home', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await page.setViewportSize(CANONICAL_VIEWPORTS.phonePortrait);

    await page.goto('/');
    await page.getByRole('button', { name: 'Nastavenia' }).click();
    await unlockParentGate(page);

    for (const [linkPattern, expectedUrl] of [
      [/Aplikácia a vzhľad/, /\/settings\/app$/],
      [/Pracovné listy/, /\/settings\/worksheets$/],
      [/Pomoc a spätná väzba/, /\/settings\/help$/],
      [/Vlastný obsah/, /\/content$/],
    ] as const) {
      await page.getByRole('link', { name: linkPattern }).click();
      await expect(page).toHaveURL(expectedUrl);
      await page.getByRole('button', { name: 'Späť' }).click();
      await expect(page).toHaveURL(/\/settings$/);
    }

    await page.getByRole('button', { name: 'Späť' }).click();
    await expectHomeScreen(page);

    await page.goBack();
    await expect.poll(() => page.url()).toBe('about:blank');

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('direct deep links into parent routes never exit the app on Back', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    for (const [route, expectedBackUrl] of [
      ['/content', /\/settings$/],
      ['/recordings', /\/settings$/],
      ['/settings/app', /\/settings$/],
      ['/settings/games/ALPHABET', /\/settings\/games$/],
    ] as const) {
      await page.goto(route);
      await unlockParentGate(page);
      await page.getByRole('button', { name: 'Späť' }).click();
      await expect(page).toHaveURL(expectedBackUrl);
    }

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  for (const [label, viewport] of [
    ['mobile', CANONICAL_VIEWPORTS.phonePortrait],
    ['desktop', CANONICAL_VIEWPORTS.desktop],
  ] as const) {
    test(`game settings detail resets scroll to top and restores overview scroll on in-app and browser Back (${label})`, async ({ page }) => {
      const errors = trackConsoleErrors(page);
      const failedRequests = trackFailedRequests(page);
      await page.setViewportSize(viewport);

      await page.goto('/settings/games');
      await unlockParentGate(page);

      const sequenceLink = page.locator('nav[aria-label="Nastavenia hier"] a[data-game-id="SEQUENCE"]');
      await sequenceLink.scrollIntoViewIfNeeded();
      const overviewY = await page.evaluate(() => Math.round(window.scrollY));
      expect(overviewY).toBeGreaterThan(300);

      await sequenceLink.click();
      await expect(page).toHaveURL(/\/settings\/games\/SEQUENCE$/);
      await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);
      const headingBox = await page.getByRole('heading', { level: 1, name: 'Zoraď postupnosť' }).boundingBox();
      expect(headingBox).not.toBeNull();
      expect(headingBox!.y).toBeGreaterThanOrEqual(0);

      // In-app Back restores overview scroll and keyboard focus on the edited game card.
      await page.getByRole('button', { name: 'Späť' }).click();
      await expect(page).toHaveURL(/\/settings\/games$/);
      await expect
        .poll(() => page.evaluate(() => Math.round(window.scrollY)))
        .toBeGreaterThanOrEqual(overviewY - 20);
      await expect(sequenceLink).toBeFocused();

      // Re-open, scroll detail partway, and verify Browser Back also restores overview scroll.
      await sequenceLink.click();
      await expect(page).toHaveURL(/\/settings\/games\/SEQUENCE$/);
      await page.evaluate(() => window.scrollTo(0, 180));
      await page.goBack();
      await expect(page).toHaveURL(/\/settings\/games$/);
      await expect
        .poll(() => page.evaluate(() => Math.round(window.scrollY)))
        .toBeGreaterThanOrEqual(overviewY - 20);

      expectNoConsoleErrors(errors);
      expectNoFailedRequests(failedRequests);
    });
  }

  test('dashboard resets scroll on subpage entry and restores scroll on Back in short landscape', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await page.setViewportSize(CANONICAL_VIEWPORTS.shortLandscape);

    await page.goto('/settings');
    await unlockParentGate(page);
    await page.evaluate(() => window.scrollTo(0, 450));
    const dashY = await page.evaluate(() => Math.round(window.scrollY));
    expect(dashY).toBeGreaterThan(200);

    await page.getByRole('link', { name: /Aplikácia a vzhľad/ }).click();
    await expect(page).toHaveURL(/\/settings\/app$/);
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);

    await page.getByRole('button', { name: 'Späť' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect
      .poll(() => page.evaluate(() => Math.round(window.scrollY)))
      .toBeGreaterThanOrEqual(dashY - 20);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('in-game settings support both in-app and hardware Back without duplicates while keeping Forward locked', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await page.setViewportSize(CANONICAL_VIEWPORTS.phonePortrait);

    await startGame(page, '/patterns');

    // 1. Hardware Back from locked in-game gate returns to the live game.
    await page.getByTestId('game-parent-settings-button').click();
    await expect(page.getByRole('heading', { name: 'Pre rodičov' })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/patterns$/);
    await expect(page.getByTestId('game-visible-instruction')).toBeVisible();

    // 2. Hardware Back from unlocked in-game settings returns to the game and re-locks parent access.
    await page.getByTestId('game-parent-settings-button').click();
    await unlockParentGate(page);
    await expect(page).toHaveURL(/\/settings\/games\/PATTERNS$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/patterns$/);
    await expect(page.getByTestId('game-visible-instruction')).toBeVisible();

    // 3. Leaving the game via in-app Back returns to Home with zero duplicate history behind Home.
    await page.getByRole('button', { name: 'Späť' }).click();
    await expectHomeScreen(page);

    // Back from Home exits the app immediately with no duplicate Home or Patterns entries.
    await page.goBack();
    await expect.poll(() => page.url()).toBe('about:blank');

    // Forward from about:blank lands on Home, and a further Forward into the left game redirects Home.
    await page.goForward();
    await expectHomeScreen(page);
    await page.goForward();
    await expectHomeScreen(page);

    // 4. Forward into previously unlocked in-game settings keeps the gate locked and cancels safely to Home.
    await startGame(page, '/patterns');
    await page.getByTestId('game-parent-settings-button').click();
    await unlockParentGate(page);
    await expect(page).toHaveURL(/\/settings\/games\/PATTERNS$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/patterns$/);
    await page.goForward();
    await expect(page).toHaveURL(/\/settings\/games\/PATTERNS$/);
    await expect(page.getByRole('heading', { name: 'Pre rodičov' })).toBeVisible();
    await page.getByRole('button', { name: 'Späť' }).click();
    await expectHomeScreen(page);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('WORDS in-game settings links straight to Words tab and preserves game return across /content Back', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await startGame(page, '/words');
    await page.getByTestId('game-parent-settings-button').click();
    await unlockParentGate(page);
    await expect(page).toHaveURL(/\/settings\/games\/WORDS$/);

    await page.getByRole('link', { name: /Upraviť slová vo Vlastnom obsahu/ }).click();
    await expect(page).toHaveURL(/\/content\?section=words$/);
    await expect(page.getByRole('tab', { name: /^Slová/ })).toHaveAttribute('aria-selected', 'true');

    // Returning from /content preserves the in-game return path on /settings/games/WORDS.
    await page.getByRole('button', { name: 'Späť' }).click();
    await expect(page).toHaveURL(/\/settings\/games\/WORDS$/);
    await expect(page.getByRole('link', { name: /Zobraziť prehľad všetkých hier/ })).toBeVisible();

    await page.getByRole('button', { name: 'Späť' }).click();
    await expect(page).toHaveURL(/\/words$/);
    await expect(page.getByTestId('game-visible-instruction')).toBeVisible();

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('in-game detour to all games overview exits cleanly back to Home with zero zombie entries', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await startGame(page, '/patterns');
    await page.getByTestId('game-parent-settings-button').click();
    await unlockParentGate(page);
    await page.getByRole('link', { name: /Zobraziť prehľad všetkých hier/ }).click();
    await expect(page).toHaveURL(/\/settings\/games$/);

    await page.getByRole('button', { name: 'Späť' }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await page.getByRole('button', { name: 'Späť' }).click();
    await expectHomeScreen(page);

    await page.goBack();
    await expect.poll(() => page.url()).toBe('about:blank');

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('switching tabs in Custom Content resets scroll when scrolled down', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await page.setViewportSize(CANONICAL_VIEWPORTS.desktop);

    await page.goto('/content');
    await unlockParentGate(page);
    await page.evaluate(() => window.scrollTo(0, 1000));
    expect(await page.evaluate(() => Math.round(window.scrollY))).toBeGreaterThan(500);

    await page.getByRole('tab', { name: /^Čísla/ }).click();
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBe(0);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('Help & Feedback shows no extra outer scroll while AutosaveNotice is displayed', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await page.setViewportSize(CANONICAL_VIEWPORTS.phonePortrait);

    await page.goto('/settings');
    await unlockParentGate(page);
    await page.getByRole('link', { name: /Nastavenia hier/ }).click();
    await page.getByRole('link', { name: /Čítaj písmenká/ }).click();
    await page.getByRole('radio', { name: '6', exact: true }).click();
    await expect(page.getByTestId('autosave-status')).toBeVisible();

    await page.getByRole('button', { name: 'Späť' }).click();
    await page.getByRole('button', { name: 'Späť' }).click();
    await page.getByRole('link', { name: /Pomoc a spätná väzba/ }).click();
    await expect(page).toHaveURL(/\/settings\/help$/);

    const overflow = await page.evaluate(() => ({
      scrollHeight: document.documentElement.scrollHeight,
      innerHeight: window.innerHeight,
    }));
    expect(overflow.scrollHeight).toBeLessThanOrEqual(overflow.innerHeight + 1);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('document.title tracks Home, locked gate, unlocked parent routes, and active games', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/');
    await expect(page).toHaveTitle('Mudrolíno');

    await page.getByRole('button', { name: 'Nastavenia' }).click();
    await expect(page).toHaveTitle('Pre rodičov | Mudrolíno');

    await unlockParentGate(page);
    await expect(page).toHaveTitle('Rodičovská zóna | Mudrolíno');

    await page.getByRole('link', { name: /Nastavenia hier/ }).click();
    await expect(page).toHaveTitle('Nastavenia hier | Mudrolíno');

    await page.getByRole('link', { name: /Čítaj písmenká/ }).click();
    await expect(page).toHaveTitle('Čítaj písmenká · Nastavenia hry | Mudrolíno');

    await startGame(page, '/alphabet');
    await expect(page).toHaveTitle('Čítaj písmenká | Mudrolíno');

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });
});
