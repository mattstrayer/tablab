<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import { usePlayer } from './player/usePlayer';
import { TAB_FILE_ACCEPT } from './player/tabFiles';
import { useCompactShortWindow, useFoldWindow, usePhoneLayout, useShortWindow } from './practice/usePhoneLayout';
import { useShortcuts } from './practice/useShortcuts';
import About from './About.vue';
import DrumKit from './kit/DrumKit.vue';
import KitSoundPicker from './KitSoundPicker.vue';
import DrumTab from './tab/DrumTab.vue';
import TransportBar from './TransportBar.vue';
import UiIcon from './UiIcon.vue';

const host = ref<HTMLElement | null>(null);
const viewport = ref<HTMLElement | null>(null);
const app = ref<HTMLElement | null>(null);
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
// The choice is retained when the window changes size.
const phoneShowsTab = ref(false);
const short = useShortWindow();
// Where the window has no room for every control, the More sheet holds those past the transport's first row.
const foldWindow = useFoldWindow();
const compactShort = useCompactShortWindow();
const folded = computed(() => phone.value || foldWindow.value);
const player = usePlayer(host, viewport, computed(() => phone.value || short.value));
const practice = player.practice;

const availableHeight = ref(0);
const notationHeight = ref(0);
let layoutObserver: ResizeObserver | null = null;
function measurePhoneStage(): void {
  const root = app.value;
  if (!root) return;
  const top = root.querySelector<HTMLElement>('.topbar');
  const transport = root.querySelector<HTMLElement>('.transport');
  const message = root.querySelector<HTMLElement>('.message');
  availableHeight.value = root.clientHeight - (top?.offsetHeight ?? 0) - (transport?.offsetHeight ?? 0) - (message?.offsetHeight ?? 0);
  notationHeight.value = host.value?.offsetHeight ?? 0;
}
// The tab needs its compact header and padding (38px) plus at least 12px per line.
const tabLines = computed(() => player.drumTab.value?.lines.length ?? 0);
const minimumTabHeight = computed(() => 38 + 12 * tabLines.value);
const tabHeight = computed(() => Math.min(38 + 20 * tabLines.value, Math.max(minimumTabHeight.value, availableHeight.value - notationHeight.value - 164)));
// Stage padding and the tab margin take 24px; leave at least 140px for the kit panel.
const stageHeight = computed(() => notationHeight.value + tabHeight.value + 24);
const stackTab = computed(() => phone.value && !!player.drumTab.value && notationHeight.value > 0 && availableHeight.value >= stageHeight.value + 140);
const switchTab = computed(() => !!player.drumTab.value && (short.value || (phone.value && !stackTab.value)));
const tabOnTop = computed(() => switchTab.value && phoneShowsTab.value);

onMounted(() => {
  layoutObserver = new ResizeObserver(measurePhoneStage);
  for (const element of [app.value, host.value, app.value?.querySelector('.transport'), app.value?.querySelector('.topbar')]) {
    if (element) layoutObserver.observe(element);
  }
  measurePhoneStage();
});
onUnmounted(() => layoutObserver?.disconnect());
watch([() => player.drumTab.value, () => player.message.value], () => void nextTick(measurePhoneStage));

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

// Until the first notation is drawn its box is an empty page, so it says what it is waiting for.
const loadingNotation = computed(() => practice.barCount.value === 0 && !player.message.value);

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
    ref="app"
    class="app"
    :data-short="short"
    :data-compact="compactShort"
    :data-kit="player.kitVisible.value"
    :data-stack-tab="stackTab"
    :data-layout="phone ? 'phone' : 'desktop'"
    :data-controls="folded ? 'sheet' : 'bar'"
    :style="{ '--tab-kit-lines': tabKitLines, '--phone-tab-height': `${tabHeight}px`, '--phone-kit-height': `${Math.max(0, availableHeight - stageHeight - 24)}px` }"
    @dragover.prevent="dragging = true"
    @dragleave="onDragLeave"
    @drop.prevent="onDrop"
  >
    <header class="topbar">
      <h1 class="brand">
        <svg class="brand-mark" viewBox="6 12 52 40" aria-hidden="true" focusable="false">
          <path class="brand-shell" d="M12 33v9a20 8 0 0 0 40 0v-9" />
          <ellipse class="brand-head" cx="32" cy="33" rx="20" ry="8" />
          <ellipse class="brand-light" cx="18" cy="20" rx="10" ry="3.5" />
          <ellipse class="brand-light dim" cx="46" cy="20" rx="10" ry="3.5" />
          <ellipse class="brand-light" cx="32" cy="27" rx="7" ry="2.6" />
        </svg>
        Tablab
      </h1>
      <!-- A narrow top bar shows the first word alone, which leaves the file's name more of the row. -->
      <button type="button" class="button open-button" aria-label="Open tab file" @click="fileInput?.click()">
        <UiIcon name="open" />
        <span>Open<span class="open-rest"> tab file</span></span>
      </button>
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
      <span class="file-name" data-testid="file-name" :title="player.fileName.value">{{ player.fileName.value }}</span>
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
      <a class="button about-link" href="#about">About</a>
    </header>

    <div v-if="player.message.value" class="message">
      <p role="alert" data-testid="message">{{ player.message.value }}</p>
      <button
        type="button"
        class="button message-dismiss"
        data-testid="dismiss-message"
        aria-label="Dismiss"
        title="Dismiss"
        @click="player.message.value = null"
      >
        <UiIcon name="close" />
      </button>
    </div>

    <main
      class="stage"
      :class="{ 'with-tab': player.drumTab.value, 'tab-on-top': tabOnTop }"
    >
      <!-- The covered notation keeps its size, so alphaTab does not lay it out again. -->
      <div
        ref="viewport"
        class="score-viewport"
        data-testid="score"
        :inert="tabOnTop"
      >
        <div ref="host" class="score-host"></div>
      </div>
      <DrumTab
        v-if="player.drumTab.value && !stackTab && (!switchTab || phoneShowsTab)"
        :tab="player.drumTab.value"
        :cursor="player.tabCursor.value"
        :playing="player.playing.value"
        @move-to-bar="player.moveToBar"
      />
      <p v-if="loadingNotation" class="stage-note" data-testid="loading-notation">Loading the notation…</p>
      <div v-if="dragging" class="drop-overlay" aria-hidden="true">
        <UiIcon name="open" />
        Drop a tab file to open it
      </div>
    </main>

    <DrumKit
      v-if="player.kitVisible.value"
      :pieces="player.kit.pieces"
      :others="player.kit.others.value"
      :plan="player.kitPlan.value"
    >
      <!-- The kit's sound is picked in the kit's corner; where the bar is folded the More sheet holds it. -->
      <KitSoundPicker v-if="!folded" class="kit-corner" :player="player" />
    </DrumKit>

    <DrumTab
      v-if="stackTab && player.drumTab.value"
      class="stacked-tab"
      :tab="player.drumTab.value"
      :cursor="player.tabCursor.value"
      :playing="player.playing.value"
      @move-to-bar="player.moveToBar"
    />

    <TransportBar :player="player" :folded="folded" :compact="compactShort" :tab-shown="tabOnTop" :show-tab-control="switchTab" @toggle-tab="phoneShowsTab = !phoneShowsTab" />

    <About v-if="aboutOpen" />
  </div>
</template>
