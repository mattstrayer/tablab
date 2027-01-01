import { expect, test, type Page } from '@playwright/test';
import { installAudioMeter, peak, resetPeak } from './audioMeter';
import { contrastReadings } from './contrast';
import { litNames, watchKitLights } from './kitLights';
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
  expect((await seenBars(page)()).slice(0, 5)).toEqual(['Bar 1 / 4', 'Bar 2 / 4', 'Bar 1 / 4', 'Bar 2 / 4', 'Bar 1 / 4']);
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
    await expect(barText(page)).toHaveText('Bar 1 / 4');
  });

  test('setting a loop moves the readout, the clock, the drum tab and the notation cursor to its first bar', async ({ page }) => {
    await setNumber(page, 'loop-from', 3);
    await page.getByTestId('loop').click();
    await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');

    await expect(barText(page)).toHaveText('Bar 3 / 4');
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

    await expect(barText(page)).toHaveText('Bar 2 / 4');
    // Bar 2 starts 4 beats in, at 2.6 s.
    await expect(page.getByTestId('position')).toHaveText('0:02 / 0:10');
    await expect(page.getByTestId('tab-playing-bar')).toHaveAttribute('data-bar', '2');
    await expect(page.getByTestId('sound-status')).toHaveText('Loading sound…');
  });

  // Notation scroll task goal: a move to a bar on a later line of notation while paused left the notation where
  // it was, so the notation cursor could sit out of view.
  test('a click on a bar of the drum tab on a later line of notation scrolls the notation to the cursor', async ({ page }) => {
    await page.getByTestId('file-input').setInputFiles('tests/fixtures/Drums.gp5');
    await expect(barText(page)).toHaveText('Bar 1 / 17');
    await waitForTallNotation(page);
    await page.locator('.drum-tab-scroll').evaluate((view) => {
      const bar = view.querySelector('.drum-tab-staff g[data-bar="16"]')!.getBoundingClientRect();
      view.scrollLeft += bar.left - view.getBoundingClientRect().left - 100;
    });
    const point = await barPoint(page, 16);
    await page.mouse.click(point.x, point.y);

    await expect(barText(page)).toHaveText('Bar 16 / 17');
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

  await expect(barText(page)).toHaveText('Bar 16 / 17');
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
  await expect(barText(page)).toHaveText('Bar 3 / 6');

  await watchBars(page);
  await page.getByTestId('play-button').click();
  await expect.poll(async () => (await seenBars(page)()).length, { timeout: 30_000 }).toBeGreaterThanOrEqual(5);
  expect((await seenBars(page)()).slice(0, 5)).toEqual(['Bar 3 / 6', 'Bar 4 / 6', 'Bar 3 / 6', 'Bar 4 / 6', 'Bar 3 / 6']);
});

// Bug fix: the arrow keys went to the first pass of a bar, so a step back from bar 4 of repeat-groove.gp,
// which plays bars 1 2 3 2 3 4 5 4 6 at 2 s a bar, went to bar 3 at 4 s instead of its second pass at 8 s.
test('the arrow keys step to the pass of a repeated bar next to the bar they leave', async ({ page }) => {
  await openApp(page, 'repeat-groove.gp');
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(barText(page)).toHaveText('Bar 4 / 6');
  await expect.poll(positionMs(page)).toBe(10_000);

  await page.keyboard.press('ArrowLeft');
  await expect(barText(page)).toHaveText('Bar 3 / 6');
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
  await page.getByTestId('speed-slider').fill('125');
  await page.getByTestId('count-in').click();
  await expect(page.getByTestId('count-in')).toHaveAttribute('aria-pressed', 'true');
  await watchKitLights(page);
  await resetPeak(page);
  await page.getByTestId('play-button').click();

  // One bar at 125% lasts 2.1 s: after 1.2 s the clicks are sounding and the music has not begun.
  await page.waitForTimeout(1200);
  expect(await peak(page)()).toBeGreaterThan(0.01);
  expect(await positionMs(page)()).toBe(0);
  expect(await litNames(page)()).toEqual([]);

  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(500);
  await expect.poll(litNames(page)).toContain('kick:hit');
});

// Task goal (3): a metronome. The drums are muted before the first note, so any sound is the click.
test('the metronome is heard when it is on and silent when it is off, with the drums muted', async ({ page }) => {
  await openApp(page);
  await page.getByTestId('mute-drums').click();
  await resetPeak(page);
  await page.getByTestId('play-button').click();
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1500);
  expect(await peak(page)()).toBeLessThan(0.0001);
  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');

  await page.getByTestId('metronome').click();
  await expect(page.getByTestId('metronome')).toHaveAttribute('aria-pressed', 'true');
  await resetPeak(page);
  await page.getByTestId('play-button').click();
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(3000);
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
    await page.getByTestId('mute-drums').click();
    await expect(page.getByTestId('mute-drums')).toHaveAttribute('aria-pressed', 'true');
    await playFor(page, 2000);

    expect(await peak(page)()).toBeGreaterThan(0.01);
    expect((await litNames(page)()).length).toBeGreaterThan(0);
  });

  test('with the drums muted and the band at zero nothing is heard while the kit keeps lighting', async ({ page }) => {
    await openApp(page, 'guitar-and-drums.gp');
    await page.getByTestId('mute-drums').click();
    await page.getByTestId('band-volume').fill('0');
    await playFor(page, 2000);

    expect(await peak(page)()).toBeLessThan(0.0001);
    expect((await litNames(page)()).length).toBeGreaterThan(0);
  });

  test('the drums volume at zero silences the drums while the kit still lights', async ({ page }) => {
    await openApp(page, 'guitar-and-drums.gp');
    await page.getByTestId('drums-volume').fill('0');
    await page.getByTestId('band-volume').fill('0');
    await playFor(page, 2000);
    expect(await peak(page)()).toBeLessThan(0.0001);
    expect((await litNames(page)()).length).toBeGreaterThan(0);
  });

  test('the band at zero leaves the drums audible', async ({ page }) => {
    await openApp(page, 'guitar-and-drums.gp');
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
  await expect(barText(page)).toHaveText('Bar 2 / 4');
  await page.keyboard.press('ArrowRight');
  await expect(barText(page)).toHaveText('Bar 3 / 4');
  await page.keyboard.press('ArrowLeft');
  await expect(barText(page)).toHaveText('Bar 2 / 4');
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
  await expect(barText(page)).toHaveText('Bar 2 / 4');

  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(barText(page)).toHaveText('Bar 3 / 4');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(barText(page)).toHaveText('Bar 2 / 4');
});

// Task goal (5): settings persist on the device in local storage, and files are never stored.
// Kit sound request: the kit sound the player picks is one of those settings.
test('keeps the practice settings between visits and stores no file', async ({ page }) => {
  await openApp(page, 'guitar-and-drums.gp');
  await page.getByTestId('kit-sound').selectOption({ label: 'Jazz' });
  await page.getByTestId('speed-slider').fill('75');
  await page.getByTestId('count-in').click();
  await page.getByTestId('metronome').click();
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
  await expect(page.getByTestId('mute-drums')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('drums-volume')).toHaveValue('40');
  await expect(page.getByTestId('band-volume')).toHaveValue('60');
  await expect(page.getByTestId('kit-sound')).toHaveValue('jazz');
  await expect(page.getByTestId('kit-sound')).toHaveAttribute('data-loaded', 'jazz');
  // The loop and the file belong to the visit, not the device.
  await expect(page.getByTestId('file-name')).toHaveText('Kitlight demo groove');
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
    'kitlight.practice.v1': JSON.stringify({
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
    ['button', 'Play', 'play-button'],
    ['button', 'Slower', 'slower'],
    ['slider', 'Speed', 'speed-slider'],
    ['button', 'Faster', 'faster'],
    ['button', 'Metronome click', 'metronome'],
    ['button', 'Loop', 'loop'],
    ['spinbutton', 'From bar', 'loop-from'],
    ['spinbutton', 'To bar', 'loop-to'],
    ['button', 'Count-in, one bar', 'count-in'],
    ['button', 'Mute drums', 'mute-drums'],
    ['combobox', 'Kit sound', 'kit-sound'],
    ['slider', 'Drums volume', 'drums-volume'],
    ['slider', 'Band volume', 'band-volume'],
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
    ['.brand', '.file-name', '.track-picker span', 'select', '.button', '.clock', '.bar-readout', '.speed-value', '.field span', 'input[type=number]', '.sound-status'],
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
