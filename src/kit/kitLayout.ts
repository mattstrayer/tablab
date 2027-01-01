import type { PieceId } from './mapping';

// Where each piece of a kit is drawn. The kit is seen as its drummer sees it, from behind and a
// little above: hi-hat on the left, the snare and floor toms nearest, the kick's batter head facing
// the viewer with the rack toms over it, and the cymbals on top. x runs right from the middle of the
// kit and y down, in the units of the drawing's view box.

/** A drum seen from above its batter head: the head's ellipse and the height of shell below it. */
export interface DrumPlace {
  id: PieceId;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  depth: number;
}

/** A kick drum, whose batter head faces the viewer. */
export interface KickPlace {
  id: PieceId;
  cx: number;
  cy: number;
  r: number;
}

export type CymbalLook = 'crash' | 'splash' | 'china' | 'ride';

export interface CymbalPlace {
  id: PieceId;
  look: CymbalLook;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Degrees the cymbal leans, clockwise. */
  tilt: number;
  /** Where its stand meets the floor, or the drum it is mounted on. */
  foot: { x: number; y: number };
}

export interface HiHatPlace {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface KitLayout {
  viewBox: { x: number; y: number; width: number; height: number };
  kicks: KickPlace[];
  rackToms: DrumPlace[];
  floorToms: DrumPlace[];
  snare: DrumPlace;
  hihat: HiHatPlace;
  cymbals: CymbalPlace[];
  /** The cowbell, with where its post is clamped to a kick's hoop. */
  cowbell: (Point & { clamp: Point }) | null;
  /** The tambourine, on the hi-hat's rod. */
  tambourine: Point | null;
}

/** The kit's box is at least this wide for its height; a kit with more pieces than fit is wider. */
export const KIT_ASPECT = 900 / 456;

/** The y of the floor the stands and legs rest on. */
export const FLOOR = 492;

const RACK_TOM_IDS: readonly PieceId[] = ['tomHigh', 'tomHighMid', 'tomLowMid', 'tomLow'];
const FLOOR_TOM_IDS: readonly PieceId[] = ['floorHigh', 'floorLow'];

// Rack toms by how many are drawn, highest first: where each head sits and how wide it is. They
// grow from high to low, as the drums do.
const RACK_TOMS: Readonly<Record<number, ReadonlyArray<readonly [x: number, y: number, rx: number]>>> = {
  1: [[-46, 186, 64]],
  2: [
    [-80, 184, 60],
    [80, 184, 66],
  ],
  3: [
    [-152, 200, 56],
    [0, 176, 61],
    [152, 200, 66],
  ],
  4: [
    [-236, 212, 52],
    [-80, 178, 57],
    [80, 178, 62],
    [236, 212, 67],
  ],
};

const MARGIN = 12;

/** Room above a cymbal for the name of its stroke, such as "choke". */
const LABEL_ROOM = 34;

/** Half the width and height of the box around a leaning ellipse. */
function leaningExtent(rx: number, ry: number, tilt: number): { halfWidth: number; halfHeight: number } {
  const angle = (tilt * Math.PI) / 180;
  return {
    halfWidth: Math.hypot(rx * Math.cos(angle), ry * Math.sin(angle)),
    halfHeight: Math.hypot(rx * Math.sin(angle), ry * Math.cos(angle)),
  };
}

/** Lays out the pieces of a kit, each family spread by how many of it are drawn. */
export function layoutKit(pieces: readonly PieceId[]): KitLayout {
  const drawn = new Set(pieces);
  const twoKicks = drawn.has('kick') && drawn.has('kick2');
  const kicks: KickPlace[] = twoKicks
    ? [
        { id: 'kick', cx: -126, cy: 350, r: 96 },
        { id: 'kick2', cx: 126, cy: 350, r: 96 },
      ]
    : [{ id: drawn.has('kick2') ? 'kick2' : 'kick', cx: 0, cy: 354, r: 100 }];

  const rackIds = RACK_TOM_IDS.filter((id) => drawn.has(id));
  const rackToms: DrumPlace[] = (RACK_TOMS[rackIds.length] ?? []).map(([x, y, rx], index) => ({
    id: rackIds[index],
    // Two toms over two kicks sit one on each.
    cx: twoKicks && rackIds.length === 2 ? Math.sign(x) * 120 : x,
    cy: y,
    rx,
    ry: Math.round(rx * 0.56),
    depth: Math.round(rx * 0.66),
  }));
  const rackLeft = Math.min(-100, ...rackToms.map((tom) => tom.cx - tom.rx));
  const rackRight = Math.max(100, ...rackToms.map((tom) => tom.cx + tom.rx));

  // With one kick the snare is beside it; with two it is between them, in front.
  const snare: DrumPlace = { id: 'snare', cx: twoKicks ? 0 : -198, cy: twoKicks ? 404 : 376, rx: twoKicks ? 80 : 88, ry: twoKicks ? 33 : 36, depth: twoKicks ? 36 : 40 };

  const hihat: HiHatPlace = { cx: Math.min(twoKicks ? -304 : -332, rackLeft - 92), cy: 270, rx: 76, ry: 19 };

  const floorIds = FLOOR_TOM_IDS.filter((id) => drawn.has(id));
  // Four rack toms over one kick reach out to where a floor tom stands, which then moves out from under them.
  const floorX = twoKicks ? 336 : Math.max(216, rackRight - 20);
  // A shell ends above the floor its legs stand on.
  const floorToms: DrumPlace[] =
    floorIds.length === 2
      ? [
          { id: floorIds[0], cx: floorX - 6, cy: 338, rx: 86, ry: 34, depth: 80 },
          { id: floorIds[1], cx: floorX + 160, cy: 352, rx: 96, ry: 38, depth: 86 },
        ]
      : floorIds.map((id) => ({ id, cx: floorX, cy: 348, rx: 94, ry: 38, depth: 88 }));

  const cymbals: CymbalPlace[] = [];
  const crashes = (['crash1', 'crash2'] as const).filter((id) => drawn.has(id));
  const leftCrashX = Math.min(-214, rackLeft + 34);
  const rightCrashX = Math.max(214, rackRight - 34);
  if (crashes.length > 0) {
    cymbals.push({ id: crashes[0], look: 'crash', cx: leftCrashX, cy: 100, rx: 104, ry: 27, tilt: -9, foot: { x: leftCrashX - 34, y: FLOOR - 14 } });
  }
  // To the right of the toms: the second crash, then the china further out.
  let rightX = rightCrashX;
  if (crashes.length === 2) {
    cymbals.push({ id: crashes[1], look: 'crash', cx: rightX, cy: 96, rx: 100, ry: 26, tilt: 8, foot: { x: rightX + 26, y: FLOOR - 16 } });
    rightX += 188;
  }
  if (drawn.has('china')) {
    cymbals.push({ id: 'china', look: 'china', cx: rightX, cy: rightX === rightCrashX ? 100 : 112, rx: 84, ry: 24, tilt: 12, foot: { x: rightX + 30, y: FLOOR - 18 } });
  }
  if (drawn.has('splash')) {
    cymbals.push({ id: 'splash', look: 'splash', cx: 0, cy: 82, rx: 50, ry: 13, tilt: -2, foot: { x: twoKicks ? -30 : 0, y: 262 } });
  }
  // The ride hangs over the floor toms; a second ride goes up on the left, past the hi-hat.
  const rideX = Math.max(floorX + 118, rackRight + 112);
  if (drawn.has('ride')) {
    cymbals.push({ id: 'ride', look: 'ride', cx: rideX, cy: 214, rx: 112, ry: 33, tilt: 7, foot: { x: rideX + 42, y: FLOOR - 8 } });
  }
  if (drawn.has('ride2')) {
    // Up and out on the left it clears the hi-hat and the name of the hi-hat's stroke above it.
    cymbals.push(
      drawn.has('ride')
        ? { id: 'ride2', look: 'ride', cx: hihat.cx - 118, cy: 134, rx: 102, ry: 30, tilt: -9, foot: { x: hihat.cx - 148, y: FLOOR - 8 } }
        : { id: 'ride2', look: 'ride', cx: rideX, cy: 214, rx: 112, ry: 33, tilt: 7, foot: { x: rideX + 42, y: FLOOR - 8 } },
    );
  }

  const cowbell = drawn.has('cowbell')
    ? twoKicks
      ? { x: 0, y: 268, clamp: { x: 34, y: 306 } }
      : { x: 0, y: 256, clamp: { x: 0, y: 262 } }
    : null;
  const tambourine = drawn.has('tambourine') ? { x: hihat.cx, y: hihat.cy - 66 } : null;

  let left = Math.min(hihat.cx - hihat.rx, snare.cx - snare.rx);
  let right = Math.max(...kicks.map((kick) => kick.cx + kick.r), ...floorToms.map((tom) => tom.cx + tom.rx));
  // The hi-hat's "open" label, or the tambourine above it, is the top of a kit with no cymbal higher.
  let top = hihat.cy - (tambourine ? 124 : 82);
  for (const cymbal of cymbals) {
    const { halfWidth, halfHeight } = leaningExtent(cymbal.rx, cymbal.ry, cymbal.tilt);
    left = Math.min(left, cymbal.cx - halfWidth);
    right = Math.max(right, cymbal.cx + halfWidth);
    top = Math.min(top, cymbal.cy - halfHeight - LABEL_ROOM);
  }
  const bottom = FLOOR + 14;
  const height = bottom - top + 2 * MARGIN;
  // A narrow kit gets room at its sides; a wide one widens its box, so its pieces are drawn no smaller.
  const width = Math.max(right - left + 2 * MARGIN, height * KIT_ASPECT);
  const viewBox = {
    x: Math.round((left + right - width) / 2),
    y: Math.round(top - MARGIN),
    width: Math.round(width),
    height: Math.round(height),
  };

  return { viewBox, kicks, rackToms, floorToms, snare, hihat, cymbals, cowbell, tambourine };
}
