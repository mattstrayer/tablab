import { clampBar, type BarRange } from './bars';

/** How far `value` lies from `low` to `high`, as 0 to 1: where a slider's thumb rests and its filled part ends. */
export function fractionOf(value: number, low: number, high: number): number {
  if (high <= low) return 0;
  return Math.min(1, Math.max(0, (value - low) / (high - low)));
}

/** Where the bar slider's thumb rests for `bar`, numbered from 1: 0 at the first bar and 1 at the last. */
export function barFraction(bar: number, barCount: number): number {
  return fractionOf(clampBar(bar, barCount), 1, barCount);
}

/** The stretch of the bar slider a loop covers: from where the thumb rests at its first bar to where it rests at its last. */
export function loopBand(loop: BarRange, barCount: number): { from: number; to: number } {
  const from = barFraction(loop.fromBar, barCount);
  return { from, to: Math.max(from, barFraction(loop.toBar, barCount)) };
}
