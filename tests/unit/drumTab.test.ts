import { describe, expect, it } from 'vitest';
import { importer, midi, type model } from '@coderline/alphatab';
import { DEMO_GROOVE_TEX } from '../../src/demo/demoGroove';
import { drumTabOf, type DrumTab } from '../../src/tab/drumTab';
import { articulationNames } from '../../src/player/tracks';
import { loadFixture, midiFileOf } from './fixtures';

/**
 * One bar of the tab as drummers type it, one slot per `slotTicks`: `HH -x-x-x-x`. A slot holds a hit's
 * mark after what is written small before it, if anything: `SD f>@`.
 */
function typed(tab: DrumTab, barIndex: number, slotTicks: number): string[] {
  const bar = tab.bars[barIndex];
  return tab.lines.map((line, lineIndex) => {
    const cells = Array.from({ length: bar.ticks / slotTicks }, () => '-');
    for (const column of bar.columns) {
      if (column.tick % slotTicks !== 0) throw new Error(`a hit at tick ${column.tick} falls between slots of ${slotTicks}`);
      for (const hit of column.hits) if (hit.line === lineIndex) cells[column.tick / slotTicks] = `${hit.lead}${hit.mark}`;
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
  // The General MIDI keys the file plays, by the line drum tabs give them. The file plays two rack
  // toms (47 and 45) and two floor toms (43 and 41), numbered high to low as its drummer counts them.
  const LINE_OF_KEY: Record<number, string> = {
    35: 'BD',
    38: 'SD',
    41: 'F2',
    43: 'F1',
    45: 'T2',
    46: 'HH',
    47: 'T1',
    49: 'C1',
    52: 'CH',
    57: 'C2',
  };

  // Asked for: more toms for larger kits, so each floor tom has a line of its own.
  it('tells its two crashes and its two floor toms apart and lists the lines in drum tab order', () => {
    expect(tab.lines.map((line) => line.code)).toEqual(['CH', 'C1', 'C2', 'HH', 'SD', 'T1', 'T2', 'F1', 'F2', 'BD']);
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

  // Asked for: full coverage of tab notation, so a choked cymbal is written # as drum tabs write it.
  it('writes its bell b, its middle and edge x and its choke #', () => {
    // Written in the sample: bar 1 middle x5, bell, middle, edge and bar 2 bell, middle x5, a quarter-note choke.
    expect(typed(tab, 0, 480)).toEqual(['RD xxxxxbxx', 'SD --o---o-', 'BD o---o---']);
    expect(typed(tab, 1, 480)).toEqual(['RD bxxxxx#-', 'SD --o---o-', 'BD o---o---']);
  });
});

// Task goal: a percussion sound the kit has no piece for still gets a line, as the kit's "other" strip names it.
describe("the drum tab of alphaTab's Percussion.gp sample", () => {
  const score = loadFixture('Percussion.gp');

  it('gives the cabasa of its first track a line named for it', () => {
    const tab = tabOf(score, 0);
    expect(tab.lines).toEqual([{ id: 'other:Cabasa', code: 'Cabasa', name: 'Cabasa' }]);
    expect(tab.bars.flatMap((bar) => bar.columns.flatMap((column) => column.hits))).toHaveLength(4);
  });

  // Asked for: full coverage of what a tab can name. Both maracas play key 70 and each has its line.
  it('gives each maraca of its second track a line of its own', () => {
    expect(tabOf(score, 1).lines.map((line) => line.code)).toEqual(['Left maraca', 'Right maraca']);
  });

  // Asked for: other pieces a larger kit holds. The cowbell is a piece of the kit, so its line has a short name.
  it('gives the cowbell of its third track the line of the kit\'s cowbell', () => {
    const tab = tabOf(score, 2);
    expect(tab.lines).toEqual([{ id: 'cowbell', code: 'CB', name: 'Cowbell' }]);
    expect(tab.bars.flatMap((bar) => bar.columns.flatMap((column) => column.hits))).toHaveLength(6);
  });
});

// Asked for: larger kits, with full coverage of tab notation. The big kit sample plays two kicks,
// six toms, two crashes, splash, china, both rides, cowbell and tambourine, with every stroke the
// kit tells apart, and a bar of hand percussion.
describe('the drum tab of the Kitlight big kit sample', () => {
  const tab = tabOf(loadFixture('big-kit.gp'));
  /** The lines of a bar that have a hit in it. */
  const played = (barIndex: number, slotTicks: number) => typed(tab, barIndex, slotTicks).filter((line) => /[^-]/.test(line.slice(line.lastIndexOf(' ') + 1)));

  it('has a line for each piece, numbered within its kind, then one for each sound the kit has no piece for', () => {
    expect(tab.lines.map((line) => line.code)).toEqual([
      ...['CH', 'SP', 'C1', 'C2', 'R1', 'R2', 'HH', 'TB', 'CB', 'SD', 'T1', 'T2', 'T3', 'T4', 'F1', 'F2', 'B1', 'B2', 'HF'],
      ...['Cabasa', 'Claves', 'Hand clap', 'High conga', 'High wood block', 'Low conga', 'Triangle', 'Vibraslap'],
    ]);
  });

  it('writes a half-open hi-hat ø and a rim shot @, with the second kick on its own line', () => {
    expect(played(0, 480)).toEqual(['C1 x-------', 'HH -xxøxxo-', 'SD --o---@-', 'B1 o--o-o--', 'B2 -o--o---', 'HF -------x']);
  });

  it('writes each stroke of the two rides on its own line, a choke #', () => {
    expect(played(1, 480)).toEqual(['R1 xxbxxxb#', 'SD --x---o-', 'B1 o---o---', 'B2 -----o--']);
    expect(played(2, 480)).toEqual(['R2 x-b-x-x#', 'TB ---x----', 'CB -x---x--', 'SD --o---o-', 'B1 o---o---']);
  });

  it('gives each of the six toms its own line in a roll down the kit', () => {
    expect(played(3, 240)).toEqual([
      'CH --------------x-',
      'SP ------------x---',
      'T1 oo--------------',
      'T2 --oo------------',
      'T3 ----oo----------',
      'T4 ------oo--------',
      'F1 --------oo------',
      'F2 ----------oo----',
      'B1 ------------o---',
      'B2 --------------o-',
    ]);
  });

  it('writes a choked crash, splash and china # after each is struck', () => {
    expect(played(4, 960)).toEqual(['C1 --x#', 'C2 x#--', 'B1 o---', 'B2 --o-']);
    expect(played(5, 960)).toEqual(['CH --x#', 'SP x#--', 'B1 o---', 'B2 --o-']);
  });

  it('writes each sound the kit has no piece for on the line named for it', () => {
    expect(played(6, 480)).toEqual([
      'Cabasa x-------',
      'Claves ---x----',
      'Hand clap -x------',
      'High conga ----x---',
      'High wood block -------x',
      'Low conga -----x--',
      'Triangle --x-----',
      'Vibraslap ------x-',
    ]);
  });
});

// Review finding: alphaTab reads the ride bell of a Guitar Pro 6 file as Ride Cymbal 2's bell, and the
// tab gave a file with one ride two ride lines.
describe('the drum tab of the Kitlight Guitar Pro 6 ride sample', () => {
  const tab = tabOf(loadFixture('ride-groove-gp6.gpx'));

  it('writes the ride on one line, its bell b', () => {
    // Written in the sample: bar 1 the bell on the beats, bar 2 the bell between them and the edge on beat 4.
    expect(typed(tab, 0, 480)).toEqual(['RD bxbxbxbx', 'SD --o---o-', 'BD o---oo--']);
    expect(typed(tab, 1, 480)).toEqual(['RD xbxbxbxb', 'SD --o---o-', 'BD o---o---']);
  });
});

// Asked for: full coverage of tab notation. A drag and a roll are written d and r as drum tabs write them.
describe('the drum tab of the Kitlight rudiments sample', () => {
  const tab = tabOf(loadFixture('rudiments.gp'));

  it('writes a plain hit o, a flam f, a drag d and a roll r', () => {
    // Written in the sample, in quarter notes: a snare hit, one with one grace note before it, one with two, and a roll.
    expect(typed(tab, 0, 960)).toEqual(['CC ----', 'SD ofdr']);
  });

  it('writes a roll on a cymbal r too', () => {
    // Bar 2: a crash rolled for a half note, then a half rest.
    expect(typed(tab, 1, 1920)).toEqual(['CC r-', 'SD --']);
  });
});

// Task goal: the tab showed no accent on a rim shot, choke, half-open hi-hat, pedal, ghost note, flam, drag
// or roll, and marked no grace note before a stroke other than a drum hit.
describe('the drum tab of the Kitlight accents sample', () => {
  const tab = tabOf(loadFixture('accents.gp'));

  it('writes an accented half-open hi-hat, cross-stick, hi-hat pedal and ghost note in capitals, and > before an accented rim shot and choke', () => {
    // Written in the sample, in eighth notes: an accented half-open hi-hat with the kick, an unaccented one, then
    // an accented rim shot, cross-stick and pedal, a plain crash, its accented choke and an accented ghost note.
    expect(typed(tab, 0, 480)).toEqual([
      'CC -----x>#-',
      'RD --------',
      'HH Øø------',
      'SD -->@X---G',
      'BD o-------',
      'HF ----X---',
    ]);
  });

  it('writes an accented flam, drag and roll in capitals', () => {
    // Bar 2, in quarter notes: an accented flam, drag and roll on the snare and an accented roll on the crash.
    expect(typed(tab, 1, 960)).toEqual(['CC ---R', 'RD ----', 'HH ----', 'SD FDR-', 'BD ----', 'HF ----']);
  });

  it('writes grace notes before a rim shot, crash, open hi-hat and ride bell as f or d before the stroke they lead into', () => {
    // Bar 3: one grace note before a rim shot and before a crash, two before an open hi-hat, one before a ride bell.
    expect(typed(tab, 2, 960)).toEqual(['CC -fx--', 'RD ---fb', 'HH --do-', 'SD f@---', 'BD ----', 'HF ----']);
  });

  it('writes a grace note before a roll, and a grace note and an accent before a rim shot, grace first', () => {
    // Bar 4: a grace note before a roll, a grace note before an accented rim shot, an accented crash with the kick.
    // The snare's first two slots are `fr` and `f>@`.
    expect(typed(tab, 3, 960)).toEqual(['CC --X-', 'RD ----', 'HH ----', 'SD frf>@--', 'BD --o-', 'HF ----']);
  });
});

// Task goal: the tab showed no accent on a roll. Guitar Pro 7 files keep no buzz roll, so this one is alphaTex.
describe('an accented buzz roll', () => {
  const tab = tabOf(
    importer.ScoreLoader.loadAlphaTex(`
\\track ("Drums" "dr")
\\instrument percussion
\\articulation defaults
\\ts (4 4)
:4 snarehit{ac tp (3 buzzroll)} snarehit{tp (3 buzzroll)} r r |
`),
  );

  it('is written Z, and an unaccented one z', () => {
    expect(typed(tab, 0, 960)).toEqual(['SD Zz--']);
  });
});

// Asked for: full coverage of tab notation, and a review finding: cue notes, which are read but not
// played, had tab lines and marks of their own.
describe('the drum tab of the Kitlight MusicXML chart sample', () => {
  const tab = tabOf(loadFixture('drum-chart.musicxml'));

  it('writes the buzz roll that ends bar 1 z', () => {
    expect(typed(tab, 0, 960)).toEqual(['HH xxx-', 'SD -o-z', 'BD o-o-']);
  });

  it('has no line and no mark for the cowbell cue notes of bar 2', () => {
    expect(typed(tab, 1, 960)).toEqual(['HH ----', 'SD ----', 'BD ----']);
  });
});
