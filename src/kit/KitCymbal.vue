<script setup lang="ts">
import { computed } from 'vue';
import type { PieceLight } from './kitLights';
import type { CymbalPlace } from './kitLayout';
import { dome, slice } from './kitShapes';

// A crash, splash, china or ride, leaning on its stand.
const props = defineProps<{
  place: CymbalPlace;
  name: string;
  light: PieceLight;
}>();

const on = (...states: PieceLight['state'][]): boolean => props.light.lit && states.includes(props.light.state);

/** The bell's share of the cymbal's width, which is largest on a ride. */
const BELL = { crash: 0.17, splash: 0.2, china: 0.2, ride: 0.2 } as const;

const bell = computed(() => {
  const { cx, cy, rx, ry, look } = props.place;
  const width = rx * BELL[look];
  return { rx: width, ry: (ry / rx) * width, height: width * 0.62, path: dome(cx, cy, width, (ry / rx) * width, width * 0.62) };
});

// The grooves the lathe leaves, which a ride has most of.
const grooves = computed(() => (props.place.look === 'ride' ? [0.9, 0.78, 0.66, 0.54, 0.42] : [0.88, 0.7, 0.5]));

// Lathed bronze shines in two bands across the cymbal, opposite each other.
const shine = computed(() => {
  const { cx, cy, rx, ry } = props.place;
  return {
    wide: [slice(cx, cy, rx, ry, -42, -4), slice(cx, cy, rx, ry, 138, 176)],
    narrow: [slice(cx, cy, rx, ry, -30, -16), slice(cx, cy, rx, ry, 150, 164)],
    dark: [slice(cx, cy, rx, ry, 52, 96), slice(cx, cy, rx, ry, 232, 276)],
  };
});

const label = computed(() => ({ x: props.place.cx, y: props.place.cy - props.place.ry - Math.abs(props.place.tilt) - 12 }));
</script>

<template>
  <g class="piece" :data-piece="place.id" :data-lit="light.lit" :data-state="light.state">
    <title>{{ name }}</title>
    <g :transform="`rotate(${place.tilt} ${place.cx} ${place.cy})`">
      <ellipse class="cymbal-edge" :cx="place.cx" :cy="place.cy + 2.6" :rx="place.rx" :ry="place.ry" />
      <ellipse class="cymbal" :cx="place.cx" :cy="place.cy" :rx="place.rx" :ry="place.ry" />
      <path v-for="band in shine.dark" :key="band" class="cymbal-shade" :d="band" />
      <path v-for="band in shine.wide" :key="band" class="cymbal-shine" :d="band" />
      <path v-for="band in shine.narrow" :key="band" class="cymbal-shine bright" :d="band" />
      <ellipse
        v-for="groove in grooves"
        :key="groove"
        class="cymbal-ring"
        :cx="place.cx"
        :cy="place.cy"
        :rx="place.rx * groove"
        :ry="place.ry * groove"
      />
      <template v-if="place.look === 'china'">
        <!-- A china hangs upside down: its edge turns up and its bell is a hollow. -->
        <ellipse class="china-flange" :cx="place.cx" :cy="place.cy" :rx="place.rx * 0.93" :ry="place.ry * 0.93" />
        <ellipse class="china-hollow" :cx="place.cx" :cy="place.cy + 1" :rx="bell.rx" :ry="bell.ry" />
      </template>
      <template v-else>
        <ellipse class="bell-shadow" :cx="place.cx" :cy="place.cy + 1.5" :rx="bell.rx * 1.18" :ry="bell.ry * 1.18" />
        <path class="cymbal-bell" :d="bell.path" />
        <ellipse class="bell-shine" :cx="place.cx - bell.rx * 0.28" :cy="place.cy - bell.height * 0.62" :rx="bell.rx * 0.34" :ry="bell.height * 0.22" />
      </template>

      <ellipse class="glow" :class="{ active: on('hit', 'bow', 'choke') }" :cx="place.cx" :cy="place.cy" :rx="place.rx" :ry="place.ry" />
      <ellipse class="glow-ring" :class="{ active: on('hit', 'edge', 'choke') }" :cx="place.cx" :cy="place.cy" :rx="place.rx - 2" :ry="place.ry - 1" />
      <template v-if="place.look === 'ride'">
        <path class="glow" :class="{ active: on('bell') }" :d="bell.path" />
        <ellipse class="glow-ring" :class="{ active: on('bell') }" :cx="place.cx" :cy="place.cy" :rx="bell.rx * 1.5" :ry="bell.ry * 1.5" />
      </template>

      <template v-if="place.look !== 'china'">
        <ellipse class="felt" :cx="place.cx" :cy="place.cy - bell.height - 1" rx="6" ry="2.6" />
        <line class="wing-nut" :x1="place.cx" :y1="place.cy - bell.height - 2" :x2="place.cx" :y2="place.cy - bell.height - 9" />
        <line class="wing-nut" :x1="place.cx - 5" :y1="place.cy - bell.height - 8" :x2="place.cx + 5" :y2="place.cy - bell.height - 8" />
      </template>
    </g>
    <text v-if="place.look === 'ride'" class="state-label" :class="{ active: on('bell') }" :x="label.x" :y="label.y" text-anchor="middle">bell</text>
    <text v-if="place.look === 'ride'" class="state-label" :class="{ active: on('edge') }" :x="label.x" :y="label.y" text-anchor="middle">edge</text>
    <text class="state-label" :class="{ active: on('choke') }" :x="label.x" :y="label.y" text-anchor="middle">choke</text>
  </g>
</template>
