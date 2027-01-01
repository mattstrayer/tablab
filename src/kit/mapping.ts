// Which piece of the kit a drum note lights. alphaTab plays every drum note on a General MIDI
// percussion key: a Guitar Pro 3-5 file writes the key directly, and a Guitar Pro 6-8 or MusicXML
// articulation carries its own "output MIDI number" that alphaTab plays instead.

export const PIECE_IDS = [
  'kick',
  'kick2',
  'snare',
  'hihat',
  'tomHigh',
  'tomHighMid',
  'tomLowMid',
  'tomLow',
  'floorHigh',
  'floorLow',
  'crash1',
  'crash2',
  'ride',
  'ride2',
  'china',
  'splash',
  'cowbell',
  'tambourine',
] as const;

export type PieceId = (typeof PIECE_IDS)[number];

/** How a piece was struck; only these states look different on the drawn kit. */
export type PieceState =
  | 'hit'
  | 'crossStick'
  | 'rimShot'
  | 'closed'
  | 'half'
  | 'open'
  | 'pedal'
  | 'bow'
  | 'bell'
  | 'edge'
  | 'choke';

/** A piece of the kit struck one way, or a sound the kit has no piece for, which goes by its name. */
export type KitLight = { kind: 'piece'; piece: PieceId; state: PieceState } | { kind: 'other'; name: string };

export const DEFAULT_STATE: Readonly<Record<PieceId, PieceState>> = {
  kick: 'hit',
  kick2: 'hit',
  snare: 'hit',
  hihat: 'closed',
  tomHigh: 'hit',
  tomHighMid: 'hit',
  tomLowMid: 'hit',
  tomLow: 'hit',
  floorHigh: 'hit',
  floorLow: 'hit',
  crash1: 'hit',
  crash2: 'hit',
  ride: 'bow',
  ride2: 'bow',
  china: 'hit',
  splash: 'hit',
  cowbell: 'hit',
  tambourine: 'hit',
};

const piece = (id: PieceId, state: PieceState = DEFAULT_STATE[id]): KitLight => ({ kind: 'piece', piece: id, state });
const other = (name: string): KitLight => ({ kind: 'other', name });

// General MIDI names two bass drums, one snare with two sounds, six toms, two crashes and two rides.
// Key 35 is the first kick because alphaTab's own names call it "Kick (hit)" and key 36 "Kick (hit) 2".
const PIECE_BY_KEY: ReadonlyMap<number, KitLight> = new Map([
  [35, piece('kick')],
  [36, piece('kick2')],
  [38, piece('snare')],
  [40, piece('snare')],
  [37, piece('snare', 'crossStick')],
  [42, piece('hihat', 'closed')],
  [46, piece('hihat', 'open')],
  [44, piece('hihat', 'pedal')],
  [50, piece('tomHigh')],
  [48, piece('tomHighMid')],
  [47, piece('tomLowMid')],
  [45, piece('tomLow')],
  [43, piece('floorHigh')],
  [41, piece('floorLow')],
  [49, piece('crash1')],
  [57, piece('crash2')],
  [51, piece('ride', 'bow')],
  [53, piece('ride', 'bell')],
  [59, piece('ride2', 'bow')],
  [52, piece('china')],
  [55, piece('splash')],
  [56, piece('cowbell')],
  [54, piece('tambourine')],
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
 * Maps the note key of a played drum note to the piece it lights, or to a named entry for the
 * "other" strip when the kit has no such piece. `fileNames` holds the names the open file gives
 * its own articulations, used only for keys General MIDI does not name.
 */
export function lightForNoteKey(noteKey: number, fileNames: ReadonlyMap<number, string> = new Map()): KitLight {
  const onKit = PIECE_BY_KEY.get(noteKey);
  if (onKit) return onKit;
  const name = GM_PERCUSSION_NAMES.get(noteKey) ?? fileNames.get(noteKey)?.trim() ?? `Percussion ${noteKey}`;
  return other(name || `Percussion ${noteKey}`);
}

// alphaTab's default drum kit, which is Guitar Pro 7's: every articulation by the element it belongs
// to and its number, as `InstrumentArticulation.uniqueId` writes them. Guitar Pro 3-6 notes, alphaTex
// and Guitar Pro 7-8 files all name their articulations this way. The output key alone cannot stand
// in for it: many strokes share a key (a rim shot plays the snare's 38, a choke its cymbal's key, the
// bell tree the ride bell's 53), and a file may play an element on another key than the default kit does.
const LIGHT_BY_ARTICULATION: ReadonlyMap<string, KitLight> = new Map(
  (
    [
      [piece('snare'), 'Snare.38', 'Electric Snare.40'],
      [piece('snare', 'crossStick'), 'Snare.37'],
      [piece('snare', 'rimShot'), 'Snare.91'],
      [piece('hihat', 'closed'), 'Charley.42'],
      [piece('hihat', 'half'), 'Charley.92'],
      [piece('hihat', 'open'), 'Charley.46'],
      [piece('hihat', 'pedal'), 'Charley.44'],
      [piece('kick'), 'Acoustic Kick Drum.35'],
      [piece('kick2'), 'Kick Drum.36'],
      [piece('tomHigh'), 'Tom Very High.50'],
      [piece('tomHighMid'), 'Tom High.48'],
      [piece('tomLowMid'), 'Tom Medium.47'],
      [piece('tomLow'), 'Tom Low.45'],
      [piece('floorHigh'), 'Tom Very Low.43'],
      [piece('floorLow'), 'Very Low Floor Tom.41'],
      [piece('ride', 'edge'), 'Ride.93'],
      [piece('ride', 'bow'), 'Ride.51'],
      [piece('ride', 'bell'), 'Ride.53'],
      [piece('ride', 'choke'), 'Ride.94'],
      [piece('ride2', 'edge'), 'Ride Cymbal 2.59'],
      [piece('ride2', 'bow'), 'Ride Cymbal 2.126'],
      [piece('ride2', 'bell'), 'Ride Cymbal 2.127'],
      [piece('ride2', 'choke'), 'Ride Cymbal 2.29'],
      [piece('splash'), 'Splash.55'],
      [piece('splash', 'choke'), 'Splash.95'],
      [piece('china'), 'China.52'],
      [piece('china', 'choke'), 'China.96'],
      [piece('crash1'), 'Crash High.49'],
      [piece('crash1', 'choke'), 'Crash High.97'],
      [piece('crash2'), 'Crash Medium.57'],
      [piece('crash2', 'choke'), 'Crash Medium.98'],
      // The kit has one cowbell and one tambourine for every way the default kit plays them.
      [piece('cowbell'), 'Cowbell Low.99', 'Cowbell Low.100', 'Cowbell Medium.56', 'Cowbell Medium.101', 'Cowbell High.102', 'Cowbell High.103'],
      [piece('tambourine'), 'Tambourine.54', 'Tambourine.111', 'Tambourine.112', 'Tambourine.113'],
      [other('Low wood block'), 'Woodblock Low.77'],
      [other('High wood block'), 'Woodblock High.76'],
      [other('High bongo'), 'Bongo High.60', 'Bongo High.104', 'Bongo High.105'],
      [other('Low bongo'), 'Bongo Low.61', 'Bongo Low.106', 'Bongo Low.107'],
      [other('Low timbale'), 'Timbale Low.66'],
      [other('High timbale'), 'Timbale High.65'],
      [other('Low agogo'), 'Agogo Low.68'],
      [other('High agogo'), 'Agogo High.67'],
      [other('Low conga'), 'Conga Low.64', 'Conga Low.108', 'Conga Low.109'],
      [other('High conga'), 'Conga High.63', 'Conga High.110', 'Conga High.62'],
      [other('Low whistle'), 'Whistle Low.72'],
      [other('High whistle'), 'Whistle High.71'],
      [other('Guiro'), 'Guiro.73', 'Guiro.74'],
      [other('Surdo'), 'Surdo.86', 'Surdo.87'],
      [other('Cuica'), 'Cuica.79', 'Cuica.78'],
      [other('Vibraslap'), 'Vibraslap.58'],
      [other('Triangle'), 'Triangle.81', 'Triangle.80'],
      [other('Grancassa'), 'Grancassa.114'],
      [other('Piatti'), 'Piatti.115', 'Piatti.116'],
      [other('Cabasa'), 'Cabasa.69', 'Cabasa.117'],
      [other('Castanets'), 'Castanets.85'],
      [other('Claves'), 'Claves.75'],
      [other('Left maraca'), 'Left Maraca.70', 'Left Maraca.118'],
      [other('Right maraca'), 'Right Maraca.119', 'Right Maraca.120'],
      [other('Shaker'), 'Shaker.82', 'Shaker.122'],
      [other('Bell tree'), 'Bell Tree.84', 'Bell Tree.123'],
      [other('Jingle bell'), 'Jingle Bell.83'],
      [other('Tinkle bell'), 'Tinkle Bell.83'],
      [other('Golpe'), 'Golpe.124', 'Golpe.125'],
      [other('Hand clap'), 'Hand Clap.39'],
      [other('Sticks'), 'Sticks.31'],
      [other('Reverse cymbal'), 'Reverse Cymbal.30'],
      [other('Metronome click'), 'Metronome.33'],
      [other('Metronome bell'), 'Metronome.34'],
    ] as ReadonlyArray<readonly [KitLight, ...string[]]>
  ).flatMap(([light, ...articulations]) => articulations.map((articulation) => [articulation, light] as const)),
);

/** What an articulation is known by: alphaTab's `InstrumentArticulation.elementType` and `id`. */
export interface ArticulationName {
  elementType: string;
  id: number;
}

/**
 * The light of an articulation of alphaTab's default drum kit, or null for any other articulation,
 * such as a MusicXML instrument, which is lit by the key it plays.
 */
export function lightForArticulation(articulation: ArticulationName): KitLight | null {
  return LIGHT_BY_ARTICULATION.get(`${articulation.elementType}.${articulation.id}`) ?? null;
}

export function sameLight(a: KitLight, b: KitLight): boolean {
  if (a.kind === 'piece') return b.kind === 'piece' && a.piece === b.piece && a.state === b.state;
  return b.kind === 'other' && a.name === b.name;
}
