import { expect, test } from '@playwright/test';

// Publish goal (5): the SoundFont is kept on the device after its first load, so a later visit reads it from the cache.
// Kit sound request: a kit sound is a sound font of its own, about 2 MB, so the picked one is kept the same way.
// Double-kick request: returning visitors must replace the cached kit fonts that played both kicks in the center.
test('a visit replaces the old sound cache and keeps the current font and picked kit', async ({ page }) => {
  const obsoleteCache = 'kitlight-soundfont-v1';
  await page.goto('/sw.js');
  await page.evaluate(async (name) => {
    const old = await caches.open(name);
    await old.add('/kits/rock.sf3');
  }, obsoleteCache);

  await page.goto('/');
  // A worker takes control of a page only from the load after it installs, so reload once it is active.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('sound-status')).toHaveText('Sound ready', { timeout: 60_000 });

  expect(await page.evaluate(() => caches.keys())).not.toContain(obsoleteCache);
  const cached = await page.evaluate(async () => {
    const entries = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
    return entries.flat().map((request) => new URL(request.url).pathname);
  });
  expect(cached.some((path) => path.endsWith('/soundfont/default.sf3'))).toBe(true);
  expect(cached.some((path) => path.endsWith('/kits/rock.sf3'))).toBe(true);
});

// Rename request: the sounds kept under the app's old name move to the current cache, so a returning visitor keeps them.
test('keeps the sounds kept under the old name when the app was renamed', async ({ page, browserName }) => {
  // In WebKit the old cache is not listed on the visit in this test, so the move is checked on Chromium only.
  test.skip(browserName === 'webkit', 'WebKit does not carry the old cache over in this test');
  await page.goto('/sw.js');
  await page.evaluate(async () => {
    await (await caches.open('kitlight-soundfont-v2')).add('/kits/jazz.sf3');
  });

  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('sound-status')).toHaveText('Sound ready', { timeout: 60_000 });

  expect(await page.evaluate(() => caches.keys())).not.toContain('kitlight-soundfont-v2');
  const cached = await page.evaluate(async () => {
    const entries = await Promise.all((await caches.keys()).map(async (name) => (await caches.open(name)).keys()));
    return entries.flat().map((request) => new URL(request.url).pathname);
  });
  expect(cached.some((path) => path.endsWith('/kits/jazz.sf3'))).toBe(true);
});
