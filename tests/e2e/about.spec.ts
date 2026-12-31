import { expect, test } from '@playwright/test';

// Publish goal (2): the About page says files never leave the device, credits alphaTab with a link to its source,
// credits GeneralUser GS and Bravura with their licence texts, and says the app is not affiliated with TabToolkit
// or Agile Partners.
test('the About page credits every part with its source and licence, and links each licence text', async ({ page }) => {
  await page.goto('/#about');
  const about = page.getByTestId('about');
  await expect(about.getByRole('heading', { name: 'About Kitlight' })).toBeVisible();
  await expect(about).toContainText('never uploaded');
  await expect(about).toContainText('Kitlight is not affiliated with TabToolkit or Agile Partners.');

  await expect(about.getByRole('link', { name: 'github.com/CoderLine/alphaTab' })).toHaveAttribute(
    'href',
    'https://github.com/CoderLine/alphaTab',
  );

  const licences = [
    { href: 'licences/alphaTab-MPL-2.0.txt', marker: 'Mozilla Public License' },
    { href: 'licences/GeneralUser-GS-licence.txt', marker: 'GeneralUser GS v2.0.3' },
    { href: 'licences/Bravura-OFL-1.1.txt', marker: 'SIL OPEN FONT LICENSE Version 1.1' },
  ];
  for (const { href, marker } of licences) {
    await expect(about.locator(`a[href="${href}"]`)).toHaveCount(1);
    // The link must open its text: the file is served and holds the licence's own name.
    const response = await page.request.get(new URL(href, page.url()).toString());
    expect(response.status()).toBe(200);
    expect(await response.text()).toContain(marker);
  }
});

test('the About page closes back to the player', async ({ page }) => {
  await page.goto('/#about');
  await expect(page.getByTestId('about')).toBeVisible();
  await page.getByRole('link', { name: 'Back to the player' }).click();
  await expect(page.getByTestId('about')).toHaveCount(0);
  await expect(page.getByTestId('file-input')).toBeAttached();
});
