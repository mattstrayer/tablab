import { readFileSync } from 'node:fs';
import { importer, synth } from '@coderline/alphatab';
import { expect, it } from 'vitest';
import { DEMO_GROOVE_TEX } from '../../src/demo/demoGroove';
import { midiFileOf } from './fixtures';

// Bug fix: with no file open, picking General MIDI as soon as Rock had loaded and pressing Play sometimes left the
// player reporting playing at position 0, and Jazz then Rock did the same. A pick that needs no download reaches
// alphaTab's synthesis thread while it is still decoding the last kit's samples: it removes the sound banks and
// loads GeneralUser GS again. alphaTab 1.10 then resumed the half-decoded sample of a removed bank for good, and
// playback waited for that decode. patches/@coderline__alphatab@1.10.0.patch starts such a decode over.

const SAMPLE_RATE = 44_100;
const fileBytes = (path: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../${path}`, import.meta.url)));

type Message = { cmd: string } & Record<string, unknown>;

/** The part of alphaTab's synthesis thread, the code its web worker runs, that the page's player drives. */
interface SynthesisThread {
  decodePacketsPerSlice: number;
  init(sink: object, sampleRate: number, output: object): void;
  handleMessage(message: Message): void;
}

/** What the thread hands back to the page and to the event loop it runs on. */
class ThreadHost {
  readonly sent: Message[] = [];
  framesRendered = 0;
  private readonly _microtasks: (() => void)[] = [];
  private readonly _timeouts: (() => void)[] = [];
  private _epoch = 0;

  readonly output = {
    sendToMain: (message: Message) => this.sent.push(message),
    scheduleMicrotask: (task: () => void) => this._microtasks.push(task),
    scheduleTimeout: (task: () => void) => this._timeouts.push(task),
  };

  // An audio device with room for one chunk at every turn, as a playing page's is.
  readonly sink = {
    writableFrames: 2048,
    write: (_samples: Float32Array, frames: number) => {
      this.framesRendered += frames;
    },
    commit: () => {},
    flush: () => ++this._epoch,
    playOneShot: () => {},
  };

  /** Runs the thread's scheduled work, microtasks first as a worker does, for at most `turns` tasks or until `done`. */
  run(turns: number, done: () => boolean = () => false): void {
    for (let turn = 0; turn < turns && !done(); turn++) {
      const task = this._microtasks.shift() ?? this._timeouts.shift();
      if (!task) return;
      task();
    }
  }

  bankIds(): number[] {
    return this.sent.filter((message) => message.cmd === 'alphasynth.bankInfo').map((message) => message.bankId as number);
  }
}

/**
 * alphaTab keeps its synthesis thread and its Vorbis decoder inside a player; the in-process player it exports runs
 * every decode to its end within one call, so a fresh thread is made here from the classes of the one it holds.
 * Also gives the MIDI messages that player makes of the demo groove.
 */
function synthesisThread(host: ThreadHost): { thread: SynthesisThread; groove: Message } {
  const emitter = { on: () => () => {}, off: () => {} };
  const device = {
    sampleRate: SAMPLE_RATE,
    ready: emitter,
    samplesPlayed: emitter,
    sampleRequest: emitter,
    open() {},
    play() {},
    pause() {},
    destroy() {},
    addSamples() {},
    resetSamples() {},
    activate() {},
    enumerateOutputDevices: async () => [],
    setOutputDevice: async () => {},
    getOutputDevice: async () => null,
  };
  const player = new synth.AlphaSynth(device, 500);
  player.loadMidiFile(midiFileOf(importer.ScoreLoader.loadAlphaTex(DEMO_GROOVE_TEX)));
  const inside = player as unknown as {
    _player: {
      _midi: Record<string, unknown>;
      _synthOutput: { _renderer: { _handler: { constructor: new (decoder: unknown) => SynthesisThread; _vorbisDecoder: object } } };
    };
  };
  const held = inside._player._synthOutput._renderer._handler;
  const { events, tempoMap, timeSigMap, ticksPerBeat, durationTicks } = inside._player._midi;
  const thread = new held.constructor(new (held._vorbisDecoder.constructor as new () => unknown)());
  thread.init(host.sink, SAMPLE_RATE, host.output);
  return { thread, groove: { cmd: 'alphasynth.loadMidi', events, tempoMap, timeSigMap, ticksPerBeat, durationTicks } };
}

const loadBank = (bytes: Uint8Array): Message => ({ cmd: 'alphasynth.loadBank', buffer: bytes.slice().buffer });

it('plays General MIDI when it is picked while the Rock kit sound is still decoding', () => {
  const generalUser = fileBytes('node_modules/@coderline/alphatab/dist/soundfont/default.sf3');
  const rock = fileBytes('public/kits/rock.sf3');
  const host = new ThreadHost();
  const { thread, groove } = synthesisThread(host);
  const packetsPerSlice = thread.decodePacketsPerSlice;

  // A first visit: the demo groove, then GeneralUser GS and the Rock kit on top.
  thread.handleMessage(groove);
  thread.handleMessage(loadBank(generalUser));
  thread.handleMessage(loadBank(rock));
  // One packet of decoding: the pick arrives part way through a sample, as it does in a browser.
  thread.decodePacketsPerSlice = 1;
  host.run(1);
  thread.decodePacketsPerSlice = packetsPerSlice;

  // The pick of General MIDI, as the page's player sends it: every bank removed, then GeneralUser GS alone.
  for (const bankId of host.bankIds()) thread.handleMessage({ cmd: 'alphasynth.removeBank', bankId });
  thread.handleMessage(loadBank(generalUser));
  // Play, without a count-in.
  thread.handleMessage({ cmd: 'alphasynth.transport', action: 0, tick: 0, generation: 1 });

  // GeneralUser GS alone decodes the groove's sounds and starts rendering in 18 turns; a thread stuck on the removed
  // bank's sample never renders.
  host.run(2_000, () => host.framesRendered > 0);
  expect(host.framesRendered).toBeGreaterThan(0);
});
