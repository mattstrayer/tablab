import type { KitLight, PieceId } from './mapping';

/** What a piece goes by: the short name drum tabs print at the start of its line, such as HH or SD, and its full name. */
export interface PieceLabel {
  code: string;
  name: string;
}

/** The kit drawn for one drum track. */
export interface KitPlan {
  /** The pieces drawn, in the order of `PIECE_IDS`: those the track plays and those a drum kit is not seen without. */
  pieces: PieceId[];
  labels: ReadonlyMap<PieceId, PieceLabel>;
  /** The names of the sounds the track plays that the kit has no piece for, in the order it first plays them. */
  others: string[];
}

/**
 * The pieces of one kind, highest or first to lowest or second, with how many of them every kit
 * shows and which are drawn to make that up when the track plays fewer.
 */
interface Family {
  ids: readonly PieceId[];
  atLeast: number;
  fill: readonly PieceId[];
  /** The labels by how many of the family are drawn. */
  labels: Readonly<Record<number, ReadonlyArray<readonly [code: string, name: string]>>>;
}

// A five-piece kit with hi-hat, crash and ride stands behind every track; a larger kit shows only
// when the track plays it. Toms are numbered by the ones drawn, as drummers count their own: a
// track that plays General MIDI's low-mid and low toms has a T1 and a T2.
const FAMILIES: readonly Family[] = [
  {
    ids: ['kick', 'kick2'],
    atLeast: 1,
    fill: ['kick'],
    labels: {
      1: [['BD', 'Kick']],
      2: [
        ['B1', 'Kick, left'],
        ['B2', 'Kick, right'],
      ],
    },
  },
  { ids: ['snare'], atLeast: 1, fill: ['snare'], labels: { 1: [['SD', 'Snare']] } },
  { ids: ['hihat'], atLeast: 1, fill: ['hihat'], labels: { 1: [['HH', 'Hi-hat']] } },
  {
    ids: ['tomHigh', 'tomHighMid', 'tomLowMid', 'tomLow'],
    atLeast: 2,
    fill: ['tomHighMid', 'tomLowMid', 'tomHigh', 'tomLow'],
    labels: {
      2: [
        ['T1', 'High tom'],
        ['T2', 'Mid tom'],
      ],
      3: [
        ['T1', 'High tom'],
        ['T2', 'Mid tom'],
        ['T3', 'Low tom'],
      ],
      4: [
        ['T1', 'High tom'],
        ['T2', 'High-mid tom'],
        ['T3', 'Low-mid tom'],
        ['T4', 'Low tom'],
      ],
    },
  },
  {
    ids: ['floorHigh', 'floorLow'],
    atLeast: 1,
    fill: ['floorHigh'],
    labels: {
      1: [['FT', 'Floor tom']],
      2: [
        ['F1', 'Floor tom, high'],
        ['F2', 'Floor tom, low'],
      ],
    },
  },
  {
    ids: ['crash1', 'crash2'],
    atLeast: 1,
    fill: ['crash1'],
    labels: {
      1: [['CC', 'Crash']],
      2: [
        ['C1', 'Crash, left'],
        ['C2', 'Crash, right'],
      ],
    },
  },
  {
    ids: ['ride', 'ride2'],
    atLeast: 1,
    fill: ['ride'],
    labels: {
      1: [['RD', 'Ride']],
      2: [
        ['R1', 'Ride, right'],
        ['R2', 'Ride, left'],
      ],
    },
  },
  { ids: ['china'], atLeast: 0, fill: [], labels: { 1: [['CH', 'China']] } },
  { ids: ['splash'], atLeast: 0, fill: [], labels: { 1: [['SP', 'Splash']] } },
  { ids: ['cowbell'], atLeast: 0, fill: [], labels: { 1: [['CB', 'Cowbell']] } },
  { ids: ['tambourine'], atLeast: 0, fill: [], labels: { 1: [['TB', 'Tambourine']] } },
];

/** Plans the kit for a track from the lights its notes give. */
export function planKit(lights: Iterable<KitLight>): KitPlan {
  const played = new Set<PieceId>();
  const others: string[] = [];
  for (const light of lights) {
    if (light.kind === 'piece') played.add(light.piece);
    else if (!others.includes(light.name)) others.push(light.name);
  }

  const labels = new Map<PieceId, PieceLabel>();
  for (const family of FAMILIES) {
    const drawn = new Set(family.ids.filter((id) => played.has(id)));
    for (const id of family.fill) {
      if (drawn.size >= family.atLeast) break;
      drawn.add(id);
    }
    const ordered = family.ids.filter((id) => drawn.has(id));
    ordered.forEach((id, rank) => {
      const [code, name] = family.labels[ordered.length][rank];
      labels.set(id, { code, name });
    });
  }
  return { pieces: [...labels.keys()], labels, others };
}

/** The kit shown before a track is followed: the pieces every kit has. */
export const STANDARD_KIT: KitPlan = planKit([]);
