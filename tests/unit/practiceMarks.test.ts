import { describe, expect, it } from 'vitest';
import { barTempos, playingTempo, sectionAtBar, sectionMarks, sectionNearPointer } from '../../src/practice/marks';
import { loadFixture } from './fixtures';

const bar = (automations: Array<[number, number]> = [], section: { marker: string; text: string } | null = null) => ({
  section,
  tempoAutomations: automations.map(([ratioPosition, value]) => ({ ratioPosition, value })),
});

describe('barTempos', () => {
  it('reads the tempo in force at the start of each bar from the file', () => {
    const score = loadFixture('sections-and-tempo.gp');
    expect(barTempos(score)).toEqual([92, 92, 120, 120, 80, 80]);
  });

  it('starts every bar at the first tempo when the file never changes it', () => {
    expect(barTempos({ tempo: 100, masterBars: [bar(), bar(), bar()] })).toEqual([100, 100, 100]);
  });

  it('takes a change at a bar start for that bar, and a change partway through for the bars after it', () => {
    const bars = [bar([[0, 90]]), bar([[0.5, 60]]), bar(), bar([[0, 75], [0.5, 50]]), bar()];
    expect(barTempos({ tempo: 120, masterBars: bars })).toEqual([90, 90, 60, 75, 50]);
  });
});

describe('playingTempo', () => {
  it('is the file tempo at full speed and the share of it the speed makes otherwise', () => {
    expect(playingTempo([92, 92], 1, 100)).toBe(92);
    expect(playingTempo([92, 92], 2, 75)).toBe(69);
    expect(playingTempo([100], 1, 105)).toBe(105);
    expect(playingTempo([92], 1, 25)).toBe(23);
  });

  it('follows the bar, and stays on the last known tempo past the last bar', () => {
    expect(playingTempo([92, 120, 80], 2, 100)).toBe(120);
    expect(playingTempo([92, 120, 80], 9, 50)).toBe(40);
  });

  it('is unknown before a file has bars', () => {
    expect(playingTempo([], 1, 100)).toBeNull();
    expect(playingTempo([0], 1, 100)).toBeNull();
  });
});

describe('sectionMarks', () => {
  it('lists the bars that start a section the file names', () => {
    const score = loadFixture('sections-and-tempo.gp');
    expect(sectionMarks(score.masterBars)).toEqual([
      { bar: 1, name: 'Intro' },
      { bar: 3, name: 'Verse' },
      { bar: 5, name: 'Chorus' },
    ]);
  });

  it('names a section by its text, or by its marker when it has no text, and skips one with neither', () => {
    const bars = [
      bar([], { marker: 'A', text: 'Verse' }),
      bar([], { marker: 'B', text: ' ' }),
      bar([], { marker: '', text: '' }),
      bar(),
    ];
    expect(sectionMarks(bars)).toEqual([
      { bar: 1, name: 'Verse' },
      { bar: 2, name: 'B' },
    ]);
  });
});

describe('sectionAtBar', () => {
  const marks = [
    { bar: 1, name: 'Intro' },
    { bar: 3, name: 'Verse' },
  ];

  it('is the last section that starts at or before the bar', () => {
    expect(sectionAtBar(marks, 1)?.name).toBe('Intro');
    expect(sectionAtBar(marks, 2)?.name).toBe('Intro');
    expect(sectionAtBar(marks, 3)?.name).toBe('Verse');
    expect(sectionAtBar(marks, 9)?.name).toBe('Verse');
  });

  it('is none before the first section', () => {
    expect(sectionAtBar([{ bar: 3, name: 'Verse' }], 2)).toBeNull();
    expect(sectionAtBar([], 1)).toBeNull();
  });
});

describe('sectionNearPointer', () => {
  // A 1014px slider with a 14px thumb over 11 bars: a bar is 100px further along than the one before it.
  const marks = [
    { bar: 1, name: 'Intro' },
    { bar: 6, name: 'Chorus' },
  ];
  const near = (x: number) => sectionNearPointer(marks, 11, x, 1014, 14, 8)?.name ?? null;

  it('finds the mark the pointer is over, counted from the centre of the thumb at that bar', () => {
    expect(near(7)).toBe('Intro');
    expect(near(14)).toBe('Intro');
    expect(near(507)).toBe('Chorus');
    expect(near(513)).toBe('Chorus');
  });

  it('finds nothing farther than the reach from a mark', () => {
    expect(near(200)).toBeNull();
    expect(near(516)).toBeNull();
  });
});
