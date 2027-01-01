<script setup lang="ts">
import { computed } from 'vue';
import type { PieceLight } from './kitLights';
import { FLOOR, type KickPlace } from './kitLayout';
import { polygon } from './kitShapes';

// A kick drum from the drummer's side: the batter head, the pedal in front of it, and the shell running away behind.
const props = defineProps<{
  place: KickPlace;
  name: string;
  light: PieceLight;
}>();

const HOOP = 10;
/** How far up the drawing the far end of the shell shows, seen from a little above. */
const RISE = 30;

const lit = computed(() => props.light.lit && props.light.state === 'hit');

const shellTop = computed(() => {
  const { cx, cy, r } = props.place;
  const far = r * 0.94;
  return polygon([
    [cx - r, cy],
    [cx - far, cy - RISE],
    [cx + far, cy - RISE],
    [cx + r, cy],
  ]);
});

// The claws that hold the hoop, round the head.
const claws = computed(() => {
  const { cx, cy, r } = props.place;
  return Array.from({ length: 8 }, (_, index) => {
    const degrees = 22.5 + index * 45;
    const angle = (degrees * Math.PI) / 180;
    return { x: cx + (r - 4) * Math.sin(angle), y: cy - (r - 4) * Math.cos(angle), degrees };
  });
});

// The lugs along the top of the shell, between the near hoop and the far one.
const lugs = computed(() => {
  const { cx, cy, r } = props.place;
  return [-46, -16, 16, 46].map((degrees) => {
    const angle = (degrees * Math.PI) / 180;
    return { x: cx + r * 0.97 * Math.sin(angle), y: cy - r * 0.97 * Math.cos(angle) - RISE / 2 + 2, degrees };
  });
});

const pedal = computed(() => {
  const { cx, cy, r } = props.place;
  const top = cy + r - 14;
  const heel = FLOOR + 6;
  const axle = top - 40;
  return {
    top,
    heel,
    axle,
    base: polygon([
      [cx - 24, top + 8],
      [cx + 24, top + 8],
      [cx + 32, heel + 6],
      [cx - 32, heel + 6],
    ]),
    board: polygon([
      [cx - 11, top],
      [cx + 11, top],
      [cx + 18, heel - 4],
      [cx - 18, heel - 4],
    ]),
    grooves: [0.24, 0.42, 0.6, 0.78].map((part) => {
      const y = top + (heel - 4 - top) * part;
      const half = 11 + 7 * part - 3;
      return { y, x1: cx - half, x2: cx + half };
    }),
    beater: { x: cx + 2, y: cy + 4 },
  };
});
</script>

<template>
  <g class="piece" :data-piece="place.id" :data-lit="light.lit" :data-state="light.state">
    <title>{{ name }}</title>
    <ellipse class="floor-shadow" :cx="place.cx" :cy="FLOOR - 2" :rx="place.r * 1.12" :ry="16" />

    <circle class="shell wrap" :cx="place.cx" :cy="place.cy - RISE" :r="place.r * 0.94" />
    <polygon class="shell wrap" :points="shellTop" />
    <circle class="shell-far-hoop" :cx="place.cx" :cy="place.cy - RISE" :r="place.r * 0.94 - 2" />
    <rect
      v-for="lug in lugs"
      :key="lug.degrees"
      class="lug"
      :x="lug.x - 4"
      :y="lug.y - 9"
      width="8"
      height="18"
      rx="2.5"
      :transform="`rotate(${lug.degrees} ${lug.x} ${lug.y})`"
    />

    <circle class="kick-hoop" :cx="place.cx" :cy="place.cy" :r="place.r" />
    <circle class="kick-inlay" :cx="place.cx" :cy="place.cy" :r="place.r - HOOP / 2" />
    <rect
      v-for="claw in claws"
      :key="claw.degrees"
      class="lug"
      :x="claw.x - 4.5"
      :y="claw.y - 8"
      width="9"
      height="16"
      rx="2.5"
      :transform="`rotate(${claw.degrees} ${claw.x} ${claw.y})`"
    />
    <circle class="head" :cx="place.cx" :cy="place.cy" :r="place.r - HOOP" />
    <circle class="head-collar" :cx="place.cx" :cy="place.cy" :r="(place.r - HOOP) * 0.84" />
    <circle class="head-patch" :cx="pedal.beater.x" :cy="pedal.beater.y" r="19" />

    <circle class="glow" :class="{ active: lit }" :cx="place.cx" :cy="place.cy" :r="place.r - HOOP" />
    <circle class="glow-ring" :class="{ active: lit }" :cx="place.cx" :cy="place.cy" :r="place.r - HOOP / 2" />

    <g class="stand">
      <polygon class="pedal-base" :points="pedal.base" />
      <line class="tube thin" :x1="place.cx - 24" :y1="pedal.top + 10" :x2="place.cx - 24" :y2="pedal.axle" />
      <line class="tube thin" :x1="place.cx + 24" :y1="pedal.top + 10" :x2="place.cx + 24" :y2="pedal.axle" />
      <line class="tube-shine thin" :x1="place.cx - 24" :y1="pedal.top + 10" :x2="place.cx - 24" :y2="pedal.axle" />
      <line class="tube-shine thin" :x1="place.cx + 24" :y1="pedal.top + 10" :x2="place.cx + 24" :y2="pedal.axle" />
      <line class="tube thin" :x1="place.cx - 26" :y1="pedal.axle" :x2="place.cx + 26" :y2="pedal.axle" />
      <line class="tube-shine thin" :x1="place.cx - 26" :y1="pedal.axle" :x2="place.cx + 26" :y2="pedal.axle" />
      <line class="chain" :x1="place.cx - 4" :y1="pedal.axle" :x2="place.cx - 2" :y2="pedal.top + 2" />
      <line class="tube thin" :x1="pedal.beater.x" :y1="pedal.axle" :x2="pedal.beater.x" :y2="pedal.beater.y + 8" />
      <line class="tube-shine thin" :x1="pedal.beater.x" :y1="pedal.axle" :x2="pedal.beater.x" :y2="pedal.beater.y + 8" />
      <rect class="beater" :x="pedal.beater.x - 11" :y="pedal.beater.y - 13" width="22" height="26" rx="9" />
      <polygon class="pedal" :points="pedal.board" />
      <line v-for="groove in pedal.grooves" :key="groove.y" class="pedal-groove" :x1="groove.x1" :y1="groove.y" :x2="groove.x2" :y2="groove.y" />
      <rect class="pedal-heel" :x="place.cx - 19" :y="pedal.heel - 5" width="38" height="10" rx="3" />
    </g>
  </g>
</template>
