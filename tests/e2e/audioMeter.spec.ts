import { expect, test } from '@playwright/test';
import { installAudioMeter, peak } from './audioMeter';

// WebKit connects the player to the speakers only once its audio context runs, which can be at the press of Play,
// after a test has reset the meter; the meter that connection adds still has to count what it hears.
test('the meter hears sound that first reaches the speakers after a reset', async ({ page }) => {
  await installAudioMeter(page);
  // Runs after the meter's own script and before the page's, so the reset comes before any audio context exists.
  await page.addInitScript(() => window.__meter.reset());
  await page.goto('/');
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
  await page.getByTestId('play-button').click();
  await expect
    .poll(async () => Number(await page.getByTestId('position').getAttribute('data-position-ms')), { timeout: 20_000 })
    .toBeGreaterThan(1500);
  expect(await peak(page)()).toBeGreaterThan(0.01);
});
