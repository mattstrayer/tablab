import { describe, expect, it } from 'vitest';
import { lightsOfTrack } from '../../src/kit/drumHits';
import { FLOOR, KIT_ASPECT, layoutKit, type KitLayout } from '../../src/kit/kitLayout';
import { STANDARD_KIT, planKit } from '../../src/kit/kitPlan';
import { lightForNoteKey, type PieceId } from '../../src/kit/mapping';
import { articulationNames } from '../../src/player/tracks';
import { loadFixture } from './fixtures';

const bigKitTrack = loadFixture('big-kit.gp').tracks[0];
const BIG_KIT = planKit(lightsOfTrack(bigKitTrack, articulationNames(bigKitTrack)));
const layoutOfKeys = (keys: number[]): KitLayout => layoutKit(planKit(keys.map((key) => lightForNoteKey(key))).pieces);

interface Box {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The box round each drawn piece, worked out from where the layout puts it. */
function boxesOf(layout: KitLayout): Box[] {
  const drums = [...layout.rackToms, ...layout.floorToms, layout.snare].map((drum) => ({
    id: drum.id,
    left: drum.cx - drum.rx,
    right: drum.cx + drum.rx,
    top: drum.cy - drum.ry,
    bottom: drum.cy + drum.depth + drum.ry,
  }));
  const kicks = layout.kicks.map((kick) => ({ id: kick.id, left: kick.cx - kick.r, right: kick.cx + kick.r, top: kick.cy - kick.r, bottom: kick.cy + kick.r }));
  const cymbals = layout.cymbals.map((cymbal) => {
    const lean = (cymbal.tilt * Math.PI) / 180;
    const halfWidth = Math.hypot(cymbal.rx * Math.cos(lean), cymbal.ry * Math.sin(lean));
    const halfHeight = Math.hypot(cymbal.rx * Math.sin(lean), cymbal.ry * Math.cos(lean));
    return { id: cymbal.id, left: cymbal.cx - halfWidth, right: cymbal.cx + halfWidth, top: cymbal.cy - halfHeight, bottom: cymbal.cy + halfHeight };
  });
  const { hihat } = layout;
  const hat = { id: 'hihat', left: hihat.cx - hihat.rx, right: hihat.cx + hihat.rx, top: hihat.cy - hihat.ry, bottom: FLOOR };
  return [...drums, ...kicks, ...cymbals, hat];
}

// Asked for: a kit that covers larger kits, drawn as a drum kit looks.
describe('where the pieces of a kit are drawn', () => {
  it('places each piece of the plan once, for the standard kit and for the big kit', () => {
    for (const plan of [STANDARD_KIT, BIG_KIT]) {
      const layout = layoutKit(plan.pieces);
      const placed: PieceId[] = [
        ...layout.kicks.map((kick) => kick.id),
        layout.snare.id,
        'hihat',
        ...layout.rackToms.map((tom) => tom.id),
        ...layout.floorToms.map((tom) => tom.id),
        ...layout.cymbals.map((cymbal) => cymbal.id),
        ...(layout.cowbell ? (['cowbell'] as const) : []),
        ...(layout.tambourine ? (['tambourine'] as const) : []),
      ];

      expect([...placed].sort()).toEqual([...plan.pieces].sort());
    }
  });

  it("keeps every piece inside the drawing's box, so none is cut off", () => {
    for (const plan of [STANDARD_KIT, BIG_KIT]) {
      const layout = layoutKit(plan.pieces);
      const { x, y, width, height } = layout.viewBox;
      const outside = boxesOf(layout).filter((box) => box.left < x || box.right > x + width || box.top < y || box.bottom > y + height);

      expect(outside.map((box) => box.id)).toEqual([]);
    }
  });

  it('sets the kit up as its drummer sees it: hi-hat on the left, rack toms high to low from the left, floor toms and ride on the right', () => {
    const layout = layoutKit(BIG_KIT.pieces);
    const ride = layout.cymbals.find((cymbal) => cymbal.id === 'ride')!;

    expect(layout.hihat.cx).toBeLessThan(layout.snare.cx);
    expect(layout.rackToms.map((tom) => tom.id)).toEqual(['tomHigh', 'tomHighMid', 'tomLowMid', 'tomLow']);
    expect(layout.rackToms.map((tom) => tom.cx)).toEqual([...layout.rackToms.map((tom) => tom.cx)].sort((a, b) => a - b));
    expect(layout.floorToms.map((tom) => tom.id)).toEqual(['floorHigh', 'floorLow']);
    expect(layout.floorToms[0].cx).toBeGreaterThan(Math.max(...layout.kicks.map((kick) => kick.cx)));
    expect(layout.floorToms[1].cx).toBeGreaterThan(layout.floorToms[0].cx);
    expect(ride.cx).toBeGreaterThan(layout.floorToms[0].cx);
  });

  it('draws a lower drum wider than the one above it', () => {
    const layout = layoutKit(BIG_KIT.pieces);
    const widths = [...layout.rackToms, ...layout.floorToms].map((tom) => tom.rx);

    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(new Set(widths).size).toBe(6);
  });

  // General MIDI's toms, highest first: 50, 48, 47, 45.
  it.each([
    ['two', [48, 47]],
    ['three', [50, 48, 45]],
    ['four', [50, 48, 47, 45]],
  ])('keeps the heads of %s rack toms apart', (_count, keys) => {
    const toms = layoutOfKeys(keys).rackToms;

    expect(toms).toHaveLength(keys.length);
    for (let i = 1; i < toms.length; i++) {
      expect(toms[i].cx - toms[i - 1].cx).toBeGreaterThanOrEqual(toms[i].rx + toms[i - 1].rx);
    }
  });

  it('keeps the ride clear of the lowest rack tom, also with four toms over one kick', () => {
    for (const keys of [[48, 47], [50, 48, 45], [50, 48, 47, 45]]) {
      const layout = layoutOfKeys(keys);
      const boxes = boxesOf(layout);
      const ride = boxes.find((box) => box.id === 'ride')!;
      const lowestTom = boxes.find((box) => box.id === layout.rackToms.at(-1)!.id)!;

      expect(ride.left).toBeGreaterThanOrEqual(lowestTom.right);
    }
  });

  it('widens the box for a larger kit instead of drawing it smaller', () => {
    const standard = layoutKit(STANDARD_KIT.pieces).viewBox;
    const big = layoutKit(BIG_KIT.pieces).viewBox;

    expect(standard.width / standard.height).toBeCloseTo(KIT_ASPECT, 2);
    expect(big.width / big.height).toBeGreaterThan(KIT_ASPECT * 1.1);
    expect(big.width).toBeGreaterThan(standard.width);
    // Its pieces are spread sideways, so at the same height on screen each is drawn as large as before.
    expect(big.height / standard.height).toBeCloseTo(1, 1);
  });
});
