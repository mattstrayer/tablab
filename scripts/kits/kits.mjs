// The drum kits Kitlight builds from recorded samples, and where each sample comes from.
// Every library is published under CC0 1.0 or CC BY 4.0. Both allow copying, changing and redistributing the
// samples; CC BY 4.0 asks for credit and a note of what was changed, which the About page and the README give.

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
  // General MIDI's second ride stands on the left, past the hi-hat.
  ride2: -50,
  china: 46,
  splash: -10,
  // The cowbell is on a post clamped to the kick, and the tambourine on the hi-hat's rod.
  cowbell: 0,
  tambourine: -40,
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

// The library's auxiliary percussion has close, mid, overhead and room microphones; its basic kit plays the close
// and overhead ones at full level.
const virtuosityPerc = (instrument, file) => ({
  mics: [
    { dir: `Samples/perc/close/${instrument}`, suffix: '_Close.wav', gain: 1 },
    { dir: `Samples/perc/oh/${instrument}`, suffix: '_Overhead.wav', gain: 1 },
  ],
  file,
});
/** Virtuosity Drums' cowbell, struck, which the kits whose own library has none play. */
const VIRTUOSITY_COWBELL = { source: VIRTUOSITY_DRUMS, ...virtuosityPerc('cowbell', 'Cowbell1_Normal_v{layer}_rr1'), layers: [1, 2, 3], seconds: 1 };

/** @type {KitSource} */
const VCSL = {
  name: 'VCSL (Versilian Community Sample Library)',
  author: 'Versilian Studios',
  licence: 'CC0 1.0 Universal',
  repository: 'https://github.com/sgossner/VCSL',
  commit: '7f9e4b50cf48d03092cbcb8091c77bc67cd81409',
};

// No kit's own library has a tambourine struck as a drummer strikes one on a kit (Virtuosity Drums' is shaken), so
// every kit plays VCSL's first tambourine struck, which it records with one pair of microphones.
const VCSL_TAMBOURINE = {
  source: VCSL,
  mics: [{ dir: 'Idiophones/Struck Idiophones/Tambourine 1', suffix: '_Mid.wav', gain: 1 }],
  file: 'Tamb1_Hit_v{layer}_rr1',
  layers: [1, 2],
  seconds: 1.5,
};

/** @type {KitSource} */
const MULDJORD_KIT = {
  name: 'MuldjordKit',
  author: 'Lars Muldjord and the DrumGizmo team, in the SFZ port by kinwie',
  licence: 'CC BY 4.0',
  repository: 'https://github.com/sfzinstruments/DrumGizmo.MuldjordKit',
  commit: 'fc165714974aa843125ce88597f341b31376e1d5',
};

/** @type {KitSource} */
const DRS_KIT = {
  name: 'DRSKit',
  author: 'the DrumGizmo team (Lars Muldjord and Bent Bisballe Nyeng) and Jes Eiler of DRSDrums, in the SFZ port by kinwie',
  licence: 'CC BY 4.0',
  repository: 'https://github.com/sfzinstruments/DrumGizmo.DRSKit',
  commit: 'b01448990a31f722542f1812e56159a97a6a2a82',
};

/** @type {KitSource} */
const SWIRLY_DRUMS = {
  name: 'Swirly Drums',
  author: 'Karoryfer Samples',
  licence: 'CC0 1.0 Universal',
  repository: 'https://github.com/sfzinstruments/karoryfer.swirly-drums',
  commit: 'c40dafe0011cb2e54c0c220ff0fa308a11fc60f5',
};

/**
 * A DrumGizmo kit records each hit on every microphone of the kit at once, one file a microphone, named by the
 * hit's number, the piece and the microphone. The hits of a piece are numbered from soft to loud.
 */
const drumGizmo = (kit, piece, microphones) => ({
  mics: Object.entries(microphones).map(([mic, gain]) => ({
    dir: `DrumGizmo/${kit}/Samples/${piece}`,
    suffix: `-${piece}-${mic}.flac`,
    gain,
  })),
  file: '{layer}',
});

// MuldjordKit's files are at the level each microphone was recorded, with no mix of the library's own. Its
// ambience pair is as loud as the close microphones, so it is mixed well under them, which keeps the kit tight.
// The cymbals have no close microphone and play from the overheads.
const MULDJORD_ROOM = { OHL: 1, OHR: 1, AmbL: 0.25, AmbR: 0.25 };
const muldjord = (piece, close = {}) => drumGizmo('MuldjordKit', piece, { ...close, ...MULDJORD_ROOM });

// DRSKit's overheads are nearly as loud as its close microphones. The two of a pair add up when mixed to one
// channel, so each is halved.
const DRS_ROOM = { OHL: 0.5, OHR: 0.5, AmbL: 0.5, AmbR: 0.5 };
const drs = (piece, close = {}) => drumGizmo('DRSKit', piece, { ...close, ...DRS_ROOM });
const DRS_SNARE = { Snare_top: 1, Snare_bottom: 0.5 };

/**
 * Swirly Drums has a dry recording of each hit and a "wet" one of the room. `microphones` are the dry files of a
 * hit by the end of their name, and `room` the share of the wet recording, both as the library's own kit sets them
 * (Programs/Basic_kit.sfz).
 */
const swirly = (folder, name, microphones, room) => ({
  mics: Object.entries(microphones).flatMap(([suffix, gain]) => [
    { dir: `Samples/${folder}`, suffix: `${suffix}.wav`, gain },
    ...(room > 0 ? [{ dir: `Samples/wet/${folder}`, suffix: `${suffix}.wav`, gain: gain * room }] : []),
  ]),
  file: `${name}_vl{layer}_rr1`,
});
const SWIRLY_KICK = { _beater: level(70), _reso: level(100) };
const SWIRLY_SNARE = { _top: level(80), _btm: level(100) };
const SWIRLY_TOM = { '': level(80) };
const SWIRLY_FULL = { '': level(100) };
const SWIRLY_ROOM = { snare: level(50), hihat: level(13), tom: level(35), cymbal: level(40), perc: level(10) };

/**
 * `layers` are the library's velocity layers to keep, soft to loud; `file` has `{layer}` where the layer number goes.
 * `seconds` is the longest a sample is kept before it fades out. A piece with a `source` of its own is recorded in
 * that library, not the kit's.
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
      // General MIDI's second ride is the library's 19-inch sizzle ride.
      { name: 'Sizzle ride', keys: [59], pan: PAN.ride2, mics: bigRusty('ride_sizzle_19/rd', RUSTY_CYMBAL), file: 'rds_vl{layer}_rr1.flac', layers: [3, 6, 8, 10], seconds: 6 },
      { name: 'China', keys: [52], pan: PAN.china, mics: bigRusty('china_18/cn', RUSTY_CYMBAL), file: 'cn_vl{layer}_rr1.flac', layers: [2, 4, 5], seconds: 5 },
      { name: 'Cowbell', keys: [56], pan: PAN.cowbell, ...VIRTUOSITY_COWBELL },
      { name: 'Tambourine', keys: [54], pan: PAN.tambourine, ...VCSL_TAMBOURINE },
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
      { name: 'Flat ride', keys: [59], pan: PAN.ride2, ...virtuosity('flatride', 'ride_vl{layer}_rr1.flac'), layers: [1, 2, 3], seconds: 6 },
      { name: 'Flat ride crash', keys: [52], pan: PAN.china, ...virtuosity('flatride', 'crash_vl{layer}.flac'), layers: [2, 3, 4], seconds: 5 },
      { name: 'Cowbell', keys: [56], pan: PAN.cowbell, ...VIRTUOSITY_COWBELL },
      { name: 'Tambourine', keys: [54], pan: PAN.tambourine, ...VCSL_TAMBOURINE },
    ],
  },
  {
    id: 'metal',
    title: 'Kitlight Metal Kit',
    source: MULDJORD_KIT,
    pieces: [
      // The kick's own microphone holds its low end and the trigger channel its click.
      { name: 'Kick', keys: [35, 36], pan: PAN.kick, ...muldjord('KdrumR', { KdrumR: 1, Trigger: 1 }), layers: [3, 7, 13, 20, 25], seconds: 1 },
      { name: 'Snare', keys: [38], pan: PAN.snare, ...muldjord('Snare', { Snare_top: 1, Snare_bottom: 0.5 }), layers: [6, 15, 27, 42, 54], seconds: 1.2 },
      // The library has no rimshot: the rimshot key plays the harder half of the snare's hits at every strength.
      { name: 'Snare hard', keys: [40], pan: PAN.snare, ...muldjord('Snare', { Snare_top: 1, Snare_bottom: 0.5 }), layers: [24, 38, 48, 56], seconds: 1.2 },
      // MuldjordKit's other snare stroke is a stick left to bounce on the head, and it has no hi-hat pedal. Both
      // come from DRSKit, which the same team recorded.
      { name: 'Cross-stick', keys: [37], pan: PAN.snare, source: DRS_KIT, ...drs('Snare_rim', DRS_SNARE), layers: [2, 5, 8, 10], seconds: 0.8 },
      { name: 'Hi-hat closed', keys: [42], pan: PAN.hihat, choke: HIHAT_CHOKE, ...muldjord('HihatClosed', { Hihat: 1 }), layers: [3, 8, 13, 17, 21], seconds: 0.7 },
      { name: 'Hi-hat pedal', keys: [44], pan: PAN.hihat, choke: HIHAT_CHOKE, source: DRS_KIT, ...drs('Hihat_foot', { Hihat: 1 }), layers: [2, 5, 8], seconds: 0.6 },
      { name: 'Hi-hat open', keys: [46], pan: PAN.hihat, choke: HIHAT_CHOKE, ...muldjord('HihatOpen', { Hihat: 1 }), layers: [3, 6, 9, 12, 17], seconds: 3 },
      { name: 'Tom 1', keys: [tuned(50, 200), 48], pan: PAN.tom1, ...muldjord('Tom1', { Tom1: 1 }), layers: [2, 4, 6, 8], seconds: 2.5 },
      { name: 'Tom 2', keys: [47], pan: PAN.tom2, ...muldjord('Tom2', { Tom2: 1 }), layers: [1, 3, 6, 9], seconds: 2.5 },
      { name: 'Tom 3', keys: [45], pan: PAN.tom3, ...muldjord('Tom3', { Tom3: 1 }), layers: [2, 4, 6, 9], seconds: 3 },
      { name: 'Floor tom', keys: [43, tuned(41, -200)], pan: PAN.floor, ...muldjord('Tom4', { Tom4: 1 }), layers: [2, 4, 7, 10], seconds: 3 },
      { name: 'Crash left', keys: [49], pan: PAN.crash1, ...muldjord('CrashL'), layers: [2, 4, 6, 8], seconds: 6 },
      // The library has no splash cymbal: the crash a fifth higher rings shorter and brighter, as a small cymbal does.
      { name: 'Splash', keys: [tuned(55, 700)], pan: PAN.splash, sameSamplesAs: 'Crash left' },
      { name: 'Crash right', keys: [57], pan: PAN.crash2, ...muldjord('CrashR'), layers: [2, 4, 7, 10], seconds: 6 },
      { name: 'Ride bow', keys: [51], pan: PAN.ride, ...muldjord('RideR', { RideR: 1 }), layers: [1, 3, 6, 8], seconds: 5 },
      { name: 'Ride bell', keys: [53], pan: PAN.ride, ...muldjord('RideRBell', { RideR: 1 }), layers: [2, 4, 6, 8], seconds: 5 },
      // General MIDI's second ride is the kit's second ride cymbal.
      { name: 'Left ride', keys: [59], pan: PAN.ride2, ...muldjord('RideL', { RideL: 1 }), layers: [1, 3, 7, 10], seconds: 6 },
      { name: 'China', keys: [52], pan: PAN.china, ...muldjord('China'), layers: [2, 4, 6, 9], seconds: 5 },
      { name: 'Cowbell', keys: [56], pan: PAN.cowbell, ...VIRTUOSITY_COWBELL },
      { name: 'Tambourine', keys: [54], pan: PAN.tambourine, ...VCSL_TAMBOURINE },
    ],
  },
  {
    id: 'studio',
    title: 'Kitlight Studio Kit',
    source: DRS_KIT,
    pieces: [
      { name: 'Kick', keys: [35, 36], pan: PAN.kick, ...drs('Kdrum_with_contact', { Kdrum_front: 1, Kdrum_back: 1 }), layers: [3, 8, 13, 17, 21], seconds: 1 },
      { name: 'Snare', keys: [38], pan: PAN.snare, ...drs('Snare', DRS_SNARE), layers: [9, 19, 28, 38, 47], seconds: 1.2 },
      // The library has no rimshot: the rimshot key plays the harder half of the snare's hits at every strength.
      { name: 'Snare hard', keys: [40], pan: PAN.snare, ...drs('Snare', DRS_SNARE), layers: [25, 34, 42, 49], seconds: 1.2 },
      { name: 'Cross-stick', keys: [37], pan: PAN.snare, ...drs('Snare_rim', DRS_SNARE), layers: [2, 5, 8, 10], seconds: 0.8 },
      { name: 'Hi-hat closed', keys: [42], pan: PAN.hihat, choke: HIHAT_CHOKE, ...drs('Hihat_closed', { Hihat: 1 }), layers: [3, 6, 9, 13, 17], seconds: 0.7 },
      { name: 'Hi-hat pedal', keys: [44], pan: PAN.hihat, choke: HIHAT_CHOKE, ...drs('Hihat_foot', { Hihat: 1 }), layers: [2, 5, 8], seconds: 0.6 },
      { name: 'Hi-hat open', keys: [46], pan: PAN.hihat, choke: HIHAT_CHOKE, ...drs('Hihat_open', { Hihat: 1 }), layers: [2, 6, 10, 13], seconds: 3 },
      // The kit has one hanging tom and two floor toms, so each serves the General MIDI toms next to its own.
      { name: 'Tom 1', keys: [tuned(50, 200), 48], pan: PAN.tom1, ...drs('Tom1', { Tom1: 1 }), layers: [3, 10, 16, 22], seconds: 2.5 },
      { name: 'Tom 1 low', keys: [tuned(47, -200)], pan: PAN.tom2, sameSamplesAs: 'Tom 1' },
      { name: 'Tom 2 high', keys: [tuned(45, 200)], pan: PAN.tom3, sameSamplesAs: 'Tom 2' },
      { name: 'Tom 2', keys: [43], pan: PAN.floor, ...drs('Tom2', { Tom2: 1 }), layers: [2, 8, 12, 17], seconds: 3 },
      { name: 'Tom 3', keys: [41], pan: PAN.floor, ...drs('Tom3', { Tom3: 1 }), layers: [2, 8, 12, 17], seconds: 3 },
      { name: 'Crash left', keys: [49], pan: PAN.crash1, ...drs('Crash_left_shank'), layers: [2, 5, 8, 10], seconds: 6 },
      // The library has no splash cymbal: the crash a fifth higher rings shorter and brighter, as a small cymbal does.
      { name: 'Splash', keys: [tuned(55, 700)], pan: PAN.splash, sameSamplesAs: 'Crash left' },
      { name: 'Crash right', keys: [57], pan: PAN.crash2, ...drs('Crash_right_shank'), layers: [2, 4, 7, 9], seconds: 6 },
      { name: 'Ride bow', keys: [51], pan: PAN.ride, ...drs('Ride_tip', { Ride: 1 }), layers: [2, 5, 8, 10], seconds: 5 },
      { name: 'Ride bell', keys: [53], pan: PAN.ride, ...drs('Ride_shank_bell', { Ride: 1 }), layers: [2, 4, 7, 9], seconds: 5 },
      // General MIDI's second ride is the ride with a sizzle chain on it, and its china, which the kit does not
      // have, the ride crashed with the shank of the stick.
      { name: 'Sizzle ride', keys: [59], pan: PAN.ride2, ...drs('Ride_tip_chain', { Ride: 1 }), layers: [2, 4, 7, 9], seconds: 6 },
      { name: 'Crashed ride', keys: [52], pan: PAN.china, ...drs('Ride_shank', { Ride: 1 }), layers: [2, 5, 8, 11], seconds: 5 },
      { name: 'Cowbell', keys: [56], pan: PAN.cowbell, ...VIRTUOSITY_COWBELL },
      { name: 'Tambourine', keys: [54], pan: PAN.tambourine, ...VCSL_TAMBOURINE },
    ],
  },
  {
    id: 'brushes',
    title: 'Kitlight Brushes Kit',
    source: SWIRLY_DRUMS,
    pieces: [
      // The library's kick is a marching bass drum played with a pedal; its own kit gives it no room.
      { name: 'Kick', keys: [35, 36], pan: PAN.kick, ...swirly('marching_kick', 'marching_kick', SWIRLY_KICK, 0), layers: [5, 10, 14, 18, 22], seconds: 1 },
      { name: 'Snare', keys: [38], pan: PAN.snare, ...swirly('snare_main', 'snare_hit', SWIRLY_SNARE, SWIRLY_ROOM.snare), layers: [3, 6, 8, 10, 12], seconds: 1.5 },
      // Brushes play no rimshot or cross-stick. The rimshot key plays a hit at the edge of the head, and the
      // cross-stick key a dig: the brush pressed into the head, short and dry.
      { name: 'Snare edge', keys: [40], pan: PAN.snare, ...swirly('snare_edge', 'snare_edge', SWIRLY_SNARE, SWIRLY_ROOM.snare), layers: [3, 6, 8, 10], seconds: 1.5 },
      { name: 'Snare dig', keys: [37], pan: PAN.snare, ...swirly('snare_dig', 'snare_dig', SWIRLY_SNARE, SWIRLY_ROOM.snare), layers: [2, 4, 6], seconds: 0.8 },
      { name: 'Hi-hat closed', keys: [42], pan: PAN.hihat, choke: HIHAT_CHOKE, ...swirly('hat_closed', 'hh_closed', SWIRLY_FULL, SWIRLY_ROOM.hihat), layers: [3, 6, 9, 12], seconds: 0.7 },
      { name: 'Hi-hat pedal', keys: [44], pan: PAN.hihat, choke: HIHAT_CHOKE, ...swirly('hat_foot', 'hh_foot', SWIRLY_FULL, SWIRLY_ROOM.hihat), layers: [3, 6, 9], seconds: 0.6 },
      { name: 'Hi-hat open', keys: [46], pan: PAN.hihat, choke: HIHAT_CHOKE, ...swirly('hat_open', 'hh_open', SWIRLY_FULL, SWIRLY_ROOM.hihat), layers: [4, 8, 11, 14], seconds: 3 },
      { name: 'Tom 8', keys: [50], pan: PAN.tom1, ...swirly('tom_vhi', 'tom_vhi', SWIRLY_TOM, SWIRLY_ROOM.tom), layers: [3, 6, 9], seconds: 2 },
      { name: 'Tom 10', keys: [48], pan: PAN.tom1, ...swirly('tom_mhi', 'tom_mhi', SWIRLY_TOM, SWIRLY_ROOM.tom), layers: [4, 7, 10], seconds: 2 },
      { name: 'Tom 12', keys: [47], pan: PAN.tom2, ...swirly('tom_xmed', 'tom_xmed', SWIRLY_TOM, SWIRLY_ROOM.tom), layers: [4, 7, 10], seconds: 2.5 },
      { name: 'Tom 13', keys: [45], pan: PAN.tom3, ...swirly('tom_mlow', 'tom_mlow', SWIRLY_TOM, SWIRLY_ROOM.tom), layers: [4, 8, 12], seconds: 2.5 },
      { name: 'Tom 16', keys: [43, tuned(41, -200)], pan: PAN.floor, ...swirly('tom_floor', 'tom_floor', SWIRLY_TOM, SWIRLY_ROOM.tom), layers: [4, 8, 12], seconds: 3 },
      { name: 'Crash', keys: [49], pan: PAN.crash1, ...swirly('crash', 'crash', SWIRLY_FULL, SWIRLY_ROOM.cymbal), layers: [4, 8, 12], seconds: 6 },
      // The kit has one whole crash, so the second crash is the same cymbal a tone lower, as a larger one sounds.
      { name: 'Crash low', keys: [tuned(57, -200)], pan: PAN.crash2, sameSamplesAs: 'Crash' },
      { name: 'Splash', keys: [55], pan: PAN.splash, ...swirly('splash', 'splash', SWIRLY_FULL, SWIRLY_ROOM.cymbal), layers: [4, 8, 12], seconds: 4 },
      { name: 'Ride', keys: [51], pan: PAN.ride, ...swirly('ride', 'ride', SWIRLY_FULL, SWIRLY_ROOM.cymbal), layers: [5, 9, 12, 15], seconds: 5 },
      // The library plays the ride with a brush on its bow only. The bell key plays it a fourth higher, which
      // pings as a bell does, and General MIDI's second ride a tone lower.
      { name: 'Ride high', keys: [tuned(53, 500)], pan: PAN.ride, sameSamplesAs: 'Ride' },
      { name: 'Ride low', keys: [tuned(59, -200)], pan: PAN.ride2, sameSamplesAs: 'Ride' },
      { name: 'China', keys: [52], pan: PAN.china, ...swirly('china', 'china', SWIRLY_FULL, SWIRLY_ROOM.cymbal), layers: [4, 8, 12], seconds: 5 },
      { name: 'Cowbell', keys: [56], pan: PAN.cowbell, ...swirly('cowbell', 'cowbell', SWIRLY_FULL, SWIRLY_ROOM.perc), layers: [3, 5, 7, 9], seconds: 0.8 },
      { name: 'Tambourine', keys: [54], pan: PAN.tambourine, ...VCSL_TAMBOURINE },
    ],
  },
];

/** The libraries `kit` is recorded in, the kit's own first. */
export function sourcesOf(kit) {
  return [...new Set([kit.source, ...kit.pieces.flatMap((piece) => (piece.source ? [piece.source] : []))])];
}

/** The sample files `kit` takes from `source`, as paths in that source's repository. */
export function sourceFilesOf(kit, source) {
  const files = [];
  for (const piece of kit.pieces) {
    if (!piece.mics || (piece.source ?? kit.source) !== source) continue;
    for (const layer of piece.layers) {
      for (const mic of piece.mics) files.push(sourcePath(piece, mic, layer));
    }
  }
  return files;
}

export function sourcePath(piece, mic, layer) {
  return `${mic.dir}/${mic.prefix ?? ''}${piece.file.replace('{layer}', String(layer))}${mic.suffix ?? ''}`;
}

/**
 * @typedef {{ name: string, author: string, licence: string, repository: string, commit: string }} KitSource
 */
