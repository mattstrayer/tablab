import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OutputWatchdog } from '../../src/player/outputWatchdog';

// Task goal (4): fall back to the ScriptProcessor output when the worklet does not report ready.
describe('the audio worklet watchdog', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('calls for the fallback when the worklet stays silent after everything loaded', () => {
    const onStall = vi.fn();
    const watchdog = new OutputWatchdog(4000, onStall);

    watchdog.loaded('score');
    watchdog.loaded('soundFont');
    vi.advanceTimersByTime(3999);
    expect(onStall).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onStall).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(60_000);
    expect(onStall).toHaveBeenCalledTimes(1);
  });

  it('stays quiet when the worklet reports ready in time', () => {
    const onStall = vi.fn();
    const watchdog = new OutputWatchdog(4000, onStall);

    watchdog.loaded('score');
    watchdog.loaded('soundFont');
    vi.advanceTimersByTime(1500);
    watchdog.ready();
    vi.advanceTimersByTime(60_000);

    expect(onStall).not.toHaveBeenCalled();
  });

  it('does not count a slow sound font download as a stalled worklet', () => {
    const onStall = vi.fn();
    const watchdog = new OutputWatchdog(4000, onStall);

    watchdog.loaded('score');
    vi.advanceTimersByTime(30_000);
    expect(onStall).not.toHaveBeenCalled();

    watchdog.loaded('soundFont');
    vi.advanceTimersByTime(4000);
    expect(onStall).toHaveBeenCalledTimes(1);
  });
});
