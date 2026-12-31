<script setup lang="ts">
import type { OtherLight, PieceLight } from './kitLights';
import type { PieceId, PieceState } from './mapping';

const props = defineProps<{
  pieces: Record<PieceId, PieceLight>;
  others: OtherLight[];
}>();

// The kit as the drummer sees it, hi-hat on the left, drawn in a 900-wide box looking at it from the front and a little above.
const RACK_TOMS = [
  { id: 'tom1', label: 'High tom', cx: 336, cy: 252, rx: 60, ry: 19, depth: 40 },
  { id: 'tom2', label: 'Mid tom', cx: 452, cy: 236, rx: 66, ry: 21, depth: 44 },
  { id: 'tom3', label: 'Low tom', cx: 572, cy: 252, rx: 60, ry: 19, depth: 40 },
] as const;
const SNARE = { cx: 228, cy: 388, rx: 86, ry: 25, depth: 38 };
const FLOOR_TOM = { cx: 708, cy: 386, rx: 84, ry: 26, depth: 84 };

const CYMBALS = [
  { id: 'crash1', label: 'Crash, left', cx: 212, cy: 128, rx: 102, ry: 21, tilt: -8 },
  { id: 'splash', label: 'Splash', cx: 372, cy: 96, rx: 48, ry: 11, tilt: -4 },
  { id: 'china', label: 'China', cx: 568, cy: 92, rx: 74, ry: 16, tilt: 5 },
  { id: 'crash2', label: 'Crash, right', cx: 696, cy: 132, rx: 98, ry: 20, tilt: 7 },
  { id: 'ride', label: 'Ride', cx: 792, cy: 236, rx: 100, ry: 20, tilt: 6 },
] as const;

const HIHAT = { cx: 95, cy: 292, rx: 72, ry: 13 };

function on(id: PieceId, state: PieceState): boolean {
  const piece = props.pieces[id];
  return piece.lit && piece.state === state;
}

function shellPath(drum: { cx: number; cy: number; rx: number; ry: number; depth: number }): string {
  const left = drum.cx - drum.rx;
  return `M${left} ${drum.cy} v${drum.depth} a${drum.rx} ${drum.ry} 0 0 0 ${drum.rx * 2} 0 v${-drum.depth} z`;
}
</script>

<template>
  <section class="kit-panel" data-testid="kit">
    <svg
      class="kit"
      viewBox="0 60 900 456"
      role="img"
      aria-label="Drum kit. Each piece lights as the playing drum track hits it."
          >
      <g class="stand">
        <line x1="95" y1="292" x2="95" y2="500" />
        <line x1="214" y1="132" x2="196" y2="470" />
        <line x1="372" y1="100" x2="372" y2="250" />
        <line x1="568" y1="96" x2="574" y2="250" />
        <line x1="696" y1="136" x2="708" y2="470" />
        <line x1="796" y1="240" x2="806" y2="500" />
        <line x1="228" y1="430" x2="228" y2="500" />
        <line x1="228" y1="470" x2="180" y2="506" />
        <line x1="228" y1="470" x2="276" y2="506" />
        <line x1="662" y1="466" x2="650" y2="506" />
        <line x1="754" y1="466" x2="768" y2="506" />
      </g>

      <g class="piece" data-piece="kick" :data-lit="pieces.kick.lit" :data-state="pieces.kick.state">
        <title>Kick</title>
        <ellipse class="shell" cx="450" cy="400" rx="114" ry="120" />
        <ellipse class="rim" cx="450" cy="400" rx="105" ry="111" />
        <ellipse class="head" cx="450" cy="400" rx="94" ry="100" />
        <ellipse class="glow" :class="{ active: on('kick', 'hit') }" cx="450" cy="400" rx="94" ry="100" />
        <ellipse class="glow-ring" :class="{ active: on('kick', 'hit') }" cx="450" cy="400" rx="105" ry="111" />
      </g>

      <g
        v-for="drum in RACK_TOMS"
        :key="drum.id"
        class="piece"
        :data-piece="drum.id"
        :data-lit="pieces[drum.id].lit"
        :data-state="pieces[drum.id].state"
      >
        <title>{{ drum.label }}</title>
        <path class="shell" :d="shellPath(drum)" />
        <ellipse class="rim" :cx="drum.cx" :cy="drum.cy" :rx="drum.rx" :ry="drum.ry" />
        <ellipse class="head" :cx="drum.cx" :cy="drum.cy" :rx="drum.rx - 6" :ry="drum.ry - 2" />
        <ellipse class="glow" :class="{ active: on(drum.id, 'hit') }" :cx="drum.cx" :cy="drum.cy" :rx="drum.rx - 6" :ry="drum.ry - 2" />
        <ellipse class="glow-ring" :class="{ active: on(drum.id, 'hit') }" :cx="drum.cx" :cy="drum.cy" :rx="drum.rx" :ry="drum.ry" />
      </g>

      <g class="piece" data-piece="floor" :data-lit="pieces.floor.lit" :data-state="pieces.floor.state">
        <title>Floor tom</title>
        <path class="shell" :d="shellPath(FLOOR_TOM)" />
        <ellipse class="rim" cx="708" cy="386" rx="84" ry="26" />
        <ellipse class="head" cx="708" cy="386" rx="78" ry="24" />
        <ellipse class="glow" :class="{ active: on('floor', 'hit') }" cx="708" cy="386" rx="78" ry="24" />
        <ellipse class="glow-ring" :class="{ active: on('floor', 'hit') }" cx="708" cy="386" rx="84" ry="26" />
      </g>

      <g class="piece" data-piece="snare" :data-lit="pieces.snare.lit" :data-state="pieces.snare.state">
        <title>Snare</title>
        <path class="shell" :d="shellPath(SNARE)" />
        <ellipse class="rim" cx="228" cy="388" rx="86" ry="25" />
        <ellipse class="head" cx="228" cy="388" rx="80" ry="23" />
        <ellipse class="glow" :class="{ active: on('snare', 'hit') }" cx="228" cy="388" rx="80" ry="23" />
        <ellipse class="glow-ring" :class="{ active: on('snare', 'hit') || on('snare', 'crossStick') }" cx="228" cy="388" rx="86" ry="25" />
        <line class="glow-stick" :class="{ active: on('snare', 'crossStick') }" x1="176" y1="396" x2="282" y2="378" />
        <text class="state-label" :class="{ active: on('snare', 'crossStick') }" x="228" y="344" text-anchor="middle">cross-stick</text>
      </g>

      <g class="piece" data-piece="hihat" :data-lit="pieces.hihat.lit" :data-state="pieces.hihat.state">
        <title>Hi-hat</title>
        <ellipse class="cymbal" :cx="HIHAT.cx" :cy="HIHAT.cy" :rx="HIHAT.rx" :ry="HIHAT.ry" />
        <ellipse class="glow" :class="{ active: on('hihat', 'open') }" :cx="HIHAT.cx" :cy="HIHAT.cy" :rx="HIHAT.rx" :ry="HIHAT.ry" />
        <g class="hat-top" :class="{ lifted: on('hihat', 'open') }">
          <ellipse class="cymbal" :cx="HIHAT.cx" :cy="HIHAT.cy - 11" :rx="HIHAT.rx" :ry="HIHAT.ry" />
          <ellipse class="cymbal-bell" :cx="HIHAT.cx" :cy="HIHAT.cy - 12" rx="12" ry="4" />
          <ellipse class="glow" :class="{ active: on('hihat', 'closed') || on('hihat', 'open') }" :cx="HIHAT.cx" :cy="HIHAT.cy - 11" :rx="HIHAT.rx" :ry="HIHAT.ry" />
        </g>
        <polygon class="pedal" points="58,458 132,458 144,484 46,484" />
        <polygon class="glow" :class="{ active: on('hihat', 'pedal') }" points="58,458 132,458 144,484 46,484" />
        <text class="state-label" :class="{ active: on('hihat', 'open') }" x="95" y="212" text-anchor="middle">open</text>
        <text class="state-label" :class="{ active: on('hihat', 'pedal') }" x="95" y="446" text-anchor="middle">pedal</text>
      </g>

      <g
        v-for="cymbal in CYMBALS"
        :key="cymbal.id"
        class="piece"
        :data-piece="cymbal.id"
        :data-lit="pieces[cymbal.id].lit"
        :data-state="pieces[cymbal.id].state"
      >
        <title>{{ cymbal.label }}</title>
        <g :transform="`rotate(${cymbal.tilt} ${cymbal.cx} ${cymbal.cy})`">
          <ellipse class="cymbal" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx" :ry="cymbal.ry" />
          <ellipse class="cymbal-ring" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx * 0.62" :ry="cymbal.ry * 0.62" />
          <ellipse class="cymbal-bell" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx * 0.16" :ry="cymbal.ry * 0.22" />
          <template v-if="cymbal.id === 'ride'">
            <ellipse class="glow" :class="{ active: on('ride', 'bow') }" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx" :ry="cymbal.ry" />
            <ellipse class="glow-ring" :class="{ active: on('ride', 'edge') }" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx" :ry="cymbal.ry" />
            <ellipse class="glow" :class="{ active: on('ride', 'bell') }" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx * 0.2" :ry="cymbal.ry * 0.3" />
            <ellipse class="glow-ring" :class="{ active: on('ride', 'bell') }" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx * 0.3" :ry="cymbal.ry * 0.42" />
          </template>
          <template v-else>
            <ellipse class="glow" :class="{ active: on(cymbal.id, 'hit') }" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx" :ry="cymbal.ry" />
            <ellipse class="glow-ring" :class="{ active: on(cymbal.id, 'hit') }" :cx="cymbal.cx" :cy="cymbal.cy" :rx="cymbal.rx" :ry="cymbal.ry" />
          </template>
        </g>
        <template v-if="cymbal.id === 'ride'">
          <text class="state-label" :class="{ active: on('ride', 'bell') }" x="792" y="186" text-anchor="middle">bell</text>
          <text class="state-label" :class="{ active: on('ride', 'edge') }" x="792" y="186" text-anchor="middle">edge</text>
        </template>
      </g>
    </svg>

    <div class="kit-other" data-testid="kit-other">
      <span class="kit-other-title">Other</span>
      <ul class="kit-other-list">
        <li
          v-for="other in others"
          :key="other.key"
          class="kit-other-item"
          data-testid="kit-other-item"
          :data-lit="other.lit"
          :data-key="other.key"
        >
          {{ other.name }}
        </li>
      </ul>
    </div>
  </section>
</template>

<style>
.kit-panel {
  /* A hit lights red: the kit is drawn in greys and golds, and red differs from all of them in hue,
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
  background: var(--bg);
}

.kit {
  width: 100%;
  /* Never taller than the share of the window set by --kit-height. */
  max-width: calc(var(--kit-height, 40vh) * 900 / 456);
  aspect-ratio: 900 / 456;
  overflow: visible;
}

.kit .stand line {
  stroke: #4a505c;
  stroke-width: 5;
  stroke-linecap: round;
}

.kit .shell {
  fill: #323946;
  stroke: #1d2026;
  stroke-width: 2;
}

.kit .rim,
.kit .pedal {
  fill: #5a6272;
  stroke: #808999;
  stroke-width: 2;
}

.kit .head {
  fill: #9097a3;
}

.kit .cymbal {
  fill: #8f7a3f;
  stroke: #c9b06a;
  stroke-width: 2.5;
}

.kit .cymbal-ring {
  fill: none;
  stroke: #a98f47;
  stroke-width: 2;
}

.kit .cymbal-bell {
  fill: #c9b06a;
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

.kit .glow {
  fill: var(--lit);
}

.kit .hat-top {
  transition: transform 150ms ease-out;
}

.kit .hat-top.lifted {
  transform: translateY(-26px);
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
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  min-height: 30px;
  width: 100%;
  color: var(--muted);
}

.kit-other-title {
  font-size: 0.85rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.kit-other-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.kit-other-item {
  padding: 3px 12px;
  border: 1px solid var(--control-border);
  border-radius: 999px;
  color: var(--muted);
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
</style>
