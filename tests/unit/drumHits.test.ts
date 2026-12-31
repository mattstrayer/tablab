import { describe, expect, it } from 'vitest';
import { midi, Settings } from '@coderline/alphatab';
import { drumHits, lightOfHit, percussionKeysByTrack, tracedLightsByTrack, type TracedLights } from '../../src/kit/drumHits';
import { lightForNoteKey } from '../../src/kit/mapping';
import { heardNoteOns, loadFixture, midiFileOf } from './fixtures';

function litCounts(hits: midi.NoteOnEvent[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const hit of hits) {
    const light = lightForNoteKey(hit.noteKey);
    const name = light.kind === 'piece' ? `${light.piece}:${light.state}` : `other:${light.name}`;
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}

function rideStatesOf(hits: midi.NoteOnEvent[], traced: TracedLights | undefined): string[] {
  return hits
    .map((hit) => lightOfHit(hit, traced, new Map()))
    .flatMap((light) => (light.kind === 'piece' && light.piece === 'ride' ? [light.state] : []));
}

// Task goals (2) and (7): each drum hit comes from a note-on event alphaTab reports, and the
// mapping is checked over alphaTab's own sample file Drums.gp5.
describe("the drum hits of alphaTab's Drums.gp5 sample", () => {
  const file = midiFileOf(loadFixture('Drums.gp5'));
  const keys = percussionKeysByTrack(file).get(0);

  it('plays one note-on per drum note, and the player also gets the matching note-off events', () => {
    expect(file.events.filter((event) => event.type === midi.MidiEventType.NoteOn)).toHaveLength(223);
    expect(file.events.filter((event) => event.type === midi.MidiEventType.NoteOff)).toHaveLength(223);
    expect(drumHits(file.events, keys)).toHaveLength(223);
  });

  it('lights only pieces of the kit, in the amounts the file plays them', () => {
    // Worked out from the file's drum notes: 35 kick x108, 38 snare x51, 46 open hi-hat x32,
    // 41 and 43 floor tom x5 and x7, 45 low tom x3, 47 mid tom x2, 49 left crash x1, 57 right crash x10, 52 china x4.
    expect(litCounts(drumHits(heardNoteOns(file), keys))).toEqual({
      'kick:hit': 108,
      'snare:hit': 51,
      'hihat:open': 32,
      'floor:hit': 12,
      'tom3:hit': 3,
      'tom2:hit': 2,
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
  const keysByTrack = percussionKeysByTrack(file);
  // The player reports all three tracks, which share channel 9, as the first of them.
  const heard = heardNoteOns(file);

  it('takes the keys each track plays from the file the player is given', () => {
    expect(score.tracks.map((track) => track.name)).toEqual(['Single Line', 'Two Lines', 'Three Lines']);

    // The tracks play a cabasa (69), maracas (70) and a cowbell (56), none of which the kit draws.
    expect(keysByTrack).toEqual(
      new Map([
        [0, new Set([69])],
        [1, new Set([70])],
        [2, new Set([56])],
      ]),
    );
  });

  it('lights what the selected track plays and nothing from the other two', () => {
    expect(heard.every((event) => event.track === 0)).toBe(true);

    expect(litCounts(drumHits(heard, keysByTrack.get(0)))).toEqual({ 'other:Cabasa': 4 });
    expect(litCounts(drumHits(heard, keysByTrack.get(1)))).toEqual({ 'other:Maracas': 4 });
    expect(litCounts(drumHits(heard, keysByTrack.get(2)))).toEqual({ 'other:Cowbell': 6 });
  });
});

describe('a track that is not percussion', () => {
  const file = midiFileOf(loadFixture('guitar-and-drums.gp'));
  const keysByTrack = percussionKeysByTrack(file);

  it('has no drum keys, so the guitar lights nothing', () => {
    expect(keysByTrack.has(0)).toBe(false);
    expect(drumHits(heardNoteOns(file), keysByTrack.get(0))).toEqual([]);
  });

  it('lights the drums of the same file', () => {
    expect(drumHits(heardNoteOns(file), keysByTrack.get(1))).toHaveLength(16);
  });
});

// Ride edge: alphaTab's default kit plays Ride (edge) on key 51, the key of Ride (middle), and the
// kit still lights the edge for it, without changing what the player plays.
describe('the ride of the Kitlight ride sample', () => {
  const score = loadFixture('ride-groove.gp');
  const file = midiFileOf(score);
  const heard = drumHits(heardNoteOns(file), percussionKeysByTrack(file).get(0));
  const traced = tracedLightsByTrack(score, new Settings()).get(0);

  it('lights the edge for each Ride (edge) note and the bow or bell for the others, in the order they play', () => {
    const rideStates = rideStatesOf(heard, traced);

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

// Ride Cymbal 2: alphaTab's default kit plays all four Ride Cymbal 2 articulations on key 59, the
// key the kit lights as the edge, and the kit still lights its middle and choke as the bow and its bell as the bell.
describe('the ride of the Kitlight Ride Cymbal 2 sample', () => {
  const score = loadFixture('ride-cymbal-2-groove.gp');
  const file = midiFileOf(score);
  const heard = drumHits(heardNoteOns(file), percussionKeysByTrack(file).get(0));

  it('lights the bow, bell or edge each Ride Cymbal 2 note is written as, in the order they play', () => {
    const rideStates = rideStatesOf(heard, tracedLightsByTrack(score, new Settings()).get(0));

    // Written in the sample: bar 1 middle x5, bell, middle, edge and bar 2 bell, middle x5, choke.
    expect(rideStates).toEqual([
      ...['bow', 'bow', 'bow', 'bow', 'bow', 'bell', 'bow', 'edge'],
      ...['bell', 'bow', 'bow', 'bow', 'bow', 'bow', 'bow'],
    ]);
  });
});

// Task goal (5): a percussion note with no piece is named on the "other" strip, by the file when
// General MIDI has no name for its key.
it('names a hit by the file when General MIDI has no name for its key', () => {
  const hit = new midi.NoteOnEvent(0, 0, 9, 99, 100);

  expect(lightOfHit(hit, undefined, new Map([[99, 'Brush swirl']]))).toEqual({ kind: 'other', key: 99, name: 'Brush swirl' });
});
