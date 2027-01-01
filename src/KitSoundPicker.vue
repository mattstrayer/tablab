<script setup lang="ts">
import { KIT_SOUNDS, isKitSoundId } from './player/kitSounds';
import type { PlayerState } from './player/usePlayer';

// Shown in the top bar beside the track picker, or in the More sheet where the top bar has no room for it: on an
// upright phone and in a short, narrow window. The transport's two rows are full in a window as short as a phone
// held sideways, so it is not one of them.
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
