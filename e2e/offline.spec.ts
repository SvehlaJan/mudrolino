import { installNativeAudioMute } from './support/nativeAudioMute';
import { expect, test } from '@playwright/test';
import { RELEASE_GAME_CASES } from './support/releaseMatrix';
import { LETTER_ITEMS } from '../src/shared/locales/sk';
import { expectHomeScreen, startGame } from './support/gameEntry';
import {
  expectNoConsoleErrors,
  expectNoFailedRequests,
  trackConsoleErrors,
  trackFailedRequests,
} from './support/assertions';

async function waitForOfflineControl(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  if (!await page.evaluate(() => Boolean(navigator.serviceWorker.controller))) {
    await page.reload();
  }
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.localeAudioCached), { timeout: 30_000 }).toBe('sk');
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(installNativeAudioMute);
});

test('installed production shell opens every game and protected routes offline', async ({ page, context }) => {
  test.setTimeout(90_000);
  await waitForOfflineControl(page);
  await context.setOffline(true);

  await page.reload();
  await expect(page.getByRole('main')).toBeVisible();
  for (const game of RELEASE_GAME_CASES) {
    await startGame(page, game.path);
    await expect(page.getByTestId('game-visible-instruction')).toBeVisible();
    // A reload discards the Session, so the child lands on the Home screen instead of a silent game.
    await page.reload();
    await expectHomeScreen(page);
  }

  await page.goto('/settings');
  await expect(page.getByRole('dialog', { name: 'Pre rodičov' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nastavenia' })).toHaveCount(0);
});

test('bundled literacy and numeracy rounds start offline', async ({ page, context }) => {
  test.setTimeout(60_000);
  await waitForOfflineControl(page);
  const audioUrls = await page.evaluate(async () => {
    const cache = await caches.open('mudrolino-audio-v1');
    return (await cache.keys()).map((req) => new URL(req.url).pathname);
  });
  expect(audioUrls.some((url) => url.startsWith('/audio/sk/'))).toBe(true);
  expect(audioUrls.some((url) => decodeURIComponent(url).endsWith('/dú.mp3'))).toBe(true);
  expect(audioUrls.length).toBe(209);
  expect(audioUrls.some((url) => url.startsWith('/audio/cs/'))).toBe(false);
  await context.setOffline(true);

  for (const path of ['/alphabet', '/counting']) {
    await startGame(page, path);
    await expect(page.getByTestId('game-visible-instruction')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Zopakovať zadanie' })).toBeVisible();
  }
});

test('production manifest and icons are served for installation', async ({ page, request }) => {
  await page.goto('/');
  const manifestLink = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(manifestLink).toBeTruthy();
  const manifestResponse = await request.get(manifestLink!);
  expect(manifestResponse.ok()).toBe(true);
  const manifest = await manifestResponse.json() as { start_url: string; icons: Array<{ src: string }> };
  expect(manifest.start_url).toBe('/');
  for (const icon of manifest.icons) {
    expect((await request.get(icon.src)).ok(), `manifest icon ${icon.src}`).toBe(true);
  }
});


test('uncached optional companion cannot block an offline correct answer and renders precached still', async ({ page, context }) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const heard: string[] = [];
    (window as typeof window & { offlineHeard?: string[] }).offlineHeard = heard;
    const nativePlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      heard.push(this.src);
      return nativePlay.call(this);
    };
  });
  await waitForOfflineControl(page);
  await context.setOffline(true);

  const errors = trackConsoleErrors(page);
  const failedRequests = trackFailedRequests(page);

  // Home screen companion renders precached still while offline
  await page.goto('/');
  const homeCompanion = page.getByTestId('home-companion');
  await expect(homeCompanion).toBeVisible();
  await expect(homeCompanion).toHaveAttribute('data-companion-representation', 'still');
  const homeImg = homeCompanion.locator('img');
  await expect(homeImg).toBeVisible();
  const homeLoaded = await homeImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  expect(homeLoaded).toBe(true);

  await startGame(page, '/alphabet');
  const promptCompanion = page.getByTestId('prompt-companion');
  await expect(promptCompanion).toBeVisible();
  await expect(promptCompanion).toHaveAttribute('data-companion-representation', 'still');
  const promptImg = promptCompanion.locator('img');
  await expect(promptImg).toBeVisible();
  const promptLoaded = await promptImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  expect(promptLoaded).toBe(true);

  // Observe the actual prompt media; production has no test answer adapter.
  await page.waitForFunction(() => (window as typeof window & { offlineHeard?: string[] }).offlineHeard?.some(url => url.includes('/letters/')));
  const clip = await page.evaluate(() => (window as typeof window & { offlineHeard?: string[] }).offlineHeard!.find(url => url.includes('/letters/'))!);
  const answer = LETTER_ITEMS.find(letter => clip.endsWith(`/letters/${letter.audioKey}.mp3`));
  expect(answer).toBeDefined();
  await page.locator(`[data-answer-id=${JSON.stringify(answer!.symbol)}]`).click();
  await expect(page.getByRole('button', { name: 'Pokračovať' })).toBeVisible();

  // Post-round celebration overlay renders precached learning companion still while offline
  const learningCompanion = page.getByTestId('learning-companion');
  await expect(learningCompanion).toBeVisible();
  await expect(learningCompanion).toHaveAttribute('data-companion-representation', 'still');
  const learningImg = learningCompanion.locator('img');
  await expect(learningImg).toBeVisible();
  const learningLoaded = await learningImg.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0);
  expect(learningLoaded).toBe(true);
  await expect(page.locator('canvas')).toHaveCount(0);

  await page.getByRole('button', { name: 'Pokračovať' }).click();
  await expect(page.getByTestId('game-answer-region')).toBeVisible();
  await expect(page.locator('canvas')).toHaveCount(0);

  expectNoConsoleErrors(errors);
  expectNoFailedRequests(failedRequests);
});
