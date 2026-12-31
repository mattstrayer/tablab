import { describe, expect, it } from 'vitest';
import { barAfterStep, barNumberAtTick, barPlaceAtTick, clampBar, type BarSpan } from '../../src/practice/bars';

// Four bars of 4/4 at alphaTab's 960 ticks per quarter note.
const FOUR_BARS: BarSpan[] = [0, 1, 2, 3].map((index) => ({ index, start: index * 3840, end: (index + 1) * 3840 }));

// A two-bar score whose second bar is repeated: bar 2 plays twice before the end.
const REPEATED: BarSpan[] = [
  { index: 0, start: 0, end: 3840 },
  { index: 1, start: 3840, end: 7680 },
  { index: 1, start: 7680, end: 11520 },
];

// Task goal (4): the arrow keys move by bar, so the current bar must be known from the playback tick.
describe('barNumberAtTick', () => {
  it('numbers bars from 1 by where the tick falls', () => {
    expect(barNumberAtTick(FOUR_BARS, 0)).toBe(1);
    expect(barNumberAtTick(FOUR_BARS, 3839)).toBe(1);
    expect(barNumberAtTick(FOUR_BARS, 3840)).toBe(2);
    expect(barNumberAtTick(FOUR_BARS, 11520)).toBe(4);
  });

  it('reads the last bar once the tick is past the end', () => {
    expect(barNumberAtTick(FOUR_BARS, 99999)).toBe(4);
  });

  it('names the score bar, not the pass, for a repeated bar', () => {
    expect(barNumberAtTick(REPEATED, 9000)).toBe(2);
  });

  it('reads bar 1 when no score is loaded', () => {
    expect(barNumberAtTick([], 500)).toBe(1);
  });
});

// Drum tab task goal: the tab's cursor follows playback, so it needs the bar and the place in it for a playback tick.
describe('barPlaceAtTick', () => {
  it('gives the bar and the ticks since it began', () => {
    expect(barPlaceAtTick(FOUR_BARS, 0)).toEqual({ index: 0, tick: 0 });
    expect(barPlaceAtTick(FOUR_BARS, 4000)).toEqual({ index: 1, tick: 160 });
  });

  it('measures from the start of the pass that is playing in a repeated bar', () => {
    expect(barPlaceAtTick(REPEATED, 5000)).toEqual({ index: 1, tick: 1160 });
    expect(barPlaceAtTick(REPEATED, 9000)).toEqual({ index: 1, tick: 1320 });
  });

  it('stays at the end of the last bar once the tick is past it', () => {
    expect(barPlaceAtTick(FOUR_BARS, 99999)).toEqual({ index: 3, tick: 3840 });
  });

  it('has no place when no score is loaded', () => {
    expect(barPlaceAtTick([], 500)).toBeNull();
  });
});

describe('barAfterStep', () => {
  it('moves one bar and stops at the first and last bar', () => {
    expect(barAfterStep(2, 1, 4, null)).toBe(3);
    expect(barAfterStep(2, -1, 4, null)).toBe(1);
    expect(barAfterStep(1, -1, 4, null)).toBe(1);
    expect(barAfterStep(4, 1, 4, null)).toBe(4);
  });

  // Task goal (3): a loop over bars 2 to 3 is not left by a stray arrow key.
  it('stays inside a loop', () => {
    const loop = { fromBar: 2, toBar: 3 };
    expect(barAfterStep(3, 1, 4, loop)).toBe(3);
    expect(barAfterStep(2, -1, 4, loop)).toBe(2);
    expect(barAfterStep(2, 1, 4, loop)).toBe(3);
  });
});

describe('clampBar', () => {
  it('keeps a typed bar number inside the score', () => {
    expect(clampBar(0, 8)).toBe(1);
    expect(clampBar(12, 8)).toBe(8);
    expect(clampBar(3.4, 8)).toBe(3);
    expect(clampBar(5, 0)).toBe(1);
  });
});
