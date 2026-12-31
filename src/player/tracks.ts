export interface TrackLike {
  index: number;
  name: string;
  staves: ReadonlyArray<{ isPercussion: boolean }>;
}

export interface TrackWithArticulations {
  percussionArticulations: ReadonlyArray<{ outputMidiNumber: number; name: string }>;
}

export interface TrackChoice {
  index: number;
  label: string;
  isPercussion: boolean;
}

export function isPercussionTrack(track: TrackLike): boolean {
  return track.staves.some((staff) => staff.isPercussion);
}

/** The first percussion track, or the first track when the file has no drums. */
export function defaultTrackIndex(tracks: ReadonlyArray<TrackLike>): number {
  const drums = tracks.findIndex(isPercussionTrack);
  return drums === -1 ? 0 : drums;
}

export function trackChoices(tracks: ReadonlyArray<TrackLike>): TrackChoice[] {
  return tracks.map((track, position) => {
    const isPercussion = isPercussionTrack(track);
    const name = track.name.trim() || `Track ${position + 1}`;
    const needsSuffix = isPercussion && !/drum|percussion/i.test(name);
    return { index: track.index, label: needsSuffix ? `${name} (drums)` : name, isPercussion };
  });
}

/** The name each drum note key goes by in the file, for the first articulation that plays the key. */
export function articulationNames(track: TrackWithArticulations): Map<number, string> {
  const names = new Map<number, string>();
  for (const articulation of track.percussionArticulations) {
    if (articulation.name && !names.has(articulation.outputMidiNumber)) {
      names.set(articulation.outputMidiNumber, articulation.name);
    }
  }
  return names;
}
