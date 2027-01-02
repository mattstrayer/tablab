import { expect, test, type Locator, type Page } from '@playwright/test';
import { openMix } from './mix';
import { lineStartNumbers } from './notation';

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('element has no box');
  return box;
}

async function openWithBand(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('track-picker')).toHaveValue('1');
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
}

/** True when the page itself could scroll in either direction. */
const pageScrolls = (page: Page) =>
  page.evaluate(() => {
    const root = document.scrollingElement!;
    return root.scrollHeight > window.innerHeight || root.scrollWidth > window.innerWidth;
  });

// Task goal (1): on a desktop, a top bar (name, Open tab file, file name, track picker), the notation above,
// the kit below and a transport bar, filling the window with no page scroll. The drum tab task adds the tab beside the notation.
for (const size of [
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
]) {
  test(`desktop window ${size.width}x${size.height}: top bar, notation, kit and transport fill it without page scroll`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWithBand(page);
    await expect(page.locator('.app')).toHaveAttribute('data-layout', 'desktop');

    const topbar = await boxOf(page.locator('.topbar'));
    const score = await boxOf(page.getByTestId('score'));
    const kit = await boxOf(page.getByTestId('kit'));
    const transport = await boxOf(page.getByTestId('transport'));

    // The top bar holds the name, the open button, the file name and the track picker, left to right.
    const inTopbar = [
      page.getByRole('heading', { name: 'Tablab' }),
      page.getByRole('button', { name: 'Open tab file', exact: true }),
      page.getByTestId('file-name'),
      page.getByTestId('track-picker'),
    ];
    let right = 0;
    for (const item of inTopbar) {
      const box = await boxOf(item);
      expect(box.y, 'inside the top bar').toBeGreaterThanOrEqual(topbar.y);
      expect(box.y + box.height, 'inside the top bar').toBeLessThanOrEqual(topbar.y + topbar.height);
      expect(box.x, 'left to right').toBeGreaterThanOrEqual(right);
      right = box.x + box.width;
    }

    // Top bar, then notation, then kit, then transport, top to bottom.
    expect(score.y).toBeGreaterThanOrEqual(topbar.y + topbar.height);
    expect(kit.y).toBeGreaterThanOrEqual(score.y + score.height);
    expect(transport.y).toBeGreaterThanOrEqual(kit.y + kit.height);
    expect(transport.y + transport.height).toBeCloseTo(size.height, 0);
    // The notation and the kit are the big parts of the window.
    expect(score.height).toBeGreaterThan(size.height * 0.2);
    expect(kit.height).toBeGreaterThan(size.height * 0.3);
    expect(await pageScrolls(page)).toBe(false);

    // On a desktop the notation wraps onto the page instead of running off to the side.
    const scoreBox = page.getByTestId('score');
    expect(await scoreBox.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

    // Drum tab task goal: the drum track's tab sits beside the notation, every line of it in view.
    const tab = await boxOf(page.getByTestId('drum-tab'));
    expect(tab.x).toBeGreaterThanOrEqual(score.x + score.width);
    expect(tab.y).toBeCloseTo(score.y, 0);
    expect(tab.y + tab.height).toBeCloseTo(score.y + score.height, 0);
    expect(tab.x + tab.width).toBeLessThanOrEqual(size.width);
    const tabScroll = page.getByTestId('drum-tab').locator('.drum-tab-scroll');
    expect(await tabScroll.evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true);
  });
}

// Beside the drum tab at 768 px wide, the notation box is narrower than the score's title at its usual size.
test('the score title fits inside the notation box at 768x1024', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openWithBand(page);
  const title = page.locator('.score-host svg text', { hasText: 'Kitlight guitar and drums sample' });
  await expect(title).toHaveCount(1);
  await expect
    .poll(async () => {
      const score = await boxOf(page.getByTestId('score'));
      const box = await boxOf(title);
      return Math.min(box.x - score.x, score.x + score.width - (box.x + box.width));
    }, { message: 'the narrower margin between the title and the box edges' })
    .toBeGreaterThanOrEqual(0);
});

// Task goal (1) and (3): on a desktop the transport bar shows every practice control, and Mix opens the drum mute and the volumes.
test('every transport control is on screen on a desktop', async ({ page }) => {
  await openWithBand(page);
  const transport = await boxOf(page.getByTestId('transport'));
  for (const testId of ['previous-bar', 'play-button', 'next-bar', 'slower', 'speed-slider', 'faster', 'metronome', 'loop', 'loop-from', 'loop-to', 'count-in', 'mix']) {
    const box = await boxOf(page.getByTestId(testId));
    expect(box.x, testId).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, testId).toBeLessThanOrEqual(1280);
    expect(box.y, testId).toBeGreaterThanOrEqual(transport.y);
    expect(box.y + box.height, testId).toBeLessThanOrEqual(transport.y + transport.height);
  }
  await expect(page.getByTestId('more')).toBeHidden();

  // The mix is behind its button, and opens over the kit above the bar.
  for (const testId of ['mute-drums', 'drums-volume', 'band-volume']) await expect(page.getByTestId(testId), testId).toBeHidden();
  await openMix(page);
  const panel = await boxOf(page.getByTestId('mix-panel'));
  expect(panel.y + panel.height).toBeLessThanOrEqual(transport.y);
  for (const testId of ['mute-drums', 'drums-volume', 'band-volume']) {
    const box = await boxOf(page.getByTestId(testId));
    expect(box.x, testId).toBeGreaterThanOrEqual(panel.x);
    expect(box.x + box.width, testId).toBeLessThanOrEqual(panel.x + panel.width);
    expect(box.y, testId).toBeGreaterThanOrEqual(panel.y);
    expect(box.y + box.height, testId).toBeLessThanOrEqual(panel.y + panel.height);
  }
});

// Transport task: from 1024px wide the controls stand in one row of three parts. The bar and the time are at the left,
// the previous bar, Play and the next bar in the middle, the speed, Loop with its bars, Click, Count-in and Mix at the
// right. Play is 48px tall, taller than every other control, and the bar is no taller than it and its padding need.
for (const size of [
  { width: 2560, height: 1440 },
  { width: 1920, height: 1080 },
  { width: 1440, height: 900 },
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
]) {
  test(`desktop window ${size.width}x${size.height}: the transport is one row of three parts with a 48px Play`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWithBand(page);
    const box = (testId: string) => boxOf(page.getByTestId(testId));
    const play = await box('play-button');
    const transport = await box('transport');
    const middle = (b: Box) => b.y + b.height / 2;

    expect(play.height).toBeCloseTo(48, 0);
    expect(transport.height).toBeLessThanOrEqual(72);
    for (const testId of ['bar', 'position', 'previous-bar', 'next-bar', 'slower', 'speed-slider', 'faster', 'speed-value', 'tempo', 'loop', 'loop-from', 'loop-to', 'metronome', 'count-in', 'mix']) {
      const other = await box(testId);
      expect(Math.abs(middle(other) - middle(play)), `${testId} on Play's row`).toBeLessThanOrEqual(20);
      if (!['bar', 'position', 'speed-value', 'tempo', 'speed-slider'].includes(testId)) expect(other.height, `${testId} shorter than Play`).toBeLessThan(play.height);
      expect(other.x + other.width, `${testId} inside the window`).toBeLessThanOrEqual(size.width - 8);
    }

    // Left to right: the bar and the time, the bar buttons around Play, then the practice controls.
    const order = ['bar', 'previous-bar', 'play-button', 'next-bar', 'slower', 'speed-slider', 'faster', 'speed-value', 'loop', 'loop-from', 'loop-to', 'metronome', 'count-in', 'mix'];
    let right = 0;
    for (const testId of order) {
      const b = await box(testId);
      expect(b.x, `${testId} right of the one before`).toBeGreaterThanOrEqual(right - 1);
      right = b.x + b.width;
    }
    expect((await box('position')).x, 'the time stands under the bar').toBeCloseTo((await box('bar')).x, 0);
    expect((await box('position')).y).toBeGreaterThan((await box('bar')).y);

    // The bar is in larger type than the time.
    const fontSize = (testId: string) => page.getByTestId(testId).evaluate((element) => parseFloat(getComputedStyle(element).fontSize));
    expect(await fontSize('bar')).toBeGreaterThan(await fontSize('position'));
    expect(await pageScrolls(page)).toBe(false);
  });
}

// On a window wide enough for both sides, Play is in the middle of the bar.
test('Play is in the middle of the bar on a 2560px window', async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  await openWithBand(page);
  const play = await boxOf(page.getByTestId('play-button'));
  expect(Math.abs(play.x + play.width / 2 - 1280)).toBeLessThanOrEqual(2);
});

// UI task: the controls stand in groups that stay whole when the bar wraps. Loop keeps its two bars beside it, and
// from 1024px wide the bar takes one row, down to a window 900px wide two.
for (const size of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 1000, height: 700 },
  { width: 900, height: 700 },
]) {
  test(`desktop window ${size.width}x${size.height}: Loop stands beside its bars and the bar takes ${size.width >= 1024 ? 'one row' : 'two rows'}`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWithBand(page);
    const middle = async (testId: string) => {
      const box = await boxOf(page.getByTestId(testId));
      return box.y + box.height / 2;
    };

    const loop = await boxOf(page.getByTestId('loop'));
    const from = await boxOf(page.getByTestId('loop-from'));
    expect(from.x, 'From bar right of Loop').toBeGreaterThan(loop.x + loop.width);
    // A group's gap is all that stands between them.
    expect(from.x - (loop.x + loop.width), 'From bar beside Loop').toBeLessThan(24);
    for (const testId of ['loop-from', 'loop-to']) expect(await middle(testId), testId).toBeCloseTo(await middle('loop'), 0);

    const rows = new Set<number>();
    for (const testId of ['speed-slider', 'loop', 'metronome', 'count-in', 'mix']) rows.add(Math.round(await middle(testId)));
    expect(rows.size, 'rows of the practice controls').toBeLessThanOrEqual(size.width >= 1024 ? 1 : 2);
    const bar = await boxOf(page.getByTestId('bar-slider'));
    const transport = await boxOf(page.getByTestId('transport'));
    // The bar slider lies along the bar's top edge and is no row of its own.
    expect(Math.abs(bar.y + bar.height / 2 - transport.y)).toBeLessThanOrEqual(1);
    expect(bar.width).toBeGreaterThan(size.width * 0.9);
  });
}

// Transport task: the kit's sound is picked in the top right corner of the kit, not in the top bar.
test('Kit sound is in the top right corner of the kit, beside nothing in the top bar', async ({ page }) => {
  await openWithBand(page);
  const kit = await boxOf(page.getByTestId('kit'));
  const picker = await boxOf(page.getByTestId('kit-sound'));
  const topbar = await boxOf(page.locator('.topbar'));
  expect(picker.x + picker.width).toBeGreaterThan(kit.x + kit.width - 32);
  expect(picker.x + picker.width).toBeLessThanOrEqual(kit.x + kit.width);
  expect(picker.y).toBeGreaterThanOrEqual(kit.y);
  expect(picker.y + picker.height).toBeLessThan(kit.y + 60);
  expect(picker.y).toBeGreaterThanOrEqual(topbar.y + topbar.height);
  await expect(page.locator('.topbar').getByTestId('kit-sound')).toHaveCount(0);
});

// Review finding: at 1024px wide the big kit's right china touched the Kit sound control in the kit's top right corner,
// and in a window narrower than the kit and the control side by side the control lay over the crash and the china.
test('draws the big kit beside the Kit sound control, or below it where there is no room beside it', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(page.locator('[data-piece]')).toHaveCount(18);
  for (const size of [{ width: 1024, height: 768 }, { width: 800, height: 1000 }]) {
    await page.setViewportSize(size);
    const control = await boxOf(page.locator('.kit-corner'));
    const under = () =>
      page.locator('svg.kit [data-piece] *').evaluateAll(
        (shapes, c) =>
          shapes
            .map((shape) => ({ piece: shape.closest<SVGElement>('[data-piece]')!.dataset.piece, box: shape.getBoundingClientRect() }))
            .filter(({ box }) => box.width > 0 && box.right > c.x && box.x < c.x + c.width && box.bottom > c.y && box.y < c.y + c.height)
            .map(({ piece }) => piece),
        control,
      );
    await expect.poll(under, `${size.width}x${size.height}`).toEqual([]);
  }
});

// Small-screen task: WebKit on a Mac drew the desktop's selects 23px tall, as it ignores min-height on a styled
// select; they are to be at least the 36px the stylesheet names for every control.
// Transport task: the failed-sound line keeps its place, in its own line above the row, across the bar's full width.
test.describe('desktop: when the sound cannot load', () => {
  // The service worker fetches the sound font itself, out of reach of page.route.
  test.use({ serviceWorkers: 'block', viewport: { width: 1440, height: 900 } });

  test('the bar says so on a line of its own above the three parts', async ({ page }) => {
    await page.route('**/soundfont/default.sf3', (route) => route.abort());
    await page.goto('/');
    const status = page.getByTestId('sound-status');
    await expect(status).toHaveText('Sound could not load. Reload the page to try again.');

    const note = await boxOf(status);
    const transport = await boxOf(page.getByTestId('transport'));
    const play = await boxOf(page.getByTestId('play-button'));
    const bar = await boxOf(page.getByTestId('bar'));
    expect(note.y).toBeGreaterThanOrEqual(transport.y);
    expect(note.y + note.height).toBeLessThanOrEqual(Math.min(play.y, bar.y));
    expect(note.x).toBeGreaterThanOrEqual(0);
    expect(note.x + note.width).toBeLessThanOrEqual(1440);
    expect(await pageScrolls(page)).toBe(false);
  });
});

test('the track and kit sound selects are at least 36px tall on a desktop', async ({ page }) => {
  await openWithBand(page);
  for (const testId of ['track-picker', 'kit-sound']) {
    expect((await boxOf(page.getByTestId(testId))).height, testId).toBeGreaterThanOrEqual(36);
  }
});

// Firefox and WebKit drew their own up and down arrows in the From bar and To bar fields, and Chromium drew its
// own under the pointer; the fields are to be plain boxes like the other controls, the arrow keys still stepping them.
test('the From bar and To bar fields draw no arrows of their own', async ({ page }) => {
  await openWithBand(page);
  for (const testId of ['loop-from', 'loop-to']) {
    const field = page.getByTestId(testId);
    await field.hover();
    await field.focus();
    const png = (await field.screenshot({ scale: 'css' })).toString('base64');
    // The field's right end, where the browsers draw their arrows, clear of its rounded border, is all fill.
    const spread = await page.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [image.width, image.height];
      const context = canvas.getContext('2d')!;
      context.drawImage(image, 0, 0);
      const pixels = context.getImageData(image.width - 24, 6, 18, image.height - 12).data;
      let most = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        for (let c = 0; c < 3; c++) most = Math.max(most, Math.abs(pixels[i + c] - pixels[c]));
      }
      return most;
    }, png);
    expect(spread, testId).toBeLessThanOrEqual(4);
  }
  await page.keyboard.press('ArrowDown');
  await expect(page.getByTestId('loop-to')).toHaveValue('1');
});

// Task goal (2): the window can change between the desktop and the phone arrangement while a file is open.
// Drums.gp5 has 17 bars: wrapped to the page it needs several lines, and as one scrolling line it is numbered once.
test('narrowing the window to a phone shape switches to one scrolling line and back', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/Drums.gp5');
  await expect(page.getByTestId('file-name')).toHaveText('Drums.gp5');
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
  await expect.poll(async () => (await lineStartNumbers(page)()).length).toBeGreaterThan(1);

  await page.setViewportSize({ width: 393, height: 852 });
  await expect(page.locator('.app')).toHaveAttribute('data-layout', 'phone');
  await expect.poll(lineStartNumbers(page)).toEqual(['1']);
  expect(await page.getByTestId('score').evaluate((element) => element.scrollHeight <= element.clientHeight)).toBe(true);
  expect(await pageScrolls(page)).toBe(false);

  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(page.locator('.app')).toHaveAttribute('data-layout', 'desktop');
  await expect.poll(async () => (await lineStartNumbers(page)()).length).toBeGreaterThan(1);
});
