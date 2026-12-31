import { describe, expect, it } from 'vitest';
import { articulationLight } from '../../src/kit/drumHits';
import { lightForNoteKey, type KitLight, type PieceId, type PieceState } from '../../src/kit/mapping';
import { articulationNames } from '../../src/player/tracks';
import { heardNoteOns, loadFixture, midiFileOf } from './fixtures';

const onKit = (piece: PieceId, state: PieceState): KitLight => ({ kind: 'piece', piece, state });

// Task goal (3): General MIDI numbers map to the pieces of the kit.
describe('General MIDI drum numbers', () => {
  it.each([
    [35, onKit('kick', 'hit')],
    [36, onKit('kick', 'hit')],
    [38, onKit('snare', 'hit')],
    [40, onKit('snare', 'hit')],
    [37, onKit('snare', 'crossStick')],
    [42, onKit('hihat', 'closed')],
    [46, onKit('hihat', 'open')],
    [44, onKit('hihat', 'pedal')],
    [50, onKit('tom1', 'hit')],
    [48, onKit('tom1', 'hit')],
    [47, onKit('tom2', 'hit')],
    [45, onKit('tom3', 'hit')],
    [43, onKit('floor', 'hit')],
    [41, onKit('floor', 'hit')],
    [49, onKit('crash1', 'hit')],
    [57, onKit('crash2', 'hit')],
    [51, onKit('ride', 'bow')],
    [53, onKit('ride', 'bell')],
    [59, onKit('ride', 'edge')],
    [52, onKit('china', 'hit')],
    [55, onKit('splash', 'hit')],
  ])('note %i lights %o', (noteKey, expected) => {
    expect(lightForNoteKey(noteKey)).toEqual(expected);
  });
});

// Task goal (4): open and closed hi-hat, ride bell and cross-stick show as states of their piece.
describe('states of one piece', () => {
  it('tells an open hi-hat from a closed one and from the pedal', () => {
    const states = [42, 46, 44].map((key) => lightForNoteKey(key));

    expect(new Set(states.map((light) => JSON.stringify(light))).size).toBe(3);
    expect(states.every((light) => light.kind === 'piece' && light.piece === 'hihat')).toBe(true);
  });

  it('tells the ride bell from its bow and edge', () => {
    const states = [51, 53, 59].map((key) => lightForNoteKey(key));

    expect(new Set(states.map((light) => JSON.stringify(light))).size).toBe(3);
    expect(states.every((light) => light.kind === 'piece' && light.piece === 'ride')).toBe(true);
  });

  it('tells a cross-stick from a snare hit', () => {
    expect(lightForNoteKey(37)).not.toEqual(lightForNoteKey(38));
    expect(lightForNoteKey(37)).toMatchObject({ kind: 'piece', piece: 'snare' });
  });
});

// Task goal (5): a percussion note with no piece lights the "other" strip with its name.
describe('percussion the kit has no piece for', () => {
  it('names a cowbell, which the kit does not draw', () => {
    expect(lightForNoteKey(56)).toEqual({ kind: 'other', key: 56, name: 'Cowbell' });
  });

  it('names the key from the file when General MIDI has no name for it', () => {
    expect(lightForNoteKey(99, new Map([[99, 'Brush swirl']]))).toEqual({ kind: 'other', key: 99, name: 'Brush swirl' });
  });

  it('falls back to the key number when nothing names it', () => {
    expect(lightForNoteKey(99)).toEqual({ kind: 'other', key: 99, name: 'Percussion 99' });
  });
});

// Task goal (3): Guitar Pro 7 and 8 articulations map through their output MIDI number.
// Task goal (7): the mapping is tested over alphaTab's sample files Drums.gp5 and Percussion.gp.
// Ride edge: Ride (edge) plays key 51, the bow's, and lights the edge by its cymbal-edge symbol.
// Ride Cymbal 2: its middle, bell and choke play key 59, the edge's, and light the bow and bell by their noteheads.
describe("the articulations of alphaTab's Percussion.gp sample", () => {
  // Percussion.gp lists the full Guitar Pro 7 default kit on each of its three tracks.
  // Each articulation that lands on the kit, as "element / name"; every other one belongs to the "other" strip.
  const EXPECTED_ON_KIT: Record<string, KitLight> = {
    'Snare / Snare (hit)': onKit('snare', 'hit'),
    'Snare / Snare (side stick)': onKit('snare', 'crossStick'),
    'Snare / Snare (rim shot)': onKit('snare', 'hit'),
    'Electric Snare / Electric Snare (hit)': onKit('snare', 'hit'),
    'Sticks / Snare (side stick)': onKit('snare', 'hit'),
    'Metronome / Metronome (hit)': onKit('snare', 'crossStick'),
    'Metronome / Metronome (bell)': onKit('snare', 'hit'),
    'Charley / Hi-Hat (closed)': onKit('hihat', 'closed'),
    'Charley / Hi-Hat (half)': onKit('hihat', 'open'),
    'Charley / Hi-Hat (open)': onKit('hihat', 'open'),
    'Charley / Pedal Hi-Hat (hit)': onKit('hihat', 'pedal'),
    'Acoustic Kick Drum / Kick (hit)': onKit('kick', 'hit'),
    'Kick Drum / Kick (hit)': onKit('kick', 'hit'),
    'Tom Very High / High Floor Tom (hit)': onKit('tom1', 'hit'),
    'Tom High / High Tom (hit)': onKit('tom1', 'hit'),
    'Tom Medium / Mid Tom (hit)': onKit('tom2', 'hit'),
    'Tom Low / Low Tom (hit)': onKit('tom3', 'hit'),
    'Tom Very Low / Very Low Tom (hit)': onKit('floor', 'hit'),
    'Very Low Floor Tom / Low Floor Tom (hit)': onKit('floor', 'hit'),
    'Grancassa / Grancassa (hit)': onKit('floor', 'hit'),
    'Ride / Ride (edge)': onKit('ride', 'edge'),
    'Ride / Ride (middle)': onKit('ride', 'bow'),
    'Ride / Ride (choke)': onKit('ride', 'bow'),
    'Ride / Ride (bell)': onKit('ride', 'bell'),
    'Ride Cymbal 2 / Ride (edge)': onKit('ride', 'edge'),
    'Ride Cymbal 2 / Ride (middle)': onKit('ride', 'bow'),
    'Ride Cymbal 2 / Ride (bell)': onKit('ride', 'bell'),
    'Ride Cymbal 2 / Ride (choke)': onKit('ride', 'bow'),
    'Bell Tree / Bell Tree (hit)': onKit('ride', 'bell'),
    'Bell Tree / Bell Tree (return)': onKit('ride', 'bell'),
    'Jingle Bell / Jingle Bell (hit)': onKit('ride', 'bell'),
    'Tinkle Bell / Tinkle Bell (hit)': onKit('ride', 'bell'),
    'Splash / Splash (hit)': onKit('splash', 'hit'),
    'Splash / Splash (choke)': onKit('splash', 'hit'),
    'China / China (hit)': onKit('china', 'hit'),
    'China / China (choke)': onKit('china', 'hit'),
    'Crash High / Crash high (hit)': onKit('crash1', 'hit'),
    'Crash High / Crash high (choke)': onKit('crash1', 'hit'),
    'Piatti / Piatti (hit)': onKit('crash1', 'hit'),
    'Piatti / Piatti (hand)': onKit('crash1', 'hit'),
    'Reverse Cymbal / Reverse Cymbal (hit)': onKit('crash1', 'hit'),
    'Crash Medium / Crash medium (hit)': onKit('crash2', 'hit'),
    'Crash Medium / Crash medium (choke)': onKit('crash2', 'hit'),
  };

  const articulations = loadFixture('Percussion.gp').tracks[0].percussionArticulations;

  it('has the whole default kit to check', () => {
    expect(articulations).toHaveLength(95);
  });

  it('lights the piece of every articulation that is on the kit, through its output MIDI number or its ride notation', () => {
    const found: Record<string, KitLight> = {};
    for (const articulation of articulations) {
      const light = articulationLight(articulation) ?? lightForNoteKey(articulation.outputMidiNumber);
      if (light.kind === 'piece') found[`${articulation.elementType} / ${articulation.name}`] = light;
    }

    expect(found).toEqual(EXPECTED_ON_KIT);
  });

  it('gives every other articulation a name on the "other" strip instead of dropping it', () => {
    const others = articulations
      .map((articulation) => lightForNoteKey(articulation.outputMidiNumber))
      .filter((light) => light.kind === 'other');

    expect(others).toHaveLength(95 - Object.keys(EXPECTED_ON_KIT).length);
    for (const light of others) {
      expect(light.name.trim()).not.toBe('');
      expect(light.name).not.toMatch(/^Percussion \d+$/);
    }
  });
});

// Bug fix: MusicXML counts midi-unpitched from 1 and alphaTab subtracts 1 to get the General MIDI key;
// written 0-based, the sample's hi-hat lights as the floor tom and its snare as a cross-stick.
describe('the MusicXML sample drum-groove.musicxml', () => {
  it('lights the piece each of its instruments names, for every note the player sounds', () => {
    const score = loadFixture('drum-groove.musicxml');
    const names = articulationNames(score.tracks[0]);
    const lit: Record<string, KitLight> = {};
    for (const noteOn of heardNoteOns(midiFileOf(score))) {
      lit[names.get(noteOn.noteKey) ?? `unnamed key ${noteOn.noteKey}`] = lightForNoteKey(noteOn.noteKey, names);
    }

    expect(lit).toEqual({
      'Bass Drum': onKit('kick', 'hit'),
      Snare: onKit('snare', 'hit'),
      'Closed Hi-Hat': onKit('hihat', 'closed'),
    });
  });
});
