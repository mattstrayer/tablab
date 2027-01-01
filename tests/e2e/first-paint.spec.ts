import { expect, test } from '@playwright/test';

// Performance goal (KIT-6 follow-up): alphaTab is deferred, so the first paint does not wait on its 1.6 MB script.
test('the page shows its controls before alphaTab has downloaded', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/assets/alphaTab.core-*.js', async (route) => {
    await held;
    await route.continue();
  });

  // The load event waits for the held script, so the page is opened before it.
  await page.goto('/', { waitUntil: 'commit' });
  await expect(page.getByRole('button', { name: 'Open tab file' })).toBeVisible();
  await expect(page.getByTestId('play-button')).toBeDisabled();
  // UI task: until the notation is drawn, its empty page says what it is waiting for.
  await expect(page.getByTestId('loading-notation')).toHaveText('Loading the notation…');

  release();
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByTestId('loading-notation')).toHaveCount(0);
});
