<script setup lang="ts">
import { computed } from 'vue';
import type { PieceLight } from './kitLights';
import { FLOOR, type DrumPlace } from './kitLayout';
import { cylinderSide, lugsOf, nearArc } from './kitShapes';

// A snare, rack tom or floor tom, seen from above its batter head.
const props = defineProps<{
  place: DrumPlace;
  kind: 'snare' | 'rack' | 'floor';
  name: string;
  light: PieceLight;
}>();

const HOOP = 6;
const LUG_DEGREES = {
  snare: [-72, -40, -13, 13, 40, 72],
  rack: [-66, -24, 24, 66],
  floor: [-68, -26, 26, 68],
} as const;

const on = (...states: PieceLight['state'][]): boolean => props.light.lit && states.includes(props.light.state);

const shell = computed(() => {
  const { cx, cy, rx, ry, depth } = props.place;
  return {
    side: cylinderSide(cx, cy + HOOP, rx - 1.5, ry - 0.6, depth - HOOP),
    topHoop: cylinderSide(cx, cy, rx, ry, HOOP),
    bottomHoop: cylinderSide(cx, cy + depth - HOOP, rx, ry, HOOP),
    // The snare's shell has a bead pressed round its middle.
    bead: nearArc(cx, cy + depth / 2 + 2, rx - 1.5, ry - 0.6),
    shade: cylinderSide(cx, cy + depth * 0.62, rx - 1.5, ry - 0.6, depth * 0.38 - HOOP),
  };
});

const lugs = computed(() => {
  const { cx, cy, rx, ry, depth } = props.place;
  const height = props.kind === 'floor' ? 20 : Math.min(18, depth * 0.44);
  // A floor tom's lugs come in two rows, one under each hoop; the other drums have one row of long lugs.
  const rows = props.kind === 'floor' ? [cy + HOOP + 12, cy + depth - HOOP - 12 - height] : [cy + (depth - height) / 2 + 1];
  return lugsOf(cx, rx - 1, ry, LUG_DEGREES[props.kind]).map((lug) => ({
    x: lug.x,
    width: lug.width,
    rodTop: cy + HOOP + lug.forward - 1,
    rodBottom: cy + depth - HOOP + lug.forward,
    boxes: rows.map((y) => ({ y: y + lug.forward, height })),
  }));
});

// A floor tom stands on three legs; the two at its sides are drawn, and the shell hides the one behind.
const legs = computed(() => {
  const { cx, cy, rx, depth } = props.place;
  return [-1, 1].map((side) => ({
    bracket: { x: cx + side * (rx - 2), y: cy + depth * 0.5 },
    foot: { x: cx + side * (rx + 12), y: FLOOR - 2 },
  }));
});

// A snare sits in the basket of a stand with three legs.
const stand = computed(() => {
  const { cx, cy, rx, depth } = props.place;
  const hub = cy + depth + 26;
  return {
    top: cy + depth + 6,
    hub,
    arms: [-1, 1].map((side) => ({ x: cx + side * (rx - 14), y: cy + depth + 8 })),
    feet: [
      { x: cx - 50, y: FLOOR },
      { x: cx + 50, y: FLOOR },
      { x: cx + 3, y: FLOOR + 6 },
    ],
  };
});

const label = computed(() => ({ x: props.place.cx, y: props.place.cy - props.place.ry - 14 }));
</script>

<template>
  <g class="piece" :data-piece="place.id" :data-lit="light.lit" :data-state="light.state">
    <title>{{ name }}</title>
    <ellipse
      v-if="kind !== 'rack'"
      class="floor-shadow"
      :cx="place.cx"
      :cy="FLOOR"
      :rx="place.rx * 1.05"
      :ry="13"
    />

    <g v-if="kind === 'snare'" class="stand">
      <line v-for="foot in stand.feet" :key="foot.x" class="tube" :x1="place.cx" :y1="stand.hub" :x2="foot.x" :y2="foot.y" />
      <line v-for="foot in stand.feet" :key="`shine ${foot.x}`" class="tube-shine" :x1="place.cx" :y1="stand.hub" :x2="foot.x" :y2="foot.y" />
      <line v-for="arm in stand.arms" :key="arm.x" class="tube" :x1="place.cx" :y1="stand.hub" :x2="arm.x" :y2="arm.y" />
      <line class="tube" :x1="place.cx" :y1="stand.top" :x2="place.cx" :y2="stand.hub + 4" />
      <line class="tube-shine" :x1="place.cx" :y1="stand.top" :x2="place.cx" :y2="stand.hub + 4" />
      <circle v-for="foot in stand.feet" :key="`foot ${foot.x}`" class="rubber" :cx="foot.x" :cy="foot.y" r="4.5" />
    </g>

    <g v-if="kind === 'floor'" class="stand">
      <template v-for="leg in legs" :key="leg.foot.x">
        <line class="tube thin" :x1="leg.bracket.x" :y1="leg.bracket.y - 18" :x2="leg.foot.x" :y2="leg.foot.y" />
        <line class="tube-shine thin" :x1="leg.bracket.x" :y1="leg.bracket.y - 18" :x2="leg.foot.x" :y2="leg.foot.y" />
        <circle class="rubber" :cx="leg.foot.x" :cy="leg.foot.y" r="5" />
      </template>
    </g>

    <path class="shell" :class="kind === 'snare' ? 'steel' : 'wrap'" :d="shell.side" />
    <path class="shell-shade" :d="shell.shade" />
    <path v-if="kind === 'snare'" class="shell-bead" :d="shell.bead" />
    <path class="hoop" :d="shell.bottomHoop" />
    <g v-for="lug in lugs" :key="lug.x">
      <line class="tension-rod" :x1="lug.x" :y1="lug.rodTop" :x2="lug.x" :y2="lug.rodBottom" />
      <rect
        v-for="box in lug.boxes"
        :key="box.y"
        class="lug"
        :x="lug.x - lug.width / 2"
        :y="box.y"
        :width="lug.width"
        :height="box.height"
        rx="2"
      />
    </g>
    <g v-if="kind === 'floor'">
      <rect
        v-for="leg in legs"
        :key="leg.bracket.x"
        class="lug"
        :x="leg.bracket.x - 4"
        :y="leg.bracket.y - 12"
        width="8"
        height="24"
        rx="2.5"
      />
    </g>
    <path class="hoop" :d="shell.topHoop" />
    <ellipse class="rim" :cx="place.cx" :cy="place.cy" :rx="place.rx" :ry="place.ry" />
    <ellipse class="head" :cx="place.cx" :cy="place.cy + 0.6" :rx="place.rx - 4.5" :ry="place.ry - 2.6" />
    <ellipse class="head-collar" :cx="place.cx" :cy="place.cy + 0.6" :rx="(place.rx - 4.5) * 0.86" :ry="(place.ry - 2.6) * 0.86" />

    <ellipse
      class="glow"
      :class="{ active: on('hit', 'rimShot') }"
      :cx="place.cx"
      :cy="place.cy + 0.6"
      :rx="place.rx - 4.5"
      :ry="place.ry - 2.6"
    />
    <ellipse
      class="glow-ring"
      :class="{ active: on('hit', 'rimShot', 'crossStick') }"
      :cx="place.cx"
      :cy="place.cy"
      :rx="place.rx - 1.5"
      :ry="place.ry - 1"
    />
    <template v-if="kind === 'snare'">
      <line
        class="glow-stick"
        :class="{ active: on('crossStick') }"
        :x1="place.cx - place.rx * 0.62"
        :y1="place.cy + place.ry * 0.36"
        :x2="place.cx + place.rx * 0.66"
        :y2="place.cy - place.ry * 0.44"
      />
      <text class="state-label" :class="{ active: on('crossStick') }" :x="label.x" :y="label.y" text-anchor="middle">cross-stick</text>
      <text class="state-label" :class="{ active: on('rimShot') }" :x="label.x" :y="label.y" text-anchor="middle">rim shot</text>
    </template>
  </g>
</template>
