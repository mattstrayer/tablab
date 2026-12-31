import { readFileSync } from 'node:fs';
import { importer, midi, Settings, type model } from '@coderline/alphatab';
import { barSpansOf, type BarSpan } from '../../src/practice/bars';

export function fixtureBytes(name: string): Uint8Array {
  return new Uint8Array(readFileSync(new URL(`../fixtures/${name}`, import.meta.url)));
}

export function loadFixture(name: string): model.Score {
  return importer.ScoreLoader.loadScoreFromBytes(fixtureBytes(name));
}

/** The MIDI file alphaTab hands to its player for a score, from the generator the player itself uses. */
export function midiFileOf(score: model.Score): midi.MidiFile {
  const file = new midi.MidiFile();
  new midi.MidiFileGenerator(score, new Settings(), new midi.AlphaSynthMidiFileHandler(file)).generate();
  return file;
}

/** The passes of a score's bars in the playback timeline, from the tick lookup the same generator gives the player. */
export function timelineOf(score: model.Score): BarSpan[] {
  const generator = new midi.MidiFileGenerator(score, new Settings(), new midi.AlphaSynthMidiFileHandler(new midi.MidiFile()));
  generator.generate();
  return barSpansOf(generator.tickLookup);
}

/**
 * The note-on events the player reports as heard for that file. alphaTab 1.10 gives each one the
 * first track that used its channel (its player events carry no track), so tracks that share a
 * channel, like every drum track, all read as the first of them.
 */
export function heardNoteOns(file: midi.MidiFile): midi.NoteOnEvent[] {
  const trackOfChannel = new Map<number, number>();
  const heard: midi.NoteOnEvent[] = [];
  for (const event of file.events) {
    if (event.type !== midi.MidiEventType.NoteOn) continue;
    const noteOn = event as midi.NoteOnEvent;
    if (!trackOfChannel.has(noteOn.channel)) trackOfChannel.set(noteOn.channel, noteOn.track);
    heard.push(new midi.NoteOnEvent(trackOfChannel.get(noteOn.channel)!, noteOn.tick, noteOn.channel, noteOn.noteKey, noteOn.noteVelocity));
  }
  return heard;
}
