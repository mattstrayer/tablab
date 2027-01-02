/** What the bar slider and the speed readout need of a bar: the parts of alphaTab's `MasterBar` they read. */
export interface MarkedBar {
  section: { marker: string; text: string } | null;
  tempoAutomations: ReadonlyArray<{ ratioPosition: number; value: number }>;
}

/** A section the file names, starting at `bar`, numbered from 1. */
export interface SectionMark {
  bar: number;
  name: string;
}

/**
 * The tempo in quarter notes per minute that is in force as each bar starts, from the file's first tempo and
 * the changes at the bars. A change partway through a bar takes effect for the bars after it.
 */
export function barTempos(score: { tempo: number; masterBars: ReadonlyArray<MarkedBar> }): number[] {
  let current = score.tempo;
  return score.masterBars.map((bar) => {
    const changes = [...bar.tempoAutomations].sort((a, b) => a.ratioPosition - b.ratioPosition);
    const atStart = changes.find((change) => change.ratioPosition <= 0)?.value ?? current;
    if (changes.length > 0) current = changes[changes.length - 1].value;
    return atStart;
  });
}

/** The tempo the player sounds at `bar`, with the playback speed applied, in whole beats per minute. */
export function playingTempo(tempos: ReadonlyArray<number>, bar: number, speedPercent: number): number | null {
  const tempo = tempos[Math.min(Math.max(1, bar), tempos.length) - 1];
  return tempo === undefined || !(tempo > 0) ? null : Math.round((tempo * speedPercent) / 100);
}

/** The bars that start a named section, by the name the file gives: its text, or its marker when it has no text. */
export function sectionMarks(bars: ReadonlyArray<Pick<MarkedBar, 'section'>>): SectionMark[] {
  const marks: SectionMark[] = [];
  bars.forEach((bar, index) => {
    const name = (bar.section?.text ?? '').trim() || (bar.section?.marker ?? '').trim();
    if (name) marks.push({ bar: index + 1, name });
  });
  return marks;
}

/** The section `bar` belongs to: the last one that starts at or before it. */
export function sectionAtBar(marks: ReadonlyArray<SectionMark>, bar: number): SectionMark | null {
  let found: SectionMark | null = null;
  for (const mark of marks) {
    if (mark.bar > bar) break;
    found = mark;
  }
  return found;
}

/** The section mark nearest to `x` pixels along a slider `width` wide, within `reach` pixels of it; null when none is. */
export function sectionNearPointer(
  marks: ReadonlyArray<SectionMark>,
  barCount: number,
  x: number,
  width: number,
  thumb: number,
  reach: number,
): SectionMark | null {
  let nearest: SectionMark | null = null;
  let nearestDistance = reach;
  for (const mark of marks) {
    const fraction = barCount > 1 ? (mark.bar - 1) / (barCount - 1) : 0;
    const distance = Math.abs(x - (thumb / 2 + (width - thumb) * fraction));
    if (distance <= nearestDistance) {
      nearest = mark;
      nearestDistance = distance;
    }
  }
  return nearest;
}
