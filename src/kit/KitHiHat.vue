<script setup lang="ts">
import { computed } from 'vue';
import type { PieceLight } from './kitLights';
import { FLOOR, type HiHatPlace } from './kitLayout';
import { dome, polygon, slice } from './kitShapes';

// The hi-hat: two cymbals on a stand whose pedal lifts the top one.
const props = defineProps<{
  place: HiHatPlace;
  name: string;
  light: PieceLight;
  /** Whether a tambourine sits on the rod, which sends the "open" label above it. */
  crowded: boolean;
}>();

const on = (...states: PieceLight['state'][]): boolean => props.light.lit && states.includes(props.light.state);

const top = computed(() => ({ cx: props.place.cx, cy: props.place.cy - 5 }));
const bottom = computed(() => ({ cx: props.place.cx, cy: props.place.cy + 6 }));

const bell = computed(() => {
  const width = props.place.rx * 0.19;
  const ry = (props.place.ry / props.place.rx) * width;
  return { rx: width, ry, height: width * 0.6, path: dome(top.value.cx, top.value.cy, width, ry, width * 0.6) };
});

const shine = computed(() => {
  const { rx, ry } = props.place;
  const { cx, cy } = top.value;
  return [slice(cx, cy, rx, ry, -40, -6), slice(cx, cy, rx, ry, 140, 174)];
});

const pedal = computed(() => {
  const { cx } = props.place;
  const toe = FLOOR - 60;
  const heel = FLOOR + 8;
  return {
    toe,
    heel,
    board: polygon([
      [cx - 11, toe],
      [cx + 11, toe],
      [cx + 19, heel - 4],
      [cx - 19, heel - 4],
    ]),
    grooves: [0.22, 0.4, 0.58, 0.76].map((part) => {
      const y = toe + (heel - 4 - toe) * part;
      const half = 11 + 8 * part - 3;
      return { y, x1: cx - half, x2: cx + half };
    }),
  };
});

const legs = computed(() => {
  const { cx } = props.place;
  return [
    { x: cx - 50, y: FLOOR - 2 },
    { x: cx + 50, y: FLOOR - 2 },
  ];
});
</script>

<template>
  <g class="piece" :data-piece="'hihat'" :data-lit="light.lit" :data-state="light.state">
    <title>{{ name }}</title>
    <ellipse class="floor-shadow" :cx="place.cx" :cy="FLOOR" rx="62" ry="11" />
    <g class="stand">
      <template v-for="leg in legs" :key="leg.x">
        <line class="tube thin" :x1="place.cx" :y1="FLOOR - 64" :x2="leg.x" :y2="leg.y" />
        <line class="tube-shine thin" :x1="place.cx" :y1="FLOOR - 64" :x2="leg.x" :y2="leg.y" />
        <circle class="rubber" :cx="leg.x" :cy="leg.y" r="4.5" />
      </template>
      <line class="tube" :x1="place.cx" :y1="FLOOR - 40" :x2="place.cx" :y2="place.cy + 10" />
      <line class="tube-shine" :x1="place.cx" :y1="FLOOR - 40" :x2="place.cx" :y2="place.cy + 10" />
      <line class="rod" :x1="place.cx" :y1="place.cy + 10" :x2="place.cx" :y2="place.cy - 76" />
    </g>

    <ellipse class="cymbal-edge" :cx="bottom.cx" :cy="bottom.cy + 2.4" :rx="place.rx" :ry="place.ry" />
    <ellipse class="cymbal under" :cx="bottom.cx" :cy="bottom.cy" :rx="place.rx" :ry="place.ry" />
    <ellipse class="glow" :class="{ active: on('open', 'half') }" :cx="bottom.cx" :cy="bottom.cy" :rx="place.rx" :ry="place.ry" />

    <g class="hat-top" :class="{ lifted: on('open'), half: on('half') }">
      <ellipse class="cymbal-edge" :cx="top.cx" :cy="top.cy + 2.4" :rx="place.rx" :ry="place.ry" />
      <ellipse class="cymbal" :cx="top.cx" :cy="top.cy" :rx="place.rx" :ry="place.ry" />
      <path v-for="band in shine" :key="band" class="cymbal-shine" :d="band" />
      <ellipse v-for="groove in [0.86, 0.66, 0.46]" :key="groove" class="cymbal-ring" :cx="top.cx" :cy="top.cy" :rx="place.rx * groove" :ry="place.ry * groove" />
      <ellipse class="bell-shadow" :cx="top.cx" :cy="top.cy + 1.2" :rx="bell.rx * 1.18" :ry="bell.ry * 1.18" />
      <path class="cymbal-bell" :d="bell.path" />
      <ellipse class="bell-shine" :cx="top.cx - bell.rx * 0.28" :cy="top.cy - bell.height * 0.62" :rx="bell.rx * 0.34" :ry="bell.height * 0.22" />
      <ellipse class="glow" :class="{ active: on('closed', 'half', 'open') }" :cx="top.cx" :cy="top.cy" :rx="place.rx" :ry="place.ry" />
      <ellipse class="glow-ring" :class="{ active: on('closed', 'half', 'open') }" :cx="top.cx" :cy="top.cy" :rx="place.rx - 2" :ry="place.ry - 1" />
      <rect class="lug" :x="top.cx - 4" :y="top.cy - bell.height - 12" width="8" height="12" rx="2" />
    </g>

    <g class="stand">
      <line class="chain" :x1="place.cx" :y1="FLOOR - 40" :x2="place.cx" :y2="pedal.toe + 2" />
      <polygon class="pedal" :points="pedal.board" />
      <line v-for="groove in pedal.grooves" :key="groove.y" class="pedal-groove" :x1="groove.x1" :y1="groove.y" :x2="groove.x2" :y2="groove.y" />
      <rect class="pedal-heel" :x="place.cx - 20" :y="pedal.heel - 5" width="40" height="10" rx="3" />
    </g>
    <polygon class="glow" :class="{ active: on('pedal') }" :points="pedal.board" />

    <text class="state-label" :class="{ active: on('open') }" :x="place.cx" :y="place.cy - (crowded ? 98 : 66)" text-anchor="middle">open</text>
    <text class="state-label" :class="{ active: on('half') }" :x="place.cx" :y="place.cy - (crowded ? 98 : 66)" text-anchor="middle">half open</text>
    <text class="state-label" :class="{ active: on('pedal') }" :x="place.cx" :y="pedal.toe - 10" text-anchor="middle">pedal</text>
  </g>
</template>
