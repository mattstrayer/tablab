<script setup lang="ts">
import { KIT_SOUNDS, isKitSoundId } from './player/kitSounds';
import type { PlayerState } from './player/usePlayer';

// Shown in the top right corner of the kit, or in the More sheet where the bar is folded, as on an upright phone and
// in a short window.
const props = defineProps<{ player: PlayerState }>();
const practice = props.player.practice;

function onPick(event: Event): void {
  const picked = (event.target as HTMLSelectElement).value;
  if (isKitSoundId(picked)) practice.setKitSound(picked);
}
</script>

<template>
  <!-- Before a file is open the control waits in place; a file with no drums has no kit to pick a sound for. -->
  <label v-show="player.hasDrums.value || practice.barCount.value === 0" class="kit-sound-picker">
    <span>Kit sound</span>
    <select
      data-testid="kit-sound"
      :data-loaded="player.loadedKitSound.value"
      :disabled="!player.hasDrums.value"
      :value="practice.settings.value.kitSound"
      @change="onPick"
    >
      <option v-for="kit in KIT_SOUNDS" :key="kit.id" :value="kit.id">{{ kit.label }}</option>
    </select>
  </label>
</template>
