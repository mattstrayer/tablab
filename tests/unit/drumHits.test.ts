import { describe, expect, it } from 'vitest';
import { midi } from '@coderline/alphatab';
import { drumHitKeys, percussionKeysByTrack } from '../../src/kit/drumHits';
import { lightForNoteKey } from '../../src/kit/mapping';
import { heardNoteOns, loadFixture, midiFileOf } from './fixtures';

function litCounts(keys: number[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const key of keys) {
    const light = lightForNoteKey(key);
    const name = light.kind === 'piece' ? `${light.piece}:${light.state}` : `other:${light.name}`;
    counts[name] = (counts[name] ?? 0) + 1;
  }
  return counts;
}

// Task goals (2) and (7): each drum hit comes from a note-on event alphaTab reports, and the
// mapping is checked over alphaTab's own sample file Drums.gp5.
describe("the drum hits of alphaTab's Drums.gp5 sample", () => {
  const file = midiFileOf(loadFixture('Drums.gp5'));
  const keys = percussionKeysByTrack(file).get(0);

  it('plays one note-on per drum note, and the player also gets the matching note-off events', () => {
    expect(file.events.filter((event) => event.type === midi.MidiEventType.NoteOn)).toHaveLength(223);
    expect(file.events.filter((event) => event.type === midi.MidiEventType.NoteOff)).toHaveLength(223);
    expect(drumHitKeys(file.events, keys)).toHaveLength(223);
  });

  it('lights only pieces of the kit, in the amounts the file plays them', () => {
    // Worked out from the file's drum notes: 35 kick x108, 38 snare x51, 46 open hi-hat x32,
    // 41 and 43 floor tom x5 and x7, 45 low tom x3, 47 mid tom x2, 49 left crash x1, 57 right crash x10, 52 china x4.
    expect(litCounts(drumHitKeys(heardNoteOns(file), keys))).toEqual({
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

    expect(litCounts(drumHitKeys(heard, keysByTrack.get(0)))).toEqual({ 'other:Cabasa': 4 });
    expect(litCounts(drumHitKeys(heard, keysByTrack.get(1)))).toEqual({ 'other:Maracas': 4 });
    expect(litCounts(drumHitKeys(heard, keysByTrack.get(2)))).toEqual({ 'other:Cowbell': 6 });
  });
});

describe('a track that is not percussion', () => {
  const file = midiFileOf(loadFixture('guitar-and-drums.gp'));
  const keysByTrack = percussionKeysByTrack(file);

  it('has no drum keys, so the guitar lights nothing', () => {
    expect(keysByTrack.has(0)).toBe(false);
    expect(drumHitKeys(heardNoteOns(file), keysByTrack.get(0))).toEqual([]);
  });

  it('lights the drums of the same file', () => {
    expect(drumHitKeys(heardNoteOns(file), keysByTrack.get(1))).toHaveLength(16);
  });
});
