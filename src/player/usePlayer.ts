import { onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue';
import { DEMO_GROOVE_NAME } from '../demo/demoGroove';
import { createKitLights } from '../kit/kitLights';
import { STANDARD_KIT, type KitPlan } from '../kit/kitPlan';
import type { AudioOutput, KitlightEngine, SoundState } from './engine';
import type { KitSoundId } from './kitSounds';
import type { TrackChoice } from './tracks';
import { readTabFile, unreadableFileMessage } from './tabFiles';
import { browserStorage, createPractice } from '../practice/usePractice';
import type { DrumTab, TabCursor } from '../tab/drumTab';

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function usePlayer(host: Ref<HTMLElement | null>, viewport: Ref<HTMLElement | null>, horizontal: Ref<boolean>) {
  const fileName = ref(DEMO_GROOVE_NAME);
  const tracks = ref<TrackChoice[]>([]);
  const selectedTrack = ref(0);
  const playing = ref(false);
  const positionMs = ref(0);
  const durationMs = ref(0);
  const sound = ref<SoundState>('idle');
  const audioOutput = ref<AudioOutput>('worklet');
  /** The kit sound the player has loaded, which follows the picked one once its file has arrived. */
  const loadedKitSound = ref<KitSoundId | null>(null);
  const message = ref<string | null>(null);
  const kitVisible = ref(false);
  const kitPlan = shallowRef<KitPlan>(STANDARD_KIT);
  const hasDrums = ref(false);
  const hasBand = ref(false);
  const kit = createKitLights();
  const drumTab = shallowRef<DrumTab | null>(null);
  const tabCursor = shallowRef<TabCursor>({ barIndex: 0, tick: 0, ticksPerMs: 0 });

  let engine: KitlightEngine | null = null;
  let unmounted = false;
  // A file picked before the engine has loaded waits here and opens as soon as the engine exists.
  let waitingFile: { name: string; bytes: Uint8Array } | null = null;
  const practice = createPractice(() => engine, browserStorage());

  onMounted(() => {
    const hostEl = host.value;
    const viewportEl = viewport.value;
    if (!hostEl || !viewportEl) return;
    // alphaTab is about 1.6 MB. Loaded with the page, it held up the first paint; loaded here, the controls
    // paint first and the notation follows.
    void import('./engine').then(({ KitlightEngine: EngineClass }) => {
      if (unmounted) return;
      createEngine(EngineClass, hostEl, viewportEl);
      if (waitingFile) engine?.openBytes(waitingFile.name, waitingFile.bytes);
      waitingFile = null;
    });
  });

  function createEngine(EngineClass: typeof KitlightEngine, hostEl: HTMLElement, viewportEl: HTMLElement): void {
    engine = new EngineClass(hostEl, viewportEl, {
      onScore(info) {
        fileName.value = info.name;
        tracks.value = info.tracks;
        selectedTrack.value = info.selectedTrack;
        positionMs.value = 0;
        hasDrums.value = info.hasDrums;
        hasBand.value = info.hasBand;
        practice.onScore(info.barCount, { tempos: info.tempos, sections: info.sections });
      },
      onBar: practice.onBar,
      onLoopRange: practice.onLoopRange,
      onTrackSelected: (index) => (selectedTrack.value = index),
      onKitTrack(plan) {
        kitVisible.value = plan !== null;
        if (plan) kitPlan.value = plan;
        kit.reset(plan?.others);
      },
      onDrumTab: (tab) => (drumTab.value = tab),
      onTabCursor: (cursor) => (tabCursor.value = cursor),
      onDrumHits: (lights) => kit.hit(lights),
      onPlaying: (value) => (playing.value = value),
      onPosition(current, end) {
        positionMs.value = current;
        durationMs.value = end;
      },
      onSound: (state) => (sound.value = state),
      onAudioOutput: (output) => (audioOutput.value = output),
      onKitSound: (id) => (loadedKitSound.value = id),
      onMessage: (value) => (message.value = value),
    }, { practice: practice.settings.value, horizontal: horizontal.value });
    // After the page's own files have loaded: the sound font is about 4 MB, and fetched earlier it shares the
    // connection with the script that draws the first notation. Then two frames, so the font starts after a paint.
    whenPageLoaded(() => requestAnimationFrame(() => requestAnimationFrame(() => engine?.loadSoundFont())));
  }

  watch(horizontal, (value) => engine?.setHorizontal(value));

  onBeforeUnmount(() => {
    unmounted = true;
    engine?.destroy();
    kit.dispose();
  });

  async function openFile(file: File): Promise<void> {
    try {
      const bytes = await readTabFile(file);
      if (engine) engine.openBytes(file.name, bytes);
      else waitingFile = { name: file.name, bytes };
    } catch {
      message.value = unreadableFileMessage(file.name);
    }
  }

  return {
    fileName,
    tracks,
    selectedTrack,
    playing,
    positionMs,
    durationMs,
    sound,
    audioOutput,
    loadedKitSound,
    message,
    kit,
    kitVisible,
    kitPlan,
    drumTab,
    tabCursor,
    practice,
    hasDrums,
    hasBand,
    openFile,
    selectTrack: (index: number) => engine?.selectTrack(index),
    playPause: () => engine?.playPause(),
    moveToBar: (bar: number) => engine?.moveToBar(bar),
  };
}

export type PlayerState = ReturnType<typeof usePlayer>;

function whenPageLoaded(run: () => void): void {
  if (document.readyState === 'complete') run();
  else window.addEventListener('load', run, { once: true });
}
