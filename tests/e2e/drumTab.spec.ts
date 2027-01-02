import { expect, test, type Locator, type Page } from '@playwright/test';
import { barPoint } from './tabBars';

// Task goal: alphaTab 1.10 draws a percussion track as notation only, so Tablab draws a drum tab view
// beside it that follows playback.

type Box = { x: number; y: number; width: number; height: number };

async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('element has no box');
  return box;
}

const tab = (page: Page) => page.getByTestId('drum-tab');
const scroller = (page: Page) => tab(page).locator('.drum-tab-scroll');
const cursor = (page: Page) => page.getByTestId('tab-cursor');
const cursorX = (page: Page) => async () => (await boxOf(cursor(page))).x;
const lineCodes = (page: Page) => page.getByTestId('tab-line').allTextContents();
const scrollLeft = (page: Page) => scroller(page).evaluate((view) => view.scrollLeft);
const positionMs = async (page: Page) => Number(await page.getByTestId('position').getAttribute('data-position-ms'));

/** Whether `locator` lies wholly in the part of the tab in view, clear of the line names. */
async function shownInTab(page: Page, locator: Locator): Promise<boolean> {
  const view = await boxOf(scroller(page));
  const names = await boxOf(tab(page).locator('.drum-tab-labels'));
  const box = await boxOf(locator);
  return box.x >= names.x + names.width - 1 && box.x + box.width <= view.x + view.width;
}

async function waitForSound(page: Page): Promise<void> {
  await expect(page.getByTestId('play-button')).toBeEnabled({ timeout: 30_000 });
}

async function open(page: Page, fixture: string): Promise<void> {
  await page.goto('/');
  await page.getByTestId('file-input').setInputFiles(`tests/fixtures/${fixture}`);
  await expect(page.getByTestId('file-name')).toHaveText(fixture);
  await waitForSound(page);
}

// Task goal: the tab showed no accent on a rim shot or a choke, and no grace note before a stroke other than a drum hit.
test('writes the accent sign and grace notes small, just before the mark they belong to, on its line', async ({ page }) => {
  await open(page, 'accents.gp');
  const drawn = (testId: string, bar: number, tick: number, line: string) =>
    page.locator(`[data-testid="${testId}"][data-bar="${bar}"][data-tick="${tick}"][data-line="${line}"]`);
  // The letters' own cells: a box of the element also takes in the stroke that cuts the line around it, by an
  // amount that differs between browsers.
  const lettersOf = (text: Locator) =>
    text.evaluate((element) => {
      const letters = element as SVGTextElement;
      const [first, last] = [letters.getExtentOfChar(0), letters.getExtentOfChar(letters.getNumberOfChars() - 1)];
      return { x: first.x, y: first.y, width: last.x + last.width - first.x, height: first.height };
    });

  // Bar 1: an accented rim shot on the "and" of beat 2 and an accented crash choke on beat 4. Bar 3: a grace note
  // before the ride bell on beat 4. Bar 4: a grace note and an accent before the rim shot on beat 2.
  for (const [bar, tick, line, lead, mark] of [
    [1, 960, 'snare', '>', '@'],
    [1, 2880, 'crash1', '>', '#'],
    [3, 2880, 'ride', 'f', 'b'],
    [4, 960, 'snare', 'f>', '@'],
  ] as const) {
    const where = `${line} at bar ${bar} tick ${tick}`;
    await expect(drawn('tab-lead', bar, tick, line), where).toHaveText(lead);
    await expect(drawn('tab-mark', bar, tick, line), where).toHaveText(mark);
    const [before, after] = [await lettersOf(drawn('tab-lead', bar, tick, line)), await lettersOf(drawn('tab-mark', bar, tick, line))];
    expect(before.x + before.width, `${where}: the lead ends before its mark starts`).toBeLessThanOrEqual(after.x + 0.5);
    expect(after.x - (before.x + before.width), `${where}: and close to it`).toBeLessThan(4);
    expect(before.height, `${where}: smaller than its mark`).toBeLessThan(after.height);
    expect(Math.abs(before.y + before.height / 2 - (after.y + after.height / 2)), `${where}: on its line`).toBeLessThan(2);
  }
  // A plain drum hit's flam is the mark itself, with nothing before it.
  await expect(drawn('tab-mark', 2, 0, 'snare')).toHaveText('F');
  await expect(drawn('tab-lead', 2, 0, 'snare')).toHaveCount(0);
});

test('draws the demo groove as a drum tab beside the notation, a letter for every hit', async ({ page }) => {
  await page.goto('/');
  await expect(tab(page)).toBeVisible();

  expect(await lineCodes(page)).toEqual(['CC', 'HH', 'SD', 'T1', 'T2', 'FT', 'BD']);
  // The groove has 53 drum notes, no two of them on the same line at the same moment.
  await expect(page.getByTestId('tab-mark')).toHaveCount(53);

  // Each letter sits on its own line, and later hits of a bar are further right.
  const marks = await page.getByTestId('tab-mark').evaluateAll((elements) =>
    elements.map((element) => {
      const box = element.getBoundingClientRect();
      return { bar: Number(element.getAttribute('data-bar')), tick: Number(element.getAttribute('data-tick')), line: element.getAttribute('data-line')!, x: box.x + box.width / 2, y: box.y + box.height / 2 };
    }),
  );
  const lineY = new Map<string, number>();
  for (const label of await page.getByTestId('tab-line').evaluateAll((elements) =>
    elements.map((element) => ({ line: element.getAttribute('data-line')!, y: element.getBoundingClientRect().y + element.getBoundingClientRect().height / 2 })),
  )) {
    lineY.set(label.line, label.y);
  }
  for (const mark of marks) expect(Math.abs(mark.y - lineY.get(mark.line)!), `${mark.line} at bar ${mark.bar} tick ${mark.tick}`).toBeLessThan(3);
  const inTimeOrder = [...marks].sort((a, b) => a.bar - b.bar || a.tick - b.tick);
  for (let index = 1; index < inTimeOrder.length; index++) {
    const [before, after] = [inTimeOrder[index - 1], inTimeOrder[index]];
    if (after.bar !== before.bar || after.tick !== before.tick) expect(after.x, `bar ${after.bar} tick ${after.tick}`).toBeGreaterThan(before.x + 10);
  }

  const score = await boxOf(page.getByTestId('score'));
  const drawn = await boxOf(tab(page));
  expect(drawn.x, 'to the right of the notation').toBeGreaterThanOrEqual(score.x + score.width);
  expect(drawn.y).toBeCloseTo(score.y, 0);
  expect(drawn.height).toBeCloseTo(score.height, 0);
});

test('the cursor moves with playback, shades the playing bar, lights the hits under it and stops on pause', async ({ page }) => {
  await page.goto('/');
  await waitForSound(page);
  await expect(cursor(page)).toHaveAttribute('data-bar', '1');
  const start = await cursorX(page)();

  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');

  // The lit letters change with each beat; collect what lights over the first two bars.
  const lit = new Set<string>();
  await expect
    .poll(
      async () => {
        for (const line of await page.getByTestId('tab-lit-mark').evaluateAll((marks) => marks.map((mark) => mark.getAttribute('data-line')))) {
          lit.add(line!);
        }
        return [...lit].sort();
      },
      { timeout: 20_000, intervals: [50] },
    )
    .toEqual(expect.arrayContaining(['crash2', 'hihat', 'kick', 'snare']));

  await expect(cursor(page)).toHaveAttribute('data-bar', '2', { timeout: 20_000 });
  await expect(page.getByTestId('tab-playing-bar')).toHaveAttribute('data-bar', '2');
  await expect(page.getByTestId('bar')).toHaveText('Bar 2 of 4');
  expect(await cursorX(page)()).toBeGreaterThan(start);

  // The cursor glides between the player's position reports, which come about every 64 ms: over
  // 400 ms of frames it takes far more places than the six or seven the reports alone would give it.
  const places = await cursor(page).evaluate(
    (element) =>
      new Promise<number>((resolve) => {
        const seen = new Set<number>();
        const started = performance.now();
        const frame = (now: number) => {
          seen.add(Math.round(element.getBoundingClientRect().x * 10));
          if (now - started < 400) requestAnimationFrame(frame);
          else resolve(seen.size);
        };
        requestAnimationFrame(frame);
      }),
  );
  expect(places).toBeGreaterThan(12);

  await page.getByTestId('play-button').click();
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'false');
  await page.waitForTimeout(300);
  const paused = await cursorX(page)();
  await page.waitForTimeout(700);
  expect(await cursorX(page)()).toBe(paused);
});

test('a loop sends the cursor back to the first looped bar', async ({ page }) => {
  await page.goto('/');
  await waitForSound(page);
  await page.getByTestId('loop-from').fill('2');
  await page.getByTestId('loop-from').press('Enter');
  await page.getByTestId('loop-to').fill('2');
  await page.getByTestId('loop-to').press('Enter');
  await page.getByTestId('loop').click();
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');

  await page.getByTestId('play-button').click();
  await expect(cursor(page)).toHaveAttribute('data-bar', '2', { timeout: 20_000 });
  // Bar 2 lasts about 2.6 s at 92 BPM; within two passes the cursor's tick goes back to the start of the bar.
  const ticks: number[] = [];
  const bars = new Set<string>();
  await expect
    .poll(
      async () => {
        ticks.push(Number(await cursor(page).getAttribute('data-tick')));
        bars.add((await cursor(page).getAttribute('data-bar'))!);
        return ticks.some((tick, index) => index > 0 && tick < ticks[index - 1] - 1000);
      },
      { timeout: 20_000, intervals: [100] },
    )
    .toBe(true);
  expect([...bars]).toEqual(['2']);
});

test('moving to a later bar scrolls the tab to show it', async ({ page }) => {
  await open(page, 'Drums.gp5');
  expect(await scroller(page).evaluate((element) => element.scrollWidth > element.clientWidth * 2)).toBe(true);
  expect(await scrollLeft(page)).toBe(0);

  await page.locator('body').click({ position: { x: 5, y: 5 } });
  for (let step = 0; step < 11; step++) await page.keyboard.press('ArrowRight');
  await expect(page.getByTestId('bar')).toHaveText('Bar 12 of 17');
  await expect(cursor(page)).toHaveAttribute('data-bar', '12');

  // Settled once the smooth scroll is over: the playing bar lies in view, clear of the line names.
  await expect.poll(() => shownInTab(page, page.getByTestId('tab-playing-bar'))).toBe(true);
});

// Tab click task goal: clicking a bar in the drum tab moves playback there, as clicking the notation does.
async function clickBar(page: Page, bar: number): Promise<void> {
  const point = await barPoint(page, bar);
  await page.mouse.click(point.x, point.y);
}

test('clicking a bar in the tab moves playback to its start, paused or playing', async ({ page }) => {
  await page.goto('/');
  await waitForSound(page);

  await clickBar(page, 3);
  await expect(cursor(page)).toHaveAttribute('data-bar', '3');
  await expect(cursor(page)).toHaveAttribute('data-tick', '0');
  await expect(page.getByTestId('tab-playing-bar')).toHaveAttribute('data-bar', '3');
  await expect(page.getByTestId('bar')).toHaveText('Bar 3 of 4');
  // Bar 3 starts after two bars of 4/4 at the demo groove's 92 BPM: 8 × 60,000 / 92 ≈ 5,217 ms.
  expect(Math.abs((await positionMs(page)) - 5217)).toBeLessThan(30);

  // Play goes on from bar 3, never from bar 1.
  await page.getByTestId('play-button').click();
  const seen = new Set<string>();
  await expect
    .poll(
      async () => {
        const [bar, tick] = await cursor(page).evaluate((element) => [element.dataset.bar!, Number(element.dataset.tick)] as const);
        seen.add(bar);
        return bar === '3' && tick > 960;
      },
      { timeout: 10_000, intervals: [50] },
    )
    .toBe(true);
  expect([...seen]).toEqual(['3']);

  await clickBar(page, 2);
  await expect(cursor(page)).toHaveAttribute('data-bar', '2');
  await expect(page.getByTestId('bar')).toHaveText('Bar 2 of 4');
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
});

test('a click on a bar the tab has scrolled to moves playback to that bar', async ({ page }) => {
  await open(page, 'Drums.gp5');
  await scroller(page).evaluate((view) => {
    const bar = view.querySelector('.drum-tab-staff g[data-bar="13"]')!.getBoundingClientRect();
    view.scrollLeft += bar.left - view.getBoundingClientRect().left - 100;
  });
  expect(await scrollLeft(page)).toBeGreaterThan(0);

  await clickBar(page, 13);
  await expect(page.getByTestId('bar')).toHaveText('Bar 13 of 17');
  await expect(cursor(page)).toHaveAttribute('data-bar', '13');
  await expect(cursor(page)).toHaveAttribute('data-tick', '0');
});

// Follow hold task goal: while a song played, the tab scrolled back to the playing bar on every position report,
// so a bar scrolled out of the playing bar's view could not be clicked until playback paused. Seen with
// Drums.gp5: scrolled to the end while bar 2 played, the tab scrolled back within 1.5 s.
async function playToBar2(page: Page): Promise<void> {
  await open(page, 'Drums.gp5');
  await page.getByTestId('play-button').click();
  await expect(cursor(page)).toHaveAttribute('data-bar', '2', { timeout: 20_000 });
}

async function scrollToTheEnd(page: Page): Promise<void> {
  const view = await boxOf(scroller(page));
  await page.mouse.move(view.x + view.width / 2, view.y + view.height / 2);
  // The tab glides to bar 2 as the cursor enters it, and on a busy computer that glide can last long enough for
  // the wheel to come during it, which Chromium was seen to drop. A person turns the wheel again.
  await expect(async () => {
    await page.mouse.wheel(10_000, 0);
    await expect
      .poll(() => scroller(page).evaluate((element) => element.scrollWidth - element.clientWidth - element.scrollLeft), {
        timeout: 2000,
      })
      .toBeLessThan(1);
  }).toPass({ timeout: 15_000 });
}

async function playAndScrollToTheEndInBar2(page: Page): Promise<void> {
  await playToBar2(page);
  await scrollToTheEnd(page);
}

type Watched = { end: number; lowest: number };

/**
 * Has the page wait for the tab to be scrolled to its end and then for `playedMs` of playback, read from the
 * player's own position, keeping the least the tab was scrolled to in that time; the function returned reads
 * it once that much has played. The page keeps it because a busy computer can take half a second over each
 * step of a test, and the hold lasts 3 s from the scroll.
 */
async function watchFromTheEnd(page: Page, playedMs: number): Promise<() => Promise<Watched>> {
  await scroller(page).evaluate((view, playedMs) => {
    const position = document.querySelector<HTMLElement>('[data-testid="position"]')!;
    const played = () => Number(position.dataset.positionMs);
    (window as { tabWatch?: Promise<Watched> }).tabWatch = new Promise((resolve) => {
      let from: number | null = null;
      let end = 0;
      let lowest = Number.POSITIVE_INFINITY;
      const onScroll = () => {
        if (from === null) {
          if (view.scrollWidth - view.clientWidth - view.scrollLeft >= 1) return;
          from = played();
          end = view.scrollLeft;
        }
        lowest = Math.min(lowest, view.scrollLeft);
      };
      const reports = new MutationObserver(() => {
        if (from === null || played() - from < playedMs) return;
        reports.disconnect();
        view.removeEventListener('scroll', onScroll);
        resolve({ end, lowest: Math.min(lowest, view.scrollLeft) });
      });
      view.addEventListener('scroll', onScroll);
      reports.observe(position, { attributes: true, attributeFilter: ['data-position-ms'] });
    });
  }, playedMs);
  return () => page.evaluate(() => (window as { tabWatch?: Promise<Watched> }).tabWatch!);
}

test('scrolled by hand while a song plays, the tab stays put so a bar away from the playing one can be clicked', async ({ page }) => {
  await playToBar2(page);
  const watched = await watchFromTheEnd(page, 1500);
  await scrollToTheEnd(page);
  // Read while the tab is held at its end, so the click can follow the watch at once.
  const bar16 = await barPoint(page, 16);

  // Over the next 1.5 s of playback the tab stays at its end.
  const { end, lowest } = await watched();
  expect(lowest).toBeGreaterThanOrEqual(end - 1);

  await page.mouse.click(bar16.x, bar16.y);
  await expect(page.getByTestId('bar')).toHaveText('Bar 16 of 17');
  await expect(cursor(page)).toHaveAttribute('data-bar', '16');
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
});

/**
 * Whether the cursor would lie wholly in view with the tab at its end, as `shownInTab` reads it, from wherever the
 * tab is now: on a busy computer the hold can be over, and the tab on its way back, by the time this is read.
 */
const cursorShownAtTheEnd = (page: Page) =>
  scroller(page).evaluate((view) => {
    const toTheEnd = view.scrollWidth - view.clientWidth - view.scrollLeft;
    const box = view.getBoundingClientRect();
    const names = view.querySelector('.drum-tab-labels')!.getBoundingClientRect();
    const drawn = view.querySelector('[data-testid="tab-cursor"]')!.getBoundingClientRect();
    return drawn.left - toTheEnd >= names.right - 1 && drawn.right - toTheEnd <= box.right;
  });

// Return speed task goal: when the playing bar is far out of view during play, the tab returned to it at about
// 600 px a second, because each position report started its smooth scroll again before the last one ended.
test('a few seconds after a scroll by hand, the tab goes back to the playing bar promptly', async ({ page }) => {
  await playAndScrollToTheEndInBar2(page);
  const end = await scroller(page).evaluate((view) => view.scrollWidth - view.clientWidth);
  expect(await cursorShownAtTheEnd(page)).toBe(false);
  // With no click, the tab goes back to the cursor while the song plays on.
  await expect.poll(() => scrollLeft(page), { timeout: 20_000, intervals: [20] }).toBeLessThan(end - 1);
  const started = Date.now();
  await expect.poll(() => shownInTab(page, cursor(page)), { timeout: 20_000, intervals: [20] }).toBe(true);
  // From the end of Drums.gp5 back to bar 3 or 4 is about 3,600 px, which one smooth scroll covers in about
  // 1 s in Chromium and in under 0.5 s in Firefox and WebKit.
  expect(Date.now() - started).toBeLessThan(1500);
  await expect(page.getByTestId('position')).toHaveAttribute('data-playing', 'true');
});

test('with a loop set, a click on a bar outside it stays inside the loop and keeps it', async ({ page }) => {
  await page.goto('/');
  await waitForSound(page);
  await page.getByTestId('loop-from').fill('2');
  await page.getByTestId('loop-from').press('Enter');
  await page.getByTestId('loop-to').fill('3');
  await page.getByTestId('loop-to').press('Enter');
  await page.getByTestId('loop').click();
  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');

  await clickBar(page, 4);
  await expect(cursor(page)).toHaveAttribute('data-bar', '3');
  await expect(page.getByTestId('bar')).toHaveText('Bar 3 of 4');

  await clickBar(page, 1);
  await expect(cursor(page)).toHaveAttribute('data-bar', '2');
  await expect(page.getByTestId('bar')).toHaveText('Bar 2 of 4');

  await expect(page.getByTestId('loop')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('loop-from')).toHaveValue('2');
  await expect(page.getByTestId('loop-to')).toHaveValue('3');
});

test('shows the tab for the drum track only, as the kit does', async ({ page }) => {
  await open(page, 'guitar-and-drums.gp');
  const picker = page.getByTestId('track-picker');
  await expect(picker).toHaveValue('1');
  await expect(tab(page)).toBeVisible();

  await picker.selectOption('0');
  await expect(tab(page)).toHaveCount(0);
  // The notation takes the whole width back.
  const stage = await boxOf(page.locator('.stage'));
  expect((await boxOf(page.getByTestId('score'))).width).toBeGreaterThan(stage.width * 0.9);

  await picker.selectOption('1');
  await expect(tab(page)).toBeVisible();
});
