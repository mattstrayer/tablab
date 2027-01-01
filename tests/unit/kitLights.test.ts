import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LIT_HOLD_MS, createKitLights } from '../../src/kit/kitLights';
import { lightForNoteKey } from '../../src/kit/mapping';

const lightsOf = (keys: number[]) => keys.map((key) => lightForNoteKey(key));

describe('the lights of the kit', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  // Task goal (2): a hit lights its piece when the note-on event arrives, with no wait of its own.
  it('lights a piece the moment a hit is reported, then lets it fade out', () => {
    const kit = createKitLights();

    kit.hit(lightsOf([38]));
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

    kit.hit(lightsOf([35, 38, 57]));

    expect(kit.pieces.kick.lit && kit.pieces.snare.lit && kit.pieces.crash2.lit).toBe(true);
    expect(kit.pieces.hihat.lit).toBe(false);
    kit.dispose();
  });

  it('keeps a piece lit while hits on it keep coming', () => {
    const kit = createKitLights();

    kit.hit(lightsOf([42]));
    vi.advanceTimersByTime(LIT_HOLD_MS - 20);
    kit.hit(lightsOf([42]));
    vi.advanceTimersByTime(LIT_HOLD_MS - 20);

    expect(kit.pieces.hihat.lit).toBe(true);
    vi.advanceTimersByTime(20);
    expect(kit.pieces.hihat.lit).toBe(false);
    kit.dispose();
  });

  // Task goal (4): open and closed hi-hat are different states of one piece.
  it('shows the state of the latest hit on a piece', () => {
    const kit = createKitLights();

    kit.hit(lightsOf([42]));
    expect(kit.pieces.hihat).toEqual({ lit: true, state: 'closed' });
    kit.hit(lightsOf([46]));
    expect(kit.pieces.hihat).toEqual({ lit: true, state: 'open' });
    kit.dispose();
  });

  // Task goal (5): a note with no piece lights an entry with its name that stays on the strip.
  it('adds a named entry for a note the kit has no piece for, and keeps it after the glow ends', () => {
    const kit = createKitLights();

    kit.hit(lightsOf([58]));
    expect(kit.others.value).toEqual([{ name: 'Vibraslap', lit: true }]);

    vi.advanceTimersByTime(LIT_HOLD_MS);
    expect(kit.others.value).toEqual([{ name: 'Vibraslap', lit: false }]);

    kit.hit(lightsOf([58, 69]));
    expect(kit.others.value.map((other) => [other.name, other.lit])).toEqual([
      ['Vibraslap', true],
      ['Cabasa', true],
    ]);
    kit.dispose();
  });

  // Asked for: full coverage of what a tab can name. A track of hand percussion plays more sounds
  // than the six the strip once kept, and each keeps its entry.
  it('keeps an entry for every sound the track plays, however many', () => {
    const kit = createKitLights();
    // General MIDI's bongos, congas, timbales and agogos.
    const keys = [60, 61, 62, 63, 64, 65, 66, 67, 68];

    for (const key of keys) kit.hit(lightsOf([key]));

    expect(kit.others.value.map((other) => other.name)).toEqual([
      ...['High bongo', 'Low bongo', 'Mute high conga', 'Open high conga', 'Low conga'],
      ...['High timbale', 'Low timbale', 'High agogo', 'Low agogo'],
    ]);
    kit.dispose();
  });

  // Task goal (6): when the selected track changes, the lights of the old track are gone.
  it('turns every light off and clears the strip when the kit is pointed at another track', () => {
    const kit = createKitLights();
    kit.hit(lightsOf([35, 58]));

    kit.reset();

    expect(kit.pieces.kick).toEqual({ lit: false, state: 'hit' });
    expect(kit.others.value).toEqual([]);
    vi.advanceTimersByTime(LIT_HOLD_MS * 2);
    expect(kit.pieces.kick.lit).toBe(false);
    kit.dispose();
  });

  // Asked for: every sound a tab names shows on the kit. The sounds of the followed track with no
  // piece are listed before they are heard, and a hit lights the listed entry instead of adding one.
  it('lists the sounds of the track it is pointed at, unlit, and lights each in its place', () => {
    const kit = createKitLights();

    kit.reset(['Cabasa', 'Vibraslap']);
    expect(kit.others.value).toEqual([
      { name: 'Cabasa', lit: false },
      { name: 'Vibraslap', lit: false },
    ]);

    kit.hit(lightsOf([58]));
    expect(kit.others.value).toEqual([
      { name: 'Cabasa', lit: false },
      { name: 'Vibraslap', lit: true },
    ]);
    kit.dispose();
  });
});
