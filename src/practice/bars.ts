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

/** The 1-based number of the bar playing at `tick`; past the last bar it is the last bar. */
export function barNumberAtTick(spans: ReadonlyArray<BarSpan>, tick: number): number {
  if (spans.length === 0) return 1;
  const found = spans.find((span) => tick >= span.start && tick < span.end);
  return (found ?? spans[spans.length - 1]).index + 1;
}

export function clampBar(bar: number, barCount: number): number {
  return Math.min(Math.max(1, barCount), Math.max(1, Math.round(bar)));
}

/**
 * The bar the arrow keys go to: one bar earlier or later, kept inside the loop while one is set
 * so a practice loop is never left by accident.
 */
export function barAfterStep(
  current: number,
  direction: 1 | -1,
  barCount: number,
  loop: BarRange | null,
): number {
  const low = loop ? loop.fromBar : 1;
  const high = loop ? loop.toBar : barCount;
  return Math.min(high, Math.max(low, current + direction));
}
