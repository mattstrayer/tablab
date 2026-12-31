/** A run of whole bars, numbered from 1 as a musician counts them. */
export interface BarRange {
  fromBar: number;
  toBar: number;
}

/** A bar's place in the playback timeline, in MIDI ticks. A bar that repeats appears once per pass. */
export interface BarSpan {
  /** Zero-based position of the bar in the score. */
  index: number;
  start: number;
  end: number;
}

/** Where `tick` falls in the score: the zero-based bar and how many ticks into it. Past the last bar it is that bar's end. */
export function barPlaceAtTick(spans: ReadonlyArray<BarSpan>, tick: number): { index: number; tick: number } | null {
  if (spans.length === 0) return null;
  const found = spans.find((span) => tick >= span.start && tick < span.end);
  if (found) return { index: found.index, tick: tick - found.start };
  const last = spans[spans.length - 1];
  return { index: last.index, tick: last.end - last.start };
}

/** The 1-based number of the bar playing at `tick`; past the last bar it is the last bar. */
export function barNumberAtTick(spans: ReadonlyArray<BarSpan>, tick: number): number {
  return (barPlaceAtTick(spans, tick)?.index ?? 0) + 1;
}

export function clampBar(bar: number, barCount: number): number {
  return Math.min(Math.max(1, barCount), Math.max(1, Math.round(bar)));
}

/**
 * The bar a move to `bar` lands on: inside the score, and inside the loop while one is set so a
 * practice loop is never left by accident.
 */
export function barWithinLoop(bar: number, barCount: number, loop: BarRange | null): number {
  const low = loop ? loop.fromBar : 1;
  const high = loop ? loop.toBar : barCount;
  return Math.min(high, Math.max(low, bar));
}

/** The bar the arrow keys go to: one bar earlier or later, kept inside the loop while one is set. */
export function barAfterStep(
  current: number,
  direction: 1 | -1,
  barCount: number,
  loop: BarRange | null,
): number {
  return barWithinLoop(current + direction, barCount, loop);
}
