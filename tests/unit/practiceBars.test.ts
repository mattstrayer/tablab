import { describe, expect, it } from 'vitest';
import { barAfterStep, barNumberAtTick, barPlaceAtTick, clampBar, loopSpan, stepTick } from '../../src/practice/bars';
import { loadFixture, timelineOf } from './fixtures';

// A bar of 4/4 at alphaTab's 960 ticks per quarter note.
const BAR = 3840;

// demo-groove.gp: four bars of 4/4, each played once.
const DEMO = timelineOf(loadFixture('demo-groove.gp'));

// repeat-groove.gp: bars 2 and 3 inside repeat signs, then bars 4 and 5 repeated with bar 5 as the
// first ending and bar 6 as the second.
const REPEATS = timelineOf(loadFixture('repeat-groove.gp'));

describe('the timeline of repeat-groove.gp', () => {
  it('plays bars 1 2 3 2 3 4 5 4 6, a bar of 4/4 each', () => {
    expect(REPEATS).toEqual(
      [1, 2, 3, 2, 3, 4, 5, 4, 6].map((bar, pass) => ({ index: bar - 1, start: pass * BAR, end: (pass + 1) * BAR })),
    );
  });
});

// Task goal (4): the arrow keys move by bar, so the current bar must be known from the playback tick.
describe('barNumberAtTick', () => {
  it('numbers bars from 1 by where the tick falls', () => {
    expect(barNumberAtTick(DEMO, 0)).toBe(1);
    expect(barNumberAtTick(DEMO, BAR - 1)).toBe(1);
    expect(barNumberAtTick(DEMO, BAR)).toBe(2);
    expect(barNumberAtTick(DEMO, 3 * BAR)).toBe(4);
  });

  it('reads the last bar once the tick is past the end', () => {
    expect(barNumberAtTick(DEMO, 99999)).toBe(4);
  });

  it('names the score bar, not the pass, for a repeated bar', () => {
    expect(barNumberAtTick(REPEATS, 3 * BAR + 100)).toBe(2);
    expect(barNumberAtTick(REPEATS, 7 * BAR + 100)).toBe(4);
  });

  it('reads bar 1 when no score is loaded', () => {
    expect(barNumberAtTick([], 500)).toBe(1);
  });
});

// Drum tab task goal: the tab's cursor follows playback, so it needs the bar and the place in it for a playback tick.
describe('barPlaceAtTick', () => {
  it('gives the bar and the ticks since it began', () => {
    expect(barPlaceAtTick(DEMO, 0)).toEqual({ index: 0, tick: 0 });
    expect(barPlaceAtTick(DEMO, 4000)).toEqual({ index: 1, tick: 160 });
  });

  it('measures from the start of the pass that is playing in a repeated bar', () => {
    expect(barPlaceAtTick(REPEATS, 5000)).toEqual({ index: 1, tick: 1160 });
    expect(barPlaceAtTick(REPEATS, 3 * BAR + 1320)).toEqual({ index: 1, tick: 1320 });
  });

  it('stays at the end of the last bar once the tick is past it', () => {
    expect(barPlaceAtTick(DEMO, 99999)).toEqual({ index: 3, tick: 3840 });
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

// Bug fix: a loop over bars that a repeat sign plays twice took the first pass of its first bar and of
// its last bar, so a loop over bars 3 and 4 after a repeated bar 2 also played bar 2.
describe('loopSpan', () => {
  it('loops the pass of the first bar that leads to the last bar with no other bar between', () => {
    expect(loopSpan(REPEATS, { fromBar: 3, toBar: 4 })).toEqual({ start: 4 * BAR, end: 6 * BAR });
  });

  it('keeps a repeat that lies inside the range', () => {
    expect(loopSpan(REPEATS, { fromBar: 2, toBar: 4 })).toEqual({ start: 1 * BAR, end: 6 * BAR });
    expect(loopSpan(REPEATS, { fromBar: 4, toBar: 6 })).toEqual({ start: 5 * BAR, end: 9 * BAR });
  });

  it('loops from the first bar to the last when other bars always play between them', () => {
    expect(loopSpan(REPEATS, { fromBar: 5, toBar: 6 })).toEqual({ start: 6 * BAR, end: 9 * BAR });
  });
});

// Bug fix: the arrow keys went to the first pass of a repeated bar, so a step from the second pass of a
// repeat jumped back into the first.
describe('stepTick', () => {
  it('steps forward to the next pass of the bar', () => {
    expect(stepTick(REPEATS, 3 * BAR + 100, 3, 1)).toBe(4 * BAR);
  });

  it('steps back to the latest pass of the bar', () => {
    expect(stepTick(REPEATS, 4 * BAR + 100, 2, -1)).toBe(3 * BAR);
  });

  it('goes to the start of the pass playing when the step stays on its bar', () => {
    expect(stepTick(REPEATS, 5 * BAR + 100, 4, 1)).toBe(5 * BAR);
  });
});
