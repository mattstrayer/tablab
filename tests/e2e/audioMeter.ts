import type { Page } from '@playwright/test';

declare global {
  interface Window {
    __meter: { reset(): void; peak(): Promise<number> };
  }
}

/**
 * Measures what the page sends to the speakers. Every audio context gets a meter, an AudioWorklet
 * processor that runs on the audio thread and is wired to the destination with silent output, and
 * every node that connects to the destination also feeds that meter. `peak()` is the loudest sample
 * since `reset()`, so a test can tell silence from sound without listening.
 *
 * The meter measures on the audio thread, not on a page timer: a click lasts a few milliseconds, and
 * a page timer stalls for over a second when many pages share a busy machine, so a timer-based meter
 * missed the click. Install before the page loads.
 */
export async function installAudioMeter(page: Page): Promise<void> {
  await page.addInitScript(() => {
    // Read before the page runs, so a test that stubs addModule for its own case leaves the meter alone.
    const addModule = AudioWorklet.prototype.addModule;
    const processorSource = `
      class Meter extends AudioWorkletProcessor {
        constructor(options) {
          super();
          this.generation = options.processorOptions.generation;
          this.peak = 0;
          this.port.onmessage = ({ data }) => {
            if (data.reset !== undefined) {
              this.generation = data.reset;
              this.peak = 0;
            } else {
              this.port.postMessage({ pong: data.ping });
            }
          };
        }
        process(inputs) {
          let peak = this.peak;
          for (const channel of inputs[0] ?? []) {
            for (const sample of channel) peak = Math.max(peak, Math.abs(sample));
          }
          // Reported only when the loudest sample grows, so the page hears each new maximum once.
          if (peak !== this.peak) {
            this.peak = peak;
            this.port.postMessage({ generation: this.generation, peak });
          }
          return true;
        }
      }
      registerProcessor('kitlight-meter', Meter);
    `;
    const moduleUrl = URL.createObjectURL(new Blob([processorSource], { type: 'text/javascript' }));

    // A context is metered only once its processor module has loaded; a connection before that is flagged
    // and `peak()` throws, so a test can never read a silence that was not measured.
    const ready = new WeakSet<BaseAudioContext>();
    const NativeAudioContext = window.AudioContext;
    class MeteredAudioContext extends NativeAudioContext {
      constructor(...args: ConstructorParameters<typeof AudioContext>) {
        super(...args);
        addModule.call(this.audioWorklet, moduleUrl).then(() => ready.add(this));
      }
    }
    window.AudioContext = MeteredAudioContext;

    const meters = new Map<BaseAudioContext, AudioWorkletNode>();
    const waiting = new Map<number, () => void>();
    let pings = 0;
    let generation = 0;
    let loudest = 0;
    let unmetered = false;
    const connect = AudioNode.prototype.connect as (...args: unknown[]) => unknown;

    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      const target = args[0];
      if (target instanceof AudioDestinationNode) {
        let meter = meters.get(this.context);
        if (!meter && ready.has(this.context)) {
          // Started in the current generation: WebKit connects the player only once its context runs, which can be
          // after a reset, and a meter still in the one before would have every report it sends ignored.
          meter = new AudioWorkletNode(this.context, 'kitlight-meter', { processorOptions: { generation } });
          meter.port.onmessage = ({ data }: MessageEvent) => {
            if (data.pong !== undefined) waiting.get(data.pong)?.();
            else if (data.generation === generation) loudest = Math.max(loudest, data.peak);
          };
          connect.call(meter, target);
          meters.set(this.context, meter);
        }
        if (meter) connect.call(this, meter);
        else unmetered = true;
      }
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;

    // Asks each running meter for its state, so reports already sent from the audio thread have arrived.
    // A context that suspends meanwhile never answers, so its wait ends on the state change instead.
    const settle = (meter: AudioWorkletNode): Promise<void> => {
      const context = meter.context;
      if (context.state !== 'running') return Promise.resolve();
      return new Promise((resolve) => {
        const id = ++pings;
        const done = () => {
          waiting.delete(id);
          context.removeEventListener('statechange', done);
          resolve();
        };
        waiting.set(id, done);
        context.addEventListener('statechange', done);
        meter.port.postMessage({ ping: id });
      });
    };

    window.__meter = {
      reset: () => {
        generation++;
        loudest = 0;
        for (const meter of meters.values()) meter.port.postMessage({ reset: generation });
      },
      peak: async () => {
        if (unmetered) throw new Error('a connection to the speakers came before its context was metered');
        await Promise.all([...meters.values()].map(settle));
        return loudest;
      },
    };
  });
}

export const peak = (page: Page) => () => page.evaluate(() => window.__meter.peak());
export const resetPeak = (page: Page) => page.evaluate(() => window.__meter.reset());
