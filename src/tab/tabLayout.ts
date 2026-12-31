import type { DrumTab, TabBar } from './drumTab';

/** Sizes of the drawn tab in CSS pixels. */
export interface TabSizes {
  /** The least room between two hits next to each other in a bar, so their letters never touch. */
  slot: number;
  /** The least room per counted beat, so the beat numbers above the bar stay apart. */
  beat: number;
  /** Room at each end of a bar between its bar line and a hit on its first or last tick. */
  barPadding: number;
  maxBarWidth: number;
  /** Height of the bar numbers and beat counts above the lines. */
  header: number;
  row: number;
}

export const TAB_SIZES: TabSizes = { slot: 18, beat: 26, barPadding: 10, maxBarWidth: 640, header: 32, row: 20 };

// Rows shorter than this make the letters too small to read; the tab then scrolls up and down instead.
const MIN_ROW = 12;

/** Sizes that fit every line of the tab into `height` pixels where they can, with rows no taller than usual. */
export function tabSizesFor(height: number, lineCount: number): TabSizes {
  const header = height < 150 ? 22 : height < 200 ? 26 : TAB_SIZES.header;
  const row = Math.floor((height - header) / Math.max(1, lineCount));
  return { ...TAB_SIZES, header, row: Math.min(TAB_SIZES.row, Math.max(MIN_ROW, row)) };
}

export interface BarBox {
  x: number;
  width: number;
}

export interface TabLayout {
  bars: BarBox[];
  width: number;
  height: number;
  sizes: TabSizes;
}

/** The closest two neighbouring hits come in the bar, counting the bar lines at either end. */
function closestGap(bar: TabBar): number {
  const ticks = [0, ...bar.columns.map((column) => column.tick), bar.ticks];
  let gap = bar.ticks;
  for (let i = 1; i < ticks.length; i++) {
    const step = ticks[i] - ticks[i - 1];
    if (step > 0) gap = Math.min(gap, step);
  }
  return gap;
}

/**
 * Lays the bars out on one line. Within a bar a hit's place is in proportion to its tick, so the
 * cursor moves through a bar at an even speed; a bar is as wide as its closest pair of hits needs.
 */
export function layoutTab(tab: DrumTab, sizes: TabSizes = TAB_SIZES): TabLayout {
  let x = 0;
  const bars = tab.bars.map((bar) => {
    const needed = Math.max((bar.ticks / closestGap(bar)) * sizes.slot, bar.beats * sizes.beat);
    const width = Math.min(needed, sizes.maxBarWidth) + 2 * sizes.barPadding;
    const box = { x, width };
    x += width;
    return box;
  });
  return { bars, width: x, height: sizes.header + tab.lines.length * sizes.row, sizes };
}

/** The x of `tick` ticks into the bar at `barIndex`. */
export function xAt(layout: TabLayout, tab: DrumTab, barIndex: number, tick: number): number {
  const box = layout.bars[barIndex];
  const bar = tab.bars[barIndex];
  if (!box || !bar) return 0;
  const inner = box.width - 2 * layout.sizes.barPadding;
  return box.x + layout.sizes.barPadding + (Math.min(Math.max(tick, 0), bar.ticks) / bar.ticks) * inner;
}

/** The index of the bar drawn at `x`, in CSS pixels from the first bar line, or null past the last bar line. */
export function barAtX(layout: TabLayout, x: number): number | null {
  const index = layout.bars.findIndex((box) => x >= box.x && x < box.x + box.width);
  return index === -1 ? null : index;
}

/** The y of the middle of a line of the tab. */
export const yOfLine = (layout: TabLayout, line: number): number => layout.sizes.header + (line + 0.5) * layout.sizes.row;
