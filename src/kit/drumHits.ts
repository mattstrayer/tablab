import { midi } from '@coderline/alphatab';

/** General MIDI reserves channel 10 (index 9) for percussion; alphaTab plays every drum track on it. */
export const PERCUSSION_CHANNEL = 9;

// alphaTab numbers channels across ports of 16.
const isPercussionChannel = (channel: number): boolean => channel % 16 === PERCUSSION_CHANNEL;

/**
 * The drum note keys each score track plays, read from the MIDI file alphaTab generates for the
 * player. Only this file knows the tracks: the note-on events the player reports as heard carry
 * the first track that used their channel, and every drum track shares channel 9.
 */
export function percussionKeysByTrack(file: midi.MidiFile): Map<number, Set<number>> {
  const keysByTrack = new Map<number, Set<number>>();
  for (const event of file.events) {
    if (event.type !== midi.MidiEventType.NoteOn) continue;
    const { channel, noteKey } = event as midi.NoteOnEvent;
    if (!isPercussionChannel(channel)) continue;
    const keys = keysByTrack.get(event.track) ?? new Set<number>();
    keys.add(noteKey);
    keysByTrack.set(event.track, keys);
  }
  return keysByTrack;
}

/**
 * The note keys of the drum hits in a batch of events alphaTab reports as heard that the
 * followed track plays. Tracks that share a key cannot be told apart by what is heard.
 */
export function drumHitKeys(events: ReadonlyArray<midi.MidiEvent>, trackKeys: ReadonlySet<number> | undefined): number[] {
  const keys: number[] = [];
  if (!trackKeys) return keys;
  for (const event of events) {
    if (event.type !== midi.MidiEventType.NoteOn) continue;
    const { channel, noteKey } = event as midi.NoteOnEvent;
    if (isPercussionChannel(channel) && trackKeys.has(noteKey)) keys.push(noteKey);
  }
  return keys;
}
