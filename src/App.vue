<script setup lang="ts">
import { computed, ref } from 'vue';
import { formatClock, usePlayer } from './player/usePlayer';
import { TAB_FILE_ACCEPT } from './player/tabFiles';
import DrumKit from './kit/DrumKit.vue';

const host = ref<HTMLElement | null>(null);
const viewport = ref<HTMLElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);

const player = usePlayer(host, viewport);

const canPlay = computed(() => player.sound.value === 'ready');
const soundText = computed(() => {
  if (player.sound.value === 'ready') return 'Sound ready';
  if (player.sound.value === 'failed') return 'Sound could not load. Reload the page to try again.';
  return 'Loading sound…';
});

function onPick(event: Event): void {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) void player.openFile(file);
  // Lets the same file be picked again after it changed on disk.
  input.value = '';
}

function onDragLeave(event: DragEvent): void {
  // dragleave also fires when the pointer moves between child elements; only a real exit counts.
  const entered = event.relatedTarget as Node | null;
  if (!entered || !(event.currentTarget as Node).contains(entered)) dragging.value = false;
}

function onDrop(event: DragEvent): void {
  dragging.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) void player.openFile(file);
}

function onTrackChange(event: Event): void {
  player.selectTrack(Number((event.target as HTMLSelectElement).value));
}
</script>

<template>
  <div
    class="app"
    @dragover.prevent="dragging = true"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <header class="topbar">
      <h1 class="brand">Kitlight</h1>
      <button type="button" class="button" @click="fileInput?.click()">Open tab file</button>
      <input
        ref="fileInput"
        class="visually-hidden"
        type="file"
        data-testid="file-input"
        :accept="TAB_FILE_ACCEPT"
        aria-label="Open a tab file from this device"
        @change="onPick"
      />
      <span class="file-name" data-testid="file-name">{{ player.fileName.value }}</span>
      <label v-if="player.tracks.value.length > 1" class="track-picker">
        <span>Track</span>
        <select
          data-testid="track-picker"
          :value="player.selectedTrack.value"
          @change="onTrackChange"
        >
          <option v-for="track in player.tracks.value" :key="track.index" :value="track.index">
            {{ track.label }}
          </option>
        </select>
      </label>
    </header>

    <p v-if="player.message.value" class="message" role="alert" data-testid="message">
      {{ player.message.value }}
    </p>

    <main class="stage">
      <div ref="viewport" class="score-viewport" data-testid="score">
        <div ref="host" class="score-host"></div>
      </div>
      <div v-if="dragging" class="drop-overlay" aria-hidden="true">Drop a tab file to open it</div>
    </main>

    <DrumKit v-if="player.kitVisible.value" :pieces="player.kit.pieces" :others="player.kit.others.value" />

    <footer class="transport">
      <button
        type="button"
        class="button primary"
        data-testid="play-button"
        :disabled="!canPlay"
        @click="player.playPause()"
      >
        {{ player.playing.value ? 'Pause' : 'Play' }}
      </button>
      <span
        class="clock"
        data-testid="position"
        :data-playing="player.playing.value"
        :data-position-ms="Math.round(player.positionMs.value)"
      >
        {{ formatClock(player.positionMs.value) }} / {{ formatClock(player.durationMs.value) }}
      </span>
      <span
        class="sound-status"
        data-testid="sound-status"
        :data-audio-output="player.audioOutput.value"
        role="status"
      >{{ soundText }}</span>
    </footer>
  </div>
</template>
