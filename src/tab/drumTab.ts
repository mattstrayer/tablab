import { model } from '@coderline/alphatab';
import { articulationLight } from '../kit/drumHits';
import { lightForNoteKey, type PieceId } from '../kit/mapping';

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
  /** A piece of the kit, `hihatPedal`, or `other:<key>` for a sound the kit has no piece for. */
  id: string;
  /** The short name drum tabs print at the start of the line, such as HH or SD. */
  code: string;
  name: string;
}

/**
 * The letters drum tabs use: x a cymbal or closed hi-hat (also a cross-stick on the snare line),
 * o a drum or an open hi-hat, capitals an accent, g a ghost note, f a flam, b the ride bell.
 */
export type TabMark = 'x' | 'X' | 'o' | 'O' | 'g' | 'f' | 'b' | 'B';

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

// Top to bottom in the order drum tabs list them: cymbals, hi-hat, snare, toms high to low, kick, hi-hat pedal.
const KIT_LINES: ReadonlyArray<{ id: PieceId | typeof PEDAL_LINE; code: string; name: string }> = [
  { id: 'china', code: 'CH', name: 'China' },
  { id: 'splash', code: 'SP', name: 'Splash' },
  { id: 'crash1', code: 'C1', name: 'Crash, left' },
  { id: 'crash2', code: 'C2', name: 'Crash, right' },
  { id: 'ride', code: 'RD', name: 'Ride' },
  { id: 'hihat', code: 'HH', name: 'Hi-hat' },
  { id: 'snare', code: 'SD', name: 'Snare' },
  { id: 'tom1', code: 'T1', name: 'High tom' },
  { id: 'tom2', code: 'T2', name: 'Mid tom' },
  { id: 'tom3', code: 'T3', name: 'Low tom' },
  { id: 'floor', code: 'FT', name: 'Floor tom' },
  { id: 'kick', code: 'BD', name: 'Kick' },
  { id: PEDAL_LINE, code: 'HF', name: 'Hi-hat pedal' },
];

const CYMBALS: ReadonlySet<string> = new Set(['china', 'splash', 'crash1', 'crash2', 'ride', 'hihat']);

export interface NoteLike {
  /** The MIDI key alphaTab plays for the note; for a drum note, its articulation's output MIDI number. */
  realValue: number;
  isGhost: boolean;
  accentuated: model.AccentuationType;
  isTieDestination: boolean;
  getPercussionArticulation(): Parameters<typeof articulationLight>[0] | null;
}

export interface TrackForTab {
  staves: ReadonlyArray<{
    isPercussion: boolean;
    bars: ReadonlyArray<{
      voices: ReadonlyArray<{
        beats: ReadonlyArray<{ playbackStart: number; graceType: model.GraceType; notes: ReadonlyArray<NoteLike> }>;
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

/**
 * Where a note goes in the tab and the letter it gets, from the same mapping that lights the kit:
 * the stroke its notation marks where its key would read another (`articulationLight`), else its key.
 */
function strokeOf(note: NoteLike, fileNames: ReadonlyMap<number, string>): Stroke {
  const articulation = note.getPercussionArticulation();
  const light = (articulation && articulationLight(articulation)) ?? lightForNoteKey(note.realValue, fileNames);
  const accent = note.accentuated === model.AccentuationType.Normal || note.accentuated === model.AccentuationType.Heavy;
  if (light.kind === 'other') return { lineId: `other:${light.key}`, mark: accent ? 'X' : 'x', otherName: light.name };
  const { piece, state } = light;
  if (state === 'pedal') return { lineId: PEDAL_LINE, mark: 'x' };
  if (state === 'crossStick') return { lineId: piece, mark: 'x' };
  if (state === 'bell') return { lineId: piece, mark: accent ? 'B' : 'b' };
  if (state === 'open') return { lineId: piece, mark: accent ? 'O' : 'o' };
  if (CYMBALS.has(piece)) return { lineId: piece, mark: accent ? 'X' : 'x' };
  if (note.isGhost) return { lineId: piece, mark: 'g' };
  return { lineId: piece, mark: accent ? 'O' : 'o' };
}

/**
 * Builds the drum tab of a percussion track. `fileNames` names the file's own articulations by
 * note key, as the kit's "other" strip does, for sounds General MIDI does not name.
 */
export function drumTabOf(
  track: TrackForTab,
  masterBars: ReadonlyArray<MasterBarForTab>,
  fileNames: ReadonlyMap<number, string> = new Map(),
): DrumTab {
  const staves = track.staves.filter((staff) => staff.isPercussion);
  const otherNames = new Map<string, string>();
  const used = new Set<string>();
  const strokesByBar = masterBars.map((masterBar) => {
    const strokes = new Map<number, Stroke[]>();
    for (const staff of staves) {
      for (const voice of staff.bars[masterBar.index]?.voices ?? []) {
        // A grace note is drawn as a flam on the hit it leads into, not as a column of its own.
        const graceLines = new Set<string>();
        for (const beat of voice.beats) {
          const isGrace = beat.graceType !== model.GraceType.None;
          for (const note of beat.notes) {
            // A tied drum note does not sound again.
            if (note.isTieDestination) continue;
            const stroke = strokeOf(note, fileNames);
            if (isGrace) {
              graceLines.add(stroke.lineId);
              continue;
            }
            if (graceLines.has(stroke.lineId) && DRUM_MARKS.has(stroke.mark)) stroke.mark = 'f';
            used.add(stroke.lineId);
            if (stroke.otherName) otherNames.set(stroke.lineId, stroke.otherName);
            const atTick = strokes.get(beat.playbackStart) ?? [];
            if (!atTick.some((other) => other.lineId === stroke.lineId)) atTick.push(stroke);
            strokes.set(beat.playbackStart, atTick);
          }
          if (!isGrace) graceLines.clear();
        }
      }
    }
    return strokes;
  });

  const lines: TabLine[] = KIT_LINES.filter((line) => used.has(line.id)).map((line) => ({ ...line }));
  // Two crashes are told apart as C1 and C2; a track with one calls it CC, as most tabs do.
  const crashes = lines.filter((line) => line.id === 'crash1' || line.id === 'crash2');
  if (crashes.length === 1) crashes[0].code = 'CC';
  for (const [id, name] of [...otherNames].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))) {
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
