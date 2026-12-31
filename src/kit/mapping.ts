import { model } from '@coderline/alphatab';

// General MIDI percussion key numbers, which alphaTab plays for every drum note: a Guitar Pro 3-5
// file writes them directly and a Guitar Pro 6-8 or MusicXML articulation carries its own
// "output MIDI number" that alphaTab plays instead.

export const PIECE_IDS = [
  'kick',
  'snare',
  'hihat',
  'tom1',
  'tom2',
  'tom3',
  'floor',
  'crash1',
  'crash2',
  'ride',
  'china',
  'splash',
] as const;

export type PieceId = (typeof PIECE_IDS)[number];

/** How a piece was struck; only these states look different on the drawn kit. */
export type PieceState = 'hit' | 'crossStick' | 'closed' | 'open' | 'pedal' | 'bow' | 'bell' | 'edge';

export type KitLight =
  | { kind: 'piece'; piece: PieceId; state: PieceState }
  | { kind: 'other'; key: number; name: string };

export const DEFAULT_STATE: Readonly<Record<PieceId, PieceState>> = {
  kick: 'hit',
  snare: 'hit',
  hihat: 'closed',
  tom1: 'hit',
  tom2: 'hit',
  tom3: 'hit',
  floor: 'hit',
  crash1: 'hit',
  crash2: 'hit',
  ride: 'bow',
  china: 'hit',
  splash: 'hit',
};

const piece = (id: PieceId, state: PieceState = DEFAULT_STATE[id]): KitLight => ({ kind: 'piece', piece: id, state });

// The kit has four toms for the six General MIDI tom keys: the two highest share the high tom
// and the two lowest share the floor tom.
const PIECE_BY_KEY: ReadonlyMap<number, KitLight> = new Map([
  [35, piece('kick')],
  [36, piece('kick')],
  [38, piece('snare')],
  [40, piece('snare')],
  [37, piece('snare', 'crossStick')],
  [42, piece('hihat', 'closed')],
  [46, piece('hihat', 'open')],
  [44, piece('hihat', 'pedal')],
  [50, piece('tom1')],
  [48, piece('tom1')],
  [47, piece('tom2')],
  [45, piece('tom3')],
  [43, piece('floor')],
  [41, piece('floor')],
  [49, piece('crash1')],
  [57, piece('crash2')],
  [51, piece('ride', 'bow')],
  [53, piece('ride', 'bell')],
  [59, piece('ride', 'edge')],
  [52, piece('china')],
  [55, piece('splash')],
]);

// General MIDI level 1 and 2 percussion names for the keys the kit has no piece for.
const GM_PERCUSSION_NAMES: ReadonlyMap<number, string> = new Map([
  [27, 'High Q'],
  [28, 'Slap'],
  [29, 'Scratch push'],
  [30, 'Scratch pull'],
  [31, 'Sticks'],
  [32, 'Square click'],
  [33, 'Metronome click'],
  [34, 'Metronome bell'],
  [39, 'Hand clap'],
  [54, 'Tambourine'],
  [56, 'Cowbell'],
  [58, 'Vibraslap'],
  [60, 'High bongo'],
  [61, 'Low bongo'],
  [62, 'Mute high conga'],
  [63, 'Open high conga'],
  [64, 'Low conga'],
  [65, 'High timbale'],
  [66, 'Low timbale'],
  [67, 'High agogo'],
  [68, 'Low agogo'],
  [69, 'Cabasa'],
  [70, 'Maracas'],
  [71, 'Short whistle'],
  [72, 'Long whistle'],
  [73, 'Short guiro'],
  [74, 'Long guiro'],
  [75, 'Claves'],
  [76, 'High wood block'],
  [77, 'Low wood block'],
  [78, 'Mute cuica'],
  [79, 'Open cuica'],
  [80, 'Mute triangle'],
  [81, 'Open triangle'],
  [82, 'Shaker'],
  [83, 'Jingle bell'],
  [84, 'Bell tree'],
  [85, 'Castanets'],
  [86, 'Mute surdo'],
  [87, 'Open surdo'],
]);

/**
 * The light of an articulation that its output MIDI number does not give, or null when that number
 * gives it. alphaTab's default kit plays Ride (edge) on key 51, the key of the bow; the cymbal-edge
 * symbol its notation carries tells the edge apart.
 */
export function articulationLight(
  articulation: Pick<model.InstrumentArticulation, 'outputMidiNumber' | 'techniqueSymbol'>,
): KitLight | null {
  if (articulation.techniqueSymbol !== model.MusicFontSymbol.PictEdgeOfCymbal) return null;
  const onKey = PIECE_BY_KEY.get(articulation.outputMidiNumber);
  if (onKey?.kind !== 'piece' || onKey.piece !== 'ride' || onKey.state === 'edge') return null;
  return piece('ride', 'edge');
}

/**
 * Maps the note key of a played drum note to the piece it lights, or to a named entry for the
 * "other" strip when the kit has no such piece. `fileNames` holds the names the open file gives
 * its own articulations, used only for keys General MIDI does not name.
 */
export function lightForNoteKey(noteKey: number, fileNames: ReadonlyMap<number, string> = new Map()): KitLight {
  const onKit = PIECE_BY_KEY.get(noteKey);
  if (onKit) return onKit;
  const name = GM_PERCUSSION_NAMES.get(noteKey) ?? fileNames.get(noteKey)?.trim() ?? `Percussion ${noteKey}`;
  return { kind: 'other', key: noteKey, name: name || `Percussion ${noteKey}` };
}
