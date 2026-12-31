import { expect, test, type Page } from '@playwright/test';
import { installAudioMeter, peak, resetPeak } from './audioMeter';
import { contrastReadings } from './contrast';
import { litCount, litNames, watchKitLights } from './kitLights';

const positionMs = (page: Page) => async () =>
  Number(await page.getByTestId('position').getAttribute('data-position-ms'));
const barText = (page: Page) => page.getByTestId('bar');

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

  await page.evaluate(() => {
    const bars: string[] = [document.querySelector('[data-testid=bar]')!.textContent!];
    (window as unknown as { __bars: string[] }).__bars = bars;
    new MutationObserver(() => {
      const text = document.querySelector('[data-testid=bar]')!.textContent!;
      if (bars[bars.length - 1] !== text) bars.push(text);
    }).observe(document.querySelector('[data-testid=bar]')!, { childList: true, characterData: true, subtree: true });
  });
  await page.getByTestId('play-button').click();

  // Bars 1 and 2 play twice over, which takes the loop through its end and back to its start.
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __bars: string[] }).__bars.length), { timeout: 30_000 })
    .toBeGreaterThanOrEqual(5);
  const seen = await page.evaluate(() => (window as unknown as { __bars: string[] }).__bars);
  expect(seen.slice(0, 5)).toEqual(['Bar 1 / 4', 'Bar 2 / 4', 'Bar 1 / 4', 'Bar 2 / 4', 'Bar 1 / 4']);
});

// Task goal (3): selecting bars on the notation sets the loop.
test('dragging across the notation selects the bars to loop', async ({ page }) => {
  await openApp(page);
  const score = (await page.locator('.score-host').boundingBox())!;
  // The staff of the demo groove: bar 2 starts about 40% across the first system and bar 3 about 60% across.
  const y = score.y + 120;
  await page.mouse.move(score.x + score.width * 0.4, y);
  await page.mouse.down();
  await page.mouse.move(score.x + score.width * 0.55, y, { steps: 8 });
  await page.mouse.up();

  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('loop-from')).toHaveValue('2');
  await expect(page.getByTestId('loop-to')).toHaveValue('3');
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

  test('the drums volume at zero silences the drums alone', async ({ page }) => {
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

  test('a file with no band has no band volume to set', async ({ page }) => {
    await openApp(page);
    await expect(page.getByTestId('band-volume')).toBeDisabled();
    await expect(page.getByTestId('drums-volume')).toBeEnabled();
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
test('keeps the practice settings between visits and stores no file', async ({ page }) => {
  await openApp(page, 'guitar-and-drums.gp');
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
  // The loop and the file belong to the visit, not the device.
  await expect(page.getByTestId('file-name')).toHaveText('Kitlight demo groove');
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'false');

  const stored = await page.evaluate(async () => ({
    local: Object.fromEntries(Object.entries(localStorage)),
    sessionKeys: Object.keys(sessionStorage),
    caches: 'caches' in window ? await caches.keys() : [],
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
    }),
  });
  expect(stored.sessionKeys).toEqual([]);
  expect(stored.caches).toEqual([]);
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

test('starts from the defaults when the saved settings are damaged', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kitlight.practice.v1', '{"speedPercent":900,"countIn":"yes"'));
  await openApp(page);
  await expect(page.getByTestId('speed-value')).toHaveText('100%');
  await expect(page.getByTestId('count-in')).toHaveAttribute('aria-pressed', 'false');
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
    ['.brand', '.file-name', '.track-picker span', 'select', '.button', '.clock', '.bar-readout', '.speed-value', '.field span', 'input[type=number]', '.sound-status', '.kit-other-title'],
    [],
  );
  const outlines = await contrastReadings(page, [], ['.button', 'select', 'input[type=number]']);

  expect(text.length).toBeGreaterThan(15);
  expect(text.filter((reading) => reading.ratio < 4.5)).toEqual([]);
  expect(outlines.length).toBeGreaterThan(8);
  expect(outlines.filter((reading) => reading.ratio < 3)).toEqual([]);
});

test('lights keep following the kit while the speed is lowered', async ({ page }) => {
  await openApp(page);
  await page.getByTestId('speed-slider').fill('50');
  await watchKitLights(page);
  await page.getByTestId('play-button').click();
  await expect.poll(litCount(page), { timeout: 30_000 }).toBeGreaterThan(3);
});
