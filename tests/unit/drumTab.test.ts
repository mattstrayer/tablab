import { describe, expect, it } from 'vitest';
import { importer, midi, type model } from '@coderline/alphatab';
import { DEMO_GROOVE_TEX } from '../../src/demo/demoGroove';
import { drumTabOf, type DrumTab } from '../../src/tab/drumTab';
import { articulationNames } from '../../src/player/tracks';
import { loadFixture, midiFileOf } from './fixtures';

/** One bar of the tab as drummers type it, one character per `slotTicks`: `HH -x-x-x-x`. */
function typed(tab: DrumTab, barIndex: number, slotTicks: number): string[] {
  const bar = tab.bars[barIndex];
  return tab.lines.map((line, lineIndex) => {
    const cells = Array.from({ length: bar.ticks / slotTicks }, () => '-');
    for (const column of bar.columns) {
      if (column.tick % slotTicks !== 0) throw new Error(`a hit at tick ${column.tick} falls between slots of ${slotTicks}`);
      for (const hit of column.hits) if (hit.line === lineIndex) cells[column.tick / slotTicks] = hit.mark;
    }
    return `${line.code} ${cells.join('')}`;
  });
}

const tabOf = (score: model.Score, trackIndex = 0): DrumTab => {
  const track = score.tracks[trackIndex];
  return drumTabOf(track, score.masterBars, articulationNames(track));
};

// Task goal: a drum tab view of the percussion track, which alphaTab 1.10 does not draw.
describe('the drum tab of the demo groove', () => {
  const tab = tabOf(importer.ScoreLoader.loadAlphaTex(DEMO_GROOVE_TEX));

  it('has a line for each piece the groove plays, top to bottom as drum tabs list them', () => {
    expect(tab.lines.map((line) => line.code)).toEqual(['CC', 'HH', 'SD', 'T1', 'T2', 'FT', 'BD']);
    expect(tab.bars).toHaveLength(4);
  });

  it('marks each hit of the first bar in its eighth-note slot', () => {
    expect(typed(tab, 0, 480)).toEqual([
      'CC x-------',
      'HH -xxxxxxx',
      'SD --o---o-',
      'T1 --------',
      'T2 --------',
      'FT --------',
      'BD o---oo--',
    ]);
  });

  it('marks the open hi-hat that ends the second bar as o', () => {
    expect(typed(tab, 1, 480)[1]).toBe('HH xxxxxxxo');
  });

  it('places the sixteenth-note fill of the last bar', () => {
    expect(typed(tab, 3, 240)).toEqual([
      'CC ----------------',
      'HH x-x-x-x---------',
      'SD ----o---oo------',
      'T1 ----------oo----',
      'T2 ------------oo--',
      'FT --------------oo',
      'BD o---------------',
    ]);
  });

  it('counts four quarter-note beats in each bar of 4/4', () => {
    expect(tab.bars.map((bar) => [bar.beats, bar.beatTicks, bar.ticks])).toEqual([
      [4, 960, 3840],
      [4, 960, 3840],
      [4, 960, 3840],
      [4, 960, 3840],
    ]);
  });
});

// Task goal: the tab shows what the player plays. Drums.gp5 is alphaTab's own sample and has no repeats,
// so each note the player sounds is at its bar's start tick plus its place in the bar.
describe("the drum tab of alphaTab's Drums.gp5 sample", () => {
  const score = loadFixture('Drums.gp5');
  const tab = tabOf(score);
  // The General MIDI keys the file plays, by the line drum tabs give them.
  const LINE_OF_KEY: Record<number, string> = {
    35: 'BD',
    38: 'SD',
    41: 'FT',
    43: 'FT',
    45: 'T3',
    46: 'HH',
    47: 'T2',
    49: 'C1',
    52: 'CH',
    57: 'C2',
  };

  it('tells its two crashes apart and lists the lines in drum tab order', () => {
    expect(tab.lines.map((line) => line.code)).toEqual(['CH', 'C1', 'C2', 'HH', 'SD', 'T2', 'T3', 'FT', 'BD']);
  });

  it('has every hit the player sounds, in its bar, at its tick, on its line, and nothing else', () => {
    const played = new Set<string>();
    for (const event of midiFileOf(score).events) {
      if (event.type !== midi.MidiEventType.NoteOn) continue;
      const { noteKey, tick } = event as midi.NoteOnEvent;
      const bar = score.masterBars.find((masterBar) => tick >= masterBar.start && tick < masterBar.start + masterBar.calculateDuration())!;
      played.add(`bar ${bar.index + 1} tick ${tick - bar.start} ${LINE_OF_KEY[noteKey]}`);
    }
    const drawn = new Set<string>();
    for (const bar of tab.bars) {
      for (const column of bar.columns) {
        for (const hit of column.hits) drawn.add(`bar ${bar.index + 1} tick ${column.tick} ${tab.lines[hit.line].code}`);
      }
    }

    expect(drawn.size).toBeGreaterThan(150);
    expect([...drawn].sort()).toEqual([...played].sort());
  });

  it('writes its accented notes in capitals', () => {
    const marks = tab.bars.flatMap((bar) => bar.columns.flatMap((column) => column.hits.map((hit) => hit.mark)));
    // The file accents 63 of its notes: 3 with an accent and 60 with a heavy accent.
    expect(marks.filter((mark) => mark === 'O' || mark === 'X')).toHaveLength(63);
    expect(marks.filter((mark) => mark === 'o' || mark === 'x')).toHaveLength(marks.length - 63);
  });
});

// Task goal: drum tab marks for the ways a piece is played that the kit tells apart, written as drum tabs write them.
describe('the marks of one bar of a jazz groove', () => {
  const tab = tabOf(
    importer.ScoreLoader.loadAlphaTex(`
\\track ("Drums" "dr")
\\instrument percussion
\\articulation defaults
\\ts (4 4)
:8 (kickhit ridebell) (ridemiddle snaresidestick) (pedalhihathit ridemiddle) (ridemiddle snarehit{g})
(kickhit{ac} ridemiddle) :16 snarehit{gr} :8 snarehit ridemiddle (crashhighhit{hac} kickhit) |
`),
  );

  it('writes the ride bell b, a cross-stick x, a ghost note g, a flam f, accents in capitals and the hi-hat pedal on its own line', () => {
    expect(typed(tab, 0, 480)).toEqual([
      'CC -------X',
      'RD bxxxx-x-',
      'SD -x-g-f--',
      'BD o---O--o',
      'HF --x-----',
    ]);
  });
});

// Task goal: the tab shows what the player plays. A crash tied over the bar line sounds once, so it is written once.
describe('a crash tied over the bar line', () => {
  const tab = tabOf(
    importer.ScoreLoader.loadAlphaTex(`
\\track ("Drums" "dr")
\\instrument percussion
\\articulation defaults
\\ts (4 4)
:4 (kickhit crashhighhit) snarehit kickhit (snarehit crashhighhit) |
(kickhit crashhighhit{t}) snarehit kickhit snarehit |
`),
  );

  it('is marked where it is struck and not again where the tie ends', () => {
    expect(typed(tab, 0, 960)).toEqual(['CC x--x', 'SD -o-o', 'BD o-o-']);
    expect(typed(tab, 1, 960)).toEqual(['CC ----', 'SD -o-o', 'BD o-o-']);
  });
});

// Task goal: tab marks as the kit lights them. alphaTab's default kit plays all four Ride Cymbal 2 strokes on
// key 59, so the tab reads the stroke from the notation, as the kit does.
describe('the drum tab of the Kitlight Ride Cymbal 2 sample', () => {
  const tab = tabOf(loadFixture('ride-cymbal-2-groove.gp'));

  it('writes its bell b and its middle, edge and choke x', () => {
    // Written in the sample: bar 1 middle x5, bell, middle, edge and bar 2 bell, middle x5, a quarter-note choke.
    expect(typed(tab, 0, 480)).toEqual(['RD xxxxxbxx', 'SD --o---o-', 'BD o---o---']);
    expect(typed(tab, 1, 480)).toEqual(['RD bxxxxxx-', 'SD --o---o-', 'BD o---o---']);
  });
});

// Task goal: a percussion sound the kit has no piece for still gets a line, as the kit's "other" strip names it.
describe("the drum tab of alphaTab's Percussion.gp sample", () => {
  const score = loadFixture('Percussion.gp');

  it('gives the cowbell of its third track a line named for it', () => {
    const tab = tabOf(score, 2);
    expect(tab.lines).toEqual([{ id: 'other:56', code: 'Cowbell', name: 'Cowbell' }]);
    expect(tab.bars.flatMap((bar) => bar.columns.flatMap((column) => column.hits))).toHaveLength(6);
  });
});
