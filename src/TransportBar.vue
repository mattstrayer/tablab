<script setup lang="ts">
import { computed, ref } from 'vue';
import KitSoundPicker from './KitSoundPicker.vue';
import { formatClock, type PlayerState } from './player/usePlayer';
import { SPEED_MAX_PERCENT, SPEED_MIN_PERCENT, SPEED_STEP_PERCENT } from './practice/settings';

const props = defineProps<{
  player: PlayerState;
  /** Whether the More sheet holds the controls past the first row, and the kit sound the top bar has no room for. */
  folded: boolean;
  /** On an upright phone, whether the drum tab is shown in place of the notation. */
  tabShown: boolean;
}>();
defineEmits<{ 'toggle-tab': [] }>();

const practice = props.player.practice;
const settings = practice.settings;
// Where the window has no room for every control, those past the first row are kept in a panel the visitor opens.
const moreOpen = ref(false);

const canPlay = computed(() => props.player.sound.value === 'ready');
const soundText = computed(() => {
  if (props.player.sound.value === 'ready') return 'Sound ready';
  if (props.player.sound.value === 'failed') return 'Sound could not load. Reload the page to try again.';
  return 'Loading sound…';
});

const numberValue = (event: Event): number => Number((event.target as HTMLInputElement).value);
</script>

<template>
  <footer class="transport" data-testid="transport">
    <div class="transport-main">
      <button
        type="button"
        class="button primary play"
        data-testid="play-button"
        aria-keyshortcuts="Space"
        :disabled="!canPlay"
        @click="player.playPause()"
      >
        {{ player.playing.value ? 'Pause' : 'Play' }}
      </button>

      <span class="readout">
        <span
          class="clock"
          data-testid="position"
          :data-playing="player.playing.value"
          :data-position-ms="Math.round(player.positionMs.value)"
        >{{ formatClock(player.positionMs.value) }} / {{ formatClock(player.durationMs.value) }}</span>
        <span class="bar-readout" data-testid="bar">Bar {{ practice.currentBar.value }} / {{ practice.barCount.value }}</span>
      </span>

      <div class="group speed" role="group" aria-label="Playback speed">
        <button
          type="button"
          class="button step slower"
          data-testid="slower"
          aria-label="Slower"
          aria-keyshortcuts="-"
          title="Slower (−)"
          :disabled="settings.speedPercent <= SPEED_MIN_PERCENT"
          @click="practice.stepSpeed(-1)"
        >−</button>
        <input
          class="speed-slider"
          type="range"
          data-testid="speed-slider"
          aria-label="Speed"
          :min="SPEED_MIN_PERCENT"
          :max="SPEED_MAX_PERCENT"
          :step="SPEED_STEP_PERCENT"
          :value="settings.speedPercent"
          :aria-valuetext="`${settings.speedPercent} percent`"
          @input="practice.setSpeed(numberValue($event))"
        />
        <button
          type="button"
          class="button step faster"
          data-testid="faster"
          aria-label="Faster"
          aria-keyshortcuts="Plus"
          title="Faster (+)"
          :disabled="settings.speedPercent >= SPEED_MAX_PERCENT"
          @click="practice.stepSpeed(1)"
        >+</button>
        <output class="speed-value" data-testid="speed-value">{{ settings.speedPercent }}%</output>
      </div>

      <button
        type="button"
        class="button toggle click"
        data-testid="metronome"
        aria-label="Metronome click"
        :aria-pressed="settings.metronome"
        @click="practice.toggleMetronome()"
      >Click</button>

      <button
        type="button"
        class="button toggle loop"
        data-testid="loop"
        aria-keyshortcuts="L"
        :aria-pressed="practice.loopOn.value"
        @click="practice.toggleLoop()"
      >Loop</button>

      <button
        v-if="player.drumTab.value"
        type="button"
        class="button toggle tab-toggle"
        data-testid="show-tab"
        aria-label="Drum tab"
        :aria-pressed="tabShown"
        @click="$emit('toggle-tab')"
      >Tab</button>

      <button
        type="button"
        class="button more-button"
        data-testid="more"
        aria-controls="more-controls"
        :aria-expanded="moreOpen"
        @click="moreOpen = !moreOpen"
      >{{ moreOpen ? 'Less' : 'More' }}</button>

      <span
        class="sound-status"
        data-testid="sound-status"
        :data-audio-output="player.audioOutput.value"
        role="status"
      >{{ soundText }}</span>
    </div>

    <div id="more-controls" class="transport-more" :class="{ open: moreOpen }" data-testid="more-controls">
      <label class="field">
        <span>From bar</span>
        <input
          type="number"
          inputmode="numeric"
          data-testid="loop-from"
          min="1"
          :max="practice.barCount.value"
          :value="practice.loopFrom.value"
          @change="practice.setLoopFrom(numberValue($event))"
        />
      </label>
      <label class="field">
        <span>To bar</span>
        <input
          type="number"
          inputmode="numeric"
          data-testid="loop-to"
          min="1"
          :max="practice.barCount.value"
          :value="practice.loopTo.value"
          @change="practice.setLoopTo(numberValue($event))"
        />
      </label>

      <button
        type="button"
        class="button toggle"
        data-testid="count-in"
        aria-label="Count-in, one bar"
        :aria-pressed="settings.countIn"
        @click="practice.toggleCountIn()"
      >Count-in</button>

      <button
        type="button"
        class="button toggle"
        data-testid="mute-drums"
        :aria-pressed="settings.drumsMuted"
        :disabled="!player.hasDrums.value"
        @click="practice.toggleDrumsMuted()"
      >Mute drums</button>

      <KitSoundPicker v-if="folded" :player="player" />

      <label class="field slider-field">
        <span>Drums volume</span>
        <input
          type="range"
          data-testid="drums-volume"
          min="0"
          max="100"
          step="5"
          :disabled="!player.hasDrums.value"
          :value="settings.drumsVolume"
          :aria-valuetext="`${settings.drumsVolume} percent`"
          @input="practice.setDrumsVolume(numberValue($event))"
        />
      </label>

      <label class="field slider-field">
        <span>Band volume</span>
        <input
          type="range"
          data-testid="band-volume"
          min="0"
          max="100"
          step="5"
          :disabled="!player.hasBand.value"
          :value="settings.bandVolume"
          :aria-valuetext="`${settings.bandVolume} percent`"
          @input="practice.setBandVolume(numberValue($event))"
        />
      </label>

      <!-- Where the top bar has no room for About, as on a phone, the sheet holds the link. -->
      <a class="button about-link-more" href="#about">About</a>
    </div>
  </footer>
</template>
