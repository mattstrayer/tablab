import { expect, test, type Page } from '@playwright/test';
import { colourDistance, contrastRatio, isRed, parseColour, type Rgb } from './colour';
import { fadeInOf, litCount, litLooks, litNames, lookOf, unlitKitPaints, watchKitLights } from './kitLights';

const positionMs = (page: Page) => async () =>
  Number(await page.getByTestId('position').getAttribute('data-position-ms'));

async function startPlaying(page: Page): Promise<void> {
  const play = page.getByTestId('play-button');
  await expect(play).toBeEnabled({ timeout: 30_000 });
  await watchKitLights(page);
  await play.click();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
}

const otherItems = (page: Page) => page.getByTestId('kit-other-item');

// Task goals (2), (4), (7): the kick and snare light during the demo groove, and an open hi-hat
// lights as a different state from a closed one.
test('lights the kick, snare and both hi-hat states as the demo groove plays', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('[data-piece]')).toHaveCount(12);
  await startPlaying(page);

  // The groove opens on a kick and a closed hi-hat; its second bar ends on an open hi-hat.
  await expect
    .poll(litNames(page), { timeout: 30_000 })
    .toEqual(expect.arrayContaining(['kick:hit', 'snare:hit', 'hihat:closed', 'hihat:open']));
  await expect(otherItems(page)).toHaveCount(0);
});

// Task goal (2): lights follow the audio the visitor hears, never a separate timer.
test('stops lighting the moment playback pauses', async ({ page }) => {
  await page.goto('/');
  await startPlaying(page);
  await expect.poll(litCount(page), { timeout: 30_000 }).toBeGreaterThan(3);

  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');
  // Past the longest glow and the audio blocks still queued behind the pause.
  await page.waitForTimeout(1000);
  const lightsWhenQuiet = await litCount(page)();

  await page.waitForTimeout(2000);
  expect(await litCount(page)()).toBe(lightsWhenQuiet);
  await expect(page.locator('[data-lit="true"]')).toHaveCount(0);
});

// Task goal (2): a hit fades its piece in over about 150 ms.
test('fades a piece in over 150 ms', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await startPlaying(page);
  await expect.poll(litNames(page), { timeout: 30_000 }).toContain('kick:hit');

  expect(await fadeInOf(page, 'kick:hit')).toBe('0.15s');
});

// Asked for: a red highlight with better contrast when a part of the kit is active. The light before it
// was amber with pale yellow rings, bell and labels, which stood close to the gold of the cymbals.
const EARLIER_LIGHT = ['#ffb020', '#ffe08a', '#fff0b8'].map(parseColour);

test('lights each piece in a red that stands further from the unlit kit than the earlier amber light', async ({ page }) => {
  await page.goto('/');
  await startPlaying(page);
  // The kick and snare light a glow and a ring; the open hi-hat also shows its "open" label.
  await expect
    .poll(litNames(page), { timeout: 30_000 })
    .toEqual(expect.arrayContaining(['kick:hit', 'snare:hit', 'hihat:open']));

  const looks = await litLooks(page);
  const overlays = looks.flatMap((look) => look.overlays).map(parseColour);
  const labels = looks.flatMap((look) => look.labels).map(parseColour);
  const unlit = (await unlitKitPaints(page)).map(parseColour);
  const closestToUnlit = (colours: Rgb[]) =>
    Math.min(...colours.flatMap((colour) => unlit.map((paint) => colourDistance(colour, paint))));

  expect(overlays.length).toBeGreaterThan(0);
  expect(labels.length).toBeGreaterThan(0);
  expect([...overlays, ...labels].filter((colour) => !isRed(colour))).toEqual([]);
  expect(closestToUnlit([...overlays, ...labels])).toBeGreaterThan(closestToUnlit(EARLIER_LIGHT));
  // A label is text on the page background, so it keeps WCAG AA's 4.5:1.
  const background = parseColour(await page.getByTestId('kit').evaluate((panel) => getComputedStyle(panel).backgroundColor));
  for (const label of labels) expect(contrastRatio(label, background)).toBeGreaterThanOrEqual(4.5);
});

// A sound with no piece lights its name on the "other" strip in the kit's red, with its text at WCAG AA's 4.5:1.
test("lights the cowbell's name on the other strip in red with readable text", async ({ page }) => {
  // The name's colours fade in; with no fade they are read where they land.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/Percussion.gp');
  await page.getByTestId('track-picker').selectOption('2');
  await startPlaying(page);
  await expect.poll(litNames(page), { timeout: 30_000 }).toContain('other:Cowbell');

  const chip = (await lookOf(page, 'other:Cowbell'))!.chip!;
  expect(isRed(parseColour(chip.background))).toBe(true);
  expect(contrastRatio(parseColour(chip.text), parseColour(chip.background))).toBeGreaterThanOrEqual(4.5);
});

// Ride edge: alphaTab's default kit plays Ride (edge) on key 51, the key of the bow, and the kit
// still lights the edge for it.
test('lights the ride edge apart from its bow and bell as the ride sample plays', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/ride-groove.gp');
  await expect(page.getByTestId('file-name')).toHaveText('ride-groove.gp');
  await startPlaying(page);

  // The sample opens on a Ride (edge) with the kick, then rides the bow, and the bell on the "and" of three.
  await expect
    .poll(litNames(page), { timeout: 30_000 })
    .toEqual(expect.arrayContaining(['ride:edge', 'ride:bow', 'ride:bell']));
});

// Task goal (8): with reduced motion set, pieces light without animation.
test('lights pieces with no fade when reduced motion is set', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await startPlaying(page);
  await expect.poll(litNames(page), { timeout: 30_000 }).toEqual(expect.arrayContaining(['kick:hit', 'hihat:open']));

  expect(await fadeInOf(page, 'kick:hit')).toBe('0s');
  expect(await fadeInOf(page, 'hihat:open')).toBe('0s');
  await expect(page.locator('.kit .hat-top')).toHaveCSS('transition-duration', '0s');
});

// Task goal (6): the kit follows the selected track and hides for tracks that are not percussion.
test('shows the kit for the drum track and hides it when the guitar track is selected', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  const picker = page.getByTestId('track-picker');
  await expect(picker).toHaveValue('1');
  await expect(page.getByTestId('kit')).toBeVisible();

  await picker.selectOption('0');
  await expect(page.getByTestId('kit')).toHaveCount(0);

  await picker.selectOption('1');
  await expect(page.getByTestId('kit')).toBeVisible();
});

// Task goals (5) and (6): percussion the kit has no piece for lights the "other" strip with its name,
// and only the selected percussion track lights it.
// alphaTab's Percussion.gp sample has three percussion tracks that play together: cabasa, maracas and cowbell.
test('names the cabasa on the other strip for the first percussion track and nothing from the others', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/Percussion.gp');
  await expect(page.getByTestId('track-picker').locator('option')).toHaveText([
    'Single Line (drums)',
    'Two Lines (drums)',
    'Three Lines (drums)',
  ]);
  await startPlaying(page);

  await expect.poll(litNames(page), { timeout: 30_000 }).toContain('other:Cabasa');
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1500);

  expect(await litNames(page)()).toEqual(['other:Cabasa']);
  await expect(otherItems(page)).toHaveText(['Cabasa']);
  await expect(page.locator('[data-piece][data-lit="true"]')).toHaveCount(0);
});

test('names the cowbell on the other strip once the third percussion track is selected', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/Percussion.gp');
  await page.getByTestId('track-picker').selectOption('2');
  await startPlaying(page);

  await expect.poll(litNames(page), { timeout: 30_000 }).toContain('other:Cowbell');
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1500);

  expect(await litNames(page)()).toEqual(['other:Cowbell']);
  await expect(otherItems(page)).toHaveText(['Cowbell']);
});
