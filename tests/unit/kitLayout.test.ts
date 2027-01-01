import { describe, expect, it } from 'vitest';
import { lightsOfTrack } from '../../src/kit/drumHits';
import { FLOOR, KICK_RISE, KIT_ASPECT, layoutKit, type KitLayout, type Point } from '../../src/kit/kitLayout';
import { STANDARD_KIT, planKit } from '../../src/kit/kitPlan';
import { lightForNoteKey, type PieceId } from '../../src/kit/mapping';
import { articulationNames } from '../../src/player/tracks';
import { loadFixture } from './fixtures';

const bigKitTrack = loadFixture('big-kit.gp').tracks[0];
const BIG_KIT = planKit(lightsOfTrack(bigKitTrack, articulationNames(bigKitTrack)));
const layoutOfKeys = (keys: number[]): KitLayout => layoutKit(planKit(keys.map((key) => lightForNoteKey(key))).pieces);

// Kits of each shape the layout tells apart, by the General MIDI keys their tracks play: 35 and 36
// the kicks, 50, 48, 47 and 45 the rack toms, 43 and 41 the floor toms, 49 and 57 the crashes, 52 the
// china, 55 the splash, 56 the cowbell and 54 the tambourine.
const KITS: ReadonlyArray<readonly [name: string, layout: KitLayout]> = [
  ['the standard kit', layoutKit(STANDARD_KIT.pieces)],
  ['the big kit sample', layoutKit(BIG_KIT.pieces)],
  ['one kick under four toms, with splash, cowbell and tambourine', layoutOfKeys([36, 50, 48, 47, 45, 43, 55, 56, 54])],
  ['two kicks under two toms, with splash and cowbell', layoutOfKeys([35, 36, 48, 47, 41, 55, 56])],
  ['two kicks under three toms, with both crashes and a china', layoutOfKeys([35, 36, 50, 48, 45, 43, 41, 49, 57, 52])],
];

const onFloor = (foot: Point): boolean => foot.y >= FLOOR - 20 && foot.y <= FLOOR;
/** Whether the point is on the shell of a kick, which shows above its batter head. */
const onKick = (layout: KitLayout, foot: Point): boolean =>
  layout.kicks.some((kick) => Math.abs(foot.x - kick.cx) <= kick.r && foot.y >= kick.cy - kick.r - KICK_RISE && foot.y <= kick.cy);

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
  // The cowbell's body is 44 wide and 43 high round its place; the tambourine's frame 68 wide and 23 high.
  const { cowbell, tambourine } = layout;
  const small = [
    ...(cowbell ? [{ id: 'cowbell', left: cowbell.x - 22, right: cowbell.x + 22, top: cowbell.y - 24, bottom: cowbell.y + 19 }] : []),
    ...(tambourine ? [{ id: 'tambourine', left: tambourine.x - 34, right: tambourine.x + 34, top: tambourine.y - 13, bottom: tambourine.y + 10 }] : []),
  ];
  return [...drums, ...kicks, ...cymbals, hat, ...small];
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

  it.each(KITS)("keeps every piece of %s inside the drawing's box, so none is cut off", (_name, layout) => {
    const { x, y, width, height } = layout.viewBox;
    const outside = boxesOf(layout).filter((box) => box.left < x || box.right > x + width || box.top < y || box.bottom > y + height);

    expect(outside.map((box) => box.id)).toEqual([]);
  });

  // Review finding: between two kicks the splash's stand ended in the air above the snare.
  it.each(KITS)('stands every cymbal of %s on the floor or on the shell of a kick', (_name, layout) => {
    const inTheAir = layout.cymbals.filter((cymbal) => !onFloor(cymbal.foot) && !onKick(layout, cymbal.foot));

    expect(inTheAir.map((cymbal) => cymbal.id)).toEqual([]);
  });

  it('stands the splash on the shell of one kick, and on the floor between two', () => {
    const splashOf = (layout: KitLayout) => layout.cymbals.find((cymbal) => cymbal.id === 'splash')!;
    const overOneKick = layoutOfKeys([36, 55]);
    const betweenTwoKicks = layoutOfKeys([35, 36, 55]);

    expect(onKick(overOneKick, splashOf(overOneKick).foot)).toBe(true);
    expect(onFloor(splashOf(betweenTwoKicks).foot)).toBe(true);
  });

  // Review finding: nothing visible held the rack toms up.
  it.each(KITS)('holds every rack tom of %s up from the shell of a kick or from the floor', (_name, layout) => {
    expect(layout.tomMounts.map((mount) => mount.id).sort()).toEqual(layout.rackToms.map((tom) => tom.id).sort());
    for (const mount of layout.tomMounts) {
      const tom = layout.rackToms.find((each) => each.id === mount.id)!;
      expect(mount.onFloor ? onFloor(mount.foot) : onKick(layout, mount.foot), mount.id).toBe(true);
      // The holder comes up from below the tom's head; a tom low over its kick hides it.
      expect(mount.foot.y, mount.id).toBeGreaterThan(tom.cy);
    }
  });

  it('hangs two toms over a kick from one post between them, and gives a tom out past the kick a stand of its own', () => {
    const standingOf = (layout: KitLayout) => Object.fromEntries(layout.tomMounts.map((mount) => [mount.id, mount.onFloor]));
    const postsOf = (layout: KitLayout) => new Set(layout.tomMounts.map((mount) => mount.foot.x)).size;
    const standard = layoutKit(STANDARD_KIT.pieces);
    const fourOverOneKick = layoutOfKeys([36, 50, 48, 47, 45]);
    const big = layoutKit(BIG_KIT.pieces);

    expect(standingOf(standard)).toEqual({ tomHighMid: false, tomLowMid: false });
    expect(postsOf(standard)).toBe(1);
    expect(standingOf(fourOverOneKick)).toEqual({ tomHigh: true, tomHighMid: false, tomLowMid: false, tomLow: true });
    // The big kit's four toms hang in pairs, one pair over each kick.
    expect(standingOf(big)).toEqual({ tomHigh: false, tomHighMid: false, tomLowMid: false, tomLow: false });
    expect(postsOf(big)).toBe(2);
  });

  // Review finding: the kick was drawn no wider than a floor tom.
  it.each(KITS)('draws the kick of %s wider than its floor toms, and those wider than the snare', (_name, layout) => {
    const kick = Math.min(...layout.kicks.map((each) => each.r));
    const floorToms = layout.floorToms.map((tom) => tom.rx);

    expect(kick).toBeGreaterThan(Math.max(...floorToms));
    expect(Math.min(...floorToms)).toBeGreaterThan(layout.snare.rx);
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
