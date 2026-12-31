import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIT_HOLD_MS, createKitLights } from '../../src/kit/kitLights';

describe('the lights of the kit', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  // Task goal (2): a hit lights its piece when the note-on event arrives, with no wait of its own.
  it('lights a piece the moment a hit is reported, then lets it fade out', () => {
    const kit = createKitLights();

    kit.hitKeys([38]);
    expect(kit.pieces.snare).toEqual({ lit: true, state: 'hit' });
    expect(kit.pieces.kick.lit).toBe(false);

    vi.advanceTimersByTime(LIT_HOLD_MS - 1);
    expect(kit.pieces.snare.lit).toBe(true);
    vi.advanceTimersByTime(1);
    expect(kit.pieces.snare.lit).toBe(false);
    kit.dispose();
  });

  it('lights hits that arrive together on their own pieces', () => {
    const kit = createKitLights();

    kit.hitKeys([35, 38, 57]);

    expect(kit.pieces.kick.lit && kit.pieces.snare.lit && kit.pieces.crash2.lit).toBe(true);
    expect(kit.pieces.hihat.lit).toBe(false);
    kit.dispose();
  });

  it('keeps a piece lit while hits on it keep coming', () => {
    const kit = createKitLights();

    kit.hitKeys([42]);
    vi.advanceTimersByTime(LIT_HOLD_MS - 20);
    kit.hitKeys([42]);
    vi.advanceTimersByTime(LIT_HOLD_MS - 20);

    expect(kit.pieces.hihat.lit).toBe(true);
    vi.advanceTimersByTime(20);
    expect(kit.pieces.hihat.lit).toBe(false);
    kit.dispose();
  });

  // Task goal (4): open and closed hi-hat are different states of one piece.
  it('shows the state of the latest hit on a piece', () => {
    const kit = createKitLights();

    kit.hitKeys([42]);
    expect(kit.pieces.hihat).toEqual({ lit: true, state: 'closed' });
    kit.hitKeys([46]);
    expect(kit.pieces.hihat).toEqual({ lit: true, state: 'open' });
    kit.dispose();
  });

  // Task goal (5): a note with no piece lights an entry with its name that stays on the strip.
  it('adds a named entry for a note the kit has no piece for, and keeps it after the glow ends', () => {
    const kit = createKitLights();

    kit.hitKeys([56]);
    expect(kit.others.value).toEqual([{ key: 56, name: 'Cowbell', lit: true }]);

    vi.advanceTimersByTime(LIT_HOLD_MS);
    expect(kit.others.value).toEqual([{ key: 56, name: 'Cowbell', lit: false }]);

    kit.hitKeys([56, 69]);
    expect(kit.others.value.map((other) => [other.name, other.lit])).toEqual([
      ['Cowbell', true],
      ['Cabasa', true],
    ]);
    kit.dispose();
  });

  // Task goal (6): when the selected track changes, the lights of the old track are gone.
  it('turns every light off and clears the strip when the kit is pointed at another track', () => {
    const kit = createKitLights();
    kit.hitKeys([35, 56]);

    kit.reset();

    expect(kit.pieces.kick).toEqual({ lit: false, state: 'hit' });
    expect(kit.others.value).toEqual([]);
    vi.advanceTimersByTime(LIT_HOLD_MS * 2);
    expect(kit.pieces.kick.lit).toBe(false);
    kit.dispose();
  });

  it('names a key from the file when General MIDI has no name for it', () => {
    const kit = createKitLights();
    kit.reset(new Map([[99, 'Brush swirl']]));

    kit.hitKeys([99]);

    expect(kit.others.value).toEqual([{ key: 99, name: 'Brush swirl', lit: true }]);
    kit.dispose();
  });
});
