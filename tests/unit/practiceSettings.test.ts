import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  clampSpeed,
  readSettings,
  sanitizeSettings,
  stepSpeed,
  writeSettings,
  type PracticeSettings,
  type SettingsStorage,
} from '../../src/practice/settings';

function memoryStorage(initial: Record<string, string> = {}): SettingsStorage & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

// Task goal (3): speed runs from 25% to 125%.
describe('speed', () => {
  it('keeps a typed speed inside 25 to 125 percent', () => {
    expect(clampSpeed(10)).toBe(25);
    expect(clampSpeed(300)).toBe(125);
    expect(clampSpeed(72.6)).toBe(73);
  });

  // Task goal (4): minus and plus change the speed.
  it('moves to the next multiple of five, from a value between two of them too', () => {
    expect(stepSpeed(100, 1)).toBe(105);
    expect(stepSpeed(100, -1)).toBe(95);
    expect(stepSpeed(73, 1)).toBe(75);
    expect(stepSpeed(73, -1)).toBe(70);
  });

  it('stops at the ends of the range', () => {
    expect(stepSpeed(125, 1)).toBe(125);
    expect(stepSpeed(25, -1)).toBe(25);
    expect(stepSpeed(27, -1)).toBe(25);
  });
});

// Task goal (5): settings persist on the device in local storage.
describe('saved settings', () => {
  const chosen: PracticeSettings = {
    speedPercent: 70,
    countIn: true,
    metronome: true,
    drumsVolume: 0,
    bandVolume: 80,
    drumsMuted: true,
    kitSound: 'jazz',
  };

  it('reads back what was written', () => {
    const storage = memoryStorage();
    writeSettings(storage, chosen);
    expect(readSettings(storage)).toEqual(chosen);
  });

  it('writes only the practice settings, so no file name or file content is stored', () => {
    const storage = memoryStorage();
    writeSettings(storage, chosen);
    expect(Object.keys(storage.data)).toEqual([SETTINGS_STORAGE_KEY]);
    expect(Object.keys(JSON.parse(storage.data[SETTINGS_STORAGE_KEY]))).toEqual([
      'speedPercent',
      'countIn',
      'metronome',
      'drumsVolume',
      'bandVolume',
      'drumsMuted',
      'kitSound',
    ]);
  });

  it('reads the settings saved under the old key, and the first save moves them to the new key', () => {
    const storage = memoryStorage({ 'kitlight.practice.v1': JSON.stringify(chosen) });
    expect(readSettings(storage)).toEqual(chosen);
    writeSettings(storage, { ...chosen, countIn: false });
    expect(Object.keys(storage.data)).toEqual([SETTINGS_STORAGE_KEY]);
    expect(readSettings(storage)).toEqual({ ...chosen, countIn: false });
  });

  it('starts from the defaults on a first visit', () => {
    expect(readSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS);
  });

  it('falls back to the defaults for text that is not JSON', () => {
    expect(readSettings(memoryStorage({ [SETTINGS_STORAGE_KEY]: '{not json' }))).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps the valid fields of a half-valid record and repairs the rest', () => {
    expect(
      sanitizeSettings({ speedPercent: 900, countIn: 'yes', metronome: true, drumsVolume: -4, bandVolume: 'loud' }),
    ).toEqual({ ...DEFAULT_SETTINGS, speedPercent: 125, metronome: true, drumsVolume: 0 });
  });

  // Kit sound request: the player picks a kit, with Rock and Jazz among the choices, and the natural kits are what they hear first.
  it('keeps a picked kit sound, and starts a first visit and repairs an unknown pick with the Rock kit', () => {
    expect(sanitizeSettings({ kitSound: 'jazz' }).kitSound).toBe('jazz');
    expect(sanitizeSettings({ kitSound: 'midi' }).kitSound).toBe('midi');
    expect(readSettings(memoryStorage()).kitSound).toBe('rock');
    expect(sanitizeSettings({ kitSound: 'polka' }).kitSound).toBe('rock');
    expect(sanitizeSettings({ kitSound: 3 }).kitSound).toBe('rock');
  });

  it('survives storage that throws, as private browsing in Safari did', () => {
    const blocked: SettingsStorage = {
      getItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError');
      },
      removeItem: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    };
    expect(readSettings(blocked)).toEqual(DEFAULT_SETTINGS);
    expect(() => writeSettings(blocked, chosen)).not.toThrow();
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
});
