import { describe, expect, it } from 'vitest';
import { SETTINGS_STORAGE_KEY, type PracticeSettings, type SettingsStorage } from '../../src/practice/settings';
import type { BarRange } from '../../src/practice/bars';
import { createPractice, type PracticeEngine } from '../../src/practice/usePractice';

function recordingEngine() {
  const calls = { loops: [] as Array<BarRange | null>, settings: [] as PracticeSettings[], steps: [] as Array<1 | -1> };
  const engine: PracticeEngine = {
    setLoop: (range) => calls.loops.push(range),
    setPractice: (settings) => calls.settings.push(settings),
    stepBar: (direction) => calls.steps.push(direction),
  };
  return { engine, calls };
}

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const storage: SettingsStorage = {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => void (data[key] = value),
    removeItem: (key) => void delete data[key],
  };
  return { storage, data };
}

function practiceWithFourBars() {
  const { engine, calls } = recordingEngine();
  const { storage, data } = memoryStorage();
  const practice = createPractice(() => engine, storage);
  practice.onScore(4);
  return { practice, calls, data };
}

// Task goal (3): loop over a selected range of bars.
describe('loop bars', () => {
  it('starts with no loop over all the bars of the file', () => {
    const { practice } = practiceWithFourBars();
    expect([practice.loopOn.value, practice.loopFrom.value, practice.loopTo.value]).toEqual([false, 1, 4]);
  });

  it('sends the chosen bars when the loop is turned on and clears it when turned off', () => {
    const { practice, calls } = practiceWithFourBars();
    practice.setLoopFrom(2);
    practice.setLoopTo(3);
    expect(calls.loops).toEqual([]);

    practice.toggleLoop();
    practice.toggleLoop();
    expect(calls.loops).toEqual([{ fromBar: 2, toBar: 3 }, null]);
  });

  it('sends the new bars at once while the loop is on', () => {
    const { practice, calls } = practiceWithFourBars();
    practice.toggleLoop();
    practice.setLoopFrom(3);
    expect(calls.loops).toEqual([{ fromBar: 1, toBar: 4 }, { fromBar: 3, toBar: 4 }]);
  });

  it('never lets From pass To or To pass From, and keeps both inside the file', () => {
    const { practice } = practiceWithFourBars();
    const bars = () => [practice.loopFrom.value, practice.loopTo.value];
    practice.setLoopTo(2);
    expect(bars()).toEqual([1, 2]);
    practice.setLoopFrom(3);
    expect(bars()).toEqual([3, 3]);
    practice.setLoopTo(1);
    expect(bars()).toEqual([1, 1]);
    practice.setLoopTo(99);
    expect(bars()).toEqual([1, 4]);
    practice.setLoopFrom(0);
    expect(bars()).toEqual([1, 4]);
  });

  it('does nothing before a file with bars is open', () => {
    const { engine, calls } = recordingEngine();
    const practice = createPractice(() => engine, null);
    practice.toggleLoop();
    expect(practice.loopOn.value).toBe(false);
    expect(calls.loops).toEqual([]);
  });

  it('shows the bars the player reports, such as a range dragged across the notation', () => {
    const { practice } = practiceWithFourBars();
    practice.onLoopRange({ fromBar: 2, toBar: 3 });
    expect([practice.loopOn.value, practice.loopFrom.value, practice.loopTo.value]).toEqual([true, 2, 3]);

    practice.onLoopRange(null);
    expect([practice.loopOn.value, practice.loopFrom.value, practice.loopTo.value]).toEqual([false, 2, 3]);
  });

  it('forgets the loop when another file is opened', () => {
    const { practice } = practiceWithFourBars();
    practice.onLoopRange({ fromBar: 2, toBar: 3 });
    practice.onScore(16);
    expect([practice.loopOn.value, practice.loopFrom.value, practice.loopTo.value, practice.barCount.value]).toEqual([false, 1, 16, 16]);
  });
});

// Task goal (5): settings persist on the device.
describe('practice settings', () => {
  it('saves each change and hands the whole state to the player', () => {
    const { practice, calls, data } = practiceWithFourBars();
    practice.setSpeed(70);
    practice.toggleCountIn();
    practice.toggleMetronome();
    practice.setDrumsVolume(40);
    practice.setBandVolume(60);
    practice.toggleDrumsMuted();
    practice.setKitSound('jazz');

    const expected = {
      speedPercent: 70,
      countIn: true,
      metronome: true,
      drumsVolume: 40,
      bandVolume: 60,
      drumsMuted: true,
      kitSound: 'jazz',
    };
    expect(calls.settings.at(-1)).toEqual(expected);
    expect(JSON.parse(data[SETTINGS_STORAGE_KEY])).toEqual(expected);
  });

  it('starts from what was saved', () => {
    const saved = {
      speedPercent: 55,
      countIn: true,
      metronome: false,
      drumsVolume: 10,
      bandVolume: 90,
      drumsMuted: true,
      kitSound: 'midi',
    };
    const { storage } = memoryStorage({ [SETTINGS_STORAGE_KEY]: JSON.stringify(saved) });
    expect(createPractice(() => null, storage).settings.value).toEqual(saved);
  });

  // Task goal (4): minus and plus change the speed, a step of 5 inside 25 to 125.
  it('steps the speed by five and keeps it inside 25 to 125', () => {
    const { practice } = practiceWithFourBars();
    practice.stepSpeed(-1);
    expect(practice.settings.value.speedPercent).toBe(95);
    practice.setSpeed(500);
    expect(practice.settings.value.speedPercent).toBe(125);
    practice.stepSpeed(1);
    expect(practice.settings.value.speedPercent).toBe(125);
    practice.setSpeed(1);
    expect(practice.settings.value.speedPercent).toBe(25);
  });

  it('keeps a loop across a settings change', () => {
    const { practice } = practiceWithFourBars();
    practice.onLoopRange({ fromBar: 2, toBar: 3 });
    practice.setSpeed(60);
    expect(practice.loopOn.value).toBe(true);
  });

  it('shows the tempo of the bar that plays with the speed applied, and none before a file is open', () => {
    const { practice } = practiceWithFourBars();
    expect(practice.tempoBpm.value).toBeNull();
    practice.onScore(4, { tempos: [92, 92, 120, 80], sections: [] });
    expect(practice.tempoBpm.value).toBe(92);
    practice.setSpeed(75);
    expect(practice.tempoBpm.value).toBe(69);
    practice.onBar(3);
    expect(practice.tempoBpm.value).toBe(90);
    practice.onScore(2);
    expect(practice.tempoBpm.value).toBeNull();
  });
});
