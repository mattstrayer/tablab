import { expect, test, type Locator, type Page } from '@playwright/test';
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

// Task goal (1) and (3): on a desktop the transport bar shows every practice control.
test('every transport control is on screen on a desktop', async ({ page }) => {
  await openWithBand(page);
  const transport = await boxOf(page.getByTestId('transport'));
  for (const testId of ['play-button', 'slower', 'speed-slider', 'faster', 'metronome', 'loop', 'loop-from', 'loop-to', 'count-in', 'mute-drums', 'drums-volume', 'band-volume']) {
    const box = await boxOf(page.getByTestId(testId));
    expect(box.x, testId).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width, testId).toBeLessThanOrEqual(1280);
    expect(box.y, testId).toBeGreaterThanOrEqual(transport.y);
    expect(box.y + box.height, testId).toBeLessThanOrEqual(transport.y + transport.height);
  }
  await expect(page.getByTestId('more')).toBeHidden();
});

// UI task: the controls stand in groups that stay whole when the bar wraps. Loop keeps its two bars beside it,
// the volumes stay together, and down to a window 900px wide the bar takes two rows.
for (const size of [
  { width: 1440, height: 900 },
  { width: 1024, height: 768 },
  { width: 1000, height: 700 },
  { width: 900, height: 700 },
]) {
  test(`desktop window ${size.width}x${size.height}: Loop stands beside its bars and the bar takes two rows`, async ({ page }) => {
    await page.setViewportSize(size);
    await openWithBand(page);
    const middle = async (testId: string) => {
      const box = await boxOf(page.getByTestId(testId));
      return box.y + box.height / 2;
    };

    const loop = await boxOf(page.getByTestId('loop'));
    const from = await boxOf(page.getByTestId('loop-from'));
    expect(from.x, 'From bar right of Loop').toBeGreaterThan(loop.x + loop.width);
    // The word "From bar" and a group's gap are all that stand between them.
    expect(from.x - (loop.x + loop.width), 'From bar beside Loop').toBeLessThan(100);
    for (const testId of ['loop-from', 'loop-to']) expect(await middle(testId), testId).toBeCloseTo(await middle('loop'), 0);
    for (const testId of ['drums-volume', 'band-volume']) expect(await middle(testId), testId).toBeCloseTo(await middle('mute-drums'), 0);

    const rows = new Set<number>();
    for (const testId of ['play-button', 'speed-slider', 'loop', 'metronome', 'count-in', 'mute-drums', 'band-volume']) {
      rows.add(Math.round(await middle(testId)));
    }
    expect(rows.size, 'rows of the bar').toBeLessThanOrEqual(2);
    const bar = await boxOf(page.getByTestId('bar-slider'));
    const transport = await boxOf(page.getByTestId('transport'));
    // The bar slider lies along the bar's top edge and is no row of its own.
    expect(Math.abs(bar.y + bar.height / 2 - transport.y)).toBeLessThanOrEqual(1);
    expect(bar.width).toBeGreaterThan(size.width * 0.9);
  });
}

// Small-screen task: WebKit on a Mac drew the desktop's selects 23px tall, as it ignores min-height on a styled
// select; they are to be at least the 36px the stylesheet names for every control.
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
