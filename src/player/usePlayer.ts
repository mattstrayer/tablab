import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';
import { DEMO_GROOVE_NAME } from '../demo/demoGroove';
import { createKitLights } from '../kit/kitLights';
import { KitlightEngine, type AudioOutput, type SoundState } from './engine';
import type { TrackChoice } from './tracks';
import { readTabFile, unreadableFileMessage } from './tabFiles';

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function usePlayer(host: Ref<HTMLElement | null>, viewport: Ref<HTMLElement | null>) {
  const fileName = ref(DEMO_GROOVE_NAME);
  const tracks = ref<TrackChoice[]>([]);
  const selectedTrack = ref(0);
  const playing = ref(false);
  const positionMs = ref(0);
  const durationMs = ref(0);
  const sound = ref<SoundState>('idle');
  const audioOutput = ref<AudioOutput>('worklet');
  const message = ref<string | null>(null);
  const kitVisible = ref(false);
  const kit = createKitLights();

  let engine: KitlightEngine | null = null;

  onMounted(() => {
    if (!host.value || !viewport.value) return;
    engine = new KitlightEngine(host.value, viewport.value, {
      onScore(info) {
        fileName.value = info.name;
        tracks.value = info.tracks;
        selectedTrack.value = info.selectedTrack;
        positionMs.value = 0;
      },
      onTrackSelected: (index) => (selectedTrack.value = index),
      onKitTrack(info) {
        kitVisible.value = info !== null;
        kit.reset(info?.fileNames);
      },
      onDrumHits: (keys) => kit.hitKeys(keys),
      onPlaying: (value) => (playing.value = value),
      onPosition(current, end) {
        positionMs.value = current;
        durationMs.value = end;
      },
      onSound: (state) => (sound.value = state),
      onAudioOutput: (output) => (audioOutput.value = output),
      onMessage: (value) => (message.value = value),
    });
    // Two frames: the first paints the page, the second is after that paint.
    requestAnimationFrame(() => requestAnimationFrame(() => engine?.loadSoundFont()));
  });

  onBeforeUnmount(() => {
    engine?.destroy();
    kit.dispose();
  });

  async function openFile(file: File): Promise<void> {
    try {
      engine?.openBytes(file.name, await readTabFile(file));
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
    message,
    kit,
    kitVisible,
    openFile,
    selectTrack: (index: number) => engine?.selectTrack(index),
    playPause: () => engine?.playPause(),
  };
}
