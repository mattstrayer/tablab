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
  // A five-piece kit with hi-hat, crash and ride: the groove plays no piece of a larger one.
  await expect(page.locator('[data-piece]')).toHaveCount(8);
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
test("lights the cabasa's name on the other strip in red with readable text", async ({ page }) => {
  // The name's colours fade in; with no fade they are read where they land.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/Percussion.gp');
  await startPlaying(page);
  await expect.poll(litNames(page), { timeout: 30_000 }).toContain('other:Cabasa');

  const chip = (await lookOf(page, 'other:Cabasa'))!.chip!;
  expect(isRed(parseColour(chip.background))).toBe(true);
  expect(contrastRatio(parseColour(chip.text), parseColour(chip.background))).toBeGreaterThanOrEqual(4.5);
});

// Ride edge: alphaTab's default kit plays Ride (edge) on key 51, the key of the bow, and the kit
// still lights the edge for it.
test('lights the ride edge apart from its bow and bell as the ride sample plays', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/ride-groove.gp');
  await expect(page.getByTestId('file-name')).toHaveText('ride-groove.gp');
  // The sample loops. Each edge stroke has a stroke on the bow 300 ms behind it, and a page held up across two
  // strokes of one piece draws only the later one; an edge missed that way comes round again.
  await page.getByTestId('loop').click();
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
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

// Asked for: the other pieces a larger kit holds. A cowbell is a piece of the kit, drawn on the kick when the track plays one.
test('draws a cowbell on the kit and lights it once the third percussion track is selected', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/Percussion.gp');
  await expect(page.locator('[data-piece="cowbell"]')).toHaveCount(0);
  await page.getByTestId('track-picker').selectOption('2');
  await expect(page.locator('[data-piece="cowbell"]')).toBeVisible();
  await startPlaying(page);

  await expect.poll(litNames(page), { timeout: 30_000 }).toContain('cowbell:hit');
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1500);

  expect(await litNames(page)()).toEqual(['cowbell:hit']);
  await expect(otherItems(page)).toHaveCount(0);
});

// Asked for: a kit that accounts for larger kits, with more toms and more cymbals, and lights all a
// tab can name. The big kit sample plays two kicks, six toms, two crashes, two rides, splash, china,
// cowbell and tambourine over eight bars, then eight sounds the kit has no piece for.
test('draws each piece of the big kit sample under its name and lights the pieces and strokes of a large kit as they are played', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(page.getByTestId('file-name')).toHaveText('big-kit.gp');

  const names = await page.locator('[data-piece]').evaluateAll((pieces) => pieces.map((piece) => piece.querySelector('title')?.textContent));
  expect(names.sort()).toEqual(
    [
      ...['Kick, left', 'Kick, right', 'Snare', 'Hi-hat'],
      ...['High tom', 'High-mid tom', 'Low-mid tom', 'Low tom', 'Floor tom, high', 'Floor tom, low'],
      ...['Crash, left', 'Crash, right', 'Ride, right', 'Ride, left', 'China', 'Splash', 'Cowbell', 'Tambourine'],
    ].sort(),
  );
  // Each sound the kit has no piece for has its place on the strip before it is heard.
  await expect(otherItems(page)).toHaveText(['Cabasa', 'Hand clap', 'Triangle', 'Claves', 'High conga', 'Low conga', 'Vibraslap', 'High wood block']);
  await expect(page.locator('[data-lit="true"]')).toHaveCount(0);

  // The sample loops. It plays each of these strokes once a pass, and a page held up across two strokes of one
  // piece draws only the later one: the half-open hi-hat has a closed one 300 ms behind it. A stroke missed that
  // way comes round again.
  await page.getByTestId('loop').click();
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
  await startPlaying(page);

  // One of each kind the standard kit does not have, in the order the sample plays them: the second
  // kick and a half-open hi-hat and rim shot in bar 1, a choked ride in bar 2, the second ride's
  // bell, cowbell and tambourine in bar 3, the highest and lowest tom in bar 4, a choked china in
  // bar 6 and the last of the named sounds in bar 7. The unit tests check every stroke of the sample.
  await expect
    .poll(litNames(page), { timeout: 60_000 })
    .toEqual(
      expect.arrayContaining([
        ...['kick2:hit', 'hihat:half', 'snare:rimShot', 'ride:choke', 'ride2:bell', 'cowbell:hit', 'tambourine:hit'],
        ...['tomHigh:hit', 'floorLow:hit', 'china:choke', 'other:High wood block'],
      ]),
    );
  await expect(otherItems(page)).toHaveCount(8);
});

// Asked for: larger kits. A kit with more pieces is drawn wider, at the height of the standard kit,
// so its drums are no smaller on screen; in a window too narrow for that it still fits the width.
test('draws the big kit as tall as the standard kit in a wide window and within the width of a narrow one', async ({ page }) => {
  const kitBox = async () => (await page.locator('svg.kit').boundingBox())!;
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/');
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
  const standard = await kitBox();

  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(page.locator('[data-piece]')).toHaveCount(18);
  const big = await kitBox();

  expect(big.height).toBeCloseTo(standard.height, 0);
  expect(big.width).toBeGreaterThan(standard.width * 1.1);

  await page.setViewportSize({ width: 700, height: 1000 });
  const narrow = await kitBox();
  expect(narrow.x).toBeGreaterThanOrEqual(0);
  expect(narrow.x + narrow.width).toBeLessThanOrEqual(700);
  expect(narrow.height).toBeLessThan(big.height);
});

// Review finding: in a 1280 by 720 window the big kit's drum tab, with 19 lines for its pieces, ended
// at the fourth tom, with both floor toms, both kicks and the hi-hat pedal out of sight below it.
test("shows every line of the big kit's pieces in the drum tab of a 1280 by 720 window", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(page.locator('[data-piece]')).toHaveCount(18);

  const tab = (await page.locator('.drum-tab-scroll').boundingBox())!;
  for (const line of ['china', 'floorHigh', 'floorLow', 'kick', 'kick2', 'hihatPedal']) {
    const label = (await page.locator(`[data-testid="tab-line"][data-line="${line}"]`).boundingBox())!;
    expect(label.y, line).toBeGreaterThanOrEqual(tab.y);
    expect(label.y + label.height, line).toBeLessThanOrEqual(tab.y + tab.height);
  }
});

// Review finding: the strip of named sounds grew by a row for every few names, with no limit, and
// took the notation's height. It shows two rows, and a name played out of sight comes into view.
test('keeps the named sounds of the big kit to two rows in a phone-sized window and brings the one played into view', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(otherItems(page)).toHaveCount(8);

  const list = page.locator('.kit-other-list');
  const last = otherItems(page).filter({ hasText: 'High wood block' });
  const rows = async () => new Set(await otherItems(page).evaluateAll((items) => items.map((item) => (item as HTMLElement).offsetTop))).size;
  const inView = async () => {
    const [frame, item] = [(await list.boundingBox())!, (await last.boundingBox())!];
    return item.y >= frame.y - 1 && item.y + item.height <= frame.y + frame.height + 1;
  };
  // Eight names take more than two rows at this width; the first two show.
  expect(await rows()).toBeGreaterThan(2);
  const first = (await otherItems(page).first().boundingBox())!;
  expect((await list.boundingBox())!.height).toBeLessThan(first.height * 3);
  expect(await inView()).toBe(false);

  await startPlaying(page);

  await expect.poll(litNames(page), { timeout: 60_000 }).toContain('other:High wood block');
  expect(await inView()).toBe(true);
});

// Task goal: the strip gave no sign that more names lay below its two rows until one of them lit.
test('counts the named sounds out of view below the strip and shows them, a row at a time, at a press', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(otherItems(page)).toHaveCount(8);

  const list = page.locator('.kit-other-list');
  const more = page.getByTestId('kit-other-more');
  /** The names wholly in view in the strip. */
  const shown = () =>
    list.evaluate((frame) => {
      const view = frame.getBoundingClientRect();
      return [...frame.children]
        .filter((item) => {
          const box = item.getBoundingClientRect();
          return box.top >= view.top - 1 && box.bottom <= view.bottom + 1;
        })
        .map((item) => item.textContent!.trim());
    });
  const all = (await otherItems(page).allTextContents()).map((name) => name.trim());
  const placeOf = async () => {
    const view = await shown();
    return { view, first: all.indexOf(view[0]), last: all.indexOf(view[view.length - 1]) };
  };

  // The count is of the names below the last one the strip shows.
  let place = await placeOf();
  const start = place.view;
  expect(place.last).toBeLessThan(all.length - 1);
  await expect(more).toHaveText(`${all.length - 1 - place.last} more ▾`);

  // Each press brings the next row in, skipping no name, until the last name shows.
  for (let press = 0; place.last < all.length - 1; press++) {
    expect(press, 'presses').toBeLessThan(all.length);
    await more.click();
    const next = await placeOf();
    expect(next.last, 'a further name shows').toBeGreaterThan(place.last);
    expect(next.first, 'no name is skipped').toBeLessThanOrEqual(place.last + 1);
    place = next;
  }

  // Then the count is of the names above, and a press goes back to the first row.
  await expect(more).toHaveText(`${place.first} more ▴`);
  await more.click();
  expect(await shown()).toEqual(start);
});

// Task goal: a window at most 520 px tall hid the strip, so a sound with no piece of the kit showed nowhere on it.
test('shows the named sounds beside the kit in a window 520 px tall, and no strip for a track without them', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 520 });
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(otherItems(page)).toHaveCount(8);
  await expect(page.getByTestId('kit-other')).toBeVisible();

  const kit = (await page.locator('svg.kit').boundingBox())!;
  const strip = (await page.getByTestId('kit-other').boundingBox())!;
  // Beside the kit, level with it, and inside the window.
  expect(strip.x).toBeGreaterThanOrEqual(kit.x + kit.width);
  expect(strip.y).toBeGreaterThanOrEqual(kit.y - 1);
  expect(strip.y + strip.height).toBeLessThanOrEqual(kit.y + kit.height + 1);
  expect(strip.x + strip.width).toBeLessThanOrEqual(1024);
  await expect(otherItems(page).first()).toBeVisible();
  expect(await page.evaluate(() => document.scrollingElement!.scrollHeight <= window.innerHeight)).toBe(true);

  // The demo groove plays no such sound, and the kit is left on its own.
  await page.goto('/');
  await expect(page.locator('[data-piece]')).toHaveCount(8);
  await expect(page.getByTestId('kit-other')).toBeHidden();
});

// Task goal: in a window taller than 520 px the strip showed its title with no names under the kit for a track
// played only on the kit's pieces, such as the accents sample, and its title was set in stretched capitals.
for (const size of [
  { width: 1280, height: 720 },
  { width: 393, height: 852 },
]) {
  test(`shows the strip of named sounds, titled in sentence case, only for a track that plays such sounds in a ${size.width} by ${size.height} window`, async ({ page }) => {
    await page.setViewportSize(size);
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
    await expect(otherItems(page)).toHaveCount(8);
    await expect(page.getByTestId('kit-other')).toBeVisible();
    const title = page.locator('.kit-other-title');
    // innerText is the text as drawn, with any text-transform applied.
    await expect(title).toHaveText('Other', { useInnerText: true });
    expect(await title.evaluate((element) => getComputedStyle(element).letterSpacing)).toBe('normal');

    await page.getByTestId('file-input').setInputFiles('tests/fixtures/accents.gp');
    await expect(page.getByTestId('file-name')).toHaveText('accents.gp');
    // The big kit's further pieces go once the accents sample, which plays only a five-piece kit, is followed.
    await expect(page.locator('[data-piece]')).toHaveCount(8);
    await expect(otherItems(page)).toHaveCount(0);
    await expect(page.getByTestId('kit-other')).toBeHidden();
  });
}
