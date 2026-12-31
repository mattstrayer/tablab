import { describe, expect, it } from 'vitest';
import { importer } from '@coderline/alphatab';
import { articulationNames, defaultTrackIndex, trackChoices } from '../../src/player/tracks';
import { loadFixture } from './fixtures';

// Task goal (2): the first percussion track is shown by default; the picker lists the others.
describe('choosing the drum track', () => {
  it('picks the drums when they are the only track', () => {
    expect(defaultTrackIndex(loadFixture('demo-groove.gp').tracks)).toBe(0);
  });

  it('picks the drums when a guitar track comes first', () => {
    const score = loadFixture('guitar-and-drums.gp');

    expect(defaultTrackIndex(score.tracks)).toBe(1);
    expect(trackChoices(score.tracks)).toEqual([
      { index: 0, label: 'Guitar', isPercussion: false },
      { index: 1, label: 'Drums', isPercussion: true },
    ]);
  });

  it('picks the drum part of a MusicXML file', () => {
    const score = loadFixture('drum-groove.musicxml');

    expect(defaultTrackIndex(score.tracks)).toBe(0);
    expect(score.title).toBe('Kitlight MusicXML sample');
  });

  it('falls back to the first track when the file has no drums', () => {
    const score = importer.ScoreLoader.loadAlphaTex(`
      \\track ("Guitar" "gt")
      \\staff {score tabs}
      \\tuning (e4 b3 g3 d3 a2 e2)
      :4 0.6 3.6 5.6 3.6 |
      \\track ("Bass" "bs")
      \\staff {score tabs}
      \\tuning (g2 d2 a1 e1)
      :4 0.4 3.4 5.4 3.4 |
    `);

    expect(defaultTrackIndex(score.tracks)).toBe(0);
  });

  it('marks a percussion track whose name does not say drums', () => {
    const choices = trackChoices([{ index: 0, name: 'Kit', staves: [{ isPercussion: true }] }]);

    expect(choices[0].label).toBe('Kit (drums)');
  });

  it('names a track that has no name by its position', () => {
    const choices = trackChoices([{ index: 0, name: '  ', staves: [{ isPercussion: false }] }]);

    expect(choices[0].label).toBe('Track 1');
  });
});

// Task goal (5): a drum note the kit cannot draw keeps the name its file gives it.
describe('the names a file gives its drum notes', () => {
  it('lists the first articulation of each output MIDI number in alphaTab\'s Percussion.gp sample', () => {
    const names = articulationNames(loadFixture('Percussion.gp').tracks[0]);

    expect(names.get(38)).toBe('Snare (hit)');
    expect(names.get(56)).toBe('Cowbell low (hit)');
  });
});
