import type { Page } from '@playwright/test';

declare global {
  interface Window {
    __meter: { reset(): void; peak(): number };
  }
}

/**
 * Measures what the page sends to the speakers. Every node that connects to an audio
 * destination also feeds an analyser, and `peak()` is the loudest sample since `reset()`, so a
 * test can tell silence from sound without listening. Install before the page loads.
 */
export async function installAudioMeter(page: Page): Promise<void> {
  await page.addInitScript(() => {
    let peak = 0;
    const analysers = new Map<BaseAudioContext, AnalyserNode>();
    const connect = AudioNode.prototype.connect as (...args: unknown[]) => unknown;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      const target = args[0];
      if (target instanceof AudioDestinationNode && !analysers.has(this.context)) {
        const analyser = this.context.createAnalyser();
        analyser.fftSize = 2048;
        analysers.set(this.context, analyser);
        connect.call(this, analyser);
        const samples = new Float32Array(analyser.fftSize);
        setInterval(() => {
          analyser.getFloatTimeDomainData(samples);
          for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
        }, 20);
      } else if (target instanceof AudioDestinationNode) {
        connect.call(this, analysers.get(this.context));
      }
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;
    window.__meter = { reset: () => (peak = 0), peak: () => peak };
  });
}

export const peak = (page: Page) => () => page.evaluate(() => window.__meter.peak());
export const resetPeak = (page: Page) => page.evaluate(() => window.__meter.reset());
