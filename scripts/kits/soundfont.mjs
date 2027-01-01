// Reads and writes SoundFont 2 files and their SF3 variant, where each sample in the `smpl` chunk is an
// Ogg Vorbis stream and its header's start and end are byte offsets into that chunk (sample type bit 0x10).

/** Generator numbers of SoundFont 2.04 section 8.1.2 that the kit builder sets or reads. */
export const GEN = {
  pan: 17,
  attackVolEnv: 34,
  holdVolEnv: 35,
  decayVolEnv: 36,
  sustainVolEnv: 37,
  releaseVolEnv: 38,
  instrument: 41,
  keyRange: 43,
  velRange: 44,
  initialAttenuation: 48,
  coarseTune: 51,
  fineTune: 52,
  sampleID: 53,
  sampleModes: 54,
  scaleTuning: 56,
  exclusiveClass: 57,
  overridingRootKey: 58,
};

export const SAMPLE_TYPE_MONO = 1;
export const SAMPLE_TYPE_OGG = 0x10;

const RECORD_SIZE = { phdr: 38, pbag: 4, pmod: 10, pgen: 4, inst: 22, ibag: 4, imod: 10, igen: 4, shdr: 46 };

/**
 * Parses a file into its records. Zones are resolved: a preset holds its zones, each with its generators and
 * modulators, and so does an instrument. A generator is `{ oper, amount }` with the raw unsigned 16-bit amount.
 */
export function parseSoundFont(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const fourCC = (offset) => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if (fourCC(0) !== 'RIFF' || fourCC(8) !== 'sfbk') throw new Error('Not a SoundFont file');

  const chunks = new Map();
  const info = [];
  const walk = (start, end, list) => {
    let offset = start;
    while (offset + 8 <= end) {
      const id = fourCC(offset);
      const size = view.getUint32(offset + 4, true);
      const data = offset + 8;
      if (id === 'LIST') walk(data + 4, data + size, fourCC(data));
      else {
        const body = bytes.subarray(data, data + size);
        if (list === 'INFO') info.push({ id, body });
        else chunks.set(id, body);
      }
      offset = data + size + (size & 1);
    }
  };
  walk(12, Math.min(bytes.length, 8 + view.getUint32(4, true)), '');

  const records = (id) => {
    const body = chunks.get(id) ?? new Uint8Array(0);
    const size = RECORD_SIZE[id];
    const out = [];
    for (let at = 0; at + size <= body.length; at += size) {
      out.push(new DataView(body.buffer, body.byteOffset + at, size));
    }
    return out;
  };
  const name = (record) => {
    let text = '';
    for (let i = 0; i < 20; i++) {
      const code = record.getUint8(i);
      if (code === 0) break;
      text += String.fromCharCode(code);
    }
    return text;
  };
  const gens = (id) => records(id).map((r) => ({ oper: r.getUint16(0, true), amount: r.getUint16(2, true) }));
  const mods = (id) =>
    records(id).map((r) => ({
      src: r.getUint16(0, true),
      dest: r.getUint16(2, true),
      amount: r.getInt16(4, true),
      amountSrc: r.getUint16(6, true),
      transform: r.getUint16(8, true),
    }));
  const bags = (id) => records(id).map((r) => ({ gen: r.getUint16(0, true), mod: r.getUint16(2, true) }));

  // The last record of each header list is a terminal that only closes the one before it.
  const zonesOf = (headers, bagList, genList, modList) =>
    headers.slice(0, -1).map((header, index) => {
      const zones = [];
      for (let bag = header.bag; bag < headers[index + 1].bag; bag++) {
        zones.push({
          gens: genList.slice(bagList[bag].gen, bagList[bag + 1].gen),
          mods: modList.slice(bagList[bag].mod, bagList[bag + 1].mod),
        });
      }
      return { ...header, zones };
    });

  const presetHeaders = records('phdr').map((r) => ({
    name: name(r),
    program: r.getUint16(20, true),
    bank: r.getUint16(22, true),
    bag: r.getUint16(24, true),
  }));
  const instHeaders = records('inst').map((r) => ({ name: name(r), bag: r.getUint16(20, true) }));
  const samples = records('shdr')
    .slice(0, -1)
    .map((r) => ({
      name: name(r),
      start: r.getUint32(20, true),
      end: r.getUint32(24, true),
      startLoop: r.getUint32(28, true),
      endLoop: r.getUint32(32, true),
      sampleRate: r.getUint32(36, true),
      originalPitch: r.getUint8(40),
      pitchCorrection: r.getInt8(41),
      sampleLink: r.getUint16(42, true),
      sampleType: r.getUint16(44, true),
    }));

  return {
    info,
    smpl: chunks.get('smpl') ?? new Uint8Array(0),
    presets: zonesOf(presetHeaders, bags('pbag'), gens('pgen'), mods('pmod')),
    instruments: zonesOf(instHeaders, bags('ibag'), gens('igen'), mods('imod')),
    samples,
  };
}

/** The value of generator `oper` in a zone, or undefined. */
export function genOf(zone, oper) {
  return zone.gens.find((gen) => gen.oper === oper)?.amount;
}

/** A range generator's `[low, high]`; a zone without it covers 0 to 127. */
export function rangeOf(zone, oper) {
  const amount = genOf(zone, oper);
  return amount === undefined ? [0, 127] : [amount & 0xff, amount >> 8];
}

export const rangeAmount = (low, high) => (high << 8) | low;
/** A signed generator amount as the unsigned 16 bits the file stores. */
export const signedAmount = (value) => value & 0xffff;

/**
 * Writes an SF3 file. A sample carries its Ogg Vorbis stream as `ogg`, or uncompressed 16-bit samples as `pcm`
 * with loop points counted from its own start; zones name their instrument or sample by index in the lists given here.
 */
export function writeSoundFont({ name, comment, presets, instruments, samples }) {
  const text = (value, length) => {
    const out = new Uint8Array(length);
    for (let i = 0; i < Math.min(value.length, length - 1); i++) out[i] = value.charCodeAt(i) & 0x7f;
    return out;
  };
  const record = (size, fill) => {
    const out = new Uint8Array(size);
    fill(new DataView(out.buffer), out);
    return out;
  };
  const zeroTerminated = (value) => text(value, value.length + 1 + ((value.length + 1) & 1));

  // An Ogg stream ends on any byte; each is padded to an even length so the next starts aligned.
  const pool = [];
  let poolSize = 0;
  const add = (part) => {
    pool.push(part);
    poolSize += part.length;
  };
  const placed = samples.map((sample) => {
    const start = poolSize;
    if (sample.pcm) {
      add(sample.pcm);
      // SoundFont asks for 46 frames of silence after an uncompressed sample, which interpolation reads into.
      add(new Uint8Array(46 * 2));
      const frames = { start: start / 2, end: (start + sample.pcm.length) / 2 };
      return { ...frames, startLoop: frames.start + (sample.startLoop ?? 0), endLoop: frames.start + (sample.endLoop ?? 0) };
    }
    add(sample.ogg);
    if (poolSize & 1) add(new Uint8Array(1));
    // The loop points of a compressed sample are frames from its own start.
    return { start, end: start + sample.ogg.length, startLoop: sample.startLoop ?? 0, endLoop: sample.endLoop ?? 0 };
  });

  const hydra = (headers, headerRecord, terminalName) => {
    const head = [];
    const bag = [];
    const gen = [];
    const mod = [];
    let genCount = 0;
    let modCount = 0;
    for (const header of headers) {
      head.push(headerRecord(header, bag.length));
      for (const zone of header.zones) {
        bag.push(record(4, (v) => (v.setUint16(0, genCount, true), v.setUint16(2, modCount, true))));
        for (const g of zone.gens) {
          gen.push(record(4, (v) => (v.setUint16(0, g.oper, true), v.setUint16(2, g.amount, true))));
          genCount++;
        }
        for (const m of zone.mods ?? []) {
          mod.push(
            record(10, (v) => {
              v.setUint16(0, m.src, true);
              v.setUint16(2, m.dest, true);
              v.setInt16(4, m.amount, true);
              v.setUint16(6, m.amountSrc, true);
              v.setUint16(8, m.transform, true);
            }),
          );
          modCount++;
        }
      }
    }
    head.push(headerRecord({ name: terminalName, program: 0, bank: 0, zones: [] }, bag.length));
    bag.push(record(4, (v) => (v.setUint16(0, genCount, true), v.setUint16(2, modCount, true))));
    gen.push(new Uint8Array(4));
    mod.push(new Uint8Array(10));
    return { head, bag, gen, mod };
  };

  const preset = hydra(
    presets,
    (header, bagIndex) =>
      record(38, (v, out) => {
        out.set(text(header.name, 20));
        v.setUint16(20, header.program, true);
        v.setUint16(22, header.bank, true);
        v.setUint16(24, bagIndex, true);
      }),
    'EOP',
  );
  const inst = hydra(
    instruments,
    (header, bagIndex) =>
      record(22, (v, out) => {
        out.set(text(header.name, 20));
        v.setUint16(20, bagIndex, true);
      }),
    'EOI',
  );
  const shdr = samples.map((sample, index) =>
    record(46, (v, out) => {
      out.set(text(sample.name, 20));
      v.setUint32(20, placed[index].start, true);
      v.setUint32(24, placed[index].end, true);
      v.setUint32(28, placed[index].startLoop, true);
      v.setUint32(32, placed[index].endLoop, true);
      v.setUint32(36, sample.sampleRate, true);
      v.setUint8(40, sample.originalPitch ?? 60);
      v.setInt8(41, sample.pitchCorrection ?? 0);
      v.setUint16(42, 0, true);
      v.setUint16(44, sample.pcm ? SAMPLE_TYPE_MONO : SAMPLE_TYPE_MONO | SAMPLE_TYPE_OGG, true);
    }),
  );
  shdr.push(record(46, (_v, out) => out.set(text('EOS', 20))));

  const chunk = (id, parts) => {
    const size = parts.reduce((sum, part) => sum + part.length, 0);
    const out = new Uint8Array(8 + size + (size & 1));
    out.set(text(id, 5).subarray(0, 4));
    new DataView(out.buffer).setUint32(4, size, true);
    let at = 8;
    for (const part of parts) {
      out.set(part, at);
      at += part.length;
    }
    return out;
  };
  const list = (type, chunks) => chunk('LIST', [text(type, 5).subarray(0, 4), ...chunks]);

  const version = record(4, (v) => (v.setUint16(0, 3, true), v.setUint16(2, 1, true)));
  const file = chunk('RIFF', [
    text('sfbk', 5).subarray(0, 4),
    list('INFO', [
      chunk('ifil', [version]),
      chunk('isng', [zeroTerminated('EMU8000')]),
      chunk('INAM', [zeroTerminated(name)]),
      chunk('ICMT', [zeroTerminated(comment)]),
    ]),
    list('sdta', [chunk('smpl', pool)]),
    list('pdta', [
      chunk('phdr', preset.head),
      chunk('pbag', preset.bag),
      chunk('pmod', preset.mod),
      chunk('pgen', preset.gen),
      chunk('inst', inst.head),
      chunk('ibag', inst.bag),
      chunk('imod', inst.mod),
      chunk('igen', inst.gen),
      chunk('shdr', shdr),
    ]),
  ]);
  return file;
}
