import { describe, expect, it } from 'vitest';
import { lightOfArticulation } from '../../src/kit/drumHits';
import { lightForNoteKey, type KitLight, type PieceId, type PieceState } from '../../src/kit/mapping';
import { articulationNames } from '../../src/player/tracks';
import { heardNoteOns, loadFixture, midiFileOf } from './fixtures';

const onKit = (piece: PieceId, state: PieceState): KitLight => ({ kind: 'piece', piece, state });
const named = (name: string): KitLight => ({ kind: 'other', name });

// Task goal (3): General MIDI numbers map to the pieces of the kit.
// Asked for: larger kits with more toms and more cymbals, so each of General MIDI's two kicks, six
// toms, two crashes and two rides has a piece of its own, and the cowbell and tambourine have one.
describe('General MIDI drum numbers', () => {
  it.each([
    [35, onKit('kick', 'hit')],
    [36, onKit('kick2', 'hit')],
    [38, onKit('snare', 'hit')],
    [40, onKit('snare', 'hit')],
    [37, onKit('snare', 'crossStick')],
    [42, onKit('hihat', 'closed')],
    [46, onKit('hihat', 'open')],
    [44, onKit('hihat', 'pedal')],
    [50, onKit('tomHigh', 'hit')],
    [48, onKit('tomHighMid', 'hit')],
    [47, onKit('tomLowMid', 'hit')],
    [45, onKit('tomLow', 'hit')],
    [43, onKit('floorHigh', 'hit')],
    [41, onKit('floorLow', 'hit')],
    [49, onKit('crash1', 'hit')],
    [57, onKit('crash2', 'hit')],
    [51, onKit('ride', 'bow')],
    [53, onKit('ride', 'bell')],
    [59, onKit('ride2', 'bow')],
    [52, onKit('china', 'hit')],
    [55, onKit('splash', 'hit')],
    [56, onKit('cowbell', 'hit')],
    [54, onKit('tambourine', 'hit')],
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

  it('tells the ride bell from its bow', () => {
    expect(lightForNoteKey(53)).not.toEqual(lightForNoteKey(51));
    expect(lightForNoteKey(53)).toMatchObject({ kind: 'piece', piece: 'ride' });
  });

  it('tells a cross-stick from a snare hit', () => {
    expect(lightForNoteKey(37)).not.toEqual(lightForNoteKey(38));
    expect(lightForNoteKey(37)).toMatchObject({ kind: 'piece', piece: 'snare' });
  });
});

// Task goal (5): a percussion note with no piece lights the "other" strip with its name.
describe('percussion the kit has no piece for', () => {
  it('names a vibraslap, which the kit does not draw', () => {
    expect(lightForNoteKey(58)).toEqual(named('Vibraslap'));
  });

  it('names the key from the file when General MIDI has no name for it', () => {
    expect(lightForNoteKey(99, new Map([[99, 'Brush swirl']]))).toEqual(named('Brush swirl'));
  });

  it('falls back to the key number when nothing names it', () => {
    expect(lightForNoteKey(99)).toEqual(named('Percussion 99'));
  });
});

// Asked for: full coverage of what a drum tab or notation file can name. alphaTab reads the drum
// notes of Guitar Pro 3 to 6 files, of alphaTex and of Guitar Pro 7 and 8 files that keep the usual
// element names as the 95 articulations of its default kit, which Percussion.gp lists in full on
// each of its tracks.
describe("the articulations of alphaTab's Percussion.gp sample", () => {
  // Each light with the articulations that show it, as "element / name". The key alone would light
  // many of them wrong: a rim shot and the metronome bell play the snare's 38, a choke its cymbal's
  // key, the gran cassa a floor tom's 43, the bell tree the ride bell's 53, and in this file the
  // shaker plays the tambourine's 54.
  const EXPECTED: ReadonlyArray<readonly [KitLight, ...string[]]> = [
    [onKit('snare', 'hit'), 'Snare / Snare (hit)', 'Electric Snare / Electric Snare (hit)'],
    [onKit('snare', 'crossStick'), 'Snare / Snare (side stick)'],
    [onKit('snare', 'rimShot'), 'Snare / Snare (rim shot)'],
    [onKit('hihat', 'closed'), 'Charley / Hi-Hat (closed)'],
    [onKit('hihat', 'half'), 'Charley / Hi-Hat (half)'],
    [onKit('hihat', 'open'), 'Charley / Hi-Hat (open)'],
    [onKit('hihat', 'pedal'), 'Charley / Pedal Hi-Hat (hit)'],
    [onKit('kick', 'hit'), 'Acoustic Kick Drum / Kick (hit)'],
    [onKit('kick2', 'hit'), 'Kick Drum / Kick (hit)'],
    [onKit('tomHigh', 'hit'), 'Tom Very High / High Floor Tom (hit)'],
    [onKit('tomHighMid', 'hit'), 'Tom High / High Tom (hit)'],
    [onKit('tomLowMid', 'hit'), 'Tom Medium / Mid Tom (hit)'],
    [onKit('tomLow', 'hit'), 'Tom Low / Low Tom (hit)'],
    [onKit('floorHigh', 'hit'), 'Tom Very Low / Very Low Tom (hit)'],
    [onKit('floorLow', 'hit'), 'Very Low Floor Tom / Low Floor Tom (hit)'],
    [onKit('ride', 'edge'), 'Ride / Ride (edge)'],
    [onKit('ride', 'bow'), 'Ride / Ride (middle)'],
    [onKit('ride', 'bell'), 'Ride / Ride (bell)'],
    [onKit('ride', 'choke'), 'Ride / Ride (choke)'],
    [onKit('ride2', 'edge'), 'Ride Cymbal 2 / Ride (edge)'],
    [onKit('ride2', 'bow'), 'Ride Cymbal 2 / Ride (middle)'],
    [onKit('ride2', 'bell'), 'Ride Cymbal 2 / Ride (bell)'],
    [onKit('ride2', 'choke'), 'Ride Cymbal 2 / Ride (choke)'],
    [onKit('splash', 'hit'), 'Splash / Splash (hit)'],
    [onKit('splash', 'choke'), 'Splash / Splash (choke)'],
    [onKit('china', 'hit'), 'China / China (hit)'],
    [onKit('china', 'choke'), 'China / China (choke)'],
    [onKit('crash1', 'hit'), 'Crash High / Crash high (hit)'],
    [onKit('crash1', 'choke'), 'Crash High / Crash high (choke)'],
    [onKit('crash2', 'hit'), 'Crash Medium / Crash medium (hit)'],
    [onKit('crash2', 'choke'), 'Crash Medium / Crash medium (choke)'],
    [
      onKit('cowbell', 'hit'),
      'Cowbell Low / Cowbell low (hit)',
      'Cowbell Low / Cowbell low (tip)',
      'Cowbell Medium / Cowbell medium (hit)',
      'Cowbell Medium / Cowbell medium (tip)',
      'Cowbell High / Cowbell high (hit)',
      'Cowbell High / Cowbell high (tip)',
    ],
    [
      onKit('tambourine', 'hit'),
      'Tambourine / Tambourine (hit)',
      'Tambourine / Tambourine (return)',
      'Tambourine / Tambourine (roll)',
      'Tambourine / Tambourine (hand)',
    ],
    [named('Low wood block'), 'Woodblock Low / Woodblock low (hit)'],
    [named('High wood block'), 'Woodblock High / Woodblock high (hit)'],
    [named('High bongo'), 'Bongo High / Hand (hit)', 'Bongo High / Hand (mute)', 'Bongo High / Hand (slap)'],
    [named('Low bongo'), 'Bongo Low / Hand (hit)', 'Bongo Low / Hand (mute)', 'Bongo Low / Hand (slap)'],
    [named('Low timbale'), 'Timbale Low / Timbale low (hit)'],
    [named('High timbale'), 'Timbale High / Timbale high (hit)'],
    [named('Low agogo'), 'Agogo Low / Agogo low (hit)'],
    [named('High agogo'), 'Agogo High / Agogo high (hit)'],
    [named('Low conga'), 'Conga Low / Conga low (hit)', 'Conga Low / Conga low (slap)', 'Conga Low / Conga low (mute)'],
    [named('High conga'), 'Conga High / Conga high (hit)', 'Conga High / Conga high (slap)', 'Conga High / Conga high (mute)'],
    [named('Low whistle'), 'Whistle Low / Whistle low (hit)'],
    [named('High whistle'), 'Whistle High / Whistle high (hit)'],
    [named('Guiro'), 'Guiro / Guiro (hit)', 'Guiro / Guiro (scrap-return)'],
    [named('Surdo'), 'Surdo / Surdo (hit)', 'Surdo / Surdo (mute)'],
    [named('Cuica'), 'Cuica / Cuica (open)', 'Cuica / Cuica (mute)'],
    [named('Vibraslap'), 'Vibraslap / Vibraslap (hit)'],
    [named('Triangle'), 'Triangle / Triangle (hit)', 'Triangle / Triangle (mute)'],
    [named('Grancassa'), 'Grancassa / Grancassa (hit)'],
    [named('Piatti'), 'Piatti / Piatti (hit)', 'Piatti / Piatti (hand)'],
    [named('Cabasa'), 'Cabasa / Cabasa (hit)', 'Cabasa / Cabasa (return)'],
    [named('Castanets'), 'Castanets / Castanets (hit)'],
    [named('Claves'), 'Claves / Claves (hit)'],
    [named('Left maraca'), 'Left Maraca / Left Maraca (hit)', 'Left Maraca / Left Maraca (return)'],
    [named('Right maraca'), 'Right Maraca / Right Maraca (hit)', 'Right Maraca / Right Maraca (return)'],
    [named('Shaker'), 'Shaker / Shaker (hit)', 'Shaker / Shaker (return)'],
    [named('Bell tree'), 'Bell Tree / Bell Tree (hit)', 'Bell Tree / Bell Tree (return)'],
    [named('Jingle bell'), 'Jingle Bell / Jingle Bell (hit)'],
    [named('Tinkle bell'), 'Tinkle Bell / Tinkle Bell (hit)'],
    [named('Golpe'), 'Golpe / Golpe (thumb)', 'Golpe / Golpe (finger)'],
    [named('Hand clap'), 'Hand Clap / Hand Clap (hit)'],
    [named('Sticks'), 'Sticks / Snare (side stick)'],
    [named('Reverse cymbal'), 'Reverse Cymbal / Reverse Cymbal (hit)'],
    [named('Metronome click'), 'Metronome / Metronome (hit)'],
    [named('Metronome bell'), 'Metronome / Metronome (bell)'],
  ];

  const track = loadFixture('Percussion.gp').tracks[0];

  it('has the whole default kit to check', () => {
    expect(track.percussionArticulations).toHaveLength(95);
  });

  it('gives each of the 95 articulations its own piece and stroke, or its own name on the "other" strip', () => {
    const names = articulationNames(track);
    const found = track.percussionArticulations.map((articulation) => [
      `${articulation.elementType} / ${articulation.name}`,
      lightOfArticulation(articulation, names),
    ]);
    const expected = EXPECTED.flatMap(([light, ...articulations]) => articulations.map((articulation) => [articulation, light]));

    expect(expected).toHaveLength(95);
    expect(Object.fromEntries(found)).toEqual(Object.fromEntries(expected));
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
      // General MIDI's key 36, the second of its two bass drums; the kit draws a track's only kick in the middle.
      'Bass Drum': onKit('kick2', 'hit'),
      Snare: onKit('snare', 'hit'),
      'Closed Hi-Hat': onKit('hihat', 'closed'),
    });
  });
});

// Asked for: full coverage of what a notation file can name. A Guitar Pro file can call the elements
// of its kit by other names than alphaTab's default kit does; its articulations are then none of the
// 95 above, and each lights by the key it plays and the stroke its notation marks.
describe('the articulations of the Kitlight own names kit sample', () => {
  const track = loadFixture('own-names-kit.gp').tracks[0];
  const lightOf = (name: string): KitLight => lightOfArticulation(track.percussionArticulations.find((articulation) => articulation.name === name)!);

  it('go by the names the file gives its snare, hi-hat, ride and crash', () => {
    expect([...new Set(track.percussionArticulations.map((articulation) => articulation.elementType))].sort()).toEqual([
      'Acoustic Kick Drum',
      'Crash 18',
      'Hi-Hat 14',
      'Ride 22',
      'Snare 14',
    ]);
  });

  it.each([
    ['Snare (hit)', onKit('snare', 'hit')],
    ['Snare (side stick)', onKit('snare', 'crossStick')],
    ['Snare (rim shot)', onKit('snare', 'rimShot')],
    ['Hi-Hat (closed)', onKit('hihat', 'closed')],
    ['Hi-Hat (half)', onKit('hihat', 'half')],
    ['Hi-Hat (open)', onKit('hihat', 'open')],
    ['Ride (middle)', onKit('ride', 'bow')],
    ['Ride (bell)', onKit('ride', 'bell')],
    ['Ride (edge)', onKit('ride', 'edge')],
    ['Ride (choke)', onKit('ride', 'choke')],
    ['Crash high (hit)', onKit('crash1', 'hit')],
    ['Crash high (choke)', onKit('crash1', 'choke')],
  ])('%s lights %o', (name, expected) => {
    expect(lightOf(name)).toEqual(expected);
  });
});
