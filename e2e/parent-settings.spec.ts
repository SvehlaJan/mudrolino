import { test, expect } from './support/fixtures';
import {
  trackConsoleErrors,
  expectNoConsoleErrors,
  trackFailedRequests,
  expectNoFailedRequests,
} from './support/assertions';
import { expectNoHorizontalOverflow } from './support/layoutAssertions';
import { CANONICAL_VIEWPORTS } from './support/viewports';
import { unlockParentGate } from './support/parentGate';

test.describe('Parent dashboard and game settings', () => {
  test('dashboard exposes the five parent destinations', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings');
    await unlockParentGate(page);
    await expect(page.getByRole('heading', { name: 'Rodičovská zóna' })).toBeVisible();
    for (const name of ['Nastavenia hier', 'Vlastný obsah', 'Pracovné listy', 'Aplikácia a vzhľad', 'Pomoc a spätná väzba']) {
      await expect(page.getByRole('link', { name: new RegExp(name) })).toBeVisible();
    }

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('parents can share the app link, which falls back to copying without a share sheet', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'share', { value: undefined, configurable: true });
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text: string) => { (window as unknown as { copiedText: string }).copiedText = text; } },
        configurable: true,
      });
    });

    await page.goto('/settings');
    await unlockParentGate(page);
    await page.getByRole('button', { name: /Odporučiť priateľom/ }).click();

    await expect(page.getByRole('status').filter({ hasText: 'Odkaz je skopírovaný' })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { copiedText: string }).copiedText)).toBe('https://mudrolino.vercel.app');
    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('parents switch the app language, which persists and changes the whole app', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    await page.goto('/settings/app');
    await unlockParentGate(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'sk');

    await page.getByRole('radio', { name: 'Čeština' }).click();
    await expect(page.getByText('Aplikace a vzhled', { exact: true })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'cs');

    await page.goto('/');
    await expect(page.getByText('Vyber si hru a jdeme na to!')).toBeVisible();
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('hrave-ucenie-app-settings') ?? '{}').locale)).toBe('cs');
    expectNoConsoleErrors(errors);
  });

  test('a Czech browser starts in Czech on first visit', async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, locale: 'cs-CZ' });
    try {
      const page = await context.newPage();
      await page.goto('/');
      await expect(page.locator('html')).toHaveAttribute('lang', 'cs');
      await expect(page.getByText('Vyber si hru a jdeme na to!')).toBeVisible();
    } finally {
      await context.close();
    }
  });

  test('app settings show the privacy note and the build version', async ({ page }) => {
    await page.goto('/settings/app');
    await unlockParentGate(page);
    await expect(page.getByRole('heading', { name: 'Súkromie' })).toBeVisible();
    await expect(page.getByText(/zostávajú iba v tomto zariadení/)).toBeVisible();
    await expect(page.getByTestId('app-version')).toHaveText(/^[0-9a-f]{7}$|^dev$/);
  });

  test('game detail renders only catalogued settings', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games/ALPHABET');
    await unlockParentGate(page);
    const detail = page.getByTestId('game-settings-detail');
    await expect(page.getByText('Nastavenia hry', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { level: 1, name: 'Čítaj písmenká' })).toBeVisible();
    await expect(page.getByText('Hra s písmenami', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rodičovská zóna' })).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Nastavenia hier' })).toHaveCount(0);
    await expect(page.getByRole('switch', { name: /dĺžňami a mäkčeňmi/ })).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Počet kariet' })).toBeVisible();
    await expect(detail.getByText(/Rozsah súčtu/)).toHaveCount(0);

    await page.goto('/settings/games/COMPLETE_LETTER');
    await unlockParentGate(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Doplň písmeno' })).toBeVisible();

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('games overview lists only games with catalogued settings', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games');
    await unlockParentGate(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Nastavenia hier' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rodičovská zóna' })).toHaveCount(0);
    await expect(page.getByText('Vyberte hru zo zoznamu a upravte jej nastavenia.')).toHaveCount(0);
    await expect(page.getByRole('link', { name: /Čítaj písmenká/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /^Slová/ })).toHaveCount(0);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('an uncatalogued game id shows a safe parent not-found state with a route back', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games/not-a-real-game');
    await unlockParentGate(page);
    await expect(page).toHaveURL(/\/settings\/games\/not-a-real-game$/);
    await expect(page.getByRole('heading', { name: 'Rodičovská zóna' })).toBeVisible();
    await expect(page.getByText('Nastavenia hry sa nenašli')).toBeVisible();
    await expect(page.getByTestId('game-settings-not-found')).toBeVisible();

    const overviewLink = page.getByRole('link', { name: 'Prehľad nastavení hier' });
    await expect(overviewLink).toBeVisible();
    await overviewLink.click();
    await expect(page).toHaveURL(/\/settings\/games$/);
    await expect(page.getByRole('link', { name: /Čítaj písmenká/ })).toBeVisible();

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('a catalogued game without difficulty settings displays its developmental guide and research links', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games/WORDS');
    await unlockParentGate(page);
    await expect(page).toHaveURL(/\/settings\/games\/WORDS$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Čítaj slová' })).toBeVisible();
    const guide = page.getByTestId('game-guide-section');
    await expect(guide).toBeVisible();
    await expect(guide.getByRole('heading', { name: 'O hre a ako rozvíja dieťa' })).toBeVisible();
    const pubLinks = guide.locator('a[target="_blank"][rel="noopener noreferrer"]');
    expect(await pubLinks.count()).toBeGreaterThanOrEqual(1);
    const firstHref = await pubLinks.first().getAttribute('href');
    expect(firstHref).toMatch(/^https:\/\//);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('games overview lists all 21 games with methodology & verified publications, and game detail places settings before guide', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games');
    await unlockParentGate(page);
    await expect(page.getByRole('heading', { level: 1, name: 'Nastavenia hier' })).toBeVisible();
    // All 21 games are listed across the 3 categories (including WORDS, ASSEMBLY, COMPLETE_SYLLABLE)
    await expect(page.locator('nav[aria-label="Nastavenia hier"] a')).toHaveCount(21);
    await expect(page.getByRole('link', { name: /Čítaj slová/ })).toBeVisible();

    const methodology = page.getByTestId('parent-methodology-details');
    await expect(methodology).toBeVisible();
    await methodology.locator('summary').click();
    expect(await methodology.locator('a[target="_blank"]').count()).toBeGreaterThanOrEqual(20);

    // Open a game with settings: settings controls appear BEFORE the game info guide section
    await page.getByRole('link', { name: /Dokonči rad/ }).click();
    await expect(page).toHaveURL(/\/settings\/games\/PATTERNS$/);
    const firstRadio = page.getByRole('radio').first();
    const guideSection = page.getByTestId('game-guide-section');
    await expect(firstRadio).toBeVisible();
    await expect(guideSection).toBeVisible();
    const radioBox = await firstRadio.boundingBox();
    const guideBox = await guideSection.boundingBox();
    expect(radioBox && guideBox).toBeTruthy();
    expect(radioBox!.y).toBeLessThan(guideBox!.y);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('in-game settings button is protected by ParentsGate and returns cleanly to the game', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/');
    await page.locator('[data-testid="game-card"][href="/patterns"]').click();
    await page.waitForURL(url => url.pathname === '/patterns');
    await expect(page.getByTestId('game-visible-instruction')).toBeVisible();

    // Tapping settings inside a game opens ParentsGate; cancelling returns straight to the game
    await page.getByTestId('game-parent-settings-button').click();
    await expect(page.getByRole('heading', { name: 'Pre rodičov' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page).toHaveURL(/\/patterns$/);
    await expect(page.getByTestId('game-visible-instruction')).toBeVisible();

    // Unlocking ParentsGate opens the unified game card (settings + guide); Back locks parent zone and returns to the game
    await page.getByTestId('game-parent-settings-button').click();
    await unlockParentGate(page);
    await expect(page).toHaveURL(/\/settings\/games\/PATTERNS$/);
    await expect(page.getByTestId('game-guide-section')).toBeVisible();
    await page.getByRole('button', { name: 'Späť' }).click();
    await expect(page).toHaveURL(/\/patterns$/);

    // Parent gate must be locked again when tapping the button a second time
    await page.getByTestId('game-parent-settings-button').click();
    await expect(page.getByRole('heading', { name: 'Pre rodičov' })).toBeVisible();

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('closing the dashboard replaces history so browser back cannot reopen it', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Nastavenia' }).click();
    await unlockParentGate(page);
    await expect(page.getByRole('heading', { name: 'Rodičovská zóna' })).toBeVisible();

    await page.getByRole('button', { name: 'Späť' }).click();
    await expect(page.getByRole('heading', { name: 'Mudrolíno' })).toBeVisible();

    await page.goBack();
    await expect(page).not.toHaveURL(/\/settings$/);
    await expect(page.getByRole('heading', { name: 'Mudrolíno' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rodičovská zóna' })).not.toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pre rodičov' })).not.toBeVisible();

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('changing a setting updates immediately, with no separate save action', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games/ALPHABET');
    await unlockParentGate(page);
    const option6 = page.getByRole('radio', { name: '6', exact: true });
    await expect(option6).not.toBeChecked();
    await option6.click();
    await expect(option6).toBeChecked();
    await expect(page.getByRole('button', { name: /uložiť|save/i })).toHaveCount(0);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('forced addition ranges explain their visible numeral representation', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games/ADDITION');
    await unlockParentGate(page);
    const objectsOption = page.getByRole('radio', { name: 'Predmety' });
    const numeralsOption = page.getByRole('radio', { name: 'Čísla' });
    await expect(objectsOption).toBeChecked();

    for (const [index, range] of ['20', '100'].entries()) {
      if (index > 0) {
        await page.getByRole('radio', { name: '5', exact: true }).click();
        await objectsOption.click();
        await expect(objectsOption).toBeChecked();
      }
      await page.getByRole('radio', { name: range, exact: true }).click();
      await expect(numeralsOption).toBeChecked();
      await expect(page.getByTestId('setting-dependency-notice')).toContainText(
        'Pri rozsahu 20 alebo 100 sa zobrazenie prepne na čísla.',
      );
    }

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('a storage failure is surfaced through the autosave status', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem = () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError');
      };
    });

    await page.goto('/settings/games/ALPHABET');
    await unlockParentGate(page);
    await page.getByRole('switch', { name: /dĺžňami a mäkčeňmi/ }).click();

    await expect(page.getByTestId('autosave-status')).toHaveText(/nepodarilo uložiť/);
  });

  test('a changed setting survives a reload', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.goto('/settings/games/ALPHABET');
    await unlockParentGate(page);
    const option6 = page.getByRole('radio', { name: '6', exact: true });
    await option6.click();
    await expect(option6).toBeChecked();

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Pre rodičov' })).toBeVisible();
    await unlockParentGate(page);
    await expect(page.getByRole('radio', { name: '6', exact: true })).toBeChecked();

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('320px viewport stacks the game detail without the games list pane', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.setViewportSize(CANONICAL_VIEWPORTS.narrowPhone);
    await page.goto('/settings/games/ALPHABET');
    await unlockParentGate(page);
    await expect(page.getByRole('heading', { name: 'Počet kariet' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Slabiky/ })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('667x375 short landscape stacks the game detail without the games list pane', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.setViewportSize(CANONICAL_VIEWPORTS.shortLandscape);
    await page.goto('/settings/games/ALPHABET');
    await unlockParentGate(page);
    await expect(page.getByRole('heading', { name: 'Počet kariet' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Slabiky/ })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });

  test('wide viewports keep the selected game detail focused', async ({ page }) => {
    const errors = trackConsoleErrors(page);
    const failedRequests = trackFailedRequests(page);

    await page.setViewportSize(CANONICAL_VIEWPORTS.desktopWide);
    await page.goto('/settings/games/ALPHABET');
    await unlockParentGate(page);
    await expect(page.getByText('Nastavenia hry', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Počet kariet' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Nastavenia hier' })).toHaveCount(0);
    await expectNoHorizontalOverflow(page);

    expectNoConsoleErrors(errors);
    expectNoFailedRequests(failedRequests);
  });
});
