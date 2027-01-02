import { computed, ref } from 'vue';
import type { KitSoundId } from '../player/kitSounds';
import { clampBar, type BarRange } from './bars';
import { playingTempo, type SectionMark } from './marks';
import {
  clampSpeed,
  clampVolume,
  readSettings,
  stepSpeed,
  writeSettings,
  type PracticeSettings,
  type SettingsStorage,
} from './settings';

/** What the practice controls ask of the player. */
export interface PracticeEngine {
  setPractice(settings: PracticeSettings): void;
  setLoop(range: BarRange | null): void;
  stepBar(direction: 1 | -1): void;
}

/** The browser's local storage, or null where the browser refuses it. */
export function browserStorage(): SettingsStorage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * The practice controls' state. Speed, count-in, click, the mix and the kit sound are saved on the device and
 * handed to the player; the loop and the bar numbers belong to the open file and are not saved.
 */
export function createPractice(engine: () => PracticeEngine | null, storage: SettingsStorage | null) {
  const settings = ref<PracticeSettings>(readSettings(storage));
  const barCount = ref(0);
  const currentBar = ref(1);
  const loopOn = ref(false);
  const loopFrom = ref(1);
  const loopTo = ref(1);
  /** The tempo in force at the start of each bar, and the sections the file names, for the open file. */
  const tempos = ref<number[]>([]);
  const sections = ref<SectionMark[]>([]);
  /** The tempo playing in the bar the readout shows, with the speed applied, in beats per minute. */
  const tempoBpm = computed(() => playingTempo(tempos.value, currentBar.value, settings.value.speedPercent));

  function change(patch: Partial<PracticeSettings>): void {
    settings.value = { ...settings.value, ...patch };
    writeSettings(storage, settings.value);
    engine()?.setPractice(settings.value);
  }

  function applyLoop(): void {
    engine()?.setLoop(loopOn.value ? { fromBar: loopFrom.value, toBar: loopTo.value } : null);
  }

  return {
    settings,
    barCount,
    currentBar,
    loopOn,
    loopFrom,
    loopTo,
    tempos,
    sections,
    tempoBpm,

    setSpeed: (percent: number) => change({ speedPercent: clampSpeed(percent) }),
    stepSpeed: (direction: 1 | -1) => change({ speedPercent: stepSpeed(settings.value.speedPercent, direction) }),
    toggleCountIn: () => change({ countIn: !settings.value.countIn }),
    toggleMetronome: () => change({ metronome: !settings.value.metronome }),
    setDrumsVolume: (percent: number) => change({ drumsVolume: clampVolume(percent) }),
    setBandVolume: (percent: number) => change({ bandVolume: clampVolume(percent) }),
    toggleDrumsMuted: () => change({ drumsMuted: !settings.value.drumsMuted }),
    setKitSound: (kitSound: KitSoundId) => change({ kitSound }),

    toggleLoop(): void {
      if (barCount.value === 0) return;
      loopOn.value = !loopOn.value;
      applyLoop();
    },
    setLoopFrom(bar: number): void {
      loopFrom.value = clampBar(bar, barCount.value);
      if (loopTo.value < loopFrom.value) loopTo.value = loopFrom.value;
      if (loopOn.value) applyLoop();
    },
    setLoopTo(bar: number): void {
      loopTo.value = clampBar(bar, barCount.value);
      if (loopFrom.value > loopTo.value) loopFrom.value = loopTo.value;
      if (loopOn.value) applyLoop();
    },
    stepBar: (direction: 1 | -1) => engine()?.stepBar(direction),

    /** A file was opened: it has its own bars, and no loop yet. */
    onScore(bars: number, marks?: { tempos: number[]; sections: SectionMark[] }): void {
      barCount.value = bars;
      tempos.value = marks?.tempos ?? [];
      sections.value = marks?.sections ?? [];
      currentBar.value = 1;
      loopOn.value = false;
      loopFrom.value = 1;
      loopTo.value = Math.max(1, bars);
    },
    onBar: (bar: number) => (currentBar.value = bar),
    /** The player reports the loop it set, including one the visitor dragged across the notation. */
    onLoopRange(range: BarRange | null): void {
      loopOn.value = range !== null;
      if (range) {
        loopFrom.value = range.fromBar;
        loopTo.value = range.toBar;
      }
    },
  };
}

export type Practice = ReturnType<typeof createPractice>;
