import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IdleAudio } from '../../src/player/idleAudio';

function audioContext() {
  return { suspend: vi.fn(() => Promise.resolve()), resume: vi.fn(() => Promise.resolve()) };
}

// Bug fix: after a pause the audio was suspended, and a Play that came while the suspend was still under
// way sent no resume, so playback stood still with no sound (seen in Firefox).
describe('IdleAudio', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('suspends the audio only once playback has stayed stopped for the delay', () => {
    const context = audioContext();
    const idle = new IdleAudio(() => context, 30_000);

    idle.stopped();
    vi.advanceTimersByTime(29_999);
    expect(context.suspend).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(context.suspend).toHaveBeenCalledTimes(1);
  });

  it('keeps the audio running when playback starts again within the delay', () => {
    const context = audioContext();
    const idle = new IdleAudio(() => context, 30_000);

    idle.stopped();
    vi.advanceTimersByTime(10_000);
    idle.playing();
    vi.advanceTimersByTime(60_000);

    expect(context.suspend).not.toHaveBeenCalled();
  });

  it('asks for a resume when playback starts after the audio was suspended', () => {
    const context = audioContext();
    const idle = new IdleAudio(() => context, 30_000);

    idle.stopped();
    vi.advanceTimersByTime(30_000);
    idle.playing();

    expect(context.resume).toHaveBeenCalledTimes(1);
  });
});
