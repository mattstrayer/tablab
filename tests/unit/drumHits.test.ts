import { describe, expect, it } from 'vitest';
import { midi, Settings } from '@coderline/alphatab';
import { drumHits, lightsOfHit, lightsOfTrack, percussionNotesByTrack, playOneRideOnFirstRideKeys, tracedLightsByTrack, type TracedLights } from '../../src/kit/drumHits';
import type { KitLight, PieceId } from '../../src/kit/mapping';
import { articulationNames } from '../../src/player/tracks';
import { heardNoteOns, loadFixture, midiFileOf } from './fixtures';

const nameOf = (light: KitLight): string => (light.kind === 'piece' ? `${light.piece}:${light.state}` : `other:${light.name}`);

/** What the kit shows for a heard hit of a track, as the player works it out: each `piece:state` or `other:name`. */
const lightNames = (hit: midi.NoteOnEvent, traced?: TracedLights): string[] => lightsOfHit(hit, traced, new Map()).map(nameOf);

function litCounts(hits: midi.NoteOnEvent[], traced?: TracedLights): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const name of hits.flatMap((hit) => lightNames(hit, traced))) counts[name] = (counts[name] ?? 0) + 1;
  return counts;
}

/** The keys of a MIDI file's note-ons on General MIDI's two rides and ride bell, in the order they play. */
const rideKeysOf = (file: midi.MidiFile): number[] =>
  file.events.flatMap((event) => {
    const key = event.type === midi.MidiEventType.NoteOn ? (event as midi.NoteOnEvent).noteKey : 0;
    return [51, 53, 59].includes(key) ? [key] : [];
  });

function statesOf(piece: PieceId, hits: midi.NoteOnEvent[], traced: TracedLights | undefined): string[] {
  return hits
    .flatMap((hit) => lightsOfHit(hit, traced, new Map()))
    .flatMap((light) => (light.kind === 'piece' && light.piece === piece ? [light.state] : []));
}

// Task goals (2) and (7): each drum hit comes from a note-on event alphaTab reports, and the
// mapping is checked over alphaTab's own sample file Drums.gp5.
describe("the drum hits of alphaTab's Drums.gp5 sample", () => {
  const file = midiFileOf(loadFixture('Drums.gp5'));
  const notes = percussionNotesByTrack(file).get(0);

  it('plays one note-on per drum note, and the player also gets the matching note-off events', () => {
    expect(file.events.filter((event) => event.type === midi.MidiEventType.NoteOn)).toHaveLength(223);
    expect(file.events.filter((event) => event.type === midi.MidiEventType.NoteOff)).toHaveLength(223);
    expect(drumHits(file.events, notes)).toHaveLength(223);
  });

  it('lights only pieces of the kit, in the amounts the file plays them', () => {
    // Worked out from the file's drum notes: 35 kick x108, 38 snare x51, 46 open hi-hat x32,
    // 41 low floor tom x5, 43 high floor tom x7, 45 low tom x3, 47 low-mid tom x2, 49 left crash x1,
    // 57 right crash x10, 52 china x4.
    expect(litCounts(drumHits(heardNoteOns(file), notes))).toEqual({
      'kick:hit': 108,
      'snare:hit': 51,
      'hihat:open': 32,
      'floorLow:hit': 5,
      'floorHigh:hit': 7,
      'tomLow:hit': 3,
      'tomLowMid:hit': 2,
      'crash1:hit': 1,
      'crash2:hit': 10,
      'china:hit': 4,
    });
  });
});

// Task goal (6): the kit follows the selected percussion track and ignores the others.
describe("the three percussion tracks of alphaTab's Percussion.gp sample", () => {
  const score = loadFixture('Percussion.gp');
  const file = midiFileOf(score);
  const notesByTrack = percussionNotesByTrack(file);
  // The player reports all three tracks, which share channel 9, as the first of them.
  const heard = heardNoteOns(file);

  it('takes the notes each track plays from the file the player is given', () => {
    expect(score.tracks.map((track) => track.name)).toEqual(['Single Line', 'Two Lines', 'Three Lines']);

    // The tracks play a cabasa (69), maracas (70) and a cowbell (56) in quarter notes of 960 ticks:
    // all three through bar 1, and the cowbell two beats into bar 2.
    const bar1 = [0, 960, 1920, 2880];
    expect(notesByTrack).toEqual(
      new Map([
        [0, new Map([[69, new Set(bar1)]])],
        [1, new Map([[70, new Set(bar1)]])],
        [2, new Map([[56, new Set([...bar1, 3840, 4800])]])],
      ]),
    );
  });

  it('lights what the selected track plays and nothing from the other two', () => {
    const traced = tracedLightsByTrack(score, new Settings());
    expect(heard.every((event) => event.track === 0)).toBe(true);

    expect(litCounts(drumHits(heard, notesByTrack.get(0)), traced.get(0))).toEqual({ 'other:Cabasa': 4 });
    // Written in the file: the hit and the return of the left maraca and of the right one, all four on key 70.
    expect(litCounts(drumHits(heard, notesByTrack.get(1)), traced.get(1))).toEqual({ 'other:Left maraca': 2, 'other:Right maraca': 2 });
    expect(litCounts(drumHits(heard, notesByTrack.get(2)), traced.get(2))).toEqual({ 'cowbell:hit': 6 });
  });
});

describe('a track that is not percussion', () => {
  const file = midiFileOf(loadFixture('guitar-and-drums.gp'));
  const notesByTrack = percussionNotesByTrack(file);

  it('has no drum notes, so the guitar lights nothing', () => {
    expect(notesByTrack.has(0)).toBe(false);
    expect(drumHits(heardNoteOns(file), notesByTrack.get(0))).toEqual([]);
  });

  it('lights the drums of the same file', () => {
    expect(drumHits(heardNoteOns(file), notesByTrack.get(1))).toHaveLength(16);
  });
});

// Ride edge: alphaTab's default kit plays Ride (edge) on key 51, the key of Ride (middle), and the
// kit still lights the edge for it, without changing what the player plays.
describe('the ride of the Kitlight ride sample', () => {
  const score = loadFixture('ride-groove.gp');
  const file = midiFileOf(score);
  const heard = drumHits(heardNoteOns(file), percussionNotesByTrack(file).get(0));
  const traced = tracedLightsByTrack(score, new Settings()).get(0);

  it('lights the edge for each Ride (edge) note and the bow or bell for the others, in the order they play', () => {
    const rideStates = statesOf('ride', heard, traced);

    // Written in the sample: bar 1 rides edge, bow x4, bell, bow x2 and bar 2 edge, bow x4, bell,
    // bow, edge. Both play twice, then a simile bar plays bar 2 once more.
    const bar1 = ['edge', 'bow', 'bow', 'bow', 'bow', 'bell', 'bow', 'bow'];
    const bar2 = ['edge', 'bow', 'bow', 'bow', 'bow', 'bell', 'bow', 'edge'];
    expect(rideStates).toEqual([...bar1, ...bar2, ...bar1, ...bar2, ...bar2]);
  });

  it('leaves the score playing the keys it played before it was traced', () => {
    const keysOf = (played: midi.MidiFile) =>
      played.events.filter((event) => event.type === midi.MidiEventType.NoteOn).map((event) => (event as midi.NoteOnEvent).noteKey);

    expect(keysOf(midiFileOf(score))).toEqual(keysOf(file));
  });
});

// Ride Cymbal 2: alphaTab's default kit plays all four Ride Cymbal 2 articulations on key 59, and
// the kit still lights each as the stroke it is written as.
// Asked for: more cymbals for larger kits, so Ride Cymbal 2 is a second ride with its own choke.
// Big kit sounds: the recorded kits play key 59 on the left, where the kit draws a second ride, so a track whose
// only ride is Ride Cymbal 2 plays and lights it as its one ride, on the right. The player moves it before it
// generates the MIDI file it plays, as `playOneRideOnFirstRideKeys` does here.
describe('the ride of the Kitlight Ride Cymbal 2 sample', () => {
  const score = loadFixture('ride-cymbal-2-groove.gp');
  playOneRideOnFirstRideKeys(score);
  const file = midiFileOf(score);
  const heard = drumHits(heardNoteOns(file), percussionNotesByTrack(file).get(0));

  it('lights the bow, bell, edge or choke each Ride Cymbal 2 note is written as, on its one ride, in the order they play', () => {
    const traced = tracedLightsByTrack(score, new Settings()).get(0);

    // Written in the sample: bar 1 middle x5, bell, middle, edge and bar 2 bell, middle x5, choke.
    expect(statesOf('ride', heard, traced)).toEqual([
      ...['bow', 'bow', 'bow', 'bow', 'bow', 'bell', 'bow', 'edge'],
      ...['bell', 'bow', 'bow', 'bow', 'bow', 'bow', 'choke'],
    ]);
    expect(statesOf('ride2', heard, traced)).toEqual([]);
  });

  it("plays its ride on the first ride's keys, none on Ride Cymbal 2's", () => {
    // General MIDI's Ride Cymbal 1 is key 51 and its Ride Bell 53; alphaTab plays the first ride's edge and choke
    // on 51 too. Ride Cymbal 2 is 59.
    expect(rideKeysOf(file)).toEqual([...[51, 51, 51, 51, 51, 53, 51, 51], ...[53, 51, 51, 51, 51, 51, 51]]);
  });
});

// Review finding: alphaTab reads the ride bell of a Guitar Pro 6 file as Ride Cymbal 2's bell, on
// Ride Cymbal 2's key 59, and the kit drew and lit a second ride for a file that has one.
// Big kit sounds: the recorded kits play key 59 on the left, and the kit draws the one ride on the right.
describe('the ride of the Kitlight Guitar Pro 6 ride sample', () => {
  const score = loadFixture('ride-groove-gp6.gpx');
  playOneRideOnFirstRideKeys(score);
  const file = midiFileOf(score);
  const heard = drumHits(heardNoteOns(file), percussionNotesByTrack(file).get(0));
  const traced = tracedLightsByTrack(score, new Settings()).get(0);

  it('reads one ride from the written notes, with its bell, bow and edge', () => {
    // In the order the sample first plays them: kick with the bell, the middle, the snare, and the edge in bar 2.
    expect(lightsOfTrack(score.tracks[0]).map(nameOf)).toEqual(['kick:hit', 'ride:bell', 'ride:bow', 'snare:hit', 'ride:edge']);
  });

  it('lights the one ride for every ride note heard, the bell for each bell', () => {
    // Written in the sample, in eighth notes: bar 1 bell on the beats and the middle between them,
    // bar 2 the middle on the beats and the bell between them, but for the edge on beat 4.
    expect(statesOf('ride', heard, traced)).toEqual([
      ...['bell', 'bow', 'bell', 'bow', 'bell', 'bow', 'bell', 'bow'],
      ...['bow', 'bell', 'bow', 'bell', 'bow', 'bell', 'edge', 'bell'],
    ]);
    expect(statesOf('ride2', heard, traced)).toEqual([]);
  });

  it("plays its bell on the first ride's bell key, not on Ride Cymbal 2's", () => {
    // General MIDI's Ride Cymbal 1 is key 51 and its Ride Bell 53; alphaTab plays the first ride's edge on 51 too.
    expect(rideKeysOf(file)).toEqual([...[53, 51, 53, 51, 53, 51, 53, 51], ...[51, 53, 51, 53, 51, 53, 51, 53]]);
  });
});

// Review finding: two strokes a track plays at once on one key both lit as the stroke traced last,
// so the left maraca never lit beside the right one, nor the ride's bell beside the bell tree.
describe('the strokes of the Kitlight shared keys sample', () => {
  const score = loadFixture('shared-keys.gp');
  const file = midiFileOf(score);
  const heard = drumHits(heardNoteOns(file), percussionNotesByTrack(file).get(0));
  const traced = tracedLightsByTrack(score, new Settings()).get(0);
  const at = (tick: number) => [...new Set(heard.filter((hit) => hit.tick === tick).flatMap((hit) => lightNames(hit, traced)))].sort();

  it('lights both strokes where two sound at once on one key, and one where one does', () => {
    // Written in the sample, in quarter notes of 960 ticks: both maracas, the left maraca alone, the
    // ride's bell with the bell tree, the first crash with the reverse cymbal.
    expect(at(0)).toEqual(['other:Left maraca', 'other:Right maraca']);
    expect(at(960)).toEqual(['other:Left maraca']);
    expect(at(1920)).toEqual(['other:Bell tree', 'ride:bell']);
    expect(at(2880)).toEqual(['crash1:hit', 'other:Reverse cymbal']);
  });
});

// Review finding: a note alphaTab shows but never plays, such as a MusicXML cue note, put a piece on
// the kit that never lights.
describe('the Kitlight MusicXML chart sample', () => {
  const score = loadFixture('drum-chart.musicxml');

  it('plays its groove and none of the cowbell cue notes of its second bar', () => {
    const keys = midiFileOf(score).events.flatMap((event) => (event.type === midi.MidiEventType.NoteOn ? [(event as midi.NoteOnEvent).noteKey] : []));

    // Bar 1 in quarter notes: bass drum (36) and hi-hat (42), snare (38) and hi-hat, bass drum and
    // hi-hat, then the snare's buzz roll, which alphaTab plays as two notes.
    expect(keys).toEqual([36, 42, 38, 42, 36, 42, 38, 38]);
  });

  it('reads only the pieces that are played, so the kit draws no cowbell for the cue', () => {
    expect(lightsOfTrack(score.tracks[0]).map(nameOf)).toEqual(['kick2:hit', 'hihat:closed', 'snare:hit']);
  });
});

// Two drum tracks that share keys: the kit lights the notes the followed track plays, and not
// every note another drum track plays on the same key.
describe('the two drum tracks of the Kitlight two drum tracks sample', () => {
  const file = midiFileOf(loadFixture('two-drum-tracks.gp'));
  const notesByTrack = percussionNotesByTrack(file);
  const heard = heardNoteOns(file);
  // A note both tracks play at once is heard twice and lights the same piece twice, so each is kept once.
  const litAt = (hits: midi.NoteOnEvent[]) => new Set(hits.flatMap((hit) => lightNames(hit).map((name) => `${hit.tick} ${name}`)));

  // Written in the sample, in eighth notes of 480 ticks: Drums rides the closed hi-hat through
  // bar 1 with the kick on 1 and 3 and the snare on 2 and 4, then hits the kick and crash on
  // beat 1 of bar 2 (tick 3840) and stops.
  it('lights only the notes of Drums while it is followed', () => {
    expect(litAt(drumHits(heard, notesByTrack.get(0)))).toEqual(
      new Set([
        ...['0 kick:hit', '0 hihat:closed', '480 hihat:closed', '960 snare:hit', '960 hihat:closed', '1440 hihat:closed'],
        ...['1920 kick:hit', '1920 hihat:closed', '2400 hihat:closed', '2880 snare:hit', '2880 hihat:closed', '3360 hihat:closed'],
        ...['3840 kick:hit', '3840 crash2:hit'],
      ]),
    );
  });

  // Drums 2 plays the snare with Drums on beat 4 of bar 1 and on its "and", the kick with Drums on
  // beat 1 of bar 2, then a snare on the "and" of 2 and, in sixteenths of 240 ticks from beat 3,
  // two each of snare, high tom, mid tom and low floor tom.
  it('lights only the notes of Drums 2 while it is followed', () => {
    expect(litAt(drumHits(heard, notesByTrack.get(1)))).toEqual(
      new Set([
        ...['2880 snare:hit', '3360 snare:hit', '3840 kick:hit', '5280 snare:hit', '5760 snare:hit', '6000 snare:hit'],
        ...['6240 tomHighMid:hit', '6480 tomHighMid:hit', '6720 tomLowMid:hit', '6960 tomLowMid:hit', '7200 floorLow:hit', '7440 floorLow:hit'],
      ]),
    );
  });
});

// Task goal (5): a percussion note with no piece is named on the "other" strip, by the file when
// General MIDI has no name for its key.
it('names a hit by the file when General MIDI has no name for its key', () => {
  const hit = new midi.NoteOnEvent(0, 0, 9, 99, 100);

  expect(lightsOfHit(hit, undefined, new Map([[99, 'Brush swirl']]))).toEqual([{ kind: 'other', name: 'Brush swirl' }]);
});

// Asked for: larger kits, with full coverage of what a tab can name. The big kit sample plays two
// kicks, six toms, two crashes, splash, china, both rides, cowbell and tambourine, every stroke the
// kit tells apart, and a bar of hand percussion.
describe('the Kitlight big kit sample', () => {
  const score = loadFixture('big-kit.gp');
  const file = midiFileOf(score);
  const heard = drumHits(heardNoteOns(file), percussionNotesByTrack(file).get(0));
  const traced = tracedLightsByTrack(score, new Settings()).get(0);
  const at = (tick: number) => heard.filter((hit) => hit.tick === tick).flatMap((hit) => lightNames(hit, traced)).sort();
  // The sample is in 4/4: a bar is 3840 ticks and an eighth note 480.
  const eighth = (bar: number, place: number) => (bar - 1) * 3840 + (place - 1) * 480;

  it('lights each stroke as it is written, also where two strokes share a key', () => {
    // Bar 1: a half-open hi-hat on the fourth eighth, a rim shot under an open hi-hat on the seventh, the pedal on the eighth.
    expect(at(eighth(1, 4))).toEqual(['hihat:half', 'kick:hit']);
    expect(at(eighth(1, 7))).toEqual(['hihat:open', 'snare:rimShot']);
    expect(at(eighth(1, 8))).toEqual(['hihat:pedal']);
    // Bar 2: a cross-stick under the ride's bell, then its edge, and its choke at the end.
    expect(at(eighth(2, 3))).toEqual(['ride:bell', 'snare:crossStick']);
    expect(at(eighth(2, 4))).toEqual(['ride:edge']);
    expect(at(eighth(2, 8))).toEqual(['ride:choke']);
    // Bar 3: Ride Cymbal 2 with the cowbell and tambourine between its strokes.
    expect(at(eighth(3, 2))).toEqual(['cowbell:hit']);
    expect(at(eighth(3, 4))).toEqual(['tambourine:hit']);
    expect(at(eighth(3, 8))).toEqual(['ride2:choke']);
    // Bars 5 and 6: each crash, the splash and the china are hit on one beat and choked on the next.
    expect([1, 3, 5, 7].map((place) => at(eighth(5, place)).filter((name) => name.startsWith('crash')))).toEqual([
      ['crash2:hit'],
      ['crash2:choke'],
      ['crash1:hit'],
      ['crash1:choke'],
    ]);
    expect([3, 7].map((place) => at(eighth(6, place)))).toEqual([['splash:choke'], ['china:choke']]);
  });

  // Every piece and stroke the sample is written to show, and each sound the kit has no piece for.
  const WRITTEN = [
    ...['kick:hit', 'kick2:hit', 'snare:hit', 'snare:rimShot', 'snare:crossStick'],
    ...['hihat:closed', 'hihat:half', 'hihat:open', 'hihat:pedal'],
    ...['tomHigh:hit', 'tomHighMid:hit', 'tomLowMid:hit', 'tomLow:hit', 'floorHigh:hit', 'floorLow:hit'],
    ...['crash1:hit', 'crash1:choke', 'crash2:hit', 'crash2:choke', 'splash:hit', 'splash:choke', 'china:hit', 'china:choke'],
    ...['ride:bow', 'ride:bell', 'ride:edge', 'ride:choke', 'ride2:bow', 'ride2:bell', 'ride2:edge', 'ride2:choke'],
    ...['cowbell:hit', 'tambourine:hit'],
    ...['Cabasa', 'Hand clap', 'Triangle', 'Claves', 'High conga', 'Low conga', 'Vibraslap', 'High wood block'].map((name) => `other:${name}`),
  ].sort();

  it('lights every piece and stroke of the large kit as it plays, and names each sound the kit has no piece for', () => {
    expect([...new Set(heard.flatMap((hit) => lightNames(hit, traced)))].sort()).toEqual(WRITTEN);
  });

  it('reads the same pieces, strokes and names from the written notes, for the kit it draws and its drum tab', () => {
    expect(lightsOfTrack(score.tracks[0], articulationNames(score.tracks[0])).map(nameOf).sort()).toEqual(WRITTEN);
  });
});
