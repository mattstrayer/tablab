import { describe, expect, it } from 'vitest';
import { barFraction, fractionOf, loopBand } from '../../src/practice/sliders';

// UI task: every slider draws its filled part up to its thumb, so the fill needs the thumb's place from 0 to 1.
describe('fractionOf', () => {
  it('is 0 at the low end, 1 at the high end and in proportion between', () => {
    expect(fractionOf(25, 25, 125)).toBe(0);
    expect(fractionOf(100, 25, 125)).toBe(0.75);
    expect(fractionOf(125, 25, 125)).toBe(1);
  });

  it('stays inside 0 to 1 for a value outside the range, and is 0 for a range with no length', () => {
    expect(fractionOf(-10, 0, 100)).toBe(0);
    expect(fractionOf(140, 0, 100)).toBe(1);
    expect(fractionOf(1, 1, 1)).toBe(0);
  });
});

// UI task: the bar slider along the top of the transport shows the playing bar and moves playback to a picked one.
describe('barFraction', () => {
  it('rests at the start for the first bar and at the end for the last', () => {
    expect(barFraction(1, 17)).toBe(0);
    expect(barFraction(9, 17)).toBe(0.5);
    expect(barFraction(17, 17)).toBe(1);
  });

  it('keeps a bar outside the score at its nearest end, and a one-bar or unopened score at the start', () => {
    expect(barFraction(0, 4)).toBe(0);
    expect(barFraction(9, 4)).toBe(1);
    expect(barFraction(1, 1)).toBe(0);
    expect(barFraction(1, 0)).toBe(0);
  });
});

// UI task: the looped bars are marked on the bar slider.
describe('loopBand', () => {
  it('runs from the first looped bar to the last', () => {
    expect(loopBand({ fromBar: 3, toBar: 6 }, 11)).toEqual({ from: 0.2, to: 0.5 });
    expect(loopBand({ fromBar: 1, toBar: 4 }, 4)).toEqual({ from: 0, to: 1 });
  });

  it('has no length for a loop of one bar', () => {
    expect(loopBand({ fromBar: 2, toBar: 2 }, 5)).toEqual({ from: 0.25, to: 0.25 });
  });
});
