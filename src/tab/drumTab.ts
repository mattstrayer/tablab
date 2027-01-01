import { model } from '@coderline/alphatab';
import { lightOfNote, lightsOfTrack, playsOneRide, type DrumNote } from '../kit/drumHits';
import { planKit } from '../kit/kitPlan';
import type { PieceId } from '../kit/mapping';

/**
 * A drum tab: one line per piece of the kit the track plays, with each hit marked where it falls
 * in its bar, as drummers write tabs by hand. alphaTab 1.10 draws a percussion staff as notation
 * only, so Kitlight builds this from the score itself.
 */
export interface DrumTab {
  lines: TabLine[];
  bars: TabBar[];
}

export interface TabLine {
  /** A piece of the kit, `hihatPedal`, or `other:<name>` for a sound the kit has no piece for. */
  id: string;
  /** The short name drum tabs print at the start of the line, such as HH or SD. */
  code: string;
  name: string;
}

/**
 * The marks drum tabs use: x a cymbal or closed hi-hat (also a cross-stick on the snare line),
 * o a drum or an open hi-hat, ø a half-open hi-hat, capitals an accent, g a ghost note, f a flam,
 * d a drag, r a roll, z a buzz roll, b a ride's bell, # a choked cymbal and @ a rim shot.
 */
export type TabMark = 'x' | 'X' | 'o' | 'O' | 'ø' | 'g' | 'f' | 'd' | 'r' | 'z' | 'b' | 'B' | '#' | '@';

export interface TabHit {
  /** Index into `DrumTab.lines`. */
  line: number;
  mark: TabMark;
}

/** The hits that start together, `tick` MIDI ticks after the start of their bar. */
export interface TabColumn {
  tick: number;
  hits: TabHit[];
}

export interface TabBar {
  /** Zero-based position of the bar in the score. */
  index: number;
  /** Length of the bar in MIDI ticks. */
  ticks: number;
  /** Beats counted in the bar, from its time signature: 4 in 4/4, 6 in 6/8. */
  beats: number;
  beatTicks: number;
  columns: TabColumn[];
  repeatStart: boolean;
  /** On the last bar of a repeat, how many times it is played; 0 elsewhere. */
  repeatCount: number;
}

/** Where playback is, for the tab's cursor. */
export interface TabCursor {
  /** Zero-based position of the playing bar in the score. */
  barIndex: number;
  /** MIDI ticks since the playing bar began. */
  tick: number;
  /** How many ticks pass per millisecond at the tempo and speed playing now; 0 before playback has a tempo. */
  ticksPerMs: number;
}

/** alphaTab's MIDI resolution: a quarter note lasts 960 ticks (its `MidiUtils.QuarterTime`, which it does not export). */
export const QUARTER_NOTE_TICKS = 960;

const PEDAL_LINE = 'hihatPedal';

// Top to bottom in the order drum tabs list them: cymbals, hi-hat, hand percussion, snare, toms
// high to low, kicks, hi-hat pedal.
const LINE_ORDER: ReadonlyArray<PieceId | typeof PEDAL_LINE> = [
  'china',
  'splash',
  'crash1',
  'crash2',
  'ride',
  'ride2',
  'hihat',
  'tambourine',
  'cowbell',
  'snare',
  'tomHigh',
  'tomHighMid',
  'tomLowMid',
  'tomLow',
  'floorHigh',
  'floorLow',
  'kick',
  'kick2',
  PEDAL_LINE,
];

// The pieces struck on metal, which tabs mark x where a drum gets o.
const METAL: ReadonlySet<PieceId> = new Set(['china', 'splash', 'crash1', 'crash2', 'ride', 'ride2', 'hihat', 'tambourine', 'cowbell']);

export interface NoteLike extends DrumNote {
  isGhost: boolean;
  accentuated: model.AccentuationType;
  isTieDestination: boolean;
}

export interface TrackForTab {
  staves: ReadonlyArray<{
    isPercussion: boolean;
    bars: ReadonlyArray<{
      voices: ReadonlyArray<{
        beats: ReadonlyArray<{
          playbackStart: number;
          graceType: model.GraceType;
          /** The roll written on the beat's stem, which alphaTab calls tremolo picking. */
          tremoloPicking?: { style: model.TremoloPickingStyle };
          notes: ReadonlyArray<NoteLike>;
        }>;
      }>;
    }>;
  }>;
}

export interface MasterBarForTab {
  index: number;
  timeSignatureNumerator: number;
  timeSignatureDenominator: number;
  isRepeatStart: boolean;
  repeatCount: number;
  calculateDuration(): number;
}

interface Stroke {
  lineId: string;
  mark: TabMark;
  /** The name of a sound the kit has no piece for. */
  otherName?: string;
}

const DRUM_MARKS: ReadonlySet<TabMark> = new Set(['o', 'O', 'g']);

/** Where a note goes in the tab and the mark it gets, from the same light the kit shows when it is heard. */
function strokeOf(note: NoteLike, fileNames: ReadonlyMap<number, string>, oneRide: boolean): Stroke {
  const light = lightOfNote(note, fileNames, oneRide);
  const accent = note.accentuated === model.AccentuationType.Normal || note.accentuated === model.AccentuationType.Heavy;
  if (light.kind === 'other') return { lineId: `other:${light.name}`, mark: accent ? 'X' : 'x', otherName: light.name };
  const { piece, state } = light;
  if (state === 'pedal') return { lineId: PEDAL_LINE, mark: 'x' };
  if (state === 'crossStick') return { lineId: piece, mark: 'x' };
  if (state === 'rimShot') return { lineId: piece, mark: '@' };
  if (state === 'choke') return { lineId: piece, mark: '#' };
  if (state === 'bell') return { lineId: piece, mark: accent ? 'B' : 'b' };
  if (state === 'open') return { lineId: piece, mark: accent ? 'O' : 'o' };
  if (state === 'half') return { lineId: piece, mark: 'ø' };
  if (METAL.has(piece)) return { lineId: piece, mark: accent ? 'X' : 'x' };
  if (note.isGhost) return { lineId: piece, mark: 'g' };
  return { lineId: piece, mark: accent ? 'O' : 'o' };
}

/**
 * Builds the drum tab of a percussion track. Each line goes by the names its piece has on the kit
 * drawn for the track, so the line T2 and the drum the kit names for it are numbered the same way.
 * `fileNames` names the file's own articulations by note key, as the kit's "other" strip does, for
 * sounds General MIDI does not name.
 */
export function drumTabOf(
  track: TrackForTab,
  masterBars: ReadonlyArray<MasterBarForTab>,
  fileNames: ReadonlyMap<number, string> = new Map(),
): DrumTab {
  const staves = track.staves.filter((staff) => staff.isPercussion);
  const oneRide = playsOneRide(track);
  const otherNames = new Map<string, string>();
  const used = new Set<string>();
  const strokesByBar = masterBars.map((masterBar) => {
    const strokes = new Map<number, Stroke[]>();
    for (const staff of staves) {
      for (const voice of staff.bars[masterBar.index]?.voices ?? []) {
        // Grace notes are drawn on the hit they lead into, one as a flam and more as a drag, not as
        // columns of their own.
        const graceNotes = new Map<string, number>();
        for (const beat of voice.beats) {
          const isGrace = beat.graceType !== model.GraceType.None;
          for (const note of beat.notes) {
            // A tied drum note does not sound again, and a note with no velocity is never played.
            if (note.isTieDestination || note.playbackVelocity === 0) continue;
            const stroke = strokeOf(note, fileNames, oneRide);
            if (isGrace) {
              graceNotes.set(stroke.lineId, (graceNotes.get(stroke.lineId) ?? 0) + 1);
              continue;
            }
            const leading = graceNotes.get(stroke.lineId) ?? 0;
            if (beat.tremoloPicking) stroke.mark = beat.tremoloPicking.style === model.TremoloPickingStyle.BuzzRoll ? 'z' : 'r';
            else if (leading > 0 && DRUM_MARKS.has(stroke.mark)) stroke.mark = leading > 1 ? 'd' : 'f';
            used.add(stroke.lineId);
            if (stroke.otherName) otherNames.set(stroke.lineId, stroke.otherName);
            const atTick = strokes.get(beat.playbackStart) ?? [];
            if (!atTick.some((other) => other.lineId === stroke.lineId)) atTick.push(stroke);
            strokes.set(beat.playbackStart, atTick);
          }
          if (!isGrace) graceNotes.clear();
        }
      }
    }
    return strokes;
  });

  const { labels } = planKit(lightsOfTrack(track, fileNames));
  const lines: TabLine[] = LINE_ORDER.filter((id) => used.has(id)).map((id) =>
    id === PEDAL_LINE ? { id, code: 'HF', name: 'Hi-hat pedal' } : { id, ...labels.get(id)! },
  );
  for (const [id, name] of [...otherNames].sort(([, a], [, b]) => a.localeCompare(b, 'en', { numeric: true }))) {
    lines.push({ id, code: name, name });
  }
  const lineIndex = new Map(lines.map((line, index) => [line.id, index]));

  const bars = masterBars.map((masterBar, position): TabBar => {
    const beatTicks = (QUARTER_NOTE_TICKS * 4) / masterBar.timeSignatureDenominator;
    const columns = [...strokesByBar[position]]
      .sort(([a], [b]) => a - b)
      .map(([tick, strokes]) => ({
        tick,
        hits: strokes
          .map((stroke) => ({ line: lineIndex.get(stroke.lineId)!, mark: stroke.mark }))
          .sort((a, b) => a.line - b.line),
      }));
    return {
      index: masterBar.index,
      ticks: masterBar.calculateDuration(),
      beats: masterBar.timeSignatureNumerator,
      beatTicks,
      columns,
      repeatStart: masterBar.isRepeatStart,
      repeatCount: masterBar.repeatCount,
    };
  });

  return { lines, bars };
}
