import { midi, model, type Settings } from '@coderline/alphatab';
import { articulationNames } from '../player/tracks';
import { lightForArticulation, lightForNoteKey, sameLight, type KitLight, type PieceId, type PieceState } from './mapping';
import kickPans from './kickPans.json';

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

/** Only tracks that play both kick keys draw them apart; other tracks can still play either kick in the middle. */
export function doubleKickTracks(notesByTrack: ReadonlyMap<number, TrackNotes>): Set<number> {
  return new Set([...notesByTrack].filter(([, notes]) => kickPans.every(({ key }) => notes.has(key))).map(([track]) => track));
}

/** The stereo keys are local to the recorded fonts; leave the score's articulations and traced lights intact. */
export function routeDoubleKicks(file: midi.MidiFile, tracks: ReadonlySet<number>): void {
  for (const event of file.events) {
    if (event.type !== midi.MidiEventType.NoteOn && event.type !== midi.MidiEventType.NoteOff) continue;
    const note = event as midi.NoteOnEvent | midi.NoteOffEvent;
    if (!tracks.has(note.track) || !isPercussionChannel(note.channel)) continue;
    const kick = kickPans.find(({ key }) => key === note.noteKey);
    if (kick) note.noteKey = kick.stereoKey;
  }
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
 * articulation the light of the key it plays, with the stroke read from its notation. `oneRide` is
 * what `playsOneRide` says of the track that plays it. It lives here rather than in `mapping.ts`
 * because it reads alphaTab values, and the kit loads `mapping.ts` before alphaTab.
 */
export function lightOfArticulation(
  articulation: ArticulationLike,
  fileNames: ReadonlyMap<number, string> = new Map(),
  oneRide = false,
): KitLight {
  return onOneRide(ownLight(articulation, fileNames), oneRide);
}

function ownLight(articulation: ArticulationLike, fileNames: ReadonlyMap<number, string>): KitLight {
  const named = lightForArticulation(articulation);
  if (named) return named;
  const onKey = lightForNoteKey(articulation.outputMidiNumber, fileNames);
  if (onKey.kind !== 'piece') return onKey;
  const stroke = writtenStroke(onKey.piece, articulation);
  return stroke ? { ...onKey, state: stroke } : onKey;
}

const onOneRide = (light: KitLight, oneRide: boolean): KitLight =>
  oneRide && light.kind === 'piece' && light.piece === 'ride2' ? { ...light, piece: 'ride' } : light;

/** A drum note, as much of alphaTab's `Note` as says how it lights. */
export interface DrumNote {
  /** The MIDI key alphaTab plays for the note; for a drum note, its articulation's output MIDI number. */
  realValue: number;
  /** 0 on a note alphaTab shows but never plays: a cue note, or a tie that continues no drum. */
  playbackVelocity: number | null;
  getPercussionArticulation(): ArticulationLike | null;
}

/**
 * The light of a note of the score, which the kit shows when the note is heard and the drum tab
 * writes. `oneRide` is what `playsOneRide` says of the note's track.
 */
export function lightOfNote(note: DrumNote, fileNames: ReadonlyMap<number, string> = new Map(), oneRide = false): KitLight {
  const articulation = note.getPercussionArticulation();
  return articulation ? lightOfArticulation(articulation, fileNames, oneRide) : lightForNoteKey(note.realValue, fileNames);
}

const CYMBALS: ReadonlySet<PieceId> = new Set(['crash1', 'crash2', 'ride', 'ride2', 'china', 'splash']);

/**
 * The stroke drum notation marks on an articulation the default kit does not name, such as one of
 * a Guitar Pro kit whose pieces go by other names, written the way Guitar Pro writes its own: a
 * staccato dot over a cymbal its choke; on a ride the cymbal-edge symbol the edge, a diamond
 * notehead the bell and a cross notehead the bow; a diamond notehead on the snare a rim shot; a
 * slashed circle on the hi-hat half open. Null for notation that marks none, such as the plain
 * notehead alphaTab gives a MusicXML instrument, which then keeps its key's light.
 */
function writtenStroke(
  piece: PieceId,
  { techniqueSymbol, noteHeadDefault }: Pick<model.InstrumentArticulation, 'techniqueSymbol' | 'noteHeadDefault'>,
): PieceState | null {
  const { MusicFontSymbol } = model;
  if (CYMBALS.has(piece) && techniqueSymbol === MusicFontSymbol.ArticStaccatoAbove) return 'choke';
  if (piece === 'ride' || piece === 'ride2') {
    if (techniqueSymbol === MusicFontSymbol.PictEdgeOfCymbal) return 'edge';
    if (noteHeadDefault === MusicFontSymbol.NoteheadDiamondWhite) return 'bell';
    if (noteHeadDefault === MusicFontSymbol.NoteheadXBlack) return 'bow';
  }
  if (piece === 'snare' && noteHeadDefault === MusicFontSymbol.NoteheadDiamondWhite) return 'rimShot';
  if (piece === 'hihat' && noteHeadDefault === MusicFontSymbol.NoteheadCircleSlash) return 'half';
  return null;
}

/**
 * Lights of single hits, by where the player reports them: their tick and note key. More than one
 * where a track plays several strokes on one key at once, such as the left and the right maraca.
 */
export type TracedLights = ReadonlyMap<string, readonly KitLight[]>;

const hitId = (tick: number, noteKey: number): string => `${tick}:${noteKey}`;

/** An articulation a track plays on a key that does not say which stroke was heard, with its own light. */
interface Traced {
  articulation: model.InstrumentArticulation;
  light: KitLight;
}

/**
 * For each drum track, the lights of every hit whose note key would light it wrong. A heard note-on
 * carries its key but not the articulation that played it, and the default kit plays many strokes on
 * a shared key: a snare hit and a rim shot on 38, a cymbal and its choke, Ride (edge) and
 * Ride (middle) on 51, every Ride Cymbal 2 stroke on 59. To tell them apart the MIDI file is
 * generated once more, as the player's own is, with each articulation on such a key playing a key of
 * its own (1, 2, ...) and every other articulation of its track key 0. Where a note sounds does not
 * depend on its key, so each note-on of that file has the tick of the same note in the file the
 * player plays, repeats and simile bars included.
 */
export function tracedLightsByTrack(score: model.Score, settings: Settings): Map<number, TracedLights> {
  const tracedByTrack = new Map<number, Traced[]>();
  for (const track of score.tracks) {
    const fileNames = articulationNames(track);
    const oneRide = playsOneRide(track);
    const played = [...playedArticulations(track)].map((articulation) => ({
      articulation,
      light: lightOfArticulation(articulation, fileNames, oneRide),
    }));
    const misreadKeys = new Set(
      played
        .filter(({ articulation, light }) => !sameLight(light, lightForNoteKey(articulation.outputMidiNumber, fileNames)))
        .map(({ articulation }) => articulation.outputMidiNumber),
    );
    // A stroke its key does light right is traced too when another stroke shares the key: both can
    // sound at one tick, and the hit then lights both.
    const traced = played.filter(({ articulation }) => misreadKeys.has(articulation.outputMidiNumber));
    if (traced.length > 0) tracedByTrack.set(track.index, traced);
  }
  const lightsByTrack = new Map<number, Map<string, KitLight[]>>();
  if (tracedByTrack.size === 0) return lightsByTrack;

  for (const event of tracingFile(score, settings, tracedByTrack).events) {
    if (event.type !== midi.MidiEventType.NoteOn) continue;
    const { channel, noteKey, tick } = event as midi.NoteOnEvent;
    const traced = tracedByTrack.get(event.track)?.[noteKey - 1];
    if (!traced || !isPercussionChannel(channel)) continue;
    const lights = lightsByTrack.get(event.track) ?? new Map<string, KitLight[]>();
    const id = hitId(tick, traced.articulation.outputMidiNumber);
    const atHit = lights.get(id) ?? [];
    if (!atHit.some((light) => sameLight(light, traced.light))) atHit.push(traced.light);
    lights.set(id, atHit);
    lightsByTrack.set(event.track, lights);
  }
  return lightsByTrack;
}

/** The lights of a heard drum hit of the followed track: its traced lights, or else its note key's. */
export function lightsOfHit(
  hit: midi.NoteOnEvent,
  traced: TracedLights | undefined,
  fileNames: ReadonlyMap<number, string>,
  stereoKicks = false,
): readonly KitLight[] {
  const key = (stereoKicks ? kickPans.find(({ stereoKey }) => stereoKey === hit.noteKey)?.key : undefined) ?? hit.noteKey;
  return traced?.get(hitId(hit.tick, key)) ?? [lightForNoteKey(key, fileNames)];
}

/** As much of a track as holds its notes. */
export interface TrackNotesSource<Note> {
  staves: ReadonlyArray<{
    isPercussion: boolean;
    bars: ReadonlyArray<{ voices: ReadonlyArray<{ beats: ReadonlyArray<{ notes: ReadonlyArray<Note> }> }> }>;
  }>;
}

/** The notes of a track's drum staves that are played. */
function* notesOf<Note extends { playbackVelocity: number | null }>(track: TrackNotesSource<Note>): Generator<Note> {
  for (const staff of track.staves) {
    // A track can hold a pitched staff beside its drum staff; its notes name no drum.
    if (!staff.isPercussion) continue;
    for (const bar of staff.bars) {
      for (const voice of bar.voices) {
        for (const beat of voice.beats) {
          for (const note of beat.notes) {
            if (note.playbackVelocity !== 0) yield note;
          }
        }
      }
    }
  }
}

/**
 * True when a track plays one ride and some or all of it on Ride Cymbal 2: when Ride Cymbal 2 is the
 * only ride it plays, or when the only stroke it plays on Ride Cymbal 2 is the bell. alphaTab reads the
 * ride bell of a Guitar Pro 6 file as Ride Cymbal 2's bell, on Ride Cymbal 2's key, though a Guitar Pro 6
 * kit has one ride. Such a track's Ride Cymbal 2 strokes belong to its one ride, drawn where the first
 * ride is. A track that plays another stroke on Ride Cymbal 2 beside the first ride was written for two
 * rides. The kit, the drum tab and the traced lights all ask this of a track before they read its notes.
 */
export function playsOneRide(track: TrackNotesSource<DrumNote>): boolean {
  let firstRide = false;
  let secondRide = false;
  let onlyBell = true;
  for (const note of notesOf(track)) {
    const light = lightOfNote(note);
    if (light.kind !== 'piece') continue;
    if (light.piece === 'ride') firstRide = true;
    if (light.piece !== 'ride2') continue;
    secondRide = true;
    if (light.state !== 'bell') onlyBell = false;
  }
  return secondRide && (!firstRide || onlyBell);
}

/** The key alphaTab's default drum kit plays each stroke of the first ride on. */
function firstRideKeys(): Map<PieceState, number> {
  const kit = new model.Track();
  kit.registerDefaultPercussionArticulations();
  const keys = new Map<PieceState, number>();
  for (const articulation of kit.percussionArticulations) {
    const light = lightForArticulation(articulation);
    if (light?.kind === 'piece' && light.piece === 'ride') keys.set(light.state, articulation.outputMidiNumber);
  }
  return keys;
}

/**
 * Moves the Ride Cymbal 2 strokes of each track that plays one ride (`playsOneRide`) to the keys the
 * first ride plays them on. The recorded kit sounds play Ride Cymbal 2's key on the left, where the kit
 * draws a second ride, and the first ride's keys on the right, where the kit draws a track's one ride.
 * alphaTab generates the player's MIDI file after its `scoreLoaded` event, which is where this is
 * called. A track owns its articulations, so the change stays with the track's score.
 */
export function playOneRideOnFirstRideKeys(score: model.Score): void {
  let keys: Map<PieceState, number> | null = null;
  for (const track of score.tracks) {
    if (!playsOneRide(track)) continue;
    keys ??= firstRideKeys();
    const fileNames = articulationNames(track);
    for (const articulation of track.percussionArticulations) {
      const light = ownLight(articulation, fileNames);
      if (light.kind !== 'piece' || light.piece !== 'ride2') continue;
      articulation.outputMidiNumber = keys.get(light.state) ?? keys.get('bow')!;
    }
  }
}

/** Each different light the played notes of a track give, in the order the track first plays them. */
export function lightsOfTrack(track: TrackNotesSource<DrumNote>, fileNames: ReadonlyMap<number, string> = new Map()): KitLight[] {
  const oneRide = playsOneRide(track);
  const lights: KitLight[] = [];
  for (const note of notesOf(track)) {
    const light = lightOfNote(note, fileNames, oneRide);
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

function tracingFile(score: model.Score, settings: Settings, tracedByTrack: ReadonlyMap<number, Traced[]>): midi.MidiFile {
  const keys = new Map<model.InstrumentArticulation, number>();
  for (const [trackIndex, traced] of tracedByTrack) {
    for (const articulation of score.tracks[trackIndex].percussionArticulations) {
      keys.set(articulation, articulation.outputMidiNumber);
      articulation.outputMidiNumber = traced.findIndex((entry) => entry.articulation === articulation) + 1;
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
