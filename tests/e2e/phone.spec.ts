import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { installAudioMeter, peak } from './audioMeter';
import { lineStartNumbers, notationFitsItsBoxVertically } from './notation';
import { barPoint } from './tabBars';

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('element has no box');
  return box;
}

const pageScrolls = (page: Page) =>
  page.evaluate(() => {
    const root = document.scrollingElement!;
    return root.scrollHeight > window.innerHeight || root.scrollWidth > window.innerWidth;
  });

async function openPhone(page: Page): Promise<void> {
  await installAudioMeter(page);
  await page.goto('/');
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
}

// Task goal (2): on a phone in portrait the notation is one horizontally scrolling line, the kit sits under it
// and the transport has thumb-sized buttons.
test('portrait: one scrolling line of notation, the kit under it, no page scroll', async ({ page }) => {
  await openPhone(page);
  await expect(page.locator('.app')).toHaveAttribute('data-layout', 'phone');

  const viewport = page.getByTestId('score');
  const score = await boxOf(viewport);
  const kit = await boxOf(page.getByTestId('kit'));
  const transport = await boxOf(page.getByTestId('transport'));
  expect(kit.y).toBeGreaterThanOrEqual(score.y + score.height);
  expect(transport.y).toBeGreaterThanOrEqual(kit.y + kit.height);
  expect(transport.y + transport.height).toBeCloseTo(page.viewportSize()!.height, 0);
  expect(await pageScrolls(page)).toBe(false);

  // The demo groove has four bars. alphaTab numbers only the first bar of each line, and on this width a
  // wrapped page would give every bar a line of its own; in the horizontal layout there is one line, numbered 1.
  expect(await viewport.evaluate((element) => element.scrollWidth > element.clientWidth * 1.5)).toBe(true);
  expect(await viewport.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true);
  expect(await lineStartNumbers(page)()).toEqual(['1']);
});

// Kit lights task: on an upright phone a note that the sound was loading, or could not load, stood over the feet of
// the hi-hat and snare stands. Play turns a ring while it loads, and a failure is written in the bar.
test.describe('portrait: before the sound is ready', () => {
  // The service worker fetches the sound font itself, out of reach of page.route.
  test.use({ serviceWorkers: 'block' });

  test('while it loads, Play turns a ring and no note stands over the kit', async ({ page }) => {
    await page.route('**/soundfont/default.sf3', () => {});
    await page.goto('/');
    await expect(page.getByTestId('bar')).toHaveText('Bar 1 of 4');
    await expect(page.getByTestId('play-button')).toHaveAttribute('aria-busy', 'true');
    const note = await boxOf(page.getByTestId('sound-status'));
    expect(note.width).toBeLessThanOrEqual(1);
    expect(note.height).toBeLessThanOrEqual(1);
  });

  test('when it cannot load, the bar says so above Play, clear of the kit', async ({ page }) => {
    await page.route('**/soundfont/default.sf3', (route) => route.abort());
    await page.goto('/');
    const status = page.getByTestId('sound-status');
    await expect(status).toHaveText('Sound could not load. Reload the page to try again.');
    await expect(page.getByTestId('play-button')).toHaveAttribute('aria-busy', 'false');
    await expect(page.getByTestId('play-button')).toBeDisabled();

    const note = await boxOf(status);
    const kit = await boxOf(page.getByTestId('kit'));
    const play = await boxOf(page.getByTestId('play-button'));
    expect(note.y).toBeGreaterThanOrEqual(kit.y + kit.height);
    expect(note.y + note.height).toBeLessThanOrEqual(play.y);
    expect(note.x).toBeGreaterThanOrEqual(0);
    expect(note.x + note.width).toBeLessThanOrEqual(393);
    expect(await pageScrolls(page)).toBe(false);
  });
});

// Task goal (2): on a phone in portrait the transport has thumb-sized buttons.
test('portrait: the transport buttons are thumb-sized', async ({ page }) => {
  await openPhone(page);
  // 44 CSS pixels is the smallest touch target Apple's guidelines ask for; WCAG 2.2 asks 24.
  for (const testId of ['play-button', 'loop', 'metronome', 'slower', 'faster', 'more']) {
    const box = await boxOf(page.getByTestId(testId));
    expect(box.width, `${testId} width`).toBeGreaterThanOrEqual(44);
    expect(box.height, `${testId} height`).toBeGreaterThanOrEqual(44);
  }
  const play = await boxOf(page.getByTestId('play-button'));
  const loop = await boxOf(page.getByTestId('loop'));
  expect(play.height).toBeGreaterThan(loop.height);
  for (const testId of ['play-button', 'loop', 'metronome', 'slower', 'faster', 'more']) {
    const box = await boxOf(page.getByTestId(testId));
    expect(box.x + box.width, `${testId} inside the window`).toBeLessThanOrEqual(393);
  }
});

// Task goal: the layout as drawn on the plan card, whose phone transport opens on this row.
test('portrait: the first row is Loop, Click, Play, slower, speed and faster, as drawn on the plan', async ({ page }) => {
  await openPhone(page);
  const order = ['loop', 'metronome', 'play-button', 'slower', 'speed-value', 'faster'];
  const boxes = await Promise.all(order.map((testId) => boxOf(page.getByTestId(testId))));
  for (let index = 1; index < boxes.length; index++) {
    expect(boxes[index].x, order[index]).toBeGreaterThan(boxes[index - 1].x);
    expect(Math.abs(boxes[index].y + boxes[index].height / 2 - (boxes[0].y + boxes[0].height / 2)), order[index]).toBeLessThan(30);
  }
});

// Task goal (2): the transport has thumb-sized buttons; the clock and bar number stay readable beside them.
test('portrait: the clock and the bar number are on screen, each on one line', async ({ page }) => {
  await openPhone(page);
  for (const testId of ['position', 'bar']) {
    const box = await boxOf(page.getByTestId(testId));
    expect(box.x, `${testId} left edge`).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, `${testId} right edge`).toBeLessThanOrEqual(393);
    // One line of 16px text is about 20px tall; a clock squeezed to a few pixels wraps over three lines.
    expect(box.height, `${testId} height`).toBeLessThan(30);
  }
});

// Task goal (2) and (3): the thumb-sized phone transport has no room for every control, so More holds the
// count-in, loop bars and volumes, and the page stays put.
test('portrait: More opens the count-in, loop bars and volumes without moving the page', async ({ page }) => {
  await openPhone(page);
  const more = page.getByTestId('more');
  const sheetControls = ['loop-from', 'loop-to', 'count-in', 'mute-drums', 'drums-volume'];
  for (const testId of sheetControls) await expect(page.getByTestId(testId)).toBeHidden();
  const before = await boxOf(page.getByTestId('kit'));

  await more.tap();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  for (const testId of sheetControls) await expect(page.getByTestId(testId)).toBeVisible();
  expect(await boxOf(page.getByTestId('kit'))).toEqual(before);
  expect(await pageScrolls(page)).toBe(false);

  // The controls in the sheet work by touch.
  await page.getByTestId('count-in').tap();
  await expect(page.getByTestId('count-in')).toHaveAttribute('aria-pressed', 'true');
  for (const testId of ['count-in', 'mute-drums', 'loop-from', 'loop-to']) {
    const box = await boxOf(page.getByTestId(testId));
    expect(box.height, testId).toBeGreaterThanOrEqual(44);
  }

  await more.tap();
  await expect(page.getByTestId('count-in')).toBeHidden();
});

// UI task: the open sheet closes the way a visitor expects, by a tap outside it or by Escape, which hands the
// keyboard back to More.
test('portrait: a tap above the More sheet closes it, and so does Escape', async ({ page }) => {
  await openPhone(page);
  const more = page.getByTestId('more');
  await more.tap();
  await expect(page.getByTestId('count-in')).toBeVisible();

  // The top bar is above the sheet whatever the sheet's height.
  const topbar = await boxOf(page.locator('.topbar'));
  await page.touchscreen.tap(topbar.x + topbar.width / 2, topbar.y + topbar.height / 2);
  await expect(page.getByTestId('count-in')).toBeHidden();
  await expect(more).toHaveAttribute('aria-expanded', 'false');

  await more.tap();
  await expect(page.getByTestId('count-in')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('count-in')).toBeHidden();
  await expect(more).toBeFocused();
});

// UI task: the top bar is one row on an upright phone also when the track's name is long, and the file's name
// keeps room for its first letters.
test('portrait: the top bar stays one row beside a long track name, with the file name still readable', async ({ page }) => {
  await openPhone(page);
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/Percussion.gp');
  await expect(page.getByTestId('file-name')).toHaveText('Percussion.gp');
  await expect(page.getByTestId('track-picker')).toBeVisible();

  const boxes = await Promise.all(
    [page.getByRole('heading', { name: 'Tablab' }), page.getByRole('button', { name: 'Open tab file', exact: true }), page.getByTestId('file-name'), page.getByTestId('track-picker')].map(boxOf),
  );
  expect(rowCount(boxes), 'top bar rows').toBe(1);
  for (const box of boxes) expect(box.x + box.width).toBeLessThanOrEqual(393);
  expect(boxes[2].width, 'file name').toBeGreaterThanOrEqual(64);
  expect(await pageScrolls(page)).toBe(false);
});

// Kit sound request: the player picks a kit sound; on a phone the pick is in the More sheet, thumb-sized.
test('portrait: the kit sound is picked in the More sheet', async ({ page }) => {
  await openPhone(page);
  const picker = page.getByTestId('kit-sound');
  await expect(picker).toBeHidden();

  await page.getByTestId('more').tap();
  await expect(picker).toBeInViewport();
  expect((await boxOf(picker)).height).toBeGreaterThanOrEqual(44);
  expect(await pageScrolls(page)).toBe(false);

  await picker.selectOption({ label: 'Jazz' });
  await expect(picker).toHaveValue('jazz');
  await expect(picker).toHaveAttribute('data-loaded', 'jazz');
});

// Publish goal (2): the About page and its credits are reachable on a phone too, where the top bar has no room for
// the About link and the More sheet holds it.
test('portrait: About in the More sheet opens the About page', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.app')).toHaveAttribute('data-layout', 'phone');
  const about = page.getByRole('link', { name: 'About', exact: true });
  await expect(about).toBeHidden();

  await page.getByTestId('more').tap();
  await expect(about).toHaveCount(1);
  await about.tap();

  const heading = page.getByTestId('about').getByRole('heading', { name: 'About Tablab' });
  await expect(heading).toBeInViewport();
  await expect(page.getByRole('link', { name: 'Back to the player' })).toBeInViewport();
});

// Task goal (2)/(3): the phone plays by tap, and the notation follows the cursor sideways.
test('portrait: nothing sounds before a tap, then Play starts the music and the line scrolls with it', async ({ page }) => {
  await openPhone(page);
  await page.waitForTimeout(1500);
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');
  expect(await peak(page)()).toBe(0);

  await page.getByTestId('play-button').tap();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
  const viewport = page.getByTestId('score');
  await expect.poll(() => viewport.evaluate((element) => element.scrollLeft), { timeout: 30_000 }).toBeGreaterThan(0);
  expect(await peak(page)()).toBeGreaterThan(0.01);
  await page.getByTestId('speed-value').scrollIntoViewIfNeeded();
  await page.getByTestId('faster').tap();
  await expect(page.getByTestId('speed-value')).toHaveText('105%');
});

// Task goal (1) and (2): the top bar's name, Open tab file, file name and track picker stay on an upright phone.
test('portrait: the top bar keeps the name, Open tab file, the file name and the track picker on screen', async ({ page }) => {
  await openPhone(page);
  // A file name too long for the width is cut short with an ellipsis, not allowed to push the rest off screen.
  const name = `${'a-long-practice-file-name-'.repeat(3)}guitar-and-drums.gp`;
  await page.getByTestId('file-input').setInputFiles({ name, mimeType: 'application/octet-stream', buffer: readFileSync('tests/fixtures/guitar-and-drums.gp') });
  await expect(page.getByTestId('file-name')).toHaveText(name);
  await expect(page.getByTestId('track-picker')).toHaveValue('1');
  for (const locator of [
    page.getByRole('heading', { name: 'Tablab' }),
    page.getByRole('button', { name: 'Open tab file', exact: true }),
    page.getByTestId('file-name'),
    page.getByTestId('track-picker'),
  ]) {
    const box = await boxOf(locator);
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(393);
  }
  expect(await pageScrolls(page)).toBe(false);
});

// Drum tab task goal: an upright phone has room for the notation or the drum tab; the Tab button switches between them.
test('portrait: the Tab button lays a large drum tab over the notation and back', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 659 });
  await openPhone(page);
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(page.getByTestId('file-name')).toHaveText('big-kit.gp');
  const show = page.getByTestId('show-tab');
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('drum-tab')).toHaveCount(0);
  const score = await boxOf(page.getByTestId('score'));
  const kit = await boxOf(page.getByTestId('kit'));
  const button = await boxOf(show);
  expect(button.width).toBeGreaterThanOrEqual(44);
  expect(button.height).toBeGreaterThanOrEqual(44);
  expect(button.x + button.width).toBeLessThanOrEqual(393);

  await show.tap();
  await expect(show).toHaveAttribute('aria-pressed', 'true');
  const tab = await boxOf(page.getByTestId('drum-tab'));
  expect(tab.x).toBeCloseTo(score.x, 0);
  expect(tab.y).toBeCloseTo(score.y, 0);
  expect(tab.width).toBeCloseTo(score.width, 0);
  expect(tab.height).toBeCloseTo(score.height, 0);
  await expect(page.getByTestId('score')).toBeHidden();
  // The notation keeps its place under the tab, so nothing else moves.
  expect(await boxOf(page.getByTestId('score'))).toEqual(score);
  expect(await boxOf(page.getByTestId('kit'))).toEqual(kit);
  expect(await pageScrolls(page)).toBe(false);
  await show.tap();
  await expect(show).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('drum-tab')).toHaveCount(0);
  await expect(page.getByTestId('score')).toBeVisible();
});

// Tab click task goal: clicking a bar in the drum tab moves playback there; on a phone that is a tap.
test('portrait: tapping a bar in the drum tab moves playback to it', async ({ page }) => {
  await openPhone(page);
  await page.getByTestId('show-tab').tap();
  const point = await barPoint(page, 2);
  await page.touchscreen.tap(point.x, point.y);
  await expect(page.getByTestId('bar')).toHaveText('Bar 2 of 4');
  await expect(page.getByTestId('tab-cursor')).toHaveAttribute('data-bar', '2');
});

// A short landscape window puts the kit beside the notation and switches to the drum tab.
test('landscape: notation and kit share the stage', async ({ page }) => {
  await page.setViewportSize({ width: 852, height: 393 });
  await openPhone(page);
  const score = await boxOf(page.getByTestId('score'));
  const kit = await boxOf(page.getByTestId('kit'));
  const transport = await boxOf(page.getByTestId('transport'));
  expect(kit.x).toBeGreaterThanOrEqual(score.x + score.width);
  expect(transport.y).toBeGreaterThanOrEqual(kit.y + kit.height);
  expect(await notationFitsItsBoxVertically(page)()).toBe(true);
  expect(await lineStartNumbers(page)()).toEqual(['1']);
  await page.getByTestId('show-tab').tap();
  await expect(page.getByTestId('drum-tab')).toBeVisible();
  await page.setViewportSize({ width: 393, height: 852 });
  await expect(page.locator('.app')).toHaveAttribute('data-layout', 'phone');
  expect(await pageScrolls(page)).toBe(false);
});

/** How many rows the boxes take, each row the boxes that overlap it top to bottom. */
function rowCount(boxes: Box[]): number {
  let rows = 0;
  let rowBottom = -Infinity;
  for (const box of [...boxes].sort((a, b) => a.y - b.y)) {
    if (box.y >= rowBottom) rows += 1;
    rowBottom = Math.max(rowBottom, box.y + box.height);
  }
  return rows;
}

/** The boxes of the visible elements with a test id inside the element. */
const visibleBoxesIn = (locator: Locator) =>
  locator.evaluate((element) =>
    [...element.querySelectorAll('[data-testid]')]
      .map((child) => child.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .map(({ x, y, width, height }) => ({ x, y, width, height })),
  );

// Small sideways phone task: at 568 by 320 the top bar and the transport overflowed (Open tab file broke onto two
// lines, the file name had no room and the transport took four rows), and at 667 by 375 the transport took three.
// The top bar and transport each take one row, and More opens the rest.
for (const size of [
  { width: 568, height: 320 },
  { width: 667, height: 375 },
]) {
  test(`landscape on a small phone, ${size.width}x${size.height}: the top bar takes one row, the transport one, and More opens the rest`, async ({ page }) => {
    await page.setViewportSize(size);
    await openPhone(page);
    await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
    await expect(page.getByTestId('track-picker')).toHaveValue('1');
    await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
    await expect(page.locator('.app')).toHaveAttribute('data-layout', 'desktop');
    expect(await pageScrolls(page)).toBe(false);

    const topbar = await boxOf(page.locator('.topbar'));
    const open = page.getByRole('button', { name: 'Open tab file', exact: true });
    const inTopbar = [page.getByRole('heading', { name: 'Tablab' }), open, page.getByTestId('file-name'), page.getByTestId('track-picker')];
    const topBoxes = await Promise.all(inTopbar.map(boxOf));
    for (const box of topBoxes) {
      expect(box.x + box.width, 'inside the window').toBeLessThanOrEqual(size.width);
      expect(box.y + box.height, 'inside the top bar').toBeLessThanOrEqual(topbar.y + topbar.height);
    }
    expect(rowCount(topBoxes), 'top bar rows').toBe(1);
    // The button holds a sign beside its words, each a box of its own, so its lines are the rows those boxes take.
    const openBoxes = await open.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return [...range.getClientRects()].map(({ x, y, width, height }) => ({ x, y, width, height }));
    });
    expect(rowCount(openBoxes), 'lines of Open tab file').toBe(1);
    const fileName = page.getByTestId('file-name');
    const fileNameWidths = await fileName.evaluate((element) => ({ shown: element.clientWidth, whole: element.scrollWidth }));
    expect(fileNameWidths.shown, 'file name shown').toBeGreaterThanOrEqual(fileNameWidths.whole / 2);

    const transport = page.getByTestId('transport');
    const transportBox = await boxOf(transport);
    expect(transportBox.y + transportBox.height).toBeCloseTo(size.height, 0);
    expect(rowCount(await visibleBoxesIn(transport)), 'transport rows').toBe(1);
    for (const testId of ['play-button', 'slower', 'faster', 'metronome', 'loop', 'more']) {
      const box = await boxOf(page.getByTestId(testId));
      expect(box.x + box.width, testId).toBeLessThanOrEqual(size.width);
      expect(box.y + box.height, testId).toBeLessThanOrEqual(size.height);
    }

    // The sheet opens over the notation and kit, between the top bar and the transport, with every control inside the window.
    await page.getByTestId('more').tap();
    const sheetControls = ['loop-from', 'loop-to', 'count-in', 'mute-drums', 'kit-sound', 'drums-volume', 'band-volume']
      .map((testId) => page.getByTestId(testId))
      .concat(page.getByTestId('more-controls').getByRole('link', { name: 'About' }));
    for (const control of sheetControls) {
      const box = await boxOf(control);
      expect(box.x, 'inside the window').toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, 'inside the window').toBeLessThanOrEqual(size.width);
      expect(box.y, 'below the top bar').toBeGreaterThanOrEqual(topbar.y + topbar.height);
      expect(box.y + box.height, 'above the transport').toBeLessThanOrEqual(transportBox.y);
    }
    expect(await pageScrolls(page)).toBe(false);
  });
}

for (const size of [{ width: 852, height: 330 }, { width: 932, height: 370 }, { width: 667, height: 375 }]) {
  for (const fixture of ['guitar-and-drums.gp', 'big-kit.gp']) {
    test(`short ${size.width}x${size.height} ${fixture}: notation and kit share the stage`, async ({ page }) => {
      await page.setViewportSize(size);
      await openPhone(page);
      await page.getByTestId('file-input').setInputFiles(`tests/fixtures/${fixture}`);
      await expect(page.getByTestId('file-name')).toHaveText(fixture);
      await expect(page.getByTestId('show-tab')).toBeVisible();
      expect((await boxOf(page.locator('.topbar'))).height).toBeLessThanOrEqual(44);
      const score = await boxOf(page.getByTestId('score'));
      const kit = await boxOf(page.getByTestId('kit'));
      expect(kit.x).toBeGreaterThanOrEqual(score.x + score.width);
      await expect.poll(notationFitsItsBoxVertically(page)).toBe(true);
      const controls = await Promise.all(['play-button', 'slower', 'faster', 'loop', 'metronome', 'show-tab', 'more'].map((id) => boxOf(page.getByTestId(id))));
      expect(rowCount(controls)).toBe(1);
      await page.getByTestId('show-tab').tap();
      await expect(page.getByTestId('drum-tab')).toBeVisible();
      await page.getByTestId('more').tap();
      await expect(page.getByTestId('count-in')).toBeVisible();
      await page.touchscreen.tap(2, 2);
      await expect(page.getByTestId('count-in')).toBeHidden();
      expect(await pageScrolls(page)).toBe(false);
    });
  }
}

test('portrait 393x659: a small tab fits below the kit, a large tab switches', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 659 });
  await openPhone(page);
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('file-name')).toHaveText('guitar-and-drums.gp');
  await expect(page.getByTestId('drum-tab')).toBeVisible();
  await expect(page.getByTestId('show-tab')).toBeHidden();
  await expect.poll(notationFitsItsBoxVertically(page)).toBe(true);
  const score = await boxOf(page.getByTestId('score'));
  const kit = await boxOf(page.getByTestId('kit'));
  const tab = await boxOf(page.getByTestId('drum-tab'));
  expect(kit.y).toBeGreaterThanOrEqual(score.y + score.height);
  expect(tab.y).toBeGreaterThanOrEqual(kit.y + kit.height);
  await expect.poll(() => page.getByTestId('drum-tab').locator('.drum-tab-scroll').evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true);
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(page.getByTestId('file-name')).toHaveText('big-kit.gp');
  await expect(page.getByTestId('show-tab')).toBeVisible();
  await page.getByTestId('show-tab').tap();
  await expect(page.getByTestId('drum-tab')).toBeVisible();
  expect(await pageScrolls(page)).toBe(false);
});

test('portrait 390x844: a small drum tab sits below the kit', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPhone(page);
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('file-name')).toHaveText('guitar-and-drums.gp');
  await expect(page.getByTestId('drum-tab')).toBeVisible();
  await expect(page.getByTestId('show-tab')).toBeHidden();
  const kit = await boxOf(page.getByTestId('kit'));
  const tab = await boxOf(page.getByTestId('drum-tab'));
  const transport = await boxOf(page.getByTestId('transport'));
  expect(tab.y).toBeGreaterThanOrEqual(kit.y + kit.height);
  expect(tab.y + tab.height).toBeLessThanOrEqual(transport.y);
  expect(await pageScrolls(page)).toBe(false);
});

test('short narrow window: the row and its More sheet keep every control reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await openPhone(page);
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('file-name')).toHaveText('guitar-and-drums.gp');
  for (const id of ['play-button', 'show-tab', 'more']) {
    const box = await boxOf(page.getByTestId(id));
    expect(box.x + box.width, id).toBeLessThanOrEqual(390);
  }
  await page.getByTestId('more').tap();
  for (const id of ['slower', 'faster', 'loop', 'metronome', 'count-in']) await expect(page.getByTestId(id)).toBeVisible();
  await page.getByTestId('loop').tap();
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
  expect(await pageScrolls(page)).toBe(false);
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(page.getByTestId('slower')).toBeVisible();
  await expect(page.getByTestId('loop')).toHaveCount(1);
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
  await page.setViewportSize({ width: 390, height: 320 });
  await expect(page.locator('.app')).toHaveAttribute('data-compact', 'true');
  const topbar = await boxOf(page.locator('.topbar'));
  const sheet = await boxOf(page.getByTestId('more-controls'));
  expect(sheet.y).toBeGreaterThanOrEqual(topbar.y + topbar.height);
  await page.getByTestId('band-volume').scrollIntoViewIfNeeded();
  await expect(page.getByTestId('band-volume')).toBeInViewport();
});
