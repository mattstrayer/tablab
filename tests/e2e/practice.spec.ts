import { expect, test, type Page } from '@playwright/test';
import { installAudioMeter, peak, resetPeak } from './audioMeter';
import { contrastReadings } from './contrast';
import { litNames, watchKitLights } from './kitLights';
import { openMix } from './mix';
import { barPoint } from './tabBars';

const positionMs = (page: Page) => async () =>
  Number(await page.getByTestId('position').getAttribute('data-position-ms'));
const barText = (page: Page) => page.getByTestId('bar');

/** Starts recording each bar the readout shows, from the one it shows now; `seenBars` reads them in order. */
async function watchBars(page: Page): Promise<void> {
  await page.evaluate(() => {
    const readout = document.querySelector('[data-testid=bar]')!;
    const bars: string[] = [readout.textContent!];
    (window as unknown as { __bars: string[] }).__bars = bars;
    new MutationObserver(() => {
      if (bars[bars.length - 1] !== readout.textContent) bars.push(readout.textContent!);
    }).observe(readout, { childList: true, characterData: true, subtree: true });
  });
}

const seenBars = (page: Page) => () => page.evaluate(() => (window as unknown as { __bars: string[] }).__bars);

async function openApp(page: Page, fixture?: string): Promise<void> {
  await installAudioMeter(page);
  await page.goto('/');
  if (fixture) await page.getByTestId('file-input').setInputFiles(`tests/fixtures/${fixture}`);
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
}

async function setNumber(page: Page, testId: string, value: number): Promise<void> {
  const field = page.getByTestId(testId);
  await field.fill(String(value));
  // The loop follows a finished entry, not each digit.
  await field.blur();
}

// Task goal (3): speed from 25% to 125%. The demo groove is four bars of 4/4 at 92 BPM, 10.43 s at full speed.
test('speed runs from 25% to 125% and the length of the playback follows it', async ({ page }) => {
  await openApp(page);
  const clock = page.getByTestId('position');
  const speed = page.getByTestId('speed-value');
  await expect(speed).toHaveText('100%');

  await page.getByTestId('speed-slider').fill('25');
  await expect(speed).toHaveText('25%');
  await expect(clock).toHaveText('0:00 / 0:41');
  await expect(page.getByTestId('slower')).toBeDisabled();

  await page.getByTestId('speed-slider').fill('125');
  await expect(speed).toHaveText('125%');
  await expect(clock).toHaveText('0:00 / 0:08');
  await expect(page.getByTestId('faster')).toBeDisabled();

  await page.getByTestId('slower').click();
  await expect(speed).toHaveText('120%');
  await page.getByTestId('faster').click();
  await expect(speed).toHaveText('125%');
  await expect(page.getByTestId('faster')).toBeDisabled();
});

// Task goal (3): loop over a selected range of bars.
test('loops the chosen bars and never plays past them', async ({ page }) => {
  await openApp(page);
  await page.getByTestId('speed-slider').fill('125');
  await setNumber(page, 'loop-to', 2);
  await expect(page.getByTestId('loop-from')).toHaveValue('1');
  await page.getByTestId('loop').click();
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');

  await watchBars(page);
  await page.getByTestId('play-button').click();

  // Bars 1 and 2 play twice over, which takes the loop through its end and back to its start.
  await expect.poll(async () => (await seenBars(page)()).length, { timeout: 30_000 }).toBeGreaterThanOrEqual(5);
  expect((await seenBars(page)()).slice(0, 5)).toEqual(['Bar 1 of 4', 'Bar 2 of 4', 'Bar 1 of 4', 'Bar 2 of 4', 'Bar 1 of 4']);
});

// Bug fixes: before the sound had loaded, setting a loop moved playback to the loop's first bar, but the bar
// readout, the clock, the notation cursor and the drum tab's shaded bar went on showing bar 1 until playback
// started. A click on the notation moved only the notation cursor.
test.describe('while the sound loads', () => {
  // The service worker fetches the sound font itself, out of reach of page.route, which holds it back here.
  test.use({ serviceWorkers: 'block' });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      // alphaTab reports positions from its audio worklet, and reports none while the worklet is still loading.
      // Held there, every browser shows the bug.
      AudioWorklet.prototype.addModule = () => new Promise(() => {});
    });
    await page.route('**/soundfont/default.sf3', () => {});
    await page.goto('/');
    await expect(barText(page)).toHaveText('Bar 1 of 4');
  });

  // Kit lights task: a note that the sound was loading stood over the kit's lower corner, on the feet of the
  // hi-hat and snare stands. Play turns a ring instead, and only a screen reader hears the note.
  test('while the sound loads Play turns a ring and waits, and no note stands over the kit', async ({ page }) => {
    const status = page.getByTestId('sound-status');
    await expect(status).toHaveText('Loading sound…');
    const note = (await status.boundingBox())!;
    expect(note.width).toBeLessThanOrEqual(1);
    expect(note.height).toBeLessThanOrEqual(1);
    const play = page.getByTestId('play-button');
    await expect(play).toBeDisabled();
    await expect(play).toHaveAttribute('aria-busy', 'true');
    expect(await play.evaluate((button) => getComputedStyle(button, '::after').animationName)).toBe('turn');
  });

  test('setting a loop moves the readout, the clock, the drum tab and the notation cursor to its first bar', async ({ page }) => {
    await setNumber(page, 'loop-from', 3);
    await page.getByTestId('loop').click();
    await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');

    await expect(barText(page)).toHaveText('Bar 3 of 4');
    // The demo groove is 92 BPM: bar 3 starts 8 beats in, at 5.2 s, and the four bars last 10.4 s.
    await expect(page.getByTestId('position')).toHaveText('0:05 / 0:10');
    await expect(page.getByTestId('tab-playing-bar')).toHaveAttribute('data-bar', '3');
    // alphaTab shades the looped bars from where the loop's first bar begins; its bar cursor starts there too.
    await expect.poll(() => notationCursorFromLoopStart(page)).toEqual({ x: 0, y: 0 });
    await expect(page.getByTestId('sound-status')).toHaveText('Loading sound…');
  });

  test('a click on the notation moves the readout, the clock and the drum tab with the notation cursor', async ({ page }) => {
    // alphaTab's bar cursor covers bar 1 until playback moves; bar 2 follows it on the demo groove's first line.
    const barCursor = page.locator('.at-cursor-bar');
    await expect.poll(async () => (await barCursor.boundingBox())?.width ?? 0).toBeGreaterThan(50);
    const bar1 = (await barCursor.boundingBox())!;
    await page.mouse.click(bar1.x + bar1.width + 15, bar1.y + bar1.height / 2);

    await expect(barText(page)).toHaveText('Bar 2 of 4');
    // Bar 2 starts 4 beats in, at 2.6 s.
    await expect(page.getByTestId('position')).toHaveText('0:02 / 0:10');
    await expect(page.getByTestId('tab-playing-bar')).toHaveAttribute('data-bar', '2');
    await expect(page.getByTestId('sound-status')).toHaveText('Loading sound…');
  });

  // Notation scroll task goal: a move to a bar on a later line of notation while paused left the notation where
  // it was, so the notation cursor could sit out of view.
  test('a click on a bar of the drum tab on a later line of notation scrolls the notation to the cursor', async ({ page }) => {
    await page.getByTestId('file-input').setInputFiles('tests/fixtures/Drums.gp5');
    await expect(barText(page)).toHaveText('Bar 1 of 17');
    await waitForTallNotation(page);
    await page.locator('.drum-tab-scroll').evaluate((view) => {
      const bar = view.querySelector('.drum-tab-staff g[data-bar="16"]')!.getBoundingClientRect();
      view.scrollLeft += bar.left - view.getBoundingClientRect().left - 100;
    });
    const point = await barPoint(page, 16);
    await page.mouse.click(point.x, point.y);

    await expect(barText(page)).toHaveText('Bar 16 of 17');
    await expect.poll(notationCursor(page)).toEqual({ belowFirstView: true, inView: true });
    await expect(page.getByTestId('sound-status')).toHaveText('Loading sound…');
  });
});

// Notation scroll task goal: setting a loop while paused moved the notation cursor to the loop's first bar, on a
// later line of notation, but left the notation where it was, so the cursor sat out of view.
test('setting a loop on a later line of notation scrolls the notation to the cursor', async ({ page }) => {
  await openApp(page, 'Drums.gp5');
  await waitForTallNotation(page);
  await setNumber(page, 'loop-from', 16);
  await page.getByTestId('loop').click();

  await expect(barText(page)).toHaveText('Bar 16 of 17');
  await expect.poll(notationCursor(page)).toEqual({ belowFirstView: true, inView: true });
});

/**
 * Waits until alphaTab has drawn a score more than four times as tall as the notation's box, as Drums.gp5 is in a
 * desktop window, and placed its bar cursor, which it does once the whole score is drawn.
 */
async function waitForTallNotation(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.getByTestId('score').evaluate((box) => {
        const cursor = box.querySelector('.at-cursor-bar')!.getBoundingClientRect();
        return box.scrollHeight > 4 * box.clientHeight && cursor.height > 1;
      }),
    )
    .toBe(true);
}

/**
 * Whether alphaTab's bar cursor sits lower in the drawn notation than the notation's box reaches before it is
 * scrolled, and whether it lies wholly in the part of the box in view.
 */
const notationCursor = (page: Page) => () =>
  page.getByTestId('score').evaluate((box) => {
    const cursor = box.querySelector('.at-cursor-bar')!.getBoundingClientRect();
    const drawn = box.querySelector('.score-host')!.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    const top = frame.top + box.clientTop;
    const left = frame.left + box.clientLeft;
    return {
      belowFirstView: cursor.top - drawn.top > box.clientHeight,
      inView:
        cursor.top >= top - 1 &&
        cursor.bottom <= top + box.clientHeight + 1 &&
        cursor.left >= left - 1 &&
        cursor.right <= left + box.clientWidth + 1,
    };
  });

/** How far alphaTab's bar cursor sits from the top left of the looped bars it shades, in whole pixels. */
async function notationCursorFromLoopStart(page: Page): Promise<{ x: number; y: number }> {
  const cursor = await page.locator('.at-cursor-bar').boundingBox();
  const loop = await page.locator('.at-selection > div').first().boundingBox();
  return { x: Math.round(cursor!.x - loop!.x), y: Math.round(cursor!.y - loop!.y) };
}

// Bug fix: a loop over bars inside repeat signs began at the first pass of its first bar, so a loop over
// bars 3 and 4 of repeat-groove.gp, which plays bars 1 2 3 2 3 4 5 4 6, also played the repeated bar 2.
test('a loop over bars after a repeat plays only those bars', async ({ page }) => {
  await openApp(page, 'repeat-groove.gp');
  await page.getByTestId('speed-slider').fill('125');
  await setNumber(page, 'loop-from', 3);
  await setNumber(page, 'loop-to', 4);
  await page.getByTestId('loop').click();
  await expect(barText(page)).toHaveText('Bar 3 of 6');

  await watchBars(page);
  await page.getByTestId('play-button').click();
  await expect.poll(async () => (await seenBars(page)()).length, { timeout: 30_000 }).toBeGreaterThanOrEqual(5);
  expect((await seenBars(page)()).slice(0, 5)).toEqual(['Bar 3 of 6', 'Bar 4 of 6', 'Bar 3 of 6', 'Bar 4 of 6', 'Bar 3 of 6']);
});

// Bug fix: the arrow keys went to the first pass of a bar, so a step back from bar 4 of repeat-groove.gp,
// which plays bars 1 2 3 2 3 4 5 4 6 at 2 s a bar, went to bar 3 at 4 s instead of its second pass at 8 s.
test('the arrow keys step to the pass of a repeated bar next to the bar they leave', async ({ page }) => {
  await openApp(page, 'repeat-groove.gp');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(barText(page)).toHaveText('Bar 4 of 6');
  await expect.poll(positionMs(page)).toBe(10_000);

  await page.keyboard.press('ArrowLeft');
  await expect(barText(page)).toHaveText('Bar 3 of 6');
  await expect.poll(positionMs(page)).toBe(8000);
});

// Task goal (3): selecting bars on the notation sets the loop.
test('dragging across the notation selects the bars to loop', async ({ page }) => {
  await openApp(page);
  // Bars 3 to 4 first, so both ends of the loop have to move to match the drag.
  await setNumber(page, 'loop-from', 3);
  await expect(page.getByTestId('loop-to')).toHaveValue('4');
  const score = (await page.locator('.score-host').boundingBox())!;
  // The notation shares the stage with the drum tab, so the first line of the demo groove holds
  // bars 1 and 2: bar 1 ends a little past halfway across the box and bar 2 near its right edge.
  const y = score.y + 120;
  await page.mouse.move(score.x + score.width * 0.3, y);
  await page.mouse.down();
  await page.mouse.move(score.x + score.width * 0.75, y, { steps: 8 });
  await page.mouse.up();

  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('loop-from')).toHaveValue('1');
  await expect(page.getByTestId('loop-to')).toHaveValue('2');
});

// Task goal (3): a one-bar count-in.
test('a count-in clicks for one bar before the drums start', async ({ page }) => {
  await openApp(page);
  // One bar at 25% lasts 10.4 s. On a busy machine a press of Play can take 1.5 s to return and each reading of
  // the page another second, which ran past the 2.1 s of a bar at 125%.
  await page.getByTestId('speed-slider').fill('25');
  await page.getByTestId('count-in').click();
  await expect(page.getByTestId('count-in')).toHaveAttribute('aria-pressed', 'true');
  await watchKitLights(page);
  await resetPeak(page);
  await page.getByTestId('play-button').click();

  // The first click sounds as the count-in starts, and the music has not begun.
  await expect.poll(peak(page), { timeout: 10_000 }).toBeGreaterThan(0.01);
  expect(await positionMs(page)()).toBe(0);
  expect(await litNames(page)()).toEqual([]);

  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(500);
  await expect.poll(litNames(page)).toContain('kick:hit');
});

// Task goal (3): a metronome. The drums are muted before the first note, so any sound is the click.
test('the metronome is heard when it is on and silent when it is off, with the drums muted', async ({ page }) => {
  await openApp(page);
  await openMix(page);
  await page.getByTestId('mute-drums').click();
  await resetPeak(page);
  await page.getByTestId('play-button').click();
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1500);
  expect(await peak(page)()).toBeLessThan(0.0001);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');
  // Play goes on from here, which on a busy machine can be past 3 s into the song.
  const pausedAt = await positionMs(page)();

  await page.getByTestId('metronome').click();
  await expect(page.getByTestId('metronome')).toHaveAttribute('aria-pressed', 'true');
  await resetPeak(page);
  await page.getByTestId('play-button').click();
  // 1.5 s of the demo groove at 92 BPM holds at least two clicks.
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(pausedAt + 1500);
  expect(await peak(page)()).toBeGreaterThan(0.01);
});

// Task goal (3): separate volumes for the drums and the rest of the band, including muting the drums to play along.
// guitar-and-drums.gp has a guitar track and a drum track; the drum track is the one drawn and lit.
test.describe('drum and band volume', () => {
  async function playFor(page: Page, ms: number): Promise<void> {
    await watchKitLights(page);
    await resetPeak(page);
    await page.getByTestId('play-button').click();
    await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(ms);
  }

  test('muting the drums leaves the band audible and the kit still lighting', async ({ page }) => {
    await openApp(page, 'guitar-and-drums.gp');
    await openMix(page);
    await page.getByTestId('mute-drums').click();
    await expect(page.getByTestId('mute-drums')).toHaveAttribute('aria-pressed', 'true');
    await playFor(page, 2000);

    expect(await peak(page)()).toBeGreaterThan(0.01);
    expect((await litNames(page)()).length).toBeGreaterThan(0);
  });

  test('with the drums muted and the band at zero nothing is heard while the kit keeps lighting', async ({ page }) => {
    await openApp(page, 'guitar-and-drums.gp');
    await openMix(page);
    await page.getByTestId('mute-drums').click();
    await page.getByTestId('band-volume').fill('0');
    await playFor(page, 2000);

    expect(await peak(page)()).toBeLessThan(0.0001);
    expect((await litNames(page)()).length).toBeGreaterThan(0);
  });

  test('the drums volume at zero silences the drums while the kit still lights', async ({ page }) => {
    await openApp(page, 'guitar-and-drums.gp');
    await openMix(page);
    await page.getByTestId('drums-volume').fill('0');
    await page.getByTestId('band-volume').fill('0');
    await playFor(page, 2000);
    expect(await peak(page)()).toBeLessThan(0.0001);
    expect((await litNames(page)()).length).toBeGreaterThan(0);
  });

  test('the band at zero leaves the drums audible', async ({ page }) => {
    await openApp(page, 'guitar-and-drums.gp');
    await openMix(page);
    await page.getByTestId('band-volume').fill('0');
    await playFor(page, 2000);
    expect(await peak(page)()).toBeGreaterThan(0.01);
  });
});

// Task goal (4): Space plays and pauses, the arrow keys move by bar, L toggles the loop, minus and plus change speed.
test('desktop keyboard shortcuts', async ({ page }) => {
  await openApp(page);
  const clock = page.getByTestId('position');
  await page.locator('body').click({ position: { x: 5, y: 5 } });

  await page.keyboard.press('Space');
  await expect(clock).toHaveAttribute('data-playing', 'true');
  await page.keyboard.press('Space');
  await expect(clock).toHaveAttribute('data-playing', 'false');

  await page.keyboard.press('ArrowRight');
  await expect(barText(page)).toHaveText('Bar 2 of 4');
  await page.keyboard.press('ArrowRight');
  await expect(barText(page)).toHaveText('Bar 3 of 4');
  await page.keyboard.press('ArrowLeft');
  await expect(barText(page)).toHaveText('Bar 2 of 4');
  expect(await positionMs(page)()).toBeGreaterThan(2500);
  expect(await positionMs(page)()).toBeLessThan(2700);

  await page.keyboard.press('l');
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('l');
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'false');

  await page.keyboard.press('-');
  await expect(page.getByTestId('speed-value')).toHaveText('95%');
  await page.keyboard.press('Shift+=');
  await page.keyboard.press('Shift+=');
  await expect(page.getByTestId('speed-value')).toHaveText('105%');
});

test('keyboard shortcuts keep their keys for the control that has focus', async ({ page }) => {
  await openApp(page);
  const from = page.getByTestId('loop-from');
  await from.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('l');
  await page.keyboard.press('-');
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('speed-value')).toHaveText('100%');

  // Space on a focused button presses that button, here the loop toggle, and does not play.
  await page.getByTestId('loop').focus();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');
});

test('the arrow keys stay inside the loop', async ({ page }) => {
  await openApp(page);
  await setNumber(page, 'loop-from', 2);
  await setNumber(page, 'loop-to', 3);
  await page.getByTestId('loop').click();
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await expect(barText(page)).toHaveText('Bar 2 of 4');

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(barText(page)).toHaveText('Bar 3 of 4');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(barText(page)).toHaveText('Bar 2 of 4');
});

// Task goal (5): settings persist on the device in local storage, and files are never stored.
// Kit sound request: the kit sound the player picks is one of those settings.
test('keeps the practice settings between visits and stores no file', async ({ page }) => {
  await openApp(page, 'guitar-and-drums.gp');
  await page.getByTestId('kit-sound').selectOption({ label: 'Jazz' });
  await page.getByTestId('speed-slider').fill('75');
  await page.getByTestId('count-in').click();
  await page.getByTestId('metronome').click();
  await openMix(page);
  await page.getByTestId('mute-drums').click();
  await page.getByTestId('drums-volume').fill('40');
  await page.getByTestId('band-volume').fill('60');
  await page.getByTestId('loop').click();
  await setNumber(page, 'loop-to', 2);

  await page.reload();
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
  await expect(page.getByTestId('speed-value')).toHaveText('75%');
  // The player itself runs at the saved speed: 10.43 s at full speed is 13.9 s at 75%.
  await expect(page.getByTestId('position')).toHaveText('0:00 / 0:13');
  await expect(page.getByTestId('count-in')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('metronome')).toHaveAttribute('aria-pressed', 'true');
  await openMix(page);
  await expect(page.getByTestId('mute-drums')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('drums-volume')).toHaveValue('40');
  await expect(page.getByTestId('band-volume')).toHaveValue('60');
  await expect(page.getByTestId('kit-sound')).toHaveValue('jazz');
  await expect(page.getByTestId('kit-sound')).toHaveAttribute('data-loaded', 'jazz');
  // The loop and the file belong to the visit, not the device.
  await expect(page.getByTestId('file-name')).toHaveText('Tablab demo groove');
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'false');

  const stored = await page.evaluate(async () => ({
    local: Object.fromEntries(Object.entries(localStorage)),
    sessionKeys: Object.keys(sessionStorage),
    // Every path the device keeps in Cache Storage: the sound font and kit sounds only, never a tab file.
    cachedPaths: 'caches' in window
      ? await Promise.all((await caches.keys()).map(async (name) => (await (await caches.open(name)).keys()).map((request) => new URL(request.url).pathname))).then((lists) => lists.flat())
      : [],
    databases: 'databases' in indexedDB ? (await indexedDB.databases()).map((db) => db.name) : [],
  }));
  expect(stored.local).toEqual({
    'tablab.practice.v1': JSON.stringify({
      speedPercent: 75,
      countIn: true,
      metronome: true,
      drumsVolume: 40,
      bandVolume: 60,
      drumsMuted: true,
      kitSound: 'jazz',
    }),
  });
  expect(stored.sessionKeys).toEqual([]);
  expect(stored.cachedPaths.filter((path) => !/\/(soundfont\/default|kits\/(rock|jazz))\.sf3$/.test(path))).toEqual([]);
  expect(stored.databases).toEqual([]);
});

test('applies the saved mix to the next file that is opened', async ({ page }) => {
  // Saved before the rename, under the old key: a returning visitor's settings still apply.
  await page.addInitScript(() =>
    localStorage.setItem(
      'kitlight.practice.v1',
      JSON.stringify({ speedPercent: 100, countIn: false, metronome: false, drumsVolume: 100, bandVolume: 0, drumsMuted: true }),
    ),
  );
  await openApp(page, 'guitar-and-drums.gp');
  await watchKitLights(page);
  await resetPeak(page);
  await page.getByTestId('play-button').click();
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(2000);

  expect(await peak(page)()).toBeLessThan(0.0001);
  expect((await litNames(page)()).length).toBeGreaterThan(0);
});

// Task goal (6): every control is reachable by keyboard and labelled for screen readers.
test('every control has a name and a place in the Tab order', async ({ page, browserName }) => {
  await openApp(page, 'guitar-and-drums.gp');

  const controls: Array<[role: Parameters<Page['getByRole']>[0], name: string, testId: string]> = [
    ['button', 'Open tab file', ''],
    ['combobox', 'Track', 'track-picker'],
    ['combobox', 'Kit sound', 'kit-sound'],
    ['button', 'Previous bar', 'previous-bar'],
    ['button', 'Play', 'play-button'],
    ['button', 'Next bar', 'next-bar'],
    ['button', 'Slower', 'slower'],
    ['slider', 'Speed', 'speed-slider'],
    ['button', 'Faster', 'faster'],
    ['button', 'Metronome click', 'metronome'],
    ['button', 'Loop', 'loop'],
    ['spinbutton', 'From bar', 'loop-from'],
    ['spinbutton', 'To bar', 'loop-to'],
    ['button', 'Count-in, one bar', 'count-in'],
    ['button', 'Mix', 'mix'],
  ];
  for (const [role, name] of controls) {
    await expect(page.getByRole(role, { name, exact: true }), `${role} named ${name}`).toBeVisible();
  }
  await expect(page.getByRole('img', { name: /^Drum kit/ })).toBeVisible();

  const reached = new Set<string>();
  // Safari on a Mac moves between buttons and sliders only with Option and Tab, unless its setting "Press Tab to highlight each item" is on.
  const next = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  for (let step = 0; step < 40; step++) {
    await page.keyboard.press(next);
    const id = await page.evaluate(() => {
      const element = document.activeElement as HTMLElement | null;
      return element?.dataset.testid ?? element?.textContent?.trim() ?? '';
    });
    reached.add(id);
  }
  for (const [, name, testId] of controls) expect(reached, `Tab reaches ${name}`).toContain(testId || name);
});

// Task goal (6): colours meet WCAG AA contrast, 4.5:1 for text and 3:1 for the outline of a control.
test('text and control outlines meet WCAG AA contrast, also when a toggle is on', async ({ page }) => {
  await openApp(page, 'guitar-and-drums.gp');
  await page.getByTestId('loop').click();
  await page.getByTestId('metronome').click();

  const text = await contrastReadings(
    page,
    ['.brand', '.file-name', '.track-picker span', 'select', '.button', '.clock', '.bar-readout', '.speed-value', '.tempo', '.kit-sound-picker span', '.field span', 'input[type=number]', '.sound-status'],
    [],
  );
  const outlines = await contrastReadings(page, [], ['.button', 'select', 'input[type=number]']);
  // This file's drums play only the kit's pieces, which shows no strip of named sounds; the big kit's show it.
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(page.getByTestId('kit-other-item')).toHaveCount(8);
  const stripTitle = await contrastReadings(page, ['.kit-other-title'], []);

  expect(text.length).toBeGreaterThan(15);
  expect(text.filter((reading) => reading.ratio < 4.5)).toEqual([]);
  expect(stripTitle).toHaveLength(1);
  expect(stripTitle[0].ratio).toBeGreaterThanOrEqual(4.5);
  expect(outlines.length).toBeGreaterThan(8);
  expect(outlines.filter((reading) => reading.ratio < 3)).toEqual([]);
});

// UI task: once the sound is ready its note has nothing to tell a visitor who can see Play, so it takes no room;
// a screen reader still hears it.
test('the sound note takes no room once the sound is ready', async ({ page }) => {
  await openApp(page);
  const status = page.getByTestId('sound-status');
  await expect(status).toHaveText('Sound ready');
  await expect(status).toHaveAttribute('role', 'status');
  await expect(page.getByTestId('play-button')).toHaveAttribute('aria-busy', 'false');
  const note = (await status.boundingBox())!;
  expect(note.width).toBeLessThanOrEqual(1);
  expect(note.height).toBeLessThanOrEqual(1);
});

// UI task: a slider along the bar's top edge shows how far into the piece the playback is, and moves it.
test('the bar slider follows the playback position and moves it', async ({ page }) => {
  await openApp(page, 'Drums.gp5');
  const slider = page.getByRole('slider', { name: 'Bar', exact: true });
  await expect(slider).toHaveValue('1');
  await expect(slider).toHaveAttribute('max', '17');
  await expect(page.getByTestId('loop-mark')).toHaveCount(0);

  await slider.fill('9');
  await expect(barText(page)).toHaveText('Bar 9 of 17');
  await expect(page.getByTestId('tab-playing-bar')).toHaveAttribute('data-bar', '9');
  await expect(slider).toHaveAttribute('aria-valuetext', 'Bar 9 of 17');

  // With the slider in focus an arrow key moves it one bar, once: the page's own arrow shortcut leaves it alone.
  await page.keyboard.press('ArrowRight');
  await expect(barText(page)).toHaveText('Bar 10 of 17');

  // A move made elsewhere reaches the slider.
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ArrowLeft');
  await expect(barText(page)).toHaveText('Bar 9 of 17');
  await expect(slider).toHaveValue('9');
});

// UI task: with the loop on, the slider marks the looped bars, and playback, so the thumb too, stays inside them.
test('the bar slider marks the looped bars and stays inside them', async ({ page }) => {
  await openApp(page, 'Drums.gp5');
  await setNumber(page, 'loop-from', 3);
  await setNumber(page, 'loop-to', 6);
  await page.getByTestId('loop').click();
  const slider = page.getByTestId('bar-slider');
  await expect(slider).toHaveValue('3');

  // The mark runs from where the thumb rests on bar 3 to where it rests on bar 6, of 17 bars.
  const track = (await slider.boundingBox())!;
  const mark = (await page.getByTestId('loop-mark').boundingBox())!;
  const thumb = 14;
  const restAt = (bar: number) => track.x + ((track.width - thumb) * (bar - 1)) / 16;
  expect(Math.abs(mark.x - restAt(3))).toBeLessThanOrEqual(2);
  expect(Math.abs(mark.x + mark.width - (restAt(6) + thumb))).toBeLessThanOrEqual(2);

  await slider.fill('12');
  await expect(barText(page)).toHaveText('Bar 6 of 17');
  await expect(slider).toHaveValue('6');
  await slider.fill('1');
  await expect(barText(page)).toHaveText('Bar 3 of 17');
  await expect(slider).toHaveValue('3');

  await page.getByTestId('loop').click();
  await expect(page.getByTestId('loop-mark')).toHaveCount(0);
});

// UI task: Play is the one filled button, the next thing to press. A switch that is on takes the accent as its
// outline and words, so four switches on do not make five filled buttons.
test('Play stays the only filled button when the switches are on', async ({ page }) => {
  await openApp(page, 'guitar-and-drums.gp');
  const accent = 'rgb(255, 176, 32)';
  const switches = ['loop', 'metronome', 'count-in', 'mute-drums'];
  for (const testId of switches) {
    if (testId === 'mute-drums') await openMix(page);
    await page.getByTestId(testId).click();
    await expect(page.getByTestId(testId)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId(testId)).toHaveCSS('border-top-color', accent);
    await expect(page.getByTestId(testId)).toHaveCSS('color', accent);
  }
  const filled = () =>
    page.locator('.button').evaluateAll(
      (buttons, fill) =>
        buttons
          .filter((button) => button.getBoundingClientRect().width > 0 && getComputedStyle(button).backgroundColor === fill)
          .map((button) => button.textContent!.trim()),
      accent,
    );
  // A colour change takes a moment to finish.
  await expect.poll(filled).toEqual(['Play']);
});

// UI task: the bar shows what applies to the open file. Drums alone have no band to turn down, and a file with
// no drums has none to mute, turn down or pick a kit sound for.
test('the controls for a part the open file does not have are left out', async ({ page }) => {
  await openApp(page, 'Drums.gp5');
  await openMix(page);
  await expect(page.getByTestId('drums-volume')).toBeVisible();
  await expect(page.getByTestId('band-volume')).toBeHidden();

  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('file-name')).toHaveText('guitar-and-drums.gp');
  await expect(page.getByTestId('band-volume')).toBeVisible();
  await expect(page.getByTestId('mute-drums')).toBeVisible();

  const piano = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="3.1">
  <part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list>
  <part id="P1">
    <measure number="1">
      <attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef></attributes>
      <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>whole</type></note>
    </measure>
  </part>
</score-partwise>`;
  await page.getByTestId('file-input').setInputFiles({ name: 'piano.musicxml', mimeType: 'application/xml', buffer: Buffer.from(piano) });
  await expect(page.getByTestId('file-name')).toHaveText('piano.musicxml');
  await expect(page.getByTestId('band-volume')).toBeVisible();
  for (const testId of ['mute-drums', 'drums-volume', 'kit-sound']) await expect(page.getByTestId(testId), testId).toBeHidden();
});

// Transport task: the previous-bar and next-bar buttons do what the arrow keys do, inside a loop too.
test('the previous bar and next bar buttons move by bar as the arrow keys do', async ({ page }) => {
  await openApp(page);
  const next = page.getByTestId('next-bar');
  const previous = page.getByTestId('previous-bar');
  await next.click();
  await expect(barText(page)).toHaveText('Bar 2 of 4');
  await next.click();
  await expect(barText(page)).toHaveText('Bar 3 of 4');
  await previous.click();
  await expect(barText(page)).toHaveText('Bar 2 of 4');

  // Inside a loop over bars 2 and 3 a step stops at the loop's edge, as the arrow keys do.
  await page.getByTestId('loop').click();
  await setNumber(page, 'loop-from', 2);
  await setNumber(page, 'loop-to', 3);
  await next.click();
  await expect(barText(page)).toHaveText('Bar 3 of 4');
  await next.click();
  await expect(barText(page)).toHaveText('Bar 3 of 4');
  await previous.click();
  await previous.click();
  await expect(barText(page)).toHaveText('Bar 2 of 4');
});

// Transport task: Speed shows the tempo that plays, in BPM, beside the percent: 92 BPM at 100% and 69 BPM at 75%
// for a song at 92 BPM. sections-and-tempo.gp starts at 92 BPM, is at 120 BPM from bar 3 and at 80 BPM from bar 5.
test('the speed shows the playing tempo in BPM and follows the file\'s tempo changes', async ({ page }) => {
  await openApp(page);
  const tempo = page.getByTestId('tempo');
  await expect(tempo).toHaveText('92 BPM');
  await expect(page.getByTestId('speed-value')).toHaveText('100%');
  await page.getByTestId('speed-slider').fill('75');
  await expect(page.getByTestId('speed-value')).toHaveText('75%');
  await expect(tempo).toHaveText('69 BPM');
  await page.getByTestId('speed-slider').fill('100');
  await expect(tempo).toHaveText('92 BPM');

  await page.getByTestId('file-input').setInputFiles('tests/fixtures/sections-and-tempo.gp');
  await expect(page.getByTestId('file-name')).toHaveText('sections-and-tempo.gp');
  await expect(tempo).toHaveText('92 BPM');
  await page.getByTestId('bar-slider').fill('3');
  await expect(barText(page)).toHaveText('Bar 3 of 6');
  await expect(tempo).toHaveText('120 BPM');
  await page.getByTestId('speed-slider').fill('75');
  await expect(tempo).toHaveText('90 BPM');
  await page.getByTestId('bar-slider').fill('5');
  await expect(tempo).toHaveText('60 BPM');
  await page.getByTestId('speed-slider').fill('100');
  await expect(tempo).toHaveText('80 BPM');
});

// Transport task: Mix opens a small panel with Mute drums, Drums volume and Band volume, and closes on Escape and on a press outside it.
test('Mix opens the drum mute and the two volumes, and closes again', async ({ page }) => {
  await openApp(page, 'guitar-and-drums.gp');
  const mix = page.getByTestId('mix');
  const controls = ['mute-drums', 'drums-volume', 'band-volume'];
  await expect(mix).toHaveAttribute('aria-expanded', 'false');
  for (const testId of controls) await expect(page.getByTestId(testId), testId).toBeHidden();

  await mix.click();
  await expect(mix).toHaveAttribute('aria-expanded', 'true');
  for (const [role, name] of [['button', 'Mute drums'], ['slider', 'Drums volume'], ['slider', 'Band volume']] as const) {
    await expect(page.getByRole(role, { name, exact: true }), name).toBeVisible();
  }
  // A control in the panel can be set without the panel closing.
  await page.getByTestId('drums-volume').fill('40');
  await expect(page.getByTestId('drums-volume')).toHaveValue('40');
  await expect(mix).toHaveAttribute('aria-expanded', 'true');

  await page.keyboard.press('Escape');
  await expect(mix).toHaveAttribute('aria-expanded', 'false');
  await expect(mix).toBeFocused();
  for (const testId of controls) await expect(page.getByTestId(testId), testId).toBeHidden();

  await mix.click();
  await expect(page.getByTestId('band-volume')).toBeVisible();
  await page.getByTestId('kit').click({ position: { x: 40, y: 200 } });
  await expect(mix).toHaveAttribute('aria-expanded', 'false');

  // By keyboard: Enter opens it, Tab goes into it in turn, and Tab past its last control closes it.
  await mix.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('mute-drums')).toBeVisible();
  for (const testId of controls) {
    await page.keyboard.press('Tab');
    await expect(page.getByTestId(testId), testId).toBeFocused();
  }
  await page.keyboard.press('Tab');
  await expect(mix).toHaveAttribute('aria-expanded', 'false');
});

// Transport task: the bar slider marks the sections the file names, with the name on hover and on focus.
test('the bar slider marks the file\'s sections and names one on hover and on focus', async ({ page }) => {
  await openApp(page, 'sections-and-tempo.gp');
  const marks = page.getByTestId('section-mark');
  await expect(marks).toHaveCount(3);
  expect(await marks.evaluateAll((items) => items.map((item) => item.getAttribute('data-name')))).toEqual(['Intro', 'Verse', 'Chorus']);
  await expect(page.getByTestId('section-name')).toHaveCount(0);

  // Over the Verse's mark, at bar 3 of 6, its name shows; away from the marks it does not.
  const slider = await page.getByTestId('bar-slider').boundingBox();
  const verse = await marks.nth(1).boundingBox();
  await page.mouse.move(verse!.x + verse!.width / 2, slider!.y + slider!.height / 2);
  await expect(page.getByTestId('section-name')).toHaveText('Verse');
  await page.mouse.move(slider!.x + slider!.width * 0.3, slider!.y + slider!.height / 2);
  await expect(page.getByTestId('section-name')).toHaveCount(0);

  // With the slider focused, the name of the section the thumb rests in shows, and is in the slider's value.
  await page.getByTestId('bar-slider').focus();
  await expect(page.getByTestId('section-name')).toHaveText('Intro');
  await expect(page.getByTestId('bar-slider')).toHaveAttribute('aria-valuetext', 'Bar 1 of 6, Intro');
  await page.getByTestId('bar-slider').fill('4');
  await expect(page.getByTestId('section-name')).toHaveText('Verse');
  await expect(page.getByTestId('bar-slider')).toHaveAttribute('aria-valuetext', 'Bar 4 of 6, Verse');
  await page.getByTestId('bar-slider').blur();
  await expect(page.getByTestId('section-name')).toHaveCount(0);

  // A file that names none has no marks.
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
  await expect(page.getByTestId('file-name')).toHaveText('guitar-and-drums.gp');
  await expect(marks).toHaveCount(0);
});
