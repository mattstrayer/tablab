<script setup lang="ts">
import { KIT_SOUNDS, isKitSoundId } from './player/kitSounds';
import type { PlayerState } from './player/usePlayer';

// Shown in the top bar beside the track picker, and on an upright phone in the More sheet: the transport's two
// rows are full in a window as short as a phone held sideways.
const props = defineProps<{ player: PlayerState }>();
const practice = props.player.practice;

function onPick(event: Event): void {
  const picked = (event.target as HTMLSelectElement).value;
  if (isKitSoundId(picked)) practice.setKitSound(picked);
}
</script>

<template>
  <label class="kit-sound-picker">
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
