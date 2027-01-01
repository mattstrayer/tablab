import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const positionMs = (page: Page) => async () =>
  Number(await page.getByTestId('position').getAttribute('data-position-ms'));

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  return errors;
}

// Task goals (1), (2), (7): open a Guitar Pro file, see the drum track chosen by default, see playback advance.
// Task goal (1) also asks that nothing is sent to any server.
test('opens a Guitar Pro file with guitar and drums, shows the drums, and plays', async ({ page }) => {
  const errors = collectPageErrors(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(`${request.method()} ${request.url()}`));
  await page.goto('/');
  const ownOrigin = new URL(page.url()).origin;
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');

  await expect(page.getByTestId('file-name')).toHaveText('guitar-and-drums.gp');
  const picker = page.getByTestId('track-picker');
  await expect(picker.locator('option')).toHaveText(['Guitar', 'Drums']);
  await expect(picker).toHaveValue('1');

  // alphaTab prints each drawn track's short name beside its staff: "dr" is the drums, "gt" the guitar.
  const drawn = (shortName: string) => page.locator('.score-host text').filter({ hasText: new RegExp(`^${shortName}$`) });
  await expect(drawn('dr')).toHaveCount(1);
  await expect(drawn('gt')).toHaveCount(0);

  const play = page.getByTestId('play-button');
  await expect(play).toBeEnabled({ timeout: 30_000 });
  await play.click();

  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1500);

  await picker.selectOption('0');
  await expect(drawn('gt')).toHaveCount(1);
  await expect(drawn('dr')).toHaveCount(0);
  expect(errors).toEqual([]);

  const leaving = requests.filter((line) => {
    const [method, url] = line.split(' ');
    return method !== 'GET' || !url.startsWith(ownOrigin);
  });
  expect(leaving).toEqual([]);
});

// Task goal (1): a file can be dragged onto the page as well as picked.
test('opens a Guitar Pro file dropped onto the page', async ({ page }) => {
  await page.goto('/');
  const bytes = readFileSync('tests/fixtures/guitar-and-drums.gp').toString('base64');

  await page.evaluate(async (base64) => {
    const data = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([data], 'dropped.gp'));
    document.querySelector('.app')!.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }));
  }, bytes);

  await expect(page.getByTestId('file-name')).toHaveText('dropped.gp');
  await expect(page.getByTestId('track-picker')).toHaveValue('1');
});

// Task goals (3), (5): the demo groove plays with no file open; pause and click-to-seek work.
test('plays the demo groove, pauses, and seeks by clicking the notation', async ({ page }) => {
  const errors = collectPageErrors(page);
  await page.goto('/');
  await expect(page.getByTestId('file-name')).toHaveText('Kitlight demo groove');

  const play = page.getByTestId('play-button');
  await expect(play).toBeEnabled({ timeout: 30_000 });
  await play.click();
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1000);

  await play.click();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');
  const pausedAt = await positionMs(page)();

  // A click in the middle of the notation lands in a later bar than the pause point.
  const score = await page.locator('.score-host').boundingBox();
  await page.mouse.click(score!.x + 600, score!.y + 150);
  await expect.poll(positionMs(page)).toBeGreaterThan(pausedAt);
  expect(errors).toEqual([]);
});

// Task goal (6): an unreadable file shows a plain message and keeps the open tab.
test('shows a plain message for a file it cannot read, then opens a MusicXML file', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('this is not a tab file'),
  });

  await expect(page.getByTestId('message')).toHaveText(
    'Kitlight couldn\'t read “notes.txt”. Open a Guitar Pro file (.gp3, .gp4, .gp5, .gpx, .gp) or a MusicXML file.',
  );
  await expect(page.getByTestId('file-name')).toHaveText('Kitlight demo groove');

  await page.getByTestId('file-input').setInputFiles('tests/fixtures/drum-groove.musicxml');
  await expect(page.getByTestId('file-name')).toHaveText('drum-groove.musicxml');
  await expect(page.getByTestId('message')).toHaveCount(0);
});


// UI task: the message about a file that could not be read goes away when the visitor dismisses it, and gives
// the notation back its room.
test('the message about an unreadable file can be dismissed', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('bar')).toHaveText('Bar 1 / 4');
  const stageHeight = async () => (await page.getByTestId('score').boundingBox())!.height;
  const whole = await stageHeight();
  await page.getByTestId('file-input').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('this is not a tab file') });
  await expect(page.getByTestId('message')).toBeVisible();
  expect(await stageHeight()).toBeLessThan(whole);

  await page.getByRole('button', { name: 'Dismiss', exact: true }).click();
  await expect(page.getByTestId('message')).toHaveCount(0);
  expect(await stageHeight()).toBe(whole);
  await expect(page.getByTestId('file-name')).toHaveText('Kitlight demo groove');
});

// Task goal (4): fall back to the ScriptProcessor output when the worklet does not report ready.
test('falls back to the ScriptProcessor output when the audio worklet never reports ready', async ({ page }) => {
  await page.addInitScript(() => {
    // A worklet module that never finishes loading leaves the worklet output forever not ready.
    AudioWorklet.prototype.addModule = () => new Promise(() => {});
  });
  await page.goto('/');

  const status = page.getByTestId('sound-status');
  await expect(status).toHaveAttribute('data-audio-output', 'script-processor', { timeout: 20_000 });
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });

  await page.getByTestId('play-button').click();
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1000);
});

// Bug fixes: the fallback rebuilt the player and set the page back to the start of the file, which dropped
// the track, the bar and the loop the visitor had chosen while the sound loaded. Then the bar readout still
// showed Bar 1 for a moment as the rebuilt player started.
test.describe('the ScriptProcessor fallback', () => {
  // The service worker fetches the sound font itself, out of reach of page.route, which holds it back here.
  test.use({ serviceWorkers: 'block' });

  test('keeps the chosen track, bar and loop', async ({ page }) => {
    await page.addInitScript(() => {
      AudioWorklet.prototype.addModule = () => new Promise(() => {});
    });
    // The fallback comes a few seconds after the sound font arrives, so it is held back until the choices are made.
    let releaseSoundFont!: () => void;
    const choicesMade = new Promise<void>((resolve) => (releaseSoundFont = resolve));
    let soundFontHeld = false;
    await page.route('**/soundfont/default.sf3', async (route) => {
      soundFontHeld = true;
      await choicesMade;
      await route.continue();
    });
    await page.goto('/');
    await page.getByTestId('file-input').setInputFiles('tests/fixtures/guitar-and-drums.gp');
    await expect(page.getByTestId('file-name')).toHaveText('guitar-and-drums.gp');
    await page.getByTestId('track-picker').selectOption('0');
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    await page.keyboard.press('ArrowRight');
    await expect(page.getByTestId('bar')).toHaveText('Bar 2 / 2');
    await page.getByTestId('loop').click();
    await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => soundFontHeld).toBe(true);
    // guitar-and-drums.gp is two bars of 2.4 s.
    await expect(page.getByTestId('position')).toHaveText('0:02 / 0:04');
    await watchReadouts(page);
    releaseSoundFont();

    await expect(page.getByTestId('sound-status')).toHaveAttribute('data-audio-output', 'script-processor', { timeout: 20_000 });
    await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByTestId('track-picker')).toHaveValue('0');
    await expect(page.locator('.score-host text').filter({ hasText: /^gt$/ })).toHaveCount(1);
    await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('loop-from')).toHaveValue('1');
    await expect(page.getByTestId('loop-to')).toHaveValue('2');
    await expect(page.getByTestId('bar')).toHaveText('Bar 2 / 2');
    await expect.poll(positionMs(page)).toBe(2400);
    expect(await seenReadouts(page)).toEqual({ bars: ['Bar 2 / 2'], clocks: ['0:02 / 0:04'] });

    // The loop over both bars plays on from the end of bar 2 into bar 1, where with no loop playback would stop.
    await page.getByTestId('play-button').click();
    await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(4000);
    await expect.poll(positionMs(page), { timeout: 5000 }).toBeLessThan(1000);
    await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
  });
});

/** Starts recording each text the bar readout and the clock show, from the ones they show now. */
async function watchReadouts(page: Page): Promise<void> {
  await page.evaluate(() => {
    const seen = { bars: [] as string[], clocks: [] as string[] };
    (window as unknown as { __readouts: typeof seen }).__readouts = seen;
    const follow = (testId: string, texts: string[]) => {
      const element = document.querySelector(`[data-testid=${testId}]`)!;
      texts.push(element.textContent!);
      new MutationObserver(() => {
        if (texts[texts.length - 1] !== element.textContent) texts.push(element.textContent!);
      }).observe(element, { childList: true, characterData: true, subtree: true });
    };
    follow('bar', seen.bars);
    follow('position', seen.clocks);
  });
}

const seenReadouts = (page: Page) =>
  page.evaluate(() => (window as unknown as { __readouts: { bars: string[]; clocks: string[] } }).__readouts);

// Bug fix: alphaTab suspends the audio 250 ms after a pause, and Play pressed while the browser was still
// carrying out that suspend found the audio reading 'running', so no resume was sent; the suspend then went
// through and playback stood still with no sound (seen in Firefox). Here the audio reads 'running' for 2 s
// after each suspend, as a slow suspend would.
test('plays again when Play is pressed a moment after a pause', async ({ page }) => {
  await page.addInitScript(() => {
    const readState = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'state')!.get!;
    const suspending = new WeakSet<BaseAudioContext>();
    Object.defineProperty(BaseAudioContext.prototype, 'state', {
      configurable: true,
      get(this: BaseAudioContext) {
        return suspending.has(this) ? 'running' : readState.call(this);
      },
    });
    const suspend = AudioContext.prototype.suspend;
    AudioContext.prototype.suspend = function (this: AudioContext) {
      suspending.add(this);
      setTimeout(() => suspending.delete(this), 2000);
      return suspend.call(this);
    };
  });
  await page.goto('/');
  const play = page.getByTestId('play-button');
  await expect(play).toBeEnabled({ timeout: 30_000 });
  await play.click();
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1000);
  await play.click();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');
  // Play comes after alphaTab's 250 ms suspend point and well inside the 2 s the suspend reads 'running'.
  await page.waitForTimeout(600);

  const pausedAt = await positionMs(page)();
  await play.click();
  await expect.poll(positionMs(page), { timeout: 10_000 }).toBeGreaterThan(pausedAt + 1000);
});
