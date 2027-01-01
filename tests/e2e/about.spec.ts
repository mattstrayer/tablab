import { expect, test } from '@playwright/test';

// Publish goal (2): the About page says files never leave the device, credits alphaTab with a link to its source,
// credits GeneralUser GS and Bravura with their licence texts, and says the app is not affiliated with TabToolkit
// or Agile Partners.
// Kit sound request: each source of the recorded kit sounds and its licence is recorded, here where visitors read it.
// More kit sounds request: the same for the Metal, Studio and Brushes kit sounds, two of them under CC BY 4.0,
// which asks for this credit. Big kit sounds: the same for the library of the recorded kits' tambourine.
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

  const kitSounds = about.getByTestId('kit-sound-credits');
  await expect(kitSounds).toContainText('Big Rusty Drums by Karoryfer Samples');
  await expect(kitSounds).toContainText('Virtuosity Drums by Versilian Studios and Karoryfer Samples');
  await expect(kitSounds).toContainText('Swirly Drums by Karoryfer Samples');
  await expect(kitSounds).toContainText('VCSL (Versilian Community Sample Library) by Versilian Studios');
  await expect(kitSounds).toContainText('MuldjordKit by Lars Muldjord and the DrumGizmo team');
  await expect(kitSounds).toContainText('DRSKit by the DrumGizmo team (Lars Muldjord and Bent Bisballe Nyeng) and Jes Eiler of DRSDrums');
  await expect(kitSounds).toContainText('Creative Commons Attribution 4.0 International (CC BY 4.0)');
  for (const source of [
    'github.com/sfzinstruments/karoryfer.big-rusty-drums',
    'github.com/sfzinstruments/virtuosity_drums',
    'github.com/sfzinstruments/karoryfer.swirly-drums',
    'github.com/sfzinstruments/DrumGizmo.MuldjordKit',
    'github.com/sfzinstruments/DrumGizmo.DRSKit',
    'github.com/sgossner/VCSL',
  ]) {
    await expect(kitSounds.getByRole('link', { name: source })).toHaveAttribute('href', `https://${source}`);
  }

  const licences = [
    { href: 'licences/alphaTab-MPL-2.0.txt', marker: 'Mozilla Public License' },
    { href: 'licences/GeneralUser-GS-licence.txt', marker: 'GeneralUser GS v2.0.3' },
    { href: 'licences/Bravura-OFL-1.1.txt', marker: 'SIL OPEN FONT LICENSE Version 1.1' },
    { href: 'licences/CC0-1.0.txt', marker: 'CC0 1.0 Universal' },
    { href: 'licences/CC-BY-4.0.txt', marker: 'Creative Commons Attribution 4.0 International Public License' },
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

// UI task: the keys the player answers to are written down where a visitor looks for help, and Escape, one of
// them, closes the page.
test('the About page lists the keyboard shortcuts and closes on Escape', async ({ page }) => {
  await page.goto('/#about');
  const shortcuts = page.getByTestId('shortcuts');
  for (const [keys, what] of [
    ['Space', 'Play or pause'],
    ['←→', 'Go back or forward one bar'],
    ['L', 'Turn the loop on or off'],
    ['−+', 'Play slower or faster'],
    ['Esc', 'Close this page'],
  ]) {
    const row = shortcuts.locator('div').filter({ hasText: what });
    await expect(row.locator('dt'), what).toHaveText(keys);
  }
  // The page opens with the way back in focus, in view.
  await expect(page.getByRole('link', { name: 'Back to the player' })).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(page.getByTestId('about')).toHaveCount(0);
  await expect(page.getByTestId('file-input')).toBeAttached();
});
