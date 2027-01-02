<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import KitCymbal from './KitCymbal.vue';
import KitDrum from './KitDrum.vue';
import KitHiHat from './KitHiHat.vue';
import KitKick from './KitKick.vue';
import type { OtherLight, PieceLight } from './kitLights';
import { FLOOR, layoutKit, type CymbalPlace } from './kitLayout';
import type { KitPlan } from './kitPlan';
import type { PieceId } from './mapping';

const props = defineProps<{
  pieces: Record<PieceId, PieceLight>;
  others: OtherLight[];
  /** The kit of the followed track: the pieces drawn and what each is called. */
  plan: KitPlan;
}>();

const layout = computed(() => layoutKit(props.plan.pieces));
const viewBox = computed(() => {
  const { x, y, width, height } = layout.value.viewBox;
  return `${x} ${y} ${width} ${height}`;
});
const aspect = computed(() => layout.value.viewBox.width / layout.value.viewBox.height);
const nameOf = (id: PieceId): string => props.plan.labels.get(id)?.name ?? id;

// Cymbals higher up the drawing are further from the drummer, so they are drawn first.
const cymbals = computed(() => [...layout.value.cymbals].sort((a, b) => a.cy - b.cy));

const lit = (id: PieceId): boolean => props.pieces[id].lit;

/** A cymbal's stand: an upright from its foot to an elbow under the cymbal, and a boom arm from there to the cymbal. */
function standOf(cymbal: CymbalPlace): { foot: { x: number; y: number }; elbow: { x: number; y: number }; onFloor: boolean } {
  const onFloor = cymbal.foot.y > FLOOR - 40;
  return { foot: cymbal.foot, elbow: { x: cymbal.foot.x, y: onFloor ? cymbal.cy + 64 : cymbal.cy + 40 }, onFloor };
}

const tomStands = computed(() => layout.value.tomMounts.filter((mount) => mount.onFloor));
const tomHolders = computed(() => layout.value.tomMounts.filter((mount) => !mount.onFloor));

/** What a screen reader is told in place of the drawing: each piece by the name it has on this kit. */
const description = computed(
  () => `Drum kit: ${props.plan.pieces.map(nameOf).join(', ')}. Each piece lights as the playing drum track hits it.`,
);

const cowbell = computed(() => {
  const at = layout.value.cowbell;
  if (!at) return null;
  const { x, y } = at;
  return {
    ...at,
    body: `M${x - 12} ${y - 24} L${x + 12} ${y - 24} L${x + 22} ${y + 12} A22 6.5 0 0 1 ${x - 22} ${y + 12} z`,
    streak: `M${x - 6} ${y - 22} L${x - 1} ${y - 22} L${x - 3} ${y + 14} L${x - 12} ${y + 14} z`,
  };
});

const otherList = ref<HTMLElement | null>(null);

const otherItems = (list: HTMLElement) => [...list.children] as HTMLElement[];
// A name is out of view when any of it is; a pixel is allowed for rounding between the two measures.
const belowView = (list: HTMLElement, item: HTMLElement) => item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight + 1;
const aboveView = (list: HTMLElement, item: HTMLElement) => item.offsetTop < list.scrollTop - 1;

// The strip shows two rows of names and scrolls for more; a name that lights out of sight is brought into view.
watch(
  () => props.others.map((other) => other.lit),
  (lit, before) => {
    const list = otherList.value;
    const index = lit.findIndex((now, at) => now && !before[at]);
    const item = list?.children[index] as HTMLElement | undefined;
    if (!list || !item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  },
  { flush: 'post' },
);

/** How many names are out of view below the strip's rows and above them, for the button that shows them. */
const hidden = ref({ below: 0, above: 0 });

function countHidden(): void {
  const list = otherList.value;
  if (!list) return;
  const items = otherItems(list);
  hidden.value = {
    below: items.filter((item) => belowView(list, item)).length,
    above: items.filter((item) => aboveView(list, item)).length,
  };
}

/** Scrolls the next row of names out of view below into the strip, or back to the first row from the last. */
function showMore(): void {
  const list = otherList.value;
  if (!list) return;
  const next = otherItems(list).find((item) => belowView(list, item));
  list.scrollTop = next ? next.offsetTop + next.offsetHeight - list.clientHeight : 0;
}

// The names in view change with the names, the strip's width and its scroll.
watch(() => props.others.map((other) => other.name).join('\n'), countHidden, { flush: 'post' });
let listResize: ResizeObserver | null = null;
onMounted(() => {
  countHidden();
  listResize = new ResizeObserver(countHidden);
  if (otherList.value) listResize.observe(otherList.value);
});
onBeforeUnmount(() => listResize?.disconnect());

// The control in the kit's top right corner, such as the kit sound, with the room the kit keeps from it: 8px beside
// it, and the panel's 6px gap under it. The kit's stylesheet moves the kit out from under it.
const corner = ref<HTMLElement | null>(null);
const cornerRoom = ref<{ width: number; height: number } | null>(null);
function measureCorner(): void {
  const element = corner.value;
  cornerRoom.value = element?.offsetWidth ? { width: element.offsetWidth + 8, height: element.offsetHeight + 6 } : null;
}
const cornerStyle = computed(() =>
  cornerRoom.value ? { '--corner-width': `${cornerRoom.value.width}px`, '--corner-height': `${cornerRoom.value.height}px` } : undefined,
);
let cornerResize: ResizeObserver | null = null;
onMounted(() => {
  measureCorner();
  cornerResize = new ResizeObserver(measureCorner);
  if (corner.value) cornerResize.observe(corner.value);
});
onBeforeUnmount(() => cornerResize?.disconnect());

// The jingles show along the near side of the tambourine's frame.
const jingles = computed(() => {
  const at = layout.value.tambourine;
  if (!at) return [];
  return [-64, -34, -8, 18, 44, 70].map((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    return { x: at.x + 34 * Math.sin(angle), y: at.y + 10 * Math.cos(angle) + 1 };
  });
});
</script>

<template>
  <section class="kit-panel" data-testid="kit" :style="cornerStyle">
    <svg
      class="kit"
      :viewBox="viewBox"
      :style="{ '--kit-aspect': aspect }"
      role="img"
      :aria-label="description"
    >
      <defs>
        <linearGradient id="kit-wrap" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#0a1a36" />
          <stop offset="0.14" stop-color="#173f80" />
          <stop offset="0.3" stop-color="#4c8ade" />
          <stop offset="0.38" stop-color="#2e66b8" />
          <stop offset="0.72" stop-color="#153a78" />
          <stop offset="1" stop-color="#071226" />
        </linearGradient>
        <linearGradient id="kit-steel" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#3b414d" />
          <stop offset="0.16" stop-color="#aeb6c3" />
          <stop offset="0.3" stop-color="#f4f7fb" />
          <stop offset="0.44" stop-color="#a3abb8" />
          <stop offset="0.78" stop-color="#626b7a" />
          <stop offset="1" stop-color="#2c313b" />
        </linearGradient>
        <linearGradient id="kit-chrome" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#5a6372" />
          <stop offset="0.2" stop-color="#cdd4df" />
          <stop offset="0.32" stop-color="#ffffff" />
          <stop offset="0.5" stop-color="#9aa3b2" />
          <stop offset="0.8" stop-color="#6a7382" />
          <stop offset="1" stop-color="#3b414d" />
        </linearGradient>
        <linearGradient id="kit-rim" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stop-color="#8f98a7" />
          <stop offset="0.5" stop-color="#dfe4ec" />
          <stop offset="1" stop-color="#f7f9fc" />
        </linearGradient>
        <radialGradient id="kit-head" cx="0.4" cy="0.36" r="0.78">
          <stop offset="0" stop-color="#f6f4ee" />
          <stop offset="0.68" stop-color="#e4e1d9" />
          <stop offset="1" stop-color="#bfbcb3" />
        </radialGradient>
        <radialGradient id="kit-bronze" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#f2dfa0" />
          <stop offset="0.45" stop-color="#d3b25c" />
          <stop offset="0.85" stop-color="#b8953e" />
          <stop offset="1" stop-color="#9c7c2c" />
        </radialGradient>
        <radialGradient id="kit-bell" cx="0.38" cy="0.3" r="0.8">
          <stop offset="0" stop-color="#fbeebc" />
          <stop offset="0.55" stop-color="#d3b25c" />
          <stop offset="1" stop-color="#8d6f25" />
        </radialGradient>
        <radialGradient id="kit-felt" cx="0.4" cy="0.32" r="0.8">
          <stop offset="0" stop-color="#f3f1ea" />
          <stop offset="1" stop-color="#b3afa4" />
        </radialGradient>
        <radialGradient id="kit-shadow" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stop-color="#000000" stop-opacity="0.55" />
          <stop offset="1" stop-color="#000000" stop-opacity="0" />
        </radialGradient>
      </defs>

      <!-- What stands behind the drums: the cymbal stands and the stands of the rack toms out past the kicks. -->
      <g class="stand">
        <template v-for="cymbal in layout.cymbals" :key="cymbal.id">
          <template v-if="standOf(cymbal).onFloor">
            <ellipse class="floor-shadow" :cx="cymbal.foot.x" :cy="FLOOR" rx="46" ry="9" />
            <line v-for="side in [-1, 1]" :key="side" class="tube thin" :x1="cymbal.foot.x" :y1="cymbal.foot.y - 44" :x2="cymbal.foot.x + side * 40" :y2="FLOOR - 2" />
            <circle v-for="side in [-1, 1]" :key="`foot ${side}`" class="rubber" :cx="cymbal.foot.x + side * 40" :cy="FLOOR - 2" r="4.5" />
          </template>
          <line class="tube" :x1="cymbal.foot.x" :y1="cymbal.foot.y" :x2="standOf(cymbal).elbow.x" :y2="standOf(cymbal).elbow.y" />
          <line class="tube-shine" :x1="cymbal.foot.x" :y1="cymbal.foot.y" :x2="standOf(cymbal).elbow.x" :y2="standOf(cymbal).elbow.y" />
          <line class="tube thin" :x1="standOf(cymbal).elbow.x" :y1="standOf(cymbal).elbow.y" :x2="cymbal.cx" :y2="cymbal.cy + 3" />
          <line class="tube-shine thin" :x1="standOf(cymbal).elbow.x" :y1="standOf(cymbal).elbow.y" :x2="cymbal.cx" :y2="cymbal.cy + 3" />
          <rect class="lug" :x="standOf(cymbal).elbow.x - 6" :y="standOf(cymbal).elbow.y - 7" width="12" height="14" rx="3" />
        </template>
        <template v-for="stand in tomStands" :key="stand.id">
          <line v-for="side in [-1, 1]" :key="side" class="tube thin" :x1="stand.foot.x" :y1="FLOOR - 56" :x2="stand.foot.x + side * 40" :y2="FLOOR - 2" />
          <circle v-for="side in [-1, 1]" :key="`foot ${side}`" class="rubber" :cx="stand.foot.x + side * 40" :cy="FLOOR - 2" r="4.5" />
          <line class="tube" :x1="stand.top.x" :y1="stand.top.y" :x2="stand.foot.x" :y2="stand.foot.y" />
          <line class="tube-shine" :x1="stand.top.x" :y1="stand.top.y" :x2="stand.foot.x" :y2="stand.foot.y" />
        </template>
      </g>

      <KitKick v-for="kick in layout.kicks" :key="kick.id" :place="kick" :name="nameOf(kick.id)" :light="pieces[kick.id]" />

      <!-- The tom holders stand on the kicks' shells, so they are drawn over the kicks and under the toms. -->
      <g class="stand">
        <template v-for="holder in tomHolders" :key="holder.id">
          <line class="tube" :x1="holder.top.x" :y1="holder.top.y - 8" :x2="holder.foot.x" :y2="holder.foot.y" />
          <line class="tube-shine" :x1="holder.top.x" :y1="holder.top.y - 8" :x2="holder.foot.x" :y2="holder.foot.y" />
          <rect class="lug" :x="holder.foot.x - 11" :y="holder.foot.y - 9" width="22" height="12" rx="3" />
          <template v-if="holder.tom.x !== holder.top.x">
            <line class="tube thin" :x1="holder.top.x" :y1="holder.top.y" :x2="holder.tom.x" :y2="holder.tom.y" />
            <line class="tube-shine thin" :x1="holder.top.x" :y1="holder.top.y" :x2="holder.tom.x" :y2="holder.tom.y" />
            <rect class="lug" :x="holder.top.x - 6" :y="holder.top.y - 7" width="12" height="14" rx="3" />
          </template>
        </template>
      </g>
      <KitDrum v-for="tom in layout.rackToms" :key="tom.id" :place="tom" kind="rack" :name="nameOf(tom.id)" :light="pieces[tom.id]" />

      <g v-if="cowbell" class="piece" data-piece="cowbell" :data-lit="pieces.cowbell.lit" :data-state="pieces.cowbell.state">
        <title>{{ nameOf('cowbell') }}</title>
        <line class="tube thin" :x1="cowbell.clamp.x" :y1="cowbell.clamp.y" :x2="cowbell.x" :y2="cowbell.y - 24" />
        <line class="tube-shine thin" :x1="cowbell.clamp.x" :y1="cowbell.clamp.y" :x2="cowbell.x" :y2="cowbell.y - 24" />
        <path class="cowbell" :d="cowbell.body" />
        <path class="cowbell-streak" :d="cowbell.streak" />
        <ellipse class="cowbell-mouth" :cx="cowbell.x" :cy="cowbell.y + 12" rx="20" ry="5.5" />
        <path class="glow" :class="{ active: lit('cowbell') }" :d="cowbell.body" />
        <ellipse class="glow-ring" :class="{ active: lit('cowbell') }" :cx="cowbell.x" :cy="cowbell.y + 12" rx="21" ry="6" />
      </g>

      <KitDrum v-for="tom in layout.floorToms" :key="tom.id" :place="tom" kind="floor" :name="nameOf(tom.id)" :light="pieces[tom.id]" />
      <KitDrum :place="layout.snare" kind="snare" :name="nameOf('snare')" :light="pieces.snare" />
      <KitCymbal v-for="cymbal in cymbals" :key="cymbal.id" :place="cymbal" :name="nameOf(cymbal.id)" :light="pieces[cymbal.id]" />

      <!-- The hi-hat stands nearer the drummer than the cymbals on their stands, so it is drawn over them. -->
      <KitHiHat :place="layout.hihat" :name="nameOf('hihat')" :light="pieces.hihat" :crowded="layout.tambourine !== null" />

      <g
        v-if="layout.tambourine"
        class="piece"
        data-piece="tambourine"
        :data-lit="pieces.tambourine.lit"
        :data-state="pieces.tambourine.state"
      >
        <title>{{ nameOf('tambourine') }}</title>
        <ellipse class="tambourine-frame" :cx="layout.tambourine.x" :cy="layout.tambourine.y" rx="34" ry="10" />
        <ellipse class="tambourine-edge" :cx="layout.tambourine.x" :cy="layout.tambourine.y - 2.5" rx="34" ry="10" />
        <ellipse v-for="jingle in jingles" :key="jingle.x" class="jingle" :cx="jingle.x" :cy="jingle.y" rx="5.5" ry="3" />
        <ellipse class="glow-ring" :class="{ active: lit('tambourine') }" :cx="layout.tambourine.x" :cy="layout.tambourine.y - 1" rx="34" ry="10" />
        <ellipse class="glow" :class="{ active: lit('tambourine') }" :cx="layout.tambourine.x" :cy="layout.tambourine.y - 1" rx="27" ry="6" />
      </g>
    </svg>

    <div class="kit-other" data-testid="kit-other" :data-empty="others.length === 0">
      <div class="kit-other-head">
        <span class="kit-other-title">Other</span>
        <button
          v-if="hidden.below + hidden.above > 0"
          type="button"
          class="button kit-other-more"
          data-testid="kit-other-more"
          @click="showMore"
        >
          {{ hidden.below || hidden.above }} more <span aria-hidden="true">{{ hidden.below ? '▾' : '▴' }}</span>
        </button>
      </div>
      <ul ref="otherList" class="kit-other-list" @scroll.passive="countHidden">
        <li
          v-for="other in others"
          :key="other.name"
          class="kit-other-item"
          data-testid="kit-other-item"
          :data-lit="other.lit"
        >
          {{ other.name }}
        </li>
      </ul>
    </div>
    <div ref="corner" class="kit-corner"><slot /></div>
  </section>
</template>

<style>
.kit-panel {
  position: relative;
  /* A hit lights red: the kit is drawn in blues, greys and golds, and red differs from all of them in hue,
     where an amber or yellow light sits close to the gold cymbals. White text on --lit is 5:1;
     the labels drawn on the page background use the lighter --lit-text to keep 4.5:1 there. */
  --lit: #e00024;
  --lit-text: #ff5c66;
  --on-lit: #fff;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 8px 16px;
  /* A soft light behind the kit and a floor under it, so the kit stands on a stage instead of hanging in the dark. */
  background:
    radial-gradient(ellipse 46% 62% at 50% 46%, rgba(150, 175, 230, 0.1), transparent),
    linear-gradient(to top, rgba(255, 255, 255, 0.04), transparent 30%),
    var(--bg);
}

.kit {
  /* The room the control in the panel's top right corner takes, with its gap to the kit; none without one. */
  --corner-w: var(--corner-width, 0px);
  --corner-h: var(--corner-height, 0px);
  /* The widest the kit can be left of the control, and the widest it can be under it, where the control's row
     comes out of the kit's height. The kit stands where it is drawn larger: --kit-drop is the control's row when
     that is under the control, and 0 when it is beside it. Multiplied by 1000, a difference of a pixel or more
     picks one or the other whole. */
  --kit-beside: min(var(--kit-height, 40vh) * var(--kit-aspect), 100% - var(--corner-w));
  --kit-below: min(100%, (var(--kit-height, 40vh) - var(--corner-h)) * var(--kit-aspect));
  --kit-drop: clamp(0px, (var(--kit-below) - var(--kit-beside)) * 1000, var(--corner-h));
  width: 100%;
  /* Never taller than the share of the window set by --kit-height. A kit with more pieces than the
     standard one is wider for its height, so it takes more of the window's width at that height. */
  max-width: min(
    calc((var(--kit-height, 40vh) - var(--kit-drop)) * var(--kit-aspect)),
    max(100% - var(--corner-w), (var(--kit-below) - var(--kit-beside)) * 1000)
  );
  margin-top: var(--kit-drop);
  /* Beside the control the kit moves left of the middle only as far as it must to clear it. */
  margin-right: min(
    max(0px, var(--kit-beside) + 2 * var(--corner-w) - 100%),
    max(0px, (var(--kit-beside) - var(--kit-below) + 1px) * 1000)
  );
  aspect-ratio: var(--kit-aspect);
  overflow: visible;
}

.kit .floor-shadow {
  fill: url(#kit-shadow);
}

/* Chrome tubing: a dark tube with a line of light down it. */
.kit .tube {
  stroke: #3b4250;
  stroke-width: 7;
  stroke-linecap: round;
}

.kit .tube.thin {
  stroke-width: 5;
}

.kit .tube-shine {
  stroke: #c3cad6;
  stroke-width: 2.2;
  stroke-linecap: round;
}

.kit .tube-shine.thin {
  stroke-width: 1.6;
}

.kit .rod {
  stroke: #aab2bf;
  stroke-width: 2.4;
}

.kit .chain {
  stroke: #8a93a3;
  stroke-width: 2;
  stroke-dasharray: 2 2;
}

.kit .rubber {
  fill: #1b1e24;
  stroke: #3b4250;
  stroke-width: 1;
}

.kit .shell.wrap {
  fill: url(#kit-wrap);
}

.kit .shell.steel {
  fill: url(#kit-steel);
}

/* The underside of a shell falls into shadow. */
.kit .shell-shade {
  fill: #000;
  opacity: 0.2;
}

.kit .shell-bead {
  fill: none;
  stroke: #fff;
  stroke-opacity: 0.55;
  stroke-width: 2;
}

.kit .shell-far-hoop {
  fill: none;
  stroke: #071226;
  stroke-opacity: 0.55;
  stroke-width: 3;
}

.kit .hoop,
.kit .lug,
.kit .pedal {
  fill: url(#kit-chrome);
  stroke: #2c313b;
  stroke-width: 0.8;
}

.kit .rim {
  fill: url(#kit-rim);
  stroke: #2c313b;
  stroke-width: 0.8;
}

.kit .tension-rod {
  stroke: #b6bdc9;
  stroke-width: 1.3;
}

.kit .head,
.kit .beater {
  fill: url(#kit-head);
}

.kit .beater {
  fill: url(#kit-felt);
  stroke: #8d8a82;
  stroke-width: 0.8;
}

.kit .head-collar {
  fill: none;
  stroke: #8d8a82;
  stroke-opacity: 0.3;
  stroke-width: 1.2;
}

.kit .head-patch {
  fill: #d6d3ca;
  stroke: #8d8a82;
  stroke-opacity: 0.5;
  stroke-width: 1;
}

.kit .kick-hoop {
  fill: #0d1f3f;
  stroke: #071226;
  stroke-width: 1;
}

.kit .kick-inlay {
  fill: none;
  stroke: #4c8ade;
  stroke-width: 2.4;
}

.kit .pedal-base {
  fill: #20242c;
  stroke: #3b4250;
  stroke-width: 1;
}

.kit .pedal-groove {
  stroke: #4a5260;
  stroke-width: 1.6;
}

.kit .pedal-heel {
  fill: #2a2f39;
  stroke: #4a5260;
  stroke-width: 1;
}

.kit .cymbal-edge {
  fill: #6b5218;
}

.kit .cymbal {
  fill: url(#kit-bronze);
  stroke: #ecd894;
  stroke-width: 0.9;
}

.kit .cymbal.under {
  fill: #93772f;
  stroke: #b8953e;
}

.kit .cymbal-shine {
  fill: #fff6d8;
  opacity: 0.22;
}

.kit .cymbal-shine.bright {
  opacity: 0.34;
}

.kit .cymbal-shade {
  fill: #4a3508;
  opacity: 0.16;
}

.kit .cymbal-ring {
  fill: none;
  stroke: #6b5218;
  stroke-opacity: 0.42;
  stroke-width: 1;
}

.kit .cymbal-bell {
  fill: url(#kit-bell);
  stroke: #8d6f25;
  stroke-width: 0.6;
}

.kit .bell-shadow {
  fill: #5a430f;
  opacity: 0.32;
}

.kit .bell-shine {
  fill: #fffbe8;
  opacity: 0.7;
}

.kit .china-flange {
  fill: none;
  stroke: #f2dfa0;
  stroke-opacity: 0.7;
  stroke-width: 3;
}

.kit .china-hollow {
  fill: #5a430f;
}

.kit .felt {
  fill: #23262d;
}

.kit .wing-nut {
  stroke: #c3cad6;
  stroke-width: 2.2;
  stroke-linecap: round;
}

.kit .cowbell {
  fill: url(#kit-steel);
  stroke: #2c313b;
  stroke-width: 1;
  stroke-linejoin: round;
}

.kit .cowbell-streak {
  fill: #fff;
  opacity: 0.3;
}

.kit .cowbell-mouth {
  fill: #15181d;
  stroke: #aeb6c3;
  stroke-width: 1.4;
}

/* A wooden frame: the page behind the kit is near black, and a black frame would leave only the jingles to see. */
.kit .tambourine-frame {
  fill: none;
  stroke: #8a5a2b;
  stroke-width: 9;
}

.kit .tambourine-edge {
  fill: none;
  stroke: #d9a566;
  stroke-width: 2;
}

.kit .jingle {
  fill: url(#kit-bell);
  stroke: #8d6f25;
  stroke-width: 0.6;
}

/* Overlays drawn over each piece; they are clear until the piece is hit. */
.kit .glow,
.kit .glow-ring,
.kit .glow-stick,
.kit .state-label {
  opacity: 0;
  pointer-events: none;
  transition: opacity 300ms ease-out;
}

/* A little of the piece shows through its light, so a lit cymbal keeps its bell and its shine. */
.kit .glow {
  fill: var(--lit);
  fill-opacity: 0.86;
}

.kit .hat-top {
  transition: transform 150ms ease-out;
}

.kit .hat-top.lifted {
  transform: translateY(-26px);
}

.kit .hat-top.half {
  transform: translateY(-11px);
}

.kit .glow-ring,
.kit .glow-stick {
  fill: none;
  stroke: var(--lit);
  stroke-width: 6;
  stroke-linecap: round;
}

.kit .state-label {
  fill: var(--lit-text);
  stroke: var(--bg);
  stroke-width: 5;
  paint-order: stroke;
  font: 700 24px system-ui, sans-serif;
}

/* A hit fades its piece in over 150 ms; the glow then fades out once the hold is over. */
.kit .glow.active,
.kit .glow-ring.active,
.kit .glow-stick.active,
.kit .state-label.active {
  opacity: 1;
  transition-duration: 150ms;
}

@media (prefers-reduced-motion: reduce) {
  .kit .glow,
  .kit .glow-ring,
  .kit .glow-stick,
  .kit .state-label,
  .kit .glow.active,
  .kit .glow-ring.active,
  .kit .glow-stick.active,
  .kit .state-label.active,
  .kit .hat-top {
    transition: none;
  }
}

.kit-other {
  --other-row: calc(1.25rem + 8px);
  --other-gap: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 30px;
  width: 100%;
  color: var(--muted);
}

/* A track with no sound the kit lacks a piece for has nothing to list, so the strip and its title go. */
.kit-other[data-empty='true'] {
  display: none;
}

.kit-other-title {
  font-size: 0.85rem;
}

.kit-other-list {
  /* The script reads each name's place from the top of the list. */
  position: relative;
  display: flex;
  flex-wrap: wrap;
  gap: var(--other-gap);
  /* Two rows: a track can name dozens of sounds, and every further row would take height from the notation. */
  max-height: calc(2 * var(--other-row) + var(--other-gap));
  margin: 0;
  padding: 0;
  overflow-y: auto;
  scrollbar-width: thin;
  list-style: none;
}

.kit-other-item {
  box-sizing: border-box;
  height: var(--other-row);
  padding: 3px 12px;
  border: 1px solid var(--control-border);
  border-radius: 999px;
  color: var(--muted);
  line-height: 1.25rem;
  transition: background-color 300ms ease-out, color 300ms ease-out;
}

.kit-other-item[data-lit='true'] {
  border-color: var(--lit);
  background: var(--lit);
  color: var(--on-lit);
  transition-duration: 150ms;
}

@media (prefers-reduced-motion: reduce) {
  .kit-other-item,
  .kit-other-item[data-lit='true'] {
    transition: none;
  }
}

/* The button that shows the names out of view sits under the strip's title, so it takes no width from the names. */
.kit-other-head {
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

/* A control's look at the height of a name, on a phone too: its thumb-sized buttons would make the strip taller.
   24px is the least a pointer target takes under WCAG 2.2 AA. */
.app .kit-other .button.kit-other-more {
  height: max(24px, var(--other-row));
  min-height: 0;
  min-width: 0;
  padding: 0 8px;
  font-size: 0.85rem;
  white-space: nowrap;
}

/* A window this short has little height for the kit but width to spare beside it, so the names go there. */
@media (max-height: 520px) {
  .kit-panel {
    flex-direction: row;
    justify-content: center;
    gap: 16px;
  }

  /* The kit keeps its size and leaves the names at least a third of the width. */
  .kit {
    flex: none;
    max-width: min(calc(var(--kit-height, 40vh) * var(--kit-aspect)), 66%);
  }

  .kit-other {
    flex: 0 1 auto;
    width: auto;
    min-width: 0;
  }
}

/* The transport's bar slider is thumb-sized on a phone and hangs 14px over the panel's lower edge. */
.app[data-layout='phone'] .kit-panel {
  padding-bottom: 16px;
}

/* On a phone held upright every row of names takes height from the notation, so the names are set smaller. */
.app[data-layout='phone'] .kit-other {
  --other-row: calc(1rem + 4px);
  --other-gap: 5px;
}

.app[data-layout='phone'] .kit-other-item {
  padding: 1px 9px;
  font-size: 0.8rem;
  line-height: 1rem;
}
</style>
