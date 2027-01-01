<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { DrumTab, TabCursor } from './drumTab';
import { TAB_SIZES, barAtX, layoutTab, tabSizesFor, xAt, yOfLine } from './tabLayout';

const props = defineProps<{
  tab: DrumTab;
  cursor: TabCursor;
  playing: boolean;
}>();

const emit = defineEmits<{
  /** A bar was clicked or tapped; numbered from 1. */
  moveToBar: [bar: number];
}>();

const scroller = ref<HTMLElement | null>(null);
const cursorLine = ref<HTMLElement | null>(null);
let motion: Animation | null = null;

// The room the box gives the tab, less its own padding; the rows are sized to fit it.
const CONTENT_PADDING = 10;
const boxHeight = ref(0);
let resizeObserver: ResizeObserver | null = null;

// While a song plays, every position report would scroll the tab back to the playing bar, so a bar the
// person scrolled to could not be clicked. After a scroll of theirs the tab stays put this long, counted
// from their last scroll, unless they click a bar first.
const FOLLOW_HOLD_MS = 3000;
// A scroll is the person's when it starts this soon after the wheel or a key on the tab, or comes while
// they press its scroll bar or touch it; the app's own scrolls come with no input of theirs.
const INPUT_TO_SCROLL_MS = 250;
let holdUntil = 0;
let inputAt = Number.NEGATIVE_INFINITY;
let wheelAt = Number.NEGATIVE_INFINITY;
let pressingScrollBar = false;
let touching = false;

/**
 * Whether the person is scrolling the tab by wheel, scroll bar or touch. Their scroll can move the tab a
 * frame before its scroll event starts the hold, and a position report in that frame would scroll the tab
 * straight back to the playing bar, as seen in WebKit. Keys are left out: the arrows move playback instead.
 */
const personScrolling = (now: number): boolean =>
  pressingScrollBar || touching || now - wheelAt < INPUT_TO_SCROLL_MS;

// Where the app's own smooth scroll will leave the tab, while it is on its way. Chromium starts a smooth
// scroll again from rest when another is asked for before it ends, so asking on every position report
// would bring the tab back to a far playing bar at about 700 px a second. The playing bar is judged from here
// instead, so no new scroll is asked for while this one will show it.
let scrollingTo: number | null = null;
// scrollLeft at the last position report. A smooth scroll on its way moves between reports, so one that has
// not moved since has landed or was cut short.
let leftAtLastReport = Number.NaN;

const noteInput = () => (inputAt = performance.now());
const noteWheel = () => (inputAt = wheelAt = performance.now());
const pressScrollBar = () => (pressingScrollBar = true);
const releasePointer = () => (pressingScrollBar = false);
const startTouch = () => (touching = true);
const endTouch = () => (touching = false);

function onScroll(): void {
  const now = performance.now();
  // A scroll during the hold is theirs too, such as the glide after a flick, since the app does not
  // scroll the tab while it is held.
  if (pressingScrollBar || touching || now - inputAt < INPUT_TO_SCROLL_MS || now < holdUntil) {
    holdUntil = now + FOLLOW_HOLD_MS;
    // Their scroll stops the app's, which will not reach where it was going.
    scrollingTo = null;
  }
}

/** The app's own scroll. It ends a hold, so the scroll events it fires are not taken for the person's. */
function scrollTab(left: number, behavior: ScrollBehavior): void {
  holdUntil = 0;
  inputAt = Number.NEGATIVE_INFINITY;
  const view = scroller.value;
  if (!view) return;
  const target = Math.max(0, Math.min(left, view.scrollWidth - view.clientWidth));
  scrollingTo = behavior === 'smooth' ? target : null;
  view.scrollTo({ left: target, behavior });
}

onMounted(() => {
  const view = scroller.value;
  if (!view) return;
  const measure = () => (boxHeight.value = view.clientHeight - CONTENT_PADDING);
  measure();
  resizeObserver = new ResizeObserver(measure);
  resizeObserver.observe(view);
  // A drag of the scroll bar can end outside the tab.
  window.addEventListener('pointerup', releasePointer);
  window.addEventListener('pointercancel', releasePointer);
});

const layout = computed(() =>
  layoutTab(props.tab, boxHeight.value > 0 ? tabSizesFor(boxHeight.value, props.tab.lines.length) : TAB_SIZES),
);
// Letters shrink with short rows so neighbouring lines never touch.
const markSize = computed(() => Math.min(14, layout.value.sizes.row - 3));
const leadSize = computed(() => Math.max(9, Math.round(markSize.value * 0.8)));
const fontSizes = computed(() => ({
  '--tab-mark-size': `${markSize.value}px`,
  '--tab-lead-size': `${leadSize.value}px`,
  '--tab-code-size': `${Math.min(12, layout.value.sizes.row - 2)}px`,
}));
// A lead ends just left of its mark, whose monospace letter is 0.6 of the font size wide.
const leadX = (markX: number) => markX - markSize.value * 0.3 - 1;
const labelWidth = computed(() => Math.max(34, ...props.tab.lines.map((line) => line.code.length * 8 + 14)));
const x = (barIndex: number, tick: number) => xAt(layout.value, props.tab, barIndex, tick);
const y = (line: number) => yOfLine(layout.value, line);
const firstLineY = computed(() => y(0));
const lastLineY = computed(() => y(props.tab.lines.length - 1));

const description = computed(
  () => `Drum tab with a line for each of: ${props.tab.lines.map((line) => line.name.toLowerCase()).join(', ')}. The hits under the cursor light as they play.`,
);

/** Beat numbers above each bar, with "&" between beats where the bar is wide enough to read it. */
function counts(barIndex: number): { x: number; text: string }[] {
  const bar = props.tab.bars[barIndex];
  const box = layout.value.bars[barIndex];
  const withAnd = (box.width - 2 * layout.value.sizes.barPadding) / bar.beats >= 40;
  const marks: { x: number; text: string }[] = [];
  for (let beat = 0; beat * bar.beatTicks < bar.ticks; beat++) {
    marks.push({ x: x(barIndex, beat * bar.beatTicks), text: String(beat + 1) });
    const half = beat * bar.beatTicks + bar.beatTicks / 2;
    if (withAnd && half < bar.ticks) marks.push({ x: x(barIndex, half), text: '&' });
  }
  return marks;
}

function beatGuides(barIndex: number): number[] {
  const bar = props.tab.bars[barIndex];
  const guides: number[] = [];
  for (let tick = bar.beatTicks; tick < bar.ticks; tick += bar.beatTicks) guides.push(x(barIndex, tick));
  return guides;
}

const playingBar = computed(() => layout.value.bars[props.cursor.barIndex] ?? null);

/** The hits that sounded last: the column at or before the cursor in the playing bar. */
const litColumn = computed(() => {
  const bar = props.tab.bars[props.cursor.barIndex];
  if (!bar) return null;
  let found = null;
  for (const column of bar.columns) {
    if (column.tick > props.cursor.tick) break;
    found = column;
  }
  return found;
});

/** A click or tap anywhere in a bar, its number and counts included, moves playback to that bar. */
function onBarsClick(event: MouseEvent): void {
  const left = (event.currentTarget as HTMLElement).getBoundingClientRect().left;
  const index = barAtX(layout.value, event.clientX - left);
  if (index === null) return;
  // The person has picked where to play, so the tab follows playback again from there.
  holdUntil = 0;
  emit('moveToBar', props.tab.bars[index].index + 1);
}

const reducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Puts the cursor where playback is. While playing it then glides on to the end of the bar at the
 * playing tempo, as alphaTab's own cursor does between its position reports; each report, about
 * every 60 ms, sets it again from the audio's position, so it never runs on a clock of its own.
 */
function placeCursor(): void {
  const element = cursorLine.value;
  if (!element) return;
  const { barIndex, tick, ticksPerMs } = props.cursor;
  const bar = props.tab.bars[barIndex];
  const from = x(barIndex, tick);
  motion?.cancel();
  motion = null;
  element.style.transform = `translateX(${from}px)`;
  if (!bar || !props.playing || ticksPerMs <= 0 || tick >= bar.ticks || reducedMotion()) return;
  const to = x(barIndex, bar.ticks);
  motion = element.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], {
    duration: (bar.ticks - tick) / ticksPerMs,
    easing: 'linear',
    fill: 'forwards',
  });
}

/**
 * Scrolls the line so the playing bar, or at least the cursor, is in view. While paused, a report
 * comes only when the person moves playback, so it is followed even during a hold or a scroll of theirs.
 */
function keepInView(barChanged: boolean): void {
  const view = scroller.value;
  const box = playingBar.value;
  if (!view || !box) return;
  const now = performance.now();
  if (props.playing && (now < holdUntil || personScrolling(now))) return;
  if (view.scrollLeft === leftAtLastReport) scrollingTo = null;
  leftAtLastReport = view.scrollLeft;
  const visibleWidth = view.clientWidth - labelWidth.value;
  const start = scrollingTo ?? view.scrollLeft;
  const end = start + visibleWidth;
  const cursorX = x(props.cursor.barIndex, props.cursor.tick);
  let target: number | null = null;
  if (barChanged && (box.x < start || box.x + box.width > end)) target = box.x - 8;
  else if (cursorX < start || cursorX > end - 16) target = cursorX - visibleWidth / 4;
  if (target === null) return;
  scrollTab(target, reducedMotion() ? 'auto' : 'smooth');
}

watch(
  () => props.cursor,
  (cursor, previous) => {
    placeCursor();
    keepInView(!previous || cursor.barIndex !== previous.barIndex);
  },
  { flush: 'post' },
);

watch(() => props.playing, placeCursor, { flush: 'post' });

watch(
  [() => props.tab, layout],
  () => {
    placeCursor();
    scrollTab(0, 'auto');
    keepInView(true);
  },
  { flush: 'post' },
);

// The first placement, once the cursor element exists.
watch(cursorLine, (element) => element && placeCursor(), { flush: 'post' });

onBeforeUnmount(() => {
  motion?.cancel();
  resizeObserver?.disconnect();
  window.removeEventListener('pointerup', releasePointer);
  window.removeEventListener('pointercancel', releasePointer);
});
</script>

<template>
  <section class="drum-tab" data-testid="drum-tab" aria-label="Drum tab" :style="fontSizes">
    <!-- A press on the scroller itself, not on a bar inside it, is a press on its scroll bar. -->
    <div
      ref="scroller"
      class="drum-tab-scroll"
      @scroll.passive="onScroll"
      @wheel.passive="noteWheel"
      @keydown="noteInput"
      @pointerdown.self="pressScrollBar"
      @touchstart.passive="startTouch"
      @touchend="endTouch"
      @touchcancel="endTouch"
    >
      <div class="drum-tab-content" :style="{ height: `${layout.height + 6}px` }">
        <svg
          class="drum-tab-labels"
          :width="labelWidth"
          :height="layout.height"
          aria-hidden="true"
        >
          <g v-for="(line, index) in tab.lines" :key="line.id">
            <title>{{ line.name }}</title>
            <text
              class="tab-code"
              data-testid="tab-line"
              :data-line="line.id"
              :x="labelWidth - 8"
              :y="y(index)"
              text-anchor="end"
              dominant-baseline="central"
            >{{ line.code }}</text>
          </g>
        </svg>

        <div
          class="drum-tab-bars"
          :style="{ width: `${layout.width + 12}px`, height: `${layout.height}px` }"
          @click="onBarsClick"
        >
          <svg class="drum-tab-staff" :width="layout.width + 12" :height="layout.height" role="img" :aria-label="description">
            <g v-memo="[tab, layout]">
              <line
                v-for="(line, index) in tab.lines"
                :key="line.id"
                class="tab-string"
                :x1="0"
                :x2="layout.width"
                :y1="y(index)"
                :y2="y(index)"
              />
              <g v-for="(bar, barIndex) in tab.bars" :key="bar.index" :data-bar="bar.index + 1">
                <line
                  v-for="(guide, guideIndex) in beatGuides(barIndex)"
                  :key="guideIndex"
                  class="tab-beat-guide"
                  :x1="guide"
                  :x2="guide"
                  :y1="firstLineY"
                  :y2="lastLineY"
                />
                <line
                  class="tab-barline"
                  :class="{ thick: bar.repeatStart || (tab.bars[barIndex - 1]?.repeatCount ?? 0) > 0 }"
                  :x1="layout.bars[barIndex].x"
                  :x2="layout.bars[barIndex].x"
                  :y1="firstLineY - 4"
                  :y2="lastLineY + 4"
                />
                <template v-if="bar.repeatStart">
                  <circle class="tab-repeat-dot" :cx="layout.bars[barIndex].x + 6" :cy="(firstLineY + lastLineY) / 2 - 5" r="2" />
                  <circle class="tab-repeat-dot" :cx="layout.bars[barIndex].x + 6" :cy="(firstLineY + lastLineY) / 2 + 5" r="2" />
                </template>
                <template v-if="bar.repeatCount > 0">
                  <circle class="tab-repeat-dot" :cx="layout.bars[barIndex].x + layout.bars[barIndex].width - 6" :cy="(firstLineY + lastLineY) / 2 - 5" r="2" />
                  <circle class="tab-repeat-dot" :cx="layout.bars[barIndex].x + layout.bars[barIndex].width - 6" :cy="(firstLineY + lastLineY) / 2 + 5" r="2" />
                  <text class="tab-repeat-count" :x="layout.bars[barIndex].x + layout.bars[barIndex].width - 3" :y="10" text-anchor="end">×{{ bar.repeatCount }}</text>
                </template>
                <text class="tab-bar-number" :x="layout.bars[barIndex].x + 3" :y="10">{{ bar.index + 1 }}</text>
                <text
                  v-for="count in counts(barIndex)"
                  :key="`${count.x}`"
                  class="tab-count"
                  :x="count.x"
                  :y="layout.sizes.header - 3"
                  text-anchor="middle"
                >{{ count.text }}</text>
                <template v-for="column in bar.columns" :key="column.tick">
                  <template v-for="hit in column.hits" :key="hit.line">
                    <text
                      v-if="hit.lead"
                      class="tab-lead"
                      data-testid="tab-lead"
                      :data-bar="bar.index + 1"
                      :data-tick="column.tick"
                      :data-line="tab.lines[hit.line].id"
                      :x="leadX(x(barIndex, column.tick))"
                      :y="y(hit.line)"
                      text-anchor="end"
                      dominant-baseline="central"
                    >{{ hit.lead }}</text>
                    <text
                      class="tab-mark"
                      data-testid="tab-mark"
                      :data-bar="bar.index + 1"
                      :data-tick="column.tick"
                      :data-line="tab.lines[hit.line].id"
                      :x="x(barIndex, column.tick)"
                      :y="y(hit.line)"
                      text-anchor="middle"
                      dominant-baseline="central"
                    >{{ hit.mark }}</text>
                  </template>
                </template>
              </g>
              <line
                class="tab-barline"
                :class="{ thick: (tab.bars[tab.bars.length - 1]?.repeatCount ?? 0) > 0 }"
                :x1="layout.width"
                :x2="layout.width"
                :y1="firstLineY - 4"
                :y2="lastLineY + 4"
              />
            </g>
          </svg>

          <div
            v-if="playingBar"
            class="tab-playing-bar"
            data-testid="tab-playing-bar"
            :data-bar="cursor.barIndex + 1"
            :style="{ left: `${playingBar.x}px`, width: `${playingBar.width}px`, top: `${firstLineY - layout.sizes.row / 2}px`, height: `${tab.lines.length * layout.sizes.row}px` }"
          ></div>

          <div
            ref="cursorLine"
            class="tab-cursor"
            data-testid="tab-cursor"
            :data-bar="cursor.barIndex + 1"
            :data-tick="Math.round(cursor.tick)"
            :style="{ top: `${firstLineY - layout.sizes.row / 2}px`, height: `${tab.lines.length * layout.sizes.row}px` }"
          ></div>

          <svg class="drum-tab-lit" :width="layout.width + 12" :height="layout.height" aria-hidden="true">
            <template v-if="litColumn">
              <template v-for="hit in litColumn.hits" :key="hit.line">
                <text
                  v-if="hit.lead"
                  class="tab-lead lit"
                  :x="leadX(x(cursor.barIndex, litColumn.tick))"
                  :y="y(hit.line)"
                  text-anchor="end"
                  dominant-baseline="central"
                >{{ hit.lead }}</text>
                <text
                  class="tab-mark lit"
                  data-testid="tab-lit-mark"
                  :data-line="tab.lines[hit.line].id"
                  :x="x(cursor.barIndex, litColumn.tick)"
                  :y="y(hit.line)"
                  text-anchor="middle"
                  dominant-baseline="central"
                >{{ hit.mark }}</text>
              </template>
            </template>
          </svg>
        </div>
      </div>
    </div>
  </section>
</template>

<style>
.drum-tab {
  min-width: 0;
  min-height: 0;
  border-radius: 8px;
  background: #fbfaf7;
  color: #111;
  overflow: hidden;
}

.drum-tab-scroll {
  height: 100%;
  overflow: auto;
  /* Room below the last line so an overlaid scroll bar does not cover it. The script counts this padding and the content's. */
  padding-bottom: 4px;
}

.drum-tab-content {
  display: flex;
  width: max-content;
  padding-top: 6px;
}

/* The line names stay at the left while the bars scroll past them. */
.drum-tab-labels {
  position: sticky;
  left: 0;
  z-index: 2;
  flex: none;
  background: #fbfaf7;
}

.drum-tab-bars {
  position: relative;
  flex: none;
  cursor: pointer;
}

.drum-tab-staff {
  display: block;
  overflow: visible;
}

.drum-tab-lit {
  position: absolute;
  top: 0;
  left: 0;
  overflow: visible;
  pointer-events: none;
}

.tab-code {
  fill: #3d434d;
  font: 700 var(--tab-code-size, 12px) system-ui, sans-serif;
  letter-spacing: 0.02em;
}

.tab-string {
  stroke: #a3a9b3;
  stroke-width: 1;
}

.tab-beat-guide {
  stroke: #e3e5e9;
  stroke-width: 1;
}

.tab-barline {
  stroke: #3d434d;
  stroke-width: 1.5;
}

.tab-barline.thick {
  stroke-width: 3;
}

.tab-repeat-dot {
  fill: #3d434d;
}

.tab-bar-number,
.tab-repeat-count {
  fill: #b91c1c;
  font: 600 11px system-ui, sans-serif;
}

.tab-count {
  fill: #5b616b;
  font: 500 10px system-ui, sans-serif;
}

/* A letter on its line: a stroke the colour of the page cuts the line around it, as a written tab leaves a gap. */
.tab-mark,
.tab-lead {
  fill: #111;
  stroke: #fbfaf7;
  stroke-width: 4px;
  paint-order: stroke;
  font: 700 var(--tab-mark-size, 14px) ui-monospace, 'SF Mono', Menlo, Consolas, monospace;
}

/* The grace notes and accent sign written before a mark are smaller, so the mark stays the one read first. */
.tab-lead {
  font-size: var(--tab-lead-size, 11px);
}

/* The shade and cursor match alphaTab's in the notation beside it. Its lit-note blue reads at only 4.1:1 on
   the shade, so lit letters take a darker blue (5.3:1), over the shade, with a cut-out stroke its colour. */
.tab-playing-bar {
  position: absolute;
  background: rgba(37, 99, 235, 0.14);
  pointer-events: none;
}

.tab-mark.lit,
.tab-lead.lit {
  fill: #1d4ed8;
  stroke: #dde5f6;
}

.tab-cursor {
  position: absolute;
  left: -1.5px;
  width: 3px;
  background: #2563eb;
  pointer-events: none;
  will-change: transform;
}
</style>
