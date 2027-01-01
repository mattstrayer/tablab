import { expect, test } from '@playwright/test';

// Publish goal (5): the SoundFont is kept on the device after its first load, so a later visit reads it from the cache.
// Kit sound request: a kit sound is a sound font of its own, about 2 MB, so the picked one is kept the same way.
test('the sound font and the picked kit sound are in the cache after a visit, once the page has played them', async ({ page }) => {
  await page.goto('/');
  // A worker takes control of a page only from the load after it installs, so reload once it is active.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('sound-status')).toHaveText('Sound ready', { timeout: 60_000 });

  const cached = await page.evaluate(async () => {
    const cache = await caches.open('kitlight-soundfont-v1');
    return (await cache.keys()).map((request) => new URL(request.url).pathname);
  });
  expect(cached.some((path) => path.endsWith('/soundfont/default.sf3'))).toBe(true);
  expect(cached.some((path) => path.endsWith('/kits/rock.sf3'))).toBe(true);
});
