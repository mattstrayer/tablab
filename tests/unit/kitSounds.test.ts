import { readFileSync } from 'node:fs';
import { midi, synth } from '@coderline/alphatab';
import { describe, expect, it } from 'vitest';
import { doubleKickTracks, percussionNotesByTrack, routeDoubleKicks } from '../../src/kit/drumHits';
import { layoutKit } from '../../src/kit/kitLayout';
import { planKit } from '../../src/kit/kitPlan';
import { lightForNoteKey } from '../../src/kit/mapping';
import { KIT_SOUNDS } from '../../src/player/kitSounds';
import { loadFixture, midiFileOf } from './fixtures';

// Kit sound request: free drum kit sounds, with a couple of options such as rock and jazz, so the kit sounds
// natural rather than like MIDI. More kit sounds request: more presets beside those two, metal among them, built
// and balanced the same way. Each recorded kit is read here as the page's player reads it: through alphaTab's
// synthesizer, loaded after GeneralUser GS.

const SAMPLE_RATE = 44_100;
// alphaTab plays a hit marked forte at this velocity.
const FORTE = 95;
// General MIDI names percussion on keys 27 to 87, and GeneralUser GS plays every one of them.
const PERCUSSION_KEYS = Array.from({ length: 87 - 27 + 1 }, (_unused, index) => 27 + index);
const PIECE_KEYS = PERCUSSION_KEYS.filter((key) => lightForNoteKey(key).kind === 'piece');
const OTHER_KEYS = PERCUSSION_KEYS.filter((key) => lightForNoteKey(key).kind === 'other');

const fileBytes = (path: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../${path}`, import.meta.url)));
const generalUser = fileBytes('node_modules/@coderline/alphatab/dist/soundfont/default.sf3');

/** The first 300 ms alphaTab's synthesizer plays for one forte hit of `key` with `fonts` loaded in that order, as interleaved stereo. */
function hit(fonts: Uint8Array[], key: number): Float32Array {
  const file = new midi.MidiFile();
  file.division = 960;
  file.addEvent(new midi.TempoChangeEvent(0, 500_000));
  file.addEvent(new midi.ProgramChangeEvent(0, 0, 9, 0));
  file.addEvent(new midi.NoteOnEvent(0, 0, 9, key, FORTE));
  file.addEvent(new midi.NoteOffEvent(0, 240, 9, key, 0));
  file.addEvent(new midi.EndOfTrackEvent(0, 960));
  const options = new synth.AudioExportOptions();
  options.sampleRate = SAMPLE_RATE;
  const exporter = new synth.AlphaSynthAudioExporter(options);
  for (const font of fonts) exporter.loadSoundFont(font);
  exporter.loadMidiFile(file);
  return exporter.render(300)!.samples;
}

const peakOf = (samples: Float32Array): number => samples.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);

/** 1 for the same sound at any level, and nearer 0 the less two recordings have in common. */
function likeness(a: Float32Array, b: Float32Array): number {
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < a.length; i++) {
    ab += a[i] * b[i];
    aa += a[i] * a[i];
    bb += b[i] * b[i];
  }
  return ab / Math.sqrt(aa * bb);
}

/** The loudest 50 ms of a hit, in decibels: the moment a drum is heard by. */
function loudness(samples: Float32Array): number {
  const window = Math.round(SAMPLE_RATE * 0.05) * 2;
  let loudest = 0;
  for (let start = 0; start + window <= samples.length; start += window / 5) {
    let sum = 0;
    for (let i = start; i < start + window; i++) sum += samples[i] * samples[i];
    loudest = Math.max(loudest, sum / window);
  }
  return 10 * Math.log10(loudest);
}

const decibels = (gain: number): number => 20 * Math.log10(gain);

type Side = 'left' | 'middle' | 'right';

/** Where a hit is heard: on the side whose channel is more than 3 dB louder than the other's, or else in the middle. */
function sideHeard(samples: Float32Array): Side {
  let left = 0;
  let right = 0;
  for (let i = 0; i < samples.length; i += 2) {
    left += samples[i] * samples[i];
    right += samples[i + 1] * samples[i + 1];
  }
  const balance = 10 * Math.log10(right / left);
  return balance > 3 ? 'right' : balance < -3 ? 'left' : 'middle';
}

// A kit with both rides. The drawing's x runs right from the middle of the kit, where the kick is: a piece over
// the kick is in the middle.
const TWO_RIDE_KIT = layoutKit(planKit([lightForNoteKey(51), lightForNoteKey(59)]).pieces);
function sideDrawn(key: number): Side {
  const light = lightForNoteKey(key);
  const x = TWO_RIDE_KIT.cymbals.find((cymbal) => light.kind === 'piece' && cymbal.id === light.piece)!.cx;
  const kick = TWO_RIDE_KIT.kicks[0].r;
  return x > kick ? 'right' : x < -kick ? 'left' : 'middle';
}
// General MIDI's Ride Cymbal 1, Ride Bell and Ride Cymbal 2.
const RIDE_KEYS = [51, 53, 59];

// General MIDI's Acoustic Bass Drum and Bass Drum 1, which open Kitlight's big-kit sample in that order.
const KICK_KEYS = [35, 36];
const bigKitMidi = midiFileOf(loadFixture('big-kit.gp'));
const openingKicks = KICK_KEYS.map((key) => bigKitMidi.events.find(
  (event): event is midi.NoteOnEvent => event instanceof midi.NoteOnEvent && event.track === 0 && event.noteKey === key,
)!);
const drawnKicks = layoutKit(planKit(openingKicks.map(({ noteKey }) => lightForNoteKey(noteKey))).pieces).kicks;
routeDoubleKicks(bigKitMidi, doubleKickTracks(percussionNotesByTrack(bigKitMidi)));

const generalUserHits = new Map(PERCUSSION_KEYS.map((key) => [key, hit([generalUser], key)]));

describe.each(KIT_SOUNDS.filter((kit) => kit.file !== null))('the $label kit sound', (kit) => {
  const kitBytes = fileBytes(`public/${kit.file}`);
  const kitHits = new Map(PERCUSSION_KEYS.map((key) => [key, hit([generalUser, kitBytes], key)]));

  it('plays a recording of its own, not the GeneralUser GS sound, for every piece of the drawn kit', () => {
    // A key left on the GeneralUser GS sound reads 1. A recording of a drum tuned like the GeneralUser GS one reads
    // highest of a kit's own sounds: the Metal and Studio snares ring at 210 and 204 Hz beside its 206 Hz and read
    // 0.59 and 0.58. No other key reads above 0.32.
    const alike = PIECE_KEYS.filter((key) => Math.abs(likeness(kitHits.get(key)!, generalUserHits.get(key)!)) > 0.9);
    expect(alike).toEqual([]);
  });

  it('leaves no percussion key silent: every key GeneralUser GS plays still sounds', () => {
    // GeneralUser GS peaks between 0.017 and 0.064 for these hits; a key with no sound renders zeros.
    const silent = PERCUSSION_KEYS.filter((key) => peakOf(kitHits.get(key)!) < 0.001);
    expect(silent).toEqual([]);
  });

  it('keeps the GeneralUser GS sound for every key that is not a piece of the drawn kit', () => {
    const changed = OTHER_KEYS.filter((key) => likeness(kitHits.get(key)!, generalUserHits.get(key)!) < 0.999);
    expect(changed).toEqual([]);
  });

  // Big kit sounds: the recorded kits played General MIDI's second ride on the right, beside the first, where the kit
  // draws it on the left. A track's one ride, Ride Cymbal 2 included, plays on the first ride's keys.
  it('plays each ride from the side the kit draws it', () => {
    const heard = RIDE_KEYS.map((key) => `${key} ${sideHeard(kitHits.get(key)!)}`);
    expect(heard).toEqual(RIDE_KEYS.map((key) => `${key} ${sideDrawn(key)}`));
  });

  // Double-kick request: make each recorded kick sound from the side the kit draws it.
  it('plays the big kit’s two kicks on the sides drawn and leaves either lone kick centered', () => {
    const heard = openingKicks.map(({ noteKey }) => sideHeard(hit([generalUser, kitBytes], noteKey)));
    expect(heard).toEqual(drawnKicks.map(({ cx }) => cx < 0 ? 'left' : 'right'));
    expect(KICK_KEYS.map((key) => sideHeard(kitHits.get(key)!))).toEqual(['middle', 'middle']);
  });

  it('is as loud as General MIDI on every key once the player applies its gain', () => {
    const off = PERCUSSION_KEYS.map((key) => ({
      key,
      decibels: loudness(kitHits.get(key)!) + decibels(kit.gain) - loudness(generalUserHits.get(key)!),
    })).filter((entry) => Math.abs(entry.decibels) > 1);
    expect(off).toEqual([]);
  });
});
