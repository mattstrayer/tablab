import { describe, expect, it } from 'vitest';
import { importer } from '@coderline/alphatab';
import { DEMO_GROOVE_TEX } from '../../src/demo/demoGroove';
import { defaultTrackIndex } from '../../src/player/tracks';

// Task goal (5): a small original demo groove plays when no file is open.
describe('the demo groove', () => {
  const score = importer.ScoreLoader.loadAlphaTex(DEMO_GROOVE_TEX);
  const staff = score.tracks[0].staves[0];

  it('is a four-bar drum track at 92 BPM', () => {
    expect(score.tracks).toHaveLength(1);
    expect(defaultTrackIndex(score.tracks)).toBe(0);
    expect(staff.bars).toHaveLength(4);
    expect(score.tempo).toBe(92);
  });

  it('plays the kick, snare and closed hi-hat of a rock groove', () => {
    const hitMidiKeys = new Set(
      staff.bars.flatMap((bar) =>
        bar.voices[0].beats.flatMap((beat) =>
          beat.notes.map((note) => score.tracks[0].percussionArticulations[note.percussionArticulation].outputMidiNumber),
        ),
      ),
    );

    // General MIDI: 35 acoustic bass drum, 38 acoustic snare, 42 closed hi-hat.
    expect([...hitMidiKeys]).toEqual(expect.arrayContaining([35, 38, 42]));
  });
});
