import { midi, model, type Settings } from '@coderline/alphatab';
import { lightForNoteKey, type KitLight, type PieceState } from './mapping';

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

/**
 * The light of an articulation that its output MIDI number does not give, or null when that number
 * gives it. alphaTab's default kit plays some ride strokes on the key of another: Ride (edge) on
 * key 51, the bow's, and all four Ride Cymbal 2 articulations on key 59, which the kit lights as the
 * edge. Their notation tells the stroke apart. It lives here rather than in `mapping.ts` because it
 * reads alphaTab values, and the kit loads `mapping.ts` before alphaTab.
 */
export function articulationLight(
  articulation: Pick<model.InstrumentArticulation, 'outputMidiNumber' | 'techniqueSymbol' | 'noteHeadDefault'>,
): KitLight | null {
  const onKey = lightForNoteKey(articulation.outputMidiNumber);
  if (onKey.kind !== 'piece' || onKey.piece !== 'ride') return null;
  const stroke = rideStroke(articulation);
  return stroke && stroke !== onKey.state ? { kind: 'piece', piece: 'ride', state: stroke } : null;
}

/**
 * The ride stroke drum notation marks: the cymbal-edge symbol the edge, a diamond notehead the bell
 * and a cross notehead the bow. Null for a notehead that marks none, such as the plain one alphaTab
 * gives a MusicXML instrument or the bell tree on the bell's key, which then keeps its key's light.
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
 * carries its key but not the articulation that played it, and alphaTab's default kit plays
 * Ride (edge) and Ride (middle) both on key 51, and every Ride Cymbal 2 stroke on key 59. To tell
 * them apart the MIDI file is generated once more, as the player's own is, with each such
 * articulation playing a key of its own (1, 2, ...) and every other articulation of its track key 0.
 * Where a note sounds does not depend on its key, so each note-on of that file has the tick of the
 * same note in the file the player plays, repeats and simile bars included.
 */
export function tracedLightsByTrack(score: model.Score, settings: Settings): Map<number, TracedLights> {
  const traced = new Map<number, Misread[]>();
  for (const track of score.tracks) {
    const played = playedArticulations(track);
    const misread = track.percussionArticulations.flatMap((articulation) => {
      const light = played.has(articulation) ? articulationLight(articulation) : null;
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

function playedArticulations(track: model.Track): Set<model.InstrumentArticulation> {
  const played = new Set<model.InstrumentArticulation>();
  for (const staff of track.staves) {
    for (const bar of staff.bars) {
      for (const voice of bar.voices) {
        for (const beat of voice.beats) {
          for (const note of beat.notes) {
            const articulation = note.getPercussionArticulation();
            if (articulation) played.add(articulation);
          }
        }
      }
    }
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
