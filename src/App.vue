<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { usePlayer } from './player/usePlayer';
import { TAB_FILE_ACCEPT } from './player/tabFiles';
import { useFoldWindow, usePhoneLayout, useShortWindow } from './practice/usePhoneLayout';
import { useShortcuts } from './practice/useShortcuts';
import About from './About.vue';
import DrumKit from './kit/DrumKit.vue';
import KitSoundPicker from './KitSoundPicker.vue';
import DrumTab from './tab/DrumTab.vue';
import TransportBar from './TransportBar.vue';

const host = ref<HTMLElement | null>(null);
const viewport = ref<HTMLElement | null>(null);
const fileInput = ref<HTMLInputElement | null>(null);
const dragging = ref(false);
// The About page opens at #about; the player's own link back is the empty hash.
const aboutOpen = ref(false);

function readHash(): void {
  aboutOpen.value = window.location.hash === '#about';
}

onMounted(() => {
  readHash();
  window.addEventListener('hashchange', readHash);
});

onUnmounted(() => window.removeEventListener('hashchange', readHash));

const phone = usePhoneLayout();
// An upright phone has room for the notation or the drum tab, not both; the visitor picks with the Tab button.
const phoneShowsTab = ref(false);
const short = useShortWindow();
// Where the window has no room for every control, the More sheet holds those past the transport's first row.
const foldWindow = useFoldWindow();
const folded = computed(() => phone.value || foldWindow.value);
const player = usePlayer(host, viewport, computed(() => phone.value || short.value));
const practice = player.practice;

useShortcuts({
  playPause: () => player.playPause(),
  previousBar: () => practice.stepBar(-1),
  nextBar: () => practice.stepBar(1),
  toggleLoop: () => practice.toggleLoop(),
  slower: () => practice.stepSpeed(-1),
  faster: () => practice.stepSpeed(1),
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

// The lines of the drum tab that stand for pieces of the kit; style.css gives the tab room for them.
const tabKitLines = computed(() => player.drumTab.value?.lines.filter((line) => !line.id.startsWith('other:')).length ?? 0);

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
    :data-layout="phone ? 'phone' : 'desktop'"
    :data-controls="folded ? 'sheet' : 'bar'"
    :style="{ '--tab-kit-lines': tabKitLines }"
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
        tabindex="-1"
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
      <KitSoundPicker v-if="!folded" :player="player" />
      <a class="button about-link" href="#about">About</a>
    </header>

    <p v-if="player.message.value" class="message" role="alert" data-testid="message">
      {{ player.message.value }}
    </p>

    <main
      class="stage"
      :class="{ 'with-tab': player.drumTab.value, 'tab-on-top': player.drumTab.value && phone && phoneShowsTab }"
    >
      <!-- Covered by the tab on a phone, the notation keeps its size, so alphaTab does not lay it out again. -->
      <div
        ref="viewport"
        class="score-viewport"
        data-testid="score"
        :inert="Boolean(player.drumTab.value && phone && phoneShowsTab)"
      >
        <div ref="host" class="score-host"></div>
      </div>
      <DrumTab
        v-if="player.drumTab.value && (!phone || phoneShowsTab)"
        :tab="player.drumTab.value"
        :cursor="player.tabCursor.value"
        :playing="player.playing.value"
        @move-to-bar="player.moveToBar"
      />
      <div v-if="dragging" class="drop-overlay" aria-hidden="true">Drop a tab file to open it</div>
    </main>

    <DrumKit
      v-if="player.kitVisible.value"
      :pieces="player.kit.pieces"
      :others="player.kit.others.value"
      :plan="player.kitPlan.value"
    />

    <TransportBar :player="player" :folded="folded" :tab-shown="phoneShowsTab" @toggle-tab="phoneShowsTab = !phoneShowsTab" />

    <About v-if="aboutOpen" />
  </div>
</template>
