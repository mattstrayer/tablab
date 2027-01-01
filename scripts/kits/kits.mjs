// The drum kits Kitlight builds from recorded samples, and where each sample comes from.
// Both libraries are published under CC0 1.0, which allows copying, changing and redistributing them.

/** A microphone level as the library's own mapping sets it: a MIDI controller value out of 127. */
const level = (controller) => controller / 127;

/** `keys` as plain numbers play the sample untuned; `{ key, cents }` retunes it for a neighbouring General MIDI key. */
const tuned = (key, cents) => ({ key, cents });

/**
 * Pan is the share of full left (negative) or right, as the drummer hears the kit, which is how Kitlight draws it.
 */
const PAN = {
  kick: 0,
  snare: -8,
  hihat: -40,
  tom1: -18,
  tom2: 6,
  tom3: 22,
  floor: 38,
  crash1: -34,
  crash2: 28,
  ride: 36,
  china: 46,
  splash: -10,
};

/** Every hi-hat sound shares one exclusive class, so a closed or pedal hit ends a ringing open one. */
const HIHAT_CHOKE = 21;

const bigRusty = (piece, microphones) =>
  Object.entries(microphones).map(([mic, gain]) => ({ dir: `Samples/${piece}/${mic}`, ...gain }));

// The levels of the library's full kit (Programs/01-full.sfz). It plays the kick from its own microphone alone;
// the overheads are added here at a low level, high-passed at 300 Hz as the library's kick mapping does.
const RUSTY_DRUM = { cl: { gain: level(100) }, oh: { gain: level(70) } };
const RUSTY_SNARE = { btm: { gain: level(100) }, top: { gain: level(40) }, oh: { gain: level(60) } };
const RUSTY_HIHAT = { cl: { gain: level(100) }, oh: { gain: level(100) } };
const RUSTY_CYMBAL = { cl: { gain: level(40) }, oh: { gain: level(100) } };
const RUSTY_KICK = { kick: { gain: level(100) }, oh: { gain: level(50), highpass: 300 } };

/** @type {KitSource} */
const BIG_RUSTY_DRUMS = {
  name: 'Big Rusty Drums',
  author: 'Karoryfer Samples',
  licence: 'CC0 1.0 Universal',
  repository: 'https://github.com/sfzinstruments/karoryfer.big-rusty-drums',
  commit: 'f07ce00df34a46b6b08375be56fe116cf15782bc',
};

/** @type {KitSource} */
const VIRTUOSITY_DRUMS = {
  name: 'Virtuosity Drums',
  author: 'Versilian Studios and Karoryfer Samples',
  licence: 'CC0 1.0 Universal',
  repository: 'https://github.com/sfzinstruments/virtuosity_drums',
  commit: '9f04cf9a734527edfbb0a4eee1f674e45bbf71bc',
};

// The library's basic kit plays every hit through these three microphones at full level.
const VIRTUOSITY_MICS = ['kickmic', 'snaremic', 'oh'];
const virtuosity = (piece, articulation) => ({
  mics: VIRTUOSITY_MICS.map((mic) => ({ dir: `Samples/${mic}/${piece}`, gain: 1, prefix: `${mic}_` })),
  file: `${piece}_${articulation}`,
});

/**
 * `layers` are the library's velocity layers to keep, soft to loud; `file` has `{layer}` where the layer number goes.
 * `seconds` is the longest a sample is kept before it fades out.
 */
export const KITS = [
  {
    id: 'rock',
    title: 'Kitlight Rock Kit',
    source: BIG_RUSTY_DRUMS,
    pieces: [
      { name: 'Kick', keys: [35, 36], pan: PAN.kick, mics: bigRusty('kick_24/kick', RUSTY_KICK), file: 'k_vl{layer}_rr1.flac', layers: [4, 7, 10, 12, 14], seconds: 1.2 },
      { name: 'Snare', keys: [38], pan: PAN.snare, mics: bigRusty('snare_14/center', RUSTY_SNARE), file: 'sn_center_vl{layer}_rr1.flac', layers: [2, 4, 6, 8, 10], seconds: 1.5 },
      { name: 'Snare rim', keys: [40], pan: PAN.snare, mics: bigRusty('snare_14/rimshot', RUSTY_SNARE), file: 'sn_rims_vl{layer}_rr1.flac', layers: [2, 4, 5, 6], seconds: 1.5 },
      { name: 'Cross-stick', keys: [37], pan: PAN.snare, mics: bigRusty('snare_14/sidestick', RUSTY_SNARE), file: 'sn_ss_vl{layer}_rr1.flac', layers: [2, 3, 4], seconds: 0.8 },
      { name: 'Hi-hat closed', keys: [42], pan: PAN.hihat, choke: HIHAT_CHOKE, mics: bigRusty('hihat_14/cl', RUSTY_HIHAT), file: 'ht_cl_vl{layer}_rr1.flac', layers: [2, 3, 4, 5, 6], seconds: 0.7 },
      { name: 'Hi-hat pedal', keys: [44], pan: PAN.hihat, choke: HIHAT_CHOKE, mics: bigRusty('hihat_14/chik', RUSTY_HIHAT), file: 'ht_chik_vl{layer}_rr1.flac', layers: [2, 4, 5], seconds: 0.6 },
      { name: 'Hi-hat open', keys: [46], pan: PAN.hihat, choke: HIHAT_CHOKE, mics: bigRusty('hihat_14/open', RUSTY_HIHAT), file: 'ht_open_vl{layer}_rr1.flac', layers: [2, 4, 5, 6], seconds: 3 },
      { name: 'Tom 14', keys: [tuned(50, 200), 48], pan: PAN.tom1, mics: bigRusty('tom_14/center', RUSTY_DRUM), file: 't14_vl{layer}_rr1.flac', layers: [2, 4, 6], seconds: 2.5 },
      { name: 'Tom 15', keys: [47], pan: PAN.tom2, mics: bigRusty('tom_15/center', RUSTY_DRUM), file: 't15_vl{layer}_rr1.flac', layers: [3, 5, 7], seconds: 2.5 },
      { name: 'Tom 15 low', keys: [tuned(45, -200)], pan: PAN.tom3, sameSamplesAs: 'Tom 15' },
      { name: 'Tom 18', keys: [43], pan: PAN.floor, mics: bigRusty('tom_18/center', RUSTY_DRUM), file: 't18_vl{layer}_rr1.flac', layers: [3, 6, 8], seconds: 3 },
      { name: 'Tom 22', keys: [41], pan: PAN.floor, mics: bigRusty('tom_22/center', RUSTY_DRUM), file: 't22_vl{layer}_rr1.flac', layers: [3, 5, 7], seconds: 3 },
      { name: 'Crash 17', keys: [49], pan: PAN.crash1, mics: bigRusty('crash_17/cr', RUSTY_CYMBAL), file: 'cr_vl{layer}_rr1.flac', layers: [2, 4, 5], seconds: 6 },
      // The library has no splash cymbal: the crash a fifth higher rings shorter and brighter, as a small cymbal does.
      { name: 'Splash', keys: [tuned(55, 700)], pan: PAN.splash, sameSamplesAs: 'Crash 17' },
      { name: 'Crash 17 sizzle', keys: [57], pan: PAN.crash2, mics: bigRusty('crash_sizzle_17/cr', RUSTY_CYMBAL), file: 'crs_vl{layer}_rr1.flac', layers: [2, 4, 6], seconds: 6 },
      { name: 'Ride bow', keys: [51], pan: PAN.ride, mics: bigRusty('ride_22/rd', RUSTY_CYMBAL), file: 'rd_vl{layer}_rr1.flac', layers: [3, 6, 8, 10], seconds: 5 },
      { name: 'Ride bell', keys: [53], pan: PAN.ride, mics: bigRusty('ride_22/bl', RUSTY_CYMBAL), file: 'rd_bl_vl{layer}_rr1.flac', layers: [2, 3, 4], seconds: 5 },
      { name: 'Ride edge', keys: [59], pan: PAN.ride, mics: bigRusty('ride_22/ed', RUSTY_CYMBAL), file: 'rd_ed_vl{layer}_rr1.flac', layers: [2, 3, 4], seconds: 6 },
      { name: 'China', keys: [52], pan: PAN.china, mics: bigRusty('china_18/cn', RUSTY_CYMBAL), file: 'cn_vl{layer}_rr1.flac', layers: [2, 4, 5], seconds: 5 },
    ],
  },
  {
    id: 'jazz',
    title: 'Kitlight Jazz Kit',
    source: VIRTUOSITY_DRUMS,
    pieces: [
      { name: 'Kick', keys: [35, 36], pan: PAN.kick, ...virtuosity('kick', 'snon_vl{layer}_rr1.flac'), layers: [1, 2, 3, 4], seconds: 1.5 },
      { name: 'Snare', keys: [38], pan: PAN.snare, ...virtuosity('snare', 'center_vl{layer}.flac'), layers: [8, 16, 24, 30, 36], seconds: 1.5 },
      { name: 'Snare rim', keys: [40], pan: PAN.snare, ...virtuosity('snare', 'rimshot_vl{layer}.flac'), layers: [4, 8, 10, 12], seconds: 1.5 },
      { name: 'Cross-stick', keys: [37], pan: PAN.snare, ...virtuosity('snare', 'crossstick_vl{layer}.flac'), layers: [6, 11, 16], seconds: 0.8 },
      { name: 'Hi-hat closed', keys: [42], pan: PAN.hihat, choke: HIHAT_CHOKE, ...virtuosity('hh', 'closed_vl{layer}_rr1.flac'), layers: [1, 2, 3, 4], seconds: 0.7 },
      { name: 'Hi-hat pedal', keys: [44], pan: PAN.hihat, choke: HIHAT_CHOKE, ...virtuosity('hh', 'pedal_vl{layer}_rr1.flac'), layers: [1, 2, 3], seconds: 0.6 },
      { name: 'Hi-hat open', keys: [46], pan: PAN.hihat, choke: HIHAT_CHOKE, ...virtuosity('hh', 'open_vl{layer}_rr1.flac'), layers: [1, 2, 3, 4], seconds: 3 },
      // The kit has two toms, so each serves the General MIDI toms next to its own.
      { name: 'High tom', keys: [tuned(50, 200), 48], pan: PAN.tom1, ...virtuosity('htom', 'center_vl{layer}.flac'), layers: [6, 11, 16], seconds: 2.5 },
      { name: 'High tom low', keys: [tuned(47, -200)], pan: PAN.tom2, sameSamplesAs: 'High tom' },
      { name: 'Low tom high', keys: [tuned(45, 200)], pan: PAN.tom3, sameSamplesAs: 'Low tom' },
      { name: 'Low tom', keys: [43, tuned(41, -200)], pan: PAN.floor, ...virtuosity('ltom', 'center_vl{layer}.flac'), layers: [6, 11, 16], seconds: 3 },
      { name: 'Crash', keys: [49], pan: PAN.crash1, ...virtuosity('crash', 'crash_vl{layer}_rr1.flac'), layers: [1, 2, 3], seconds: 6 },
      // The library has no splash cymbal: the crash a fifth higher rings shorter and brighter, as a small cymbal does.
      { name: 'Splash', keys: [tuned(55, 700)], pan: PAN.splash, sameSamplesAs: 'Crash' },
      { name: 'Crash sizzle', keys: [57], pan: PAN.crash2, ...virtuosity('crash', 'sizzle_vl{layer}_rr1.flac'), layers: [1, 2, 3], seconds: 6 },
      { name: 'Ride bow', keys: [51], pan: PAN.ride, ...virtuosity('ride', 'ride_vl{layer}_rr1.flac'), layers: [1, 2, 3], seconds: 5 },
      { name: 'Ride bell', keys: [53], pan: PAN.ride, ...virtuosity('ride', 'bell_vl{layer}_rr1.flac'), layers: [1, 2, 3], seconds: 5 },
      // General MIDI's second ride is the kit's flat ride, and its china the flat ride crashed on its edge.
      { name: 'Flat ride', keys: [59], pan: PAN.ride, ...virtuosity('flatride', 'ride_vl{layer}_rr1.flac'), layers: [1, 2, 3], seconds: 6 },
      { name: 'Flat ride crash', keys: [52], pan: PAN.china, ...virtuosity('flatride', 'crash_vl{layer}.flac'), layers: [2, 3, 4], seconds: 5 },
    ],
  },
];

/** The sample files of `kit`, as paths in its source repository. */
export function sourceFilesOf(kit) {
  const files = [];
  for (const piece of kit.pieces) {
    if (!piece.mics) continue;
    for (const layer of piece.layers) {
      for (const mic of piece.mics) files.push(sourcePath(piece, mic, layer));
    }
  }
  return files;
}

export function sourcePath(piece, mic, layer) {
  return `${mic.dir}/${mic.prefix ?? ''}${piece.file.replace('{layer}', String(layer))}`;
}

/**
 * @typedef {{ name: string, author: string, licence: string, repository: string, commit: string }} KitSource
 */
