import { midi, model, type Settings } from '@coderline/alphatab';
import { articulationNames } from '../player/tracks';
import { lightForArticulation, lightForNoteKey, sameLight, type KitLight, type PieceState } from './mapping';

/** General MIDI reserves channel 10 (index 9) for percussion; alphaTab plays every drum track on it. */
export const PERCUSSION_CHANNEL = 9;

// alphaTab numbers channels across ports of 16.
const isPercussionChannel = (channel: number): boolean => channel % 16 === PERCUSSION_CHANNEL;

/** The ticks at which a track plays each drum note key. */
export type TrackNotes = ReadonlyMap<number, ReadonlySet<number>>;

/**
 * The drum notes each score track plays, read from the MIDI file alphaTab generates for the
 * player. Only this file knows the tracks: the note-on events the player reports as heard carry
 * the first track that used their channel, and every drum track shares channel 9. A heard note-on
 * keeps the tick its event has in this file, so it belongs to the tracks that play its key at that tick.
 */
export function percussionNotesByTrack(file: midi.MidiFile): Map<number, Map<number, Set<number>>> {
  const notesByTrack = new Map<number, Map<number, Set<number>>>();
  for (const event of file.events) {
    if (event.type !== midi.MidiEventType.NoteOn) continue;
    const { channel, noteKey, tick } = event as midi.NoteOnEvent;
    if (!isPercussionChannel(channel)) continue;
    const notes = notesByTrack.get(event.track) ?? new Map<number, Set<number>>();
    const ticks = notes.get(noteKey) ?? new Set<number>();
    ticks.add(tick);
    notes.set(noteKey, ticks);
    notesByTrack.set(event.track, notes);
  }
  return notesByTrack;
}

/**
 * The drum hits in a batch of events alphaTab reports as heard that the followed track plays: its
 * key at its tick. A note another drum track plays at the same tick and key is heard twice and
 * lights the same piece twice.
 */
export function drumHits(events: ReadonlyArray<midi.MidiEvent>, trackNotes: TrackNotes | undefined): midi.NoteOnEvent[] {
  const hits: midi.NoteOnEvent[] = [];
  if (!trackNotes) return hits;
  for (const event of events) {
    if (event.type !== midi.MidiEventType.NoteOn) continue;
    const noteOn = event as midi.NoteOnEvent;
    if (isPercussionChannel(noteOn.channel) && trackNotes.get(noteOn.noteKey)?.has(noteOn.tick)) hits.push(noteOn);
  }
  return hits;
}

/** What of an articulation says how it lights: its name in the kit, its key and its notation. */
export type ArticulationLike = Pick<
  model.InstrumentArticulation,
  'elementType' | 'id' | 'outputMidiNumber' | 'techniqueSymbol' | 'noteHeadDefault'
>;

/**
 * The light of an articulation: the one the default drum kit names it for, and for any other
 * articulation the light of the key it plays, with a ride's stroke read from its notation. It lives
 * here rather than in `mapping.ts` because it reads alphaTab values, and the kit loads `mapping.ts`
 * before alphaTab.
 */
export function lightOfArticulation(articulation: ArticulationLike, fileNames: ReadonlyMap<number, string> = new Map()): KitLight {
  const named = lightForArticulation(articulation);
  if (named) return named;
  const onKey = lightForNoteKey(articulation.outputMidiNumber, fileNames);
  if (onKey.kind !== 'piece' || (onKey.piece !== 'ride' && onKey.piece !== 'ride2')) return onKey;
  const stroke = rideStroke(articulation);
  return stroke ? { ...onKey, state: stroke } : onKey;
}

/**
 * The light of an articulation that the key it plays does not give, or null when that key gives
 * it. A heard note-on carries only its key, and many strokes share one: a rim shot plays the snare's
 * key, a choke its cymbal's, Ride (edge) the bow's, and the bell tree the ride bell's.
 */
export function articulationLight(articulation: ArticulationLike, fileNames: ReadonlyMap<number, string> = new Map()): KitLight | null {
  const light = lightOfArticulation(articulation, fileNames);
  return sameLight(light, lightForNoteKey(articulation.outputMidiNumber, fileNames)) ? null : light;
}

/** A drum note, as much of alphaTab's `Note` as says how it lights. */
export interface DrumNote {
  /** The MIDI key alphaTab plays for the note; for a drum note, its articulation's output MIDI number. */
  realValue: number;
  getPercussionArticulation(): ArticulationLike | null;
}

/** The light of a note of the score, which the kit shows when the note is heard and the drum tab writes. */
export function lightOfNote(note: DrumNote, fileNames: ReadonlyMap<number, string> = new Map()): KitLight {
  const articulation = note.getPercussionArticulation();
  return articulation ? lightOfArticulation(articulation, fileNames) : lightForNoteKey(note.realValue, fileNames);
}

/**
 * The ride stroke drum notation marks on an articulation the default kit does not name: the
 * cymbal-edge symbol the edge, a diamond notehead the bell and a cross notehead the bow. Null for a
 * notehead that marks none, such as the plain one alphaTab gives a MusicXML instrument, which then
 * keeps its key's light.
 */
function rideStroke(articulation: Pick<model.InstrumentArticulation, 'techniqueSymbol' | 'noteHeadDefault'>): PieceState | null {
  if (articulation.techniqueSymbol === model.MusicFontSymbol.PictEdgeOfCymbal) return 'edge';
  if (articulation.noteHeadDefault === model.MusicFontSymbol.NoteheadDiamondWhite) return 'bell';
  if (articulation.noteHeadDefault === model.MusicFontSymbol.NoteheadXBlack) return 'bow';
  return null;
}

/** Lights of single hits, by where the player reports them: their tick and note key. */
export type TracedLights = ReadonlyMap<string, KitLight>;

const hitId = (tick: number, noteKey: number): string => `${tick}:${noteKey}`;

/** An articulation a track plays whose output MIDI number would light it wrong, with its own light. */
interface Misread {
  articulation: model.InstrumentArticulation;
  light: KitLight;
}

/**
 * For each drum track, the light of every hit whose note key would light it wrong. A heard note-on
 * carries its key but not the articulation that played it, and the default kit plays many strokes on
 * a shared key: a snare hit and a rim shot on 38, a cymbal and its choke, Ride (edge) and
 * Ride (middle) on 51, every Ride Cymbal 2 stroke on 59. To tell them apart the MIDI file is
 * generated once more, as the player's own is, with each such articulation playing a key of its own
 * (1, 2, ...) and every other articulation of its track key 0. Where a note sounds does not depend
 * on its key, so each note-on of that file has the tick of the same note in the file the player
 * plays, repeats and simile bars included.
 */
export function tracedLightsByTrack(score: model.Score, settings: Settings): Map<number, TracedLights> {
  const traced = new Map<number, Misread[]>();
  for (const track of score.tracks) {
    const played = playedArticulations(track);
    const fileNames = articulationNames(track);
    const misread = track.percussionArticulations.flatMap((articulation) => {
      const light = played.has(articulation) ? articulationLight(articulation, fileNames) : null;
      return light ? [{ articulation, light }] : [];
    });
    if (misread.length > 0) traced.set(track.index, misread);
  }
  const lightsByTrack = new Map<number, Map<string, KitLight>>();
  if (traced.size === 0) return lightsByTrack;

  for (const event of tracingFile(score, settings, traced).events) {
    if (event.type !== midi.MidiEventType.NoteOn) continue;
    const { channel, noteKey, tick } = event as midi.NoteOnEvent;
    const misread = traced.get(event.track)?.[noteKey - 1];
    if (!misread || !isPercussionChannel(channel)) continue;
    const lights = lightsByTrack.get(event.track) ?? new Map<string, KitLight>();
    lights.set(hitId(tick, misread.articulation.outputMidiNumber), misread.light);
    lightsByTrack.set(event.track, lights);
  }
  return lightsByTrack;
}

/** The light of a heard drum hit of the followed track: its traced light, or else its note key's. */
export function lightOfHit(
  hit: midi.NoteOnEvent,
  traced: TracedLights | undefined,
  fileNames: ReadonlyMap<number, string>,
): KitLight {
  return traced?.get(hitId(hit.tick, hit.noteKey)) ?? lightForNoteKey(hit.noteKey, fileNames);
}

/** As much of a track as holds its notes. */
export interface TrackNotesSource<Note> {
  staves: ReadonlyArray<{
    isPercussion: boolean;
    bars: ReadonlyArray<{ voices: ReadonlyArray<{ beats: ReadonlyArray<{ notes: ReadonlyArray<Note> }> }> }>;
  }>;
}

function* notesOf<Note>(track: TrackNotesSource<Note>): Generator<Note> {
  for (const staff of track.staves) {
    // A track can hold a pitched staff beside its drum staff; its notes name no drum.
    if (!staff.isPercussion) continue;
    for (const bar of staff.bars) {
      for (const voice of bar.voices) {
        for (const beat of voice.beats) yield* beat.notes;
      }
    }
  }
}

/** Each different light the notes of a track give, in the order the track first plays them. */
export function lightsOfTrack(track: TrackNotesSource<DrumNote>, fileNames: ReadonlyMap<number, string> = new Map()): KitLight[] {
  const lights: KitLight[] = [];
  for (const note of notesOf(track)) {
    const light = lightOfNote(note, fileNames);
    if (!lights.some((found) => sameLight(found, light))) lights.push(light);
  }
  return lights;
}

function playedArticulations(track: model.Track): Set<model.InstrumentArticulation> {
  const played = new Set<model.InstrumentArticulation>();
  for (const note of notesOf(track)) {
    const articulation = note.getPercussionArticulation();
    if (articulation) played.add(articulation);
  }
  return played;
}

function tracingFile(score: model.Score, settings: Settings, traced: ReadonlyMap<number, Misread[]>): midi.MidiFile {
  const keys = new Map<model.InstrumentArticulation, number>();
  for (const [trackIndex, misread] of traced) {
    for (const articulation of score.tracks[trackIndex].percussionArticulations) {
      keys.set(articulation, articulation.outputMidiNumber);
      articulation.outputMidiNumber = misread.findIndex((entry) => entry.articulation === articulation) + 1;
    }
  }
  // The keys go back before anything else reads the score: the generator runs in this same call.
  try {
    const file = new midi.MidiFile();
    new midi.MidiFileGenerator(score, settings, new midi.AlphaSynthMidiFileHandler(file)).generate();
    return file;
  } finally {
    for (const [articulation, key] of keys) articulation.outputMidiNumber = key;
  }
}
