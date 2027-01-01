// Builds the drum kit sound fonts in public/kits from recorded samples: `pnpm make-kits`.
//
// Each kit is a small SF3 file with one percussion preset. The keys of the drawn kit play samples of a sample
// library, or of another for a piece the first does not record, mixed from its microphones to mono; every other
// General MIDI percussion key keeps the sound of GeneralUser GS, copied unchanged from alphaTab's default sound
// font. The player loads a kit after that font, and alphaTab plays a preset from the sound font loaded last.
//
// Every kit key is balanced to the loudness of the GeneralUser GS key it replaces, measured through alphaTab's
// own synthesizer. A recorded hit has a sharper peak than a GeneralUser GS one, so at full level it is still a
// few decibels quieter. The whole percussion preset is lowered to that level, and src/player/kitSoundGains.json
// holds the gain with which the player makes it up, so a tab's mix of drums against the other tracks stays as
// it was.
//
// Needs git, and ffmpeg built with libvorbis. The samples are fetched into --sources (a temporary folder by
// default) at the commits named in scripts/kits/kits.mjs; only the files a kit uses are downloaded.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { midi, synth } from '@coderline/alphatab';
import { KITS, sourceFilesOf, sourcePath, sourcesOf } from './kits/kits.mjs';
import kickPans from '../src/kit/kickPans.json' with { type: 'json' };
import {
  GEN,
  SAMPLE_TYPE_OGG,
  genOf,
  parseSoundFont,
  rangeAmount,
  rangeOf,
  signedAmount,
  writeSoundFont,
} from './kits/soundfont.mjs';

const SAMPLE_RATE = 44100;
// libvorbis quality 5 is about 10 kB a second for these mono samples, which keeps a kit near 2 MB.
const VORBIS_QUALITY = 5;
// Every sample peaks here, which leaves room for the lossy encoding to overshoot; a key's attenuation then
// sets how loud it plays.
const SAMPLE_PEAK = 0.89;
// The velocity alphaTab plays a hit marked forte, the dynamic most tabs are written in; loudness is matched there.
const CALIBRATION_VELOCITY = 95;
// alphaTab plays the attenuation generator at 0.4 of the centibels written, as FluidSynth does and as the sound
// cards the format was made for did: a unit is 0.04 dB. make-kits measures each finished kit to hold this.
const ATTENUATION_UNIT_DB = 0.04;
// How far a finished kit key may be from the loudness it was balanced to before the build fails.
const BALANCE_TOLERANCE_DB = 0.5;
// A hit rings for as long as its sample lasts: SoundFont's longest release, about 100 seconds.
const RELEASE_TIMECENTS = 8000;

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : fallback;
};
const sourcesDir = path.resolve(option('--sources', path.join(os.tmpdir(), 'kitlight-kit-sources')));
const outDir = path.resolve(option('--out', path.join(root, 'public/kits')));
const gainFile = path.resolve(option('--gain-file', path.join(root, 'src/player/kitSoundGains.json')));
const defaultFontPath = path.join(root, 'node_modules/@coderline/alphatab/dist/soundfont/default.sf3');

function run(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { maxBuffer: 1 << 28, ...options });
  if (result.status !== 0) {
    throw new Error(`${command} ${commandArgs.slice(0, 6).join(' ')} failed: ${result.stderr?.toString().slice(-600)}`);
  }
  return result.stdout;
}

/** A checkout of `source` holding the given files, fetched without the rest of the repository's samples. */
function fetchSource(source, files) {
  const dir = path.join(sourcesDir, path.basename(source.repository));
  if (!existsSync(path.join(dir, '.git'))) {
    mkdirSync(dir, { recursive: true });
    run('git', ['clone', '--quiet', '--filter=blob:none', '--no-checkout', source.repository, dir]);
  }
  const missing = files.filter((file) => !existsSync(path.join(dir, file)));
  // One checkout fetches all its missing files in a single request.
  if (missing.length > 0) run('git', ['checkout', '--quiet', source.commit, '--', ...missing], { cwd: dir });
  return dir;
}

/** The microphones of one hit mixed to mono, as 32-bit float samples. */
function mixLayer(dir, piece, layer) {
  const inputs = piece.mics.flatMap((mic) => ['-i', path.join(dir, sourcePath(piece, mic, layer))]);
  const chains = piece.mics.map((mic, index) => {
    const highpass = mic.highpass ? `,highpass=f=${mic.highpass}` : '';
    return `[${index}:a]aformat=channel_layouts=mono,aresample=${SAMPLE_RATE}${highpass},volume=${mic.gain}[m${index}]`;
  });
  const mixed = piece.mics.map((_mic, index) => `[m${index}]`).join('');
  const graph = `${chains.join(';')};${mixed}amix=inputs=${piece.mics.length}:normalize=0:duration=longest[out]`;
  const raw = run('ffmpeg', ['-v', 'error', ...inputs, '-filter_complex', graph, '-map', '[out]', '-f', 'f32le', '-']);
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength >> 2);
}

const peakOf = (samples) => samples.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0);

/**
 * Cuts the silence before the hit and the tail after `seconds`, and fades the end out: over the last third when
 * the sample was cut short, so a long cymbal dies away instead of stopping.
 */
function shape(samples, seconds) {
  const peak = peakOf(samples);
  const audible = peak * 0.001;
  let start = samples.findIndex((value) => Math.abs(value) > audible);
  start = Math.max(0, start - 16);
  let end = samples.length;
  while (end > start && Math.abs(samples[end - 1]) < audible) end--;
  const limit = start + Math.round(seconds * SAMPLE_RATE);
  const cut = end > limit;
  if (cut) end = limit;
  const out = samples.slice(start, end);
  const fade = Math.min(out.length, cut ? Math.round(out.length / 3) : Math.round(0.02 * SAMPLE_RATE));
  for (let i = 0; i < fade; i++) {
    const gain = i / fade;
    out[out.length - 1 - i] *= gain * gain;
  }
  return out;
}

function encodeVorbis(samples) {
  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) pcm[i] = Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767);
  return new Uint8Array(
    run(
      'ffmpeg',
      ['-v', 'error', '-f', 's16le', '-ar', String(SAMPLE_RATE), '-ac', '1', '-i', '-', '-c:a', 'libvorbis',
        '-q:a', String(VORBIS_QUALITY), '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', '-'],
      { input: Buffer.from(pcm.buffer) },
    ),
  );
}

/** The velocities each of `count` layers plays, soft to loud; the bounds fall between the dynamics alphaTab plays. */
function velocityRanges(count) {
  const bounds = { 2: [71], 3: [55, 103], 4: [39, 71, 103], 5: [39, 71, 87, 103] }[count];
  if (!bounds) throw new Error(`No velocity split for ${count} layers`);
  const edges = [0, ...bounds.map((bound) => bound + 1), 128];
  return edges.slice(0, -1).map((low, index) => [low, edges[index + 1] - 1]);
}

/**
 * The GeneralUser GS standard kit without `replaced` keys: its preset zones, cut to the keys that stay, with
 * the instruments and samples they still play.
 */
function fallbackPercussion(font, replaced) {
  const preset = font.presets.find((candidate) => candidate.bank === 128 && candidate.program === 0);
  const keptRanges = (low, high) => {
    const ranges = [];
    let from = null;
    for (let key = low; key <= high + 1; key++) {
      const kept = key <= high && !replaced.has(key);
      if (kept && from === null) from = key;
      if (!kept && from !== null) {
        ranges.push([from, key - 1]);
        from = null;
      }
    }
    return ranges;
  };
  const sounds = (instrument, low, high) =>
    instrument.zones.some((zone) => {
      if (genOf(zone, GEN.sampleID) === undefined) return false;
      const [zoneLow, zoneHigh] = rangeOf(zone, GEN.keyRange);
      return zoneLow <= high && zoneHigh >= low;
    });

  const instrumentKeys = new Map();
  const presetZones = [];
  for (const zone of preset.zones) {
    const instrumentIndex = genOf(zone, GEN.instrument);
    if (instrumentIndex === undefined) {
      presetZones.push(zone);
      continue;
    }
    const [low, high] = rangeOf(zone, GEN.keyRange);
    for (const [from, to] of keptRanges(low, high)) {
      if (!sounds(font.instruments[instrumentIndex], from, to)) continue;
      const ranges = instrumentKeys.get(instrumentIndex) ?? [];
      ranges.push([from, to]);
      instrumentKeys.set(instrumentIndex, ranges);
      // A zone's key range is its first generator.
      const others = zone.gens.filter((gen) => gen.oper !== GEN.keyRange);
      presetZones.push({ gens: [{ oper: GEN.keyRange, amount: rangeAmount(from, to) }, ...others], mods: zone.mods });
    }
  }

  const instrumentOrder = [...instrumentKeys.keys()];
  const sampleOrder = [];
  const instruments = instrumentOrder.map((instrumentIndex) => {
    const instrument = font.instruments[instrumentIndex];
    const ranges = instrumentKeys.get(instrumentIndex);
    const zones = instrument.zones.filter((zone) => {
      const sample = genOf(zone, GEN.sampleID);
      if (sample === undefined) return true;
      const [low, high] = rangeOf(zone, GEN.keyRange);
      if (!ranges.some(([from, to]) => low <= to && high >= from)) return false;
      if (!sampleOrder.includes(sample)) sampleOrder.push(sample);
      return true;
    });
    return { name: instrument.name, zones };
  });
  const samples = sampleOrder.map((sampleIndex) => {
    const sample = font.samples[sampleIndex];
    if (sample.sampleLink !== 0 && (sample.sampleType & 1) === 0) throw new Error(`Stereo sample ${sample.name} is not handled`);
    if (sample.sampleType & SAMPLE_TYPE_OGG) {
      return { ...sample, ogg: font.smpl.slice(sample.start, sample.end) };
    }
    // An uncompressed sample's bounds count 16-bit frames from the start of the pool, loop points included.
    return {
      ...sample,
      pcm: font.smpl.slice(sample.start * 2, sample.end * 2),
      startLoop: sample.startLoop - sample.start,
      endLoop: sample.endLoop - sample.start,
    };
  });
  return { presetZones, instruments, samples, instrumentOrder, sampleOrder };
}

/**
 * The kit's own samples and what stays of GeneralUser GS. Every layer is brought to the same peak, so velocity
 * alone sets how loud a soft hit plays.
 */
function prepareKit(kit, font) {
  const dirs = new Map(sourcesOf(kit).map((source) => [source, fetchSource(source, sourceFilesOf(kit, source))]));
  const keys = kit.pieces.flatMap((piece) => piece.keys.map((key) => key.key ?? key));
  const fallback = fallbackPercussion(font, new Set(keys));
  const samples = [...fallback.samples];
  const sampleIndexes = new Map();
  for (const piece of kit.pieces) {
    if (!piece.mics) continue;
    const indexes = piece.layers.map((layer, index) => {
      const shaped = shape(mixLayer(dirs.get(piece.source ?? kit.source), piece, layer), piece.seconds);
      const gain = SAMPLE_PEAK / peakOf(shaped);
      samples.push({
        name: `${piece.name} ${index + 1}`.slice(0, 19),
        ogg: encodeVorbis(shaped.map((value) => value * gain)),
        sampleRate: SAMPLE_RATE,
      });
      return samples.length - 1;
    });
    sampleIndexes.set(piece.name, indexes);
  }
  return { kit, keys, fallback, samples, sampleIndexes };
}

/**
 * The kit's sound font. Each kit key is attenuated by `attenuation` (attenuation units by key) and every key
 * kept from GeneralUser GS by `shortfall` units more than it was.
 */
function assembleKit({ kit, fallback, samples, sampleIndexes }, attenuation, shortfall) {
  const zones = [
    {
      gens: [{ oper: GEN.releaseVolEnv, amount: RELEASE_TIMECENTS }],
      // SoundFont lowers the filter for soft notes by default; the layers already hold a soft hit's tone.
      mods: [{ src: 0x0102, dest: 8, amount: 0, amountSrc: 0, transform: 0 }],
    },
  ];
  for (const piece of kit.pieces) {
    const indexes = sampleIndexes.get(piece.sameSamplesAs ?? piece.name);
    const ranges = velocityRanges(indexes.length);
    for (const entry of piece.keys) {
      const key = entry.key ?? entry;
      const cents = entry.cents ?? 0;
      const stereo = kickPans.find((kick) => kick.key === key);
      const variants = stereo ? [[key, piece.pan], [stereo.stereoKey, stereo.pan]] : [[key, piece.pan]];
      indexes.forEach((sampleIndex, layer) => {
        for (const [playedKey, pan] of variants) {
          const gens = [
            { oper: GEN.keyRange, amount: rangeAmount(playedKey, playedKey) },
            { oper: GEN.velRange, amount: rangeAmount(...ranges[layer]) },
            { oper: GEN.pan, amount: signedAmount(pan * 5) },
            { oper: GEN.initialAttenuation, amount: attenuation.get(key) ?? 0 },
          ];
          if (cents !== 0) {
            gens.push({ oper: GEN.coarseTune, amount: signedAmount(Math.trunc(cents / 100)) });
            gens.push({ oper: GEN.fineTune, amount: signedAmount(cents % 100) });
          }
          if (piece.choke) gens.push({ oper: GEN.exclusiveClass, amount: piece.choke });
          // The root key follows the zone's key so a stereo copy is not transposed.
          gens.push({ oper: GEN.overridingRootKey, amount: playedKey });
          gens.push({ oper: GEN.sampleID, amount: sampleIndex });
          zones.push({ gens, mods: [] });
        }
      });
    }
  }

  const remap = (zone, oper, order) => ({
    ...zone,
    gens: zone.gens.map((gen) => (gen.oper === oper ? { oper, amount: order.indexOf(gen.amount) } : gen)),
  });
  // A preset zone's attenuation adds to its instrument's. A zone without one takes the global zone's, which
  // comes first, so lowering each attenuation that is named lowers every key once.
  const lowered = (zone, isGlobal) => {
    const named = zone.gens.some((gen) => gen.oper === GEN.initialAttenuation);
    if (!named && !isGlobal) return zone;
    const gens = zone.gens.map((gen) =>
      gen.oper === GEN.initialAttenuation ? { oper: gen.oper, amount: gen.amount + shortfall } : gen,
    );
    if (!named) gens.push({ oper: GEN.initialAttenuation, amount: shortfall });
    return { ...zone, gens };
  };
  const isGlobalZone = (zone) => genOf(zone, GEN.instrument) === undefined;
  if (!isGlobalZone(fallback.presetZones[0])) throw new Error('GeneralUser GS percussion has no global preset zone to lower');
  const credits = sourcesOf(kit).map(
    (source) => `${source.name} by ${source.author} (${source.licence}), ${source.repository} at ${source.commit}`,
  );
  return writeSoundFont({
    name: kit.title,
    comment:
      `Kit pieces: ${credits.join('; ')}. Mixed to one channel, trimmed, levelled and encoded for Kitlight. ` +
      'Other percussion: GeneralUser GS 2.0.3 by S. Christian Collins (GeneralUser GS License v2.0).',
    presets: [
      {
        name: kit.title.slice(0, 19),
        program: 0,
        bank: 128,
        zones: [
          ...fallback.presetZones.map((zone) =>
            remap(lowered(zone, isGlobalZone(zone)), GEN.instrument, fallback.instrumentOrder),
          ),
          {
            // Named here so the kit does not take the attenuation the global zone gives the GeneralUser GS keys.
            gens: [
              { oper: GEN.initialAttenuation, amount: 0 },
              { oper: GEN.instrument, amount: fallback.instruments.length },
            ],
            mods: [],
          },
        ],
      },
    ],
    instruments: [
      ...fallback.instruments.map((instrument) => ({
        ...instrument,
        zones: instrument.zones.map((zone) => remap(zone, GEN.sampleID, fallback.sampleOrder)),
      })),
      { name: kit.title.slice(0, 19), zones },
    ],
    samples,
  });
}

/**
 * How loud one hit of `key` is through alphaTab's synthesizer with `fonts` loaded in that order: the loudest
 * 50 ms of it, in decibels. A drum is heard by its loudest moment, which a peak or a whole-note average misses.
 */
function hitLoudness(fonts, key) {
  const file = new midi.MidiFile();
  file.division = 960;
  file.addEvent(new midi.TempoChangeEvent(0, 500_000));
  file.addEvent(new midi.ProgramChangeEvent(0, 0, 9, 0));
  file.addEvent(new midi.NoteOnEvent(0, 0, 9, key, CALIBRATION_VELOCITY));
  file.addEvent(new midi.NoteOffEvent(0, 240, 9, key, 0));
  file.addEvent(new midi.EndOfTrackEvent(0, 960 * 3));
  const options = new synth.AudioExportOptions();
  options.sampleRate = SAMPLE_RATE;
  const exporter = new synth.AlphaSynthAudioExporter(options);
  for (const font of fonts) exporter.loadSoundFont(font);
  exporter.loadMidiFile(file);
  const chunk = exporter.render(1000);
  if (!chunk) return -Infinity;
  // Interleaved stereo: a window of 50 ms is this many values.
  const window = Math.round(SAMPLE_RATE * 0.05) * 2;
  let loudest = 0;
  for (let start = 0; start + window <= chunk.samples.length; start += window / 5) {
    let sum = 0;
    for (let i = start; i < start + window; i++) sum += chunk.samples[i] * chunk.samples[i];
    loudest = Math.max(loudest, sum / window);
  }
  return 10 * Math.log10(loudest);
}

/**
 * What brings each kit key to the loudness of the GeneralUser GS key it replaces, less the kit's shortfall: the
 * attenuation by key and the shortfall, both in attenuation units. The recording furthest under GeneralUser GS
 * at full level plays unattenuated and the others keep their balance to it.
 */
function calibrate(prepared, fontBytes) {
  const unattenuated = assembleKit(prepared, new Map(), 0);
  const surplus = new Map(
    prepared.keys.map((key) => [key, hitLoudness([fontBytes, unattenuated], key) - hitLoudness([fontBytes], key)]),
  );
  const units = (decibels) => Math.round(decibels / ATTENUATION_UNIT_DB);
  const shortfall = units(Math.max(0, -Math.min(...surplus.values())));
  const attenuation = new Map();
  for (const [key, decibels] of surplus) attenuation.set(key, units(decibels) + shortfall);
  return { attenuation, shortfall };
}

/** Fails the build when a key of the finished kit is not `shortfall` under the GeneralUser GS key, kept keys included. */
function checkBalance(kit, bytes, fontBytes, shortfall) {
  const font = parseSoundFont(fontBytes);
  const preset = font.presets.find((candidate) => candidate.bank === 128 && candidate.program === 0);
  const [low, high] = preset.zones
    .filter((zone) => genOf(zone, GEN.instrument) !== undefined)
    .map((zone) => rangeOf(zone, GEN.keyRange))
    .reduce(([lowest, highest], [from, to]) => [Math.min(lowest, from), Math.max(highest, to)]);
  for (let key = low; key <= high; key++) {
    const before = hitLoudness([fontBytes], key);
    if (before === -Infinity) continue;
    const off = hitLoudness([fontBytes, bytes], key) + shortfall * ATTENUATION_UNIT_DB - before;
    if (Math.abs(off) > BALANCE_TOLERANCE_DB) {
      throw new Error(`${kit.id}: key ${key} is ${off.toFixed(1)} dB from the loudness it was balanced to`);
    }
  }
}

const fontBytes = new Uint8Array(readFileSync(defaultFontPath));
const font = parseSoundFont(fontBytes);
const only = option('--only', null);
const gains = existsSync(gainFile) ? JSON.parse(readFileSync(gainFile, 'utf8')) : {};
mkdirSync(outDir, { recursive: true });
for (const kit of KITS) {
  if (only && only !== kit.id) continue;
  const prepared = prepareKit(kit, font);
  const { attenuation, shortfall } = calibrate(prepared, fontBytes);
  const bytes = assembleKit(prepared, attenuation, shortfall);
  checkBalance(kit, bytes, fontBytes, shortfall);
  const file = path.join(outDir, `${kit.id}.sf3`);
  writeFileSync(file, bytes);
  const shortfallDecibels = shortfall * ATTENUATION_UNIT_DB;
  gains[kit.id] = Number((10 ** (shortfallDecibels / 20)).toFixed(2));
  console.log(
    `${path.relative(root, file)}: ${(bytes.length / 1e6).toFixed(2)} MB, ${prepared.keys.length} keys from ` +
      `${sourcesOf(kit).map((source) => source.name).join(' and ')}, ` +
      `${shortfallDecibels.toFixed(1)} dB under GeneralUser GS at full level (gain ${gains[kit.id]})`,
  );
  if (args.includes('--verbose')) {
    console.log(
      [...attenuation].map(([key, units]) => `${key}:${(units * ATTENUATION_UNIT_DB).toFixed(1)}`).join(' '),
    );
  }
}
writeFileSync(gainFile, `${JSON.stringify(gains, null, 2)}\n`);
