import { readFileSync } from 'node:fs';
import { importer, midi, Settings, synth } from '@coderline/alphatab';
import { expect, test, type Page } from '@playwright/test';
import { DEMO_GROOVE_TEX } from '../../src/demo/demoGroove';
import { KIT_SOUNDS } from '../../src/player/kitSounds';
import { installAudioMeter, peak, resetPeak } from './audioMeter';

// Kit sound request: free drum kit sounds with a couple of options, such as rock and jazz, that the player picks
// from, so the kit sounds natural rather than like MIDI. The demo groove, which plays with no file open, is drums
// only, so every sound these tests hear is the kit.
// More kit sounds request: more presets beside Rock and Jazz, metal among them: Metal, Studio and Brushes.

const positionMs = (page: Page) => async () =>
  Number(await page.getByTestId('position').getAttribute('data-position-ms'));

/** The kit sound files the page has fetched from the site, by file name. */
function watchKitFiles(page: Page): string[] {
  const fetched: string[] = [];
  page.on('response', (response) => {
    const match = /\/kits\/([^/]+\.sf3)$/.exec(new URL(response.url()).pathname);
    if (match && response.ok()) fetched.push(match[1]);
  });
  return fetched;
}

async function openApp(page: Page): Promise<void> {
  await installAudioMeter(page);
  await page.goto('/');
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
}

/**
 * The loudest sample of the demo groove as alphaTab renders it offline, with GeneralUser GS loaded and then the
 * kit's own file, as the page loads them. The page's player makes up the kit's gain on top.
 */
function renderedPeak(kitFile: string | null): number {
  const score = importer.ScoreLoader.loadAlphaTex(DEMO_GROOVE_TEX);
  const file = new midi.MidiFile();
  new midi.MidiFileGenerator(score, new Settings(), new midi.AlphaSynthMidiFileHandler(file)).generate();
  const exporter = new synth.AlphaSynthAudioExporter(new synth.AudioExportOptions());
  exporter.loadSoundFont(new Uint8Array(readFileSync('node_modules/@coderline/alphatab/dist/soundfont/default.sf3')));
  if (kitFile) exporter.loadSoundFont(new Uint8Array(readFileSync(`public/${kitFile}`)));
  exporter.loadMidiFile(file);
  let loudest = 0;
  for (let chunk = exporter.render(500); chunk; chunk = exporter.render(500)) {
    for (const sample of chunk.samples) loudest = Math.max(loudest, Math.abs(sample));
  }
  return loudest;
}

test('the kit sound starts on Rock and offers Jazz, Metal, Studio, Brushes and General MIDI, and only a picked kit is fetched', async ({ page }) => {
  const fetched = watchKitFiles(page);
  await openApp(page);
  const picker = page.getByRole('combobox', { name: 'Kit sound' });

  await expect(picker).toBeInViewport();
  await expect(picker.locator('option')).toHaveText(['Rock', 'Jazz', 'Metal', 'Studio', 'Brushes', 'General MIDI']);
  await expect(picker).toHaveValue('rock');
  await expect(picker).toHaveAttribute('data-loaded', 'rock');
  expect(fetched).toEqual(['rock.sf3']);

  await picker.selectOption({ label: 'General MIDI' });
  await expect(picker).toHaveAttribute('data-loaded', 'midi');
  expect(fetched).toEqual(['rock.sf3']);

  await picker.selectOption({ label: 'Jazz' });
  await expect(picker).toHaveAttribute('data-loaded', 'jazz');
  expect(fetched).toEqual(['rock.sf3', 'jazz.sf3']);

  await picker.selectOption({ label: 'Metal' });
  await expect(picker).toHaveAttribute('data-loaded', 'metal');
  expect(fetched).toEqual(['rock.sf3', 'jazz.sf3', 'metal.sf3']);
  await expect(page.getByTestId('message')).toHaveCount(0);
});

// The file each pick fetches, beside Rock's, which a first visit loads on arrival.
const PICKED_FILES: Record<(typeof KIT_SOUNDS)[number]['id'], string[]> = {
  rock: ['rock.sf3'],
  jazz: ['rock.sf3', 'jazz.sf3'],
  metal: ['rock.sf3', 'metal.sf3'],
  studio: ['rock.sf3', 'studio.sf3'],
  brushes: ['rock.sf3', 'brushes.sf3'],
  midi: ['rock.sf3'],
};

// What is heard shows a kit's recordings and its gain are both playing. Without its recordings the groove would
// peak 41% higher on Rock, 42% on Jazz and 56% on Metal, Studio and Brushes; without its gain it would peak 32%
// lower on Rock and 51% to 55% lower on the others. Studio and Brushes peak within 1% of each other and Rock
// within 5% of General MIDI, so the file the page fetched is what tells those apart.
for (const kit of KIT_SOUNDS) {
  test(`the drums play the ${kit.label} kit sound once it is picked`, async ({ page }) => {
    const fetched = watchKitFiles(page);
    await openApp(page);
    const picker = page.getByTestId('kit-sound');
    await picker.selectOption(kit.id);
    await expect(picker).toHaveAttribute('data-loaded', kit.id);
    expect(fetched).toEqual(PICKED_FILES[kit.id]);

    await resetPeak(page);
    await page.getByTestId('play-button').click();
    await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
    // The groove lasts 10.43 s and stops at its end.
    await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false', { timeout: 30_000 });

    const expected = renderedPeak(kit.file) * kit.gain;
    const heard = await peak(page)();
    expect(heard).toBeGreaterThan(expected * 0.9);
    expect(heard).toBeLessThan(expected * 1.1);
  });
}

// Double-kick request: switching kits reloads the playback keys without moving the playhead.
test('switching between Rock and General MIDI keeps the two-kick score at its loop and position', async ({ page }) => {
  await openApp(page);
  await page.getByTestId('file-input').setInputFiles('tests/fixtures/big-kit.gp');
  await expect(page.getByTestId('file-name')).toHaveText('big-kit.gp');
  const picker = page.getByTestId('kit-sound');
  await expect(picker).toHaveAttribute('data-loaded', 'rock');
  const loop = page.getByTestId('loop');
  await loop.click();
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  for (let bar = 1; bar < 5; bar++) await page.keyboard.press('ArrowRight');
  // Four 4/4 bars at 100 bpm put the playhead at 9.6 seconds.
  await expect.poll(positionMs(page)).toBe(9600);

  for (const kit of ['midi', 'rock']) {
    await picker.selectOption(kit);
    await expect(picker).toHaveAttribute('data-loaded', kit);
    await expect(loop).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(positionMs(page)).toBe(9600);
  }
});

// alphaTab pauses a playing song when it is given a new sound font, which a pick would otherwise leave paused.
test('a kit sound picked while the song plays takes over without stopping it', async ({ page }) => {
  await openApp(page);
  const picker = page.getByTestId('kit-sound');
  await page.getByTestId('loop').click();
  await page.getByTestId('play-button').click();
  await expect.poll(positionMs(page), { timeout: 20_000 }).toBeGreaterThan(1000);

  await picker.selectOption({ label: 'Jazz' });
  await expect(picker).toHaveAttribute('data-loaded', 'jazz');
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
  await resetPeak(page);
  const from = await positionMs(page)();
  // The loop is the whole groove, 10.43 s, so a position 1.5 s on is the song still moving, not a loop starting over.
  await expect.poll(async () => ((await positionMs(page)()) - from + 10_430) % 10_430, { timeout: 20_000 }).toBeGreaterThan(1500);
  expect(await peak(page)()).toBeGreaterThan(0.01);
  await expect(page.getByTestId('play-button')).toHaveText('Pause');
});
