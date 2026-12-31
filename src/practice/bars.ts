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

/** The passes of the bars in alphaTab's tick lookup (`api.tickCache`), in the order they play. */
export function barSpansOf(lookup: {
  masterBars: ReadonlyArray<{ masterBar: { index: number }; start: number; end: number }>;
}): BarSpan[] {
  return lookup.masterBars.map((bar) => ({ index: bar.masterBar.index, start: bar.start, end: bar.end }));
}

/** A stretch of the playback timeline in MIDI ticks, from `start` up to `end`. */
export interface TickSpan {
  start: number;
  end: number;
}

/**
 * Where a loop over the bars of `range` sits in the playback timeline. Bars inside repeat signs
 * play more than once, so the loop is the longest stretch that starts where a pass of its first
 * bar starts, ends where a pass of its last bar ends, and plays no bar outside the range: with bars
 * 2 and 3 repeated, a loop over bars 3 and 4 is the second pass of bar 3 and then bar 4, never the
 * repeated bar 2, and a loop over bars 1 to 4 plays the repeat. When the bars never play one after
 * another without some other bar between them, as with a first and a second ending, it is the
 * shortest stretch from the first bar to the last.
 */
export function loopSpan(spans: ReadonlyArray<BarSpan>, range: BarRange): TickSpan | null {
  const first = range.fromBar - 1;
  const last = range.toBar - 1;
  let longestInside: TickSpan | null = null;
  let shortest: TickSpan | null = null;
  const length = (span: TickSpan) => span.end - span.start;
  for (let from = 0; from < spans.length; from++) {
    if (spans[from].index !== first) continue;
    let inside = true;
    let reachedLast = false;
    for (let to = from; to < spans.length; to++) {
      const index = spans[to].index;
      if (index < first || index > last) inside = false;
      if (index === last) {
        const span = { start: spans[from].start, end: spans[to].end };
        if (!reachedLast && (!shortest || length(span) < length(shortest))) shortest = span;
        if (inside && (!longestInside || length(span) > length(longestInside))) longestInside = span;
        reachedLast = true;
      }
      if (!inside && reachedLast) break;
    }
  }
  return longestInside ?? shortest;
}

/**
 * Where a step by the arrow keys lands: the start of a pass of `bar`. A step that stays on the bar
 * it is in (at the edge of a loop or the score) goes to the start of the pass playing; otherwise it
 * is the next pass after `tick` going forward and the latest one before it going back, so a step
 * from the second pass of a repeat stays in the second pass.
 */
export function stepTick(spans: ReadonlyArray<BarSpan>, tick: number, bar: number, direction: 1 | -1): number | null {
  const passes = spans.filter((span) => span.index === bar - 1);
  if (passes.length === 0) return null;
  const playing = passes.find((span) => tick >= span.start && tick < span.end);
  if (playing) return playing.start;
  if (direction > 0) return (passes.find((span) => span.start > tick) ?? passes[passes.length - 1]).start;
  const before = passes.filter((span) => span.start <= tick);
  return (before.length > 0 ? before[before.length - 1] : passes[0]).start;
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
