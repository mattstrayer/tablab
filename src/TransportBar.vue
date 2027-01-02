<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import KitSoundPicker from './KitSoundPicker.vue';
import LoopBars from './LoopBars.vue';
import UiIcon from './UiIcon.vue';
import { formatClock, type PlayerState } from './player/usePlayer';
import { barWithinLoop } from './practice/bars';
import { sectionAtBar, sectionNearPointer, type SectionMark } from './practice/marks';
import { SPEED_MAX_PERCENT, SPEED_MIN_PERCENT, SPEED_STEP_PERCENT } from './practice/settings';
import { barFraction, fractionOf, loopBand } from './practice/sliders';

const props = defineProps<{
  player: PlayerState;
  /** Whether the More sheet holds the controls past the first row, and the kit sound the kit's corner has no room for. */
  folded: boolean;
  compact: boolean;
  /** Whether the drum tab is shown in place of the notation. */
  tabShown: boolean;
  showTabControl: boolean;
}>();
defineEmits<{ 'toggle-tab': [] }>();

const practice = props.player.practice;
const settings = practice.settings;
// Where the window has no room for every control, those past the first row are kept in a sheet the visitor opens.
const moreOpen = ref(false);
const moreButton = ref<HTMLButtonElement | null>(null);
// Where the bar holds every control, the drum mute and the two volumes open from the Mix button instead.
const mixOpen = ref(false);
const mixButton = ref<HTMLButtonElement | null>(null);
const mixPanel = ref<HTMLElement | null>(null);

const canPlay = computed(() => props.player.sound.value === 'ready');
const soundLoading = computed(() => props.player.sound.value === 'idle' || props.player.sound.value === 'loading');
const soundText = computed(() => {
  if (props.player.sound.value === 'ready') return 'Sound ready';
  if (props.player.sound.value === 'failed') return 'Sound could not load. Reload the page to try again.';
  return 'Loading sound…';
});

const numberValue = (event: Event): number => Number((event.target as HTMLInputElement).value);

const loop = computed(() =>
  practice.loopOn.value ? { fromBar: practice.loopFrom.value, toBar: practice.loopTo.value } : null,
);
const loopMark = computed(() => (loop.value ? loopBand(loop.value, practice.barCount.value) : null));

function onBarPick(event: Event): void {
  const input = event.target as HTMLInputElement;
  // Playback stays inside a loop, so the thumb does too.
  const bar = barWithinLoop(Number(input.value), practice.barCount.value, loop.value);
  input.value = String(bar);
  props.player.moveToBar(bar);
}

// Before a file is open nothing is known of its tracks, so the drum controls wait in place; once one is, the
// controls for a part it does not have are left out.
const showDrumControls = computed(() => props.player.hasDrums.value || practice.barCount.value === 0);

function closeOnEscape(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return;
  moreOpen.value = false;
  moreButton.value?.focus();
}

watch(moreOpen, (open) => {
  if (open) window.addEventListener('keydown', closeOnEscape);
  else window.removeEventListener('keydown', closeOnEscape);
});

// The Mix panel closes on Escape, on a press outside it and when the keyboard leaves it.
function closeMixOnEscape(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return;
  mixOpen.value = false;
  mixButton.value?.focus();
}

function closeMixOnPress(event: PointerEvent): void {
  const target = event.target as Node;
  if (!mixPanel.value?.contains(target) && !mixButton.value?.contains(target)) mixOpen.value = false;
}

function closeMixOnTabAway(event: FocusEvent): void {
  const next = event.relatedTarget as Node | null;
  if (next && !mixPanel.value?.contains(next) && !mixButton.value?.contains(next)) mixOpen.value = false;
}

// Tab past the last control leaves the page's controls, with no element to name as the next focus.
function closeMixOnTabPast(event: KeyboardEvent): void {
  if (event.key !== 'Tab' || event.shiftKey) return;
  const inputs = mixPanel.value?.querySelectorAll<HTMLElement>('button, input');
  if (inputs?.length && event.target === inputs[inputs.length - 1]) mixOpen.value = false;
}

watch(mixOpen, (open) => {
  if (open) {
    window.addEventListener('keydown', closeMixOnEscape);
    window.addEventListener('pointerdown', closeMixOnPress);
  } else {
    window.removeEventListener('keydown', closeMixOnEscape);
    window.removeEventListener('pointerdown', closeMixOnPress);
  }
});

// A window that grows past the sheet shows its controls in the bar; the sheet is closed when it next folds, and
// the Mix panel, which the sheet has no use for, when it does.
watch(
  () => props.folded,
  (folded) => {
    if (!folded) moreOpen.value = false;
    else mixOpen.value = false;
  },
);

onBeforeUnmount(() => {
  window.removeEventListener('keydown', closeOnEscape);
  window.removeEventListener('keydown', closeMixOnEscape);
  window.removeEventListener('pointerdown', closeMixOnPress);
});

// The sections the file names are marked on the bar slider; the name of one is shown under the pointer, and while
// the slider has the keyboard's focus, for the section the thumb rests in.
const scrub = ref<HTMLElement | null>(null);
const hoveredSection = ref<SectionMark | null>(null);
const sliderFocused = ref(false);
const MARK_REACH_PX = 8;
const currentSection = computed(() => sectionAtBar(practice.sections.value, practice.currentBar.value));
const sectionTip = computed(() => {
  const count = practice.barCount.value;
  const mark = hoveredSection.value;
  const shown = mark ?? (sliderFocused.value ? currentSection.value : null);
  if (!shown) return null;
  // Under the pointer the name stands over its mark; under the keyboard, over the thumb.
  const at = barFraction(mark ? mark.bar : practice.currentBar.value, count);
  return { name: shown.name, at, edge: at < 0.15 ? 'start' : at > 0.85 ? 'end' : 'middle' };
});

function onScrubMove(event: PointerEvent): void {
  const box = scrub.value?.getBoundingClientRect();
  if (!box || practice.sections.value.length === 0) return;
  const thumb = parseFloat(getComputedStyle(scrub.value!).getPropertyValue('--thumb')) || 14;
  hoveredSection.value = sectionNearPointer(
    practice.sections.value,
    practice.barCount.value,
    event.clientX - box.left,
    box.width,
    thumb,
    MARK_REACH_PX,
  );
}

const barValueText = computed(() => {
  const text = `Bar ${practice.currentBar.value} of ${practice.barCount.value}`;
  return currentSection.value ? `${text}, ${currentSection.value.name}` : text;
});

const speedValueText = computed(() => {
  const text = `${settings.value.speedPercent} percent`;
  return practice.tempoBpm.value === null ? text : `${text}, ${practice.tempoBpm.value} beats per minute`;
});
</script>

<template>
  <footer class="transport" data-testid="transport">
    <!-- A tap anywhere above the bar closes the sheet. -->
    <div v-if="folded && moreOpen" class="sheet-scrim" data-testid="more-scrim" @click="moreOpen = false"></div>

    <div
      ref="scrub"
      class="scrub"
      :style="loopMark ? { '--from': loopMark.from, '--to': loopMark.to } : undefined"
      @pointermove="onScrubMove"
      @pointerleave="hoveredSection = null"
    >
      <span v-if="loopMark" class="scrub-loop" data-testid="loop-mark"></span>
      <!-- The sections the file names: a tick at the bar each starts on, and its name under the pointer. -->
      <span
        v-for="section in practice.sections.value"
        :key="section.bar"
        class="scrub-mark"
        data-testid="section-mark"
        aria-hidden="true"
        :data-name="section.name"
        :style="{ '--at': barFraction(section.bar, practice.barCount.value) }"
      ></span>
      <span
        v-if="sectionTip"
        class="scrub-tip"
        :class="sectionTip.edge"
        data-testid="section-name"
        aria-hidden="true"
        :style="{ '--at': sectionTip.at }"
      >{{ sectionTip.name }}</span>
      <input
        type="range"
        data-testid="bar-slider"
        aria-label="Bar"
        min="1"
        step="1"
        :max="Math.max(1, practice.barCount.value)"
        :value="practice.currentBar.value"
        :disabled="practice.barCount.value < 2"
        :aria-valuetext="barValueText"
        :style="{ '--at': barFraction(practice.currentBar.value, practice.barCount.value) }"
        @input="onBarPick"
        @focus="sliderFocused = true"
        @blur="sliderFocused = false"
      />
    </div>

    <!-- Where the bar holds every control it has three parts: the bar and the time at the left, the bar buttons and
         Play in the middle, and the practice controls at the right. -->
    <div class="transport-main">
      <div class="transport-centre">
        <button
          type="button"
          class="button step bar-step"
          data-testid="previous-bar"
          aria-label="Previous bar"
          aria-keyshortcuts="ArrowLeft"
          title="Previous bar (←)"
          :disabled="practice.barCount.value === 0"
          @click="practice.stepBar(-1)"
        >
          <UiIcon name="previous" />
        </button>

        <button
          type="button"
          class="button primary play"
          data-testid="play-button"
          aria-keyshortcuts="Space"
          :aria-busy="soundLoading"
          :title="soundLoading ? soundText : player.playing.value ? 'Pause (Space)' : 'Play (Space)'"
          :disabled="!canPlay"
          @click="player.playPause()"
        >
          <UiIcon :name="player.playing.value ? 'pause' : 'play'" />
          <span>{{ player.playing.value ? 'Pause' : 'Play' }}</span>
        </button>

        <button
          type="button"
          class="button step bar-step"
          data-testid="next-bar"
          aria-label="Next bar"
          aria-keyshortcuts="ArrowRight"
          title="Next bar (→)"
          :disabled="practice.barCount.value === 0"
          @click="practice.stepBar(1)"
        >
          <UiIcon name="next" />
        </button>
      </div>

      <!-- Written in the bar only when the sound has failed; while it loads, Play turns a ring in its place. -->
      <span
        class="sound-status"
        data-testid="sound-status"
        :data-state="player.sound.value"
        :data-audio-output="player.audioOutput.value"
        role="status"
      >{{ soundText }}</span>

      <!-- Until the first notation is read there is no length and no bar to show. -->
      <div class="transport-left">
        <span class="readout" :class="{ waiting: practice.barCount.value === 0 }">
          <span
            class="clock"
            data-testid="position"
            :data-playing="player.playing.value"
            :data-position-ms="Math.round(player.positionMs.value)"
          >{{ formatClock(player.positionMs.value) }} / {{ formatClock(player.durationMs.value) }}</span>
          <span class="bar-readout" data-testid="bar">Bar {{ practice.currentBar.value }} of {{ practice.barCount.value }}</span>
        </span>
      </div>

      <div class="transport-right">
        <Teleport defer to="#compact-controls" :disabled="!compact">
          <div class="group speed" role="group" aria-label="Playback speed">
            <span class="group-label" aria-hidden="true">Speed</span>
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
              :aria-valuetext="speedValueText"
              :style="{ '--at': fractionOf(settings.speedPercent, SPEED_MIN_PERCENT, SPEED_MAX_PERCENT) }"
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
            <!-- The percent, and under it the tempo it makes of the bar that plays: the file's own tempo at 100%. -->
            <span class="speed-readout">
              <output class="speed-value" data-testid="speed-value">{{ settings.speedPercent }}%</output>
              <span class="tempo" data-testid="tempo" :data-bpm="practice.tempoBpm.value ?? ''">{{ practice.tempoBpm.value === null ? '' : `${practice.tempoBpm.value} BPM` }}</span>
            </span>
          </div>

          <!-- Loop and the bars it repeats stay side by side; folded, the sheet holds the bars. -->
          <div class="group looping">
            <button
              type="button"
              class="button toggle loop"
              data-testid="loop"
              aria-keyshortcuts="L"
              title="Loop (L)"
              :aria-pressed="practice.loopOn.value"
              @click="practice.toggleLoop()"
            >Loop</button>
            <LoopBars v-if="!folded" :practice="practice" />
          </div>

          <button
            type="button"
            class="button toggle click"
            data-testid="metronome"
            aria-label="Metronome click"
            :aria-pressed="settings.metronome"
            @click="practice.toggleMetronome()"
          >Click</button>

        </Teleport>

        <!-- The count-in and the volumes are in the sheet where the bar is folded; otherwise they come here. -->
        <div id="bar-count-in" class="bar-slot"></div>

        <div class="mix-wrap">
          <button
            ref="mixButton"
            type="button"
            class="button mix-button"
            data-testid="mix"
            aria-controls="mix-panel"
            :aria-expanded="mixOpen"
            @click="mixOpen = !mixOpen"
          >Mix</button>
          <div
            id="mix-panel"
            ref="mixPanel"
            class="mix-panel"
            :class="{ open: mixOpen }"
            data-testid="mix-panel"
            @focusout="closeMixOnTabAway"
            @keydown="closeMixOnTabPast"
          >
            <div id="bar-mix" class="bar-slot"></div>
          </div>
        </div>

        <button
          v-if="showTabControl"
          type="button"
          class="button toggle tab-toggle"
          data-testid="show-tab"
          aria-label="Drum tab"
          :aria-pressed="tabShown"
          @click="$emit('toggle-tab')"
        >Tab</button>

        <button
          ref="moreButton"
          type="button"
          class="button more-button"
          data-testid="more"
          aria-controls="more-controls"
          :aria-expanded="moreOpen"
          @click="moreOpen = !moreOpen"
        >{{ moreOpen ? 'Less' : 'More' }}</button>
      </div>
    </div>

    <div id="more-controls" class="transport-more" :class="{ open: moreOpen }" data-testid="more-controls">
      <div id="compact-controls" class="compact-controls"></div>
      <LoopBars v-if="folded" :practice="practice" />

      <Teleport defer to="#bar-count-in" :disabled="folded">
        <button
          type="button"
          class="button toggle count-in"
          data-testid="count-in"
          aria-label="Count-in, one bar"
          :aria-pressed="settings.countIn"
          @click="practice.toggleCountIn()"
        >Count-in</button>
      </Teleport>

      <Teleport defer to="#bar-mix" :disabled="folded">
        <div class="group mix" role="group" aria-label="Volume">
          <button
            v-show="showDrumControls"
            type="button"
            class="button toggle"
            data-testid="mute-drums"
            :aria-pressed="settings.drumsMuted"
            :disabled="!player.hasDrums.value"
            @click="practice.toggleDrumsMuted()"
          >Mute drums</button>

          <label v-show="showDrumControls" class="field slider-field">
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
              :style="{ '--at': fractionOf(settings.drumsVolume, 0, 100) }"
              @input="practice.setDrumsVolume(numberValue($event))"
            />
          </label>

          <!-- A file with drums alone has no band to turn down. -->
          <label v-show="player.hasBand.value" class="field slider-field">
            <span>Band volume</span>
            <input
              type="range"
              data-testid="band-volume"
              min="0"
              max="100"
              step="5"
              :value="settings.bandVolume"
              :aria-valuetext="`${settings.bandVolume} percent`"
              :style="{ '--at': fractionOf(settings.bandVolume, 0, 100) }"
              @input="practice.setBandVolume(numberValue($event))"
            />
          </label>
        </div>
      </Teleport>

      <KitSoundPicker v-if="folded" :player="player" />

      <!-- Where the top bar has no room for About, as on a phone, the sheet holds the link. -->
      <a class="button about-link-more" href="#about">About</a>
    </div>
  </footer>
</template>
