import { DEFAULT_KIT_SOUND, isKitSoundId, type KitSoundId } from '../player/kitSounds';

export const SPEED_MIN_PERCENT = 25;
export const SPEED_MAX_PERCENT = 125;
export const SPEED_STEP_PERCENT = 5;

/** What persists on the device between visits. Files and the loop are never part of it. */
export interface PracticeSettings {
  speedPercent: number;
  countIn: boolean;
  metronome: boolean;
  /** 0 to 100, as a share of the volume the file gives the drum tracks. */
  drumsVolume: number;
  /** 0 to 100, as a share of the volume the file gives every track that is not a drum track. */
  bandVolume: number;
  drumsMuted: boolean;
  /** The drum sounds the visitor picked. */
  kitSound: KitSoundId;
}

export const DEFAULT_SETTINGS: Readonly<PracticeSettings> = {
  speedPercent: 100,
  countIn: false,
  metronome: false,
  drumsVolume: 100,
  bandVolume: 100,
  drumsMuted: false,
  kitSound: DEFAULT_KIT_SOUND,
};

export const SETTINGS_STORAGE_KEY = 'tablab.practice.v1';
/** The key settings were saved under before the app was renamed. It is read when nothing is saved under the new key. */
const LEGACY_SETTINGS_STORAGE_KEY = 'kitlight.practice.v1';

export type SettingsStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const clampTo = (low: number, high: number, value: number): number => Math.min(high, Math.max(low, value));

export function clampSpeed(percent: number): number {
  return clampTo(SPEED_MIN_PERCENT, SPEED_MAX_PERCENT, Math.round(percent));
}

/** The next multiple of the step above or below `percent`, kept inside the speed range. */
export function stepSpeed(percent: number, direction: 1 | -1): number {
  const stepped = direction === 1
    ? (Math.floor(percent / SPEED_STEP_PERCENT) + 1) * SPEED_STEP_PERCENT
    : (Math.ceil(percent / SPEED_STEP_PERCENT) - 1) * SPEED_STEP_PERCENT;
  return clampSpeed(stepped);
}

export function clampVolume(percent: number): number {
  return clampTo(0, 100, Math.round(percent));
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

/** Keeps each field that holds a valid value and falls back to its default for the rest. */
export function sanitizeSettings(value: unknown): PracticeSettings {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const flag = (key: 'countIn' | 'metronome' | 'drumsMuted'): boolean =>
    typeof raw[key] === 'boolean' ? raw[key] : DEFAULT_SETTINGS[key];
  const volume = (key: 'drumsVolume' | 'bandVolume'): number =>
    isNumber(raw[key]) ? clampVolume(raw[key]) : DEFAULT_SETTINGS[key];
  return {
    speedPercent: isNumber(raw.speedPercent) ? clampSpeed(raw.speedPercent) : DEFAULT_SETTINGS.speedPercent,
    countIn: flag('countIn'),
    metronome: flag('metronome'),
    drumsVolume: volume('drumsVolume'),
    bandVolume: volume('bandVolume'),
    drumsMuted: flag('drumsMuted'),
    kitSound: isKitSoundId(raw.kitSound) ? raw.kitSound : DEFAULT_SETTINGS.kitSound,
  };
}

/** Storage can be missing or refuse access (private browsing, blocked cookies); settings then last only for the visit. */
export function readSettings(storage: SettingsStorage | null): PracticeSettings {
  try {
    const text = storage?.getItem(SETTINGS_STORAGE_KEY) ?? storage?.getItem(LEGACY_SETTINGS_STORAGE_KEY);
    return sanitizeSettings(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function writeSettings(storage: SettingsStorage | null, settings: PracticeSettings): void {
  try {
    storage?.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    // The first save moves the settings to the new key, so the old one is not kept beside them.
    storage?.removeItem(LEGACY_SETTINGS_STORAGE_KEY);
  } catch {
    // A full or blocked store only means the choices are not kept for the next visit.
  }
}
