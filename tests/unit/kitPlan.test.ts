import { describe, expect, it } from 'vitest';
import { lightsOfTrack } from '../../src/kit/drumHits';
import { planKit, type KitPlan } from '../../src/kit/kitPlan';
import { lightForNoteKey } from '../../src/kit/mapping';
import { articulationNames } from '../../src/player/tracks';
import { loadFixture } from './fixtures';

const planOf = (fixture: string, trackIndex = 0): KitPlan => {
  const track = loadFixture(fixture).tracks[trackIndex];
  return planKit(lightsOfTrack(track, articulationNames(track)));
};
const planOfKeys = (keys: number[]): KitPlan => planKit(keys.map((key) => lightForNoteKey(key)));
const codesOf = (plan: KitPlan): string[] => plan.pieces.map((id) => plan.labels.get(id)!.code);
const namesOf = (plan: KitPlan): string[] => plan.pieces.map((id) => plan.labels.get(id)!.name);

// Asked for: a kit that accounts for the extra drums and cymbals of larger kits. The kit drawn is the
// one the followed track plays: a standard kit at the least, and more only where the track plays more.
describe('the kit drawn for a track', () => {
  it('is a five-piece kit with hi-hat, crash and ride for a track that plays only kick and snare', () => {
    const plan = planOfKeys([35, 38]);

    expect(plan.pieces).toEqual(['kick', 'snare', 'hihat', 'tomHighMid', 'tomLowMid', 'floorHigh', 'crash1', 'ride']);
    expect(codesOf(plan)).toEqual(['BD', 'SD', 'HH', 'T1', 'T2', 'FT', 'CC', 'RD']);
    expect(plan.others).toEqual([]);
  });

  it('has every piece of the big kit sample, numbered within its kind, and the sounds it has no piece for in the order they are played', () => {
    const plan = planOf('big-kit.gp');

    expect(plan.pieces).toEqual([
      ...['kick', 'kick2', 'snare', 'hihat', 'tomHigh', 'tomHighMid', 'tomLowMid', 'tomLow', 'floorHigh', 'floorLow'],
      ...['crash1', 'crash2', 'ride', 'ride2', 'china', 'splash', 'cowbell', 'tambourine'],
    ]);
    expect(codesOf(plan)).toEqual([
      ...['B1', 'B2', 'SD', 'HH', 'T1', 'T2', 'T3', 'T4', 'F1', 'F2'],
      ...['C1', 'C2', 'R1', 'R2', 'CH', 'SP', 'CB', 'TB'],
    ]);
    expect(plan.others).toEqual(['Cabasa', 'Hand clap', 'Triangle', 'Claves', 'High conga', 'Low conga', 'Vibraslap', 'High wood block']);
  });

  // alphaTab's Drums.gp5 sample plays General MIDI's low-mid and low toms and both floor toms.
  it('numbers the toms by the ones drawn, as a drummer counts their own', () => {
    const plan = planOf('Drums.gp5');

    expect(plan.pieces).toEqual(['kick', 'snare', 'hihat', 'tomLowMid', 'tomLow', 'floorHigh', 'floorLow', 'crash1', 'crash2', 'ride', 'china']);
    expect(codesOf(plan)).toEqual(['BD', 'SD', 'HH', 'T1', 'T2', 'F1', 'F2', 'C1', 'C2', 'RD', 'CH']);
    expect(namesOf(plan).slice(3, 7)).toEqual(['High tom', 'Mid tom', 'Floor tom, high', 'Floor tom, low']);
  });

  it('names three rack toms high, mid and low, and four high, high-mid, low-mid and low', () => {
    const three = planOfKeys([50, 48, 45]);
    const four = planOfKeys([50, 48, 47, 45]);

    expect(three.pieces.slice(3, 6)).toEqual(['tomHigh', 'tomHighMid', 'tomLow']);
    expect(namesOf(three).slice(3, 6)).toEqual(['High tom', 'Mid tom', 'Low tom']);
    expect(codesOf(four).slice(3, 7)).toEqual(['T1', 'T2', 'T3', 'T4']);
    expect(namesOf(four).slice(3, 7)).toEqual(['High tom', 'High-mid tom', 'Low-mid tom', 'Low tom']);
  });

  // The MusicXML sample plays its bass drum on General MIDI's key 36 and no note on key 35.
  it('has one kick, called the kick, for a track that plays one bass drum on either key', () => {
    const plan = planOf('drum-groove.musicxml');

    expect(plan.pieces.filter((id) => id === 'kick' || id === 'kick2')).toEqual(['kick2']);
    expect(plan.labels.get('kick2')).toEqual({ code: 'BD', name: 'Kick' });
  });

  // Big kit sounds: the second ride stands on the left, where the recorded kits play it, so a track whose only ride
  // is Ride Cymbal 2 has the first ride, over the floor tom, as its one ride.
  it('has the second ride alone as the ride when the track plays no other', () => {
    const plan = planOf('ride-cymbal-2-groove.gp');

    expect(plan.pieces.filter((id) => id === 'ride' || id === 'ride2')).toEqual(['ride']);
    expect(plan.labels.get('ride')).toEqual({ code: 'RD', name: 'Ride' });
  });

  it("lists a hand percussion track's sound with a standard kit behind it", () => {
    const plan = planOf('Percussion.gp', 1);

    expect(plan.others).toEqual(['Left maraca', 'Right maraca']);
    expect(codesOf(plan)).toEqual(['BD', 'SD', 'HH', 'T1', 'T2', 'FT', 'CC', 'RD']);
  });
});
