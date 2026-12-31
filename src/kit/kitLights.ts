import { reactive, ref, type Ref } from 'vue';
import { DEFAULT_STATE, PIECE_IDS, lightForNoteKey, type KitLight, type PieceId, type PieceState } from './mapping';

/**
 * How long a piece stays lit after its latest hit, before the glow fades out. The time a hit
 * lights up is set only by the audio event; this decay does not move it.
 */
export const LIT_HOLD_MS = 180;

// Few enough to stay one line on a phone; a track rarely uses more than a handful of these.
const MAX_OTHER_ENTRIES = 6;

export interface PieceLight {
  lit: boolean;
  /** The way the piece was last struck; kept while the glow fades out. */
  state: PieceState;
}

export interface OtherLight {
  key: number;
  name: string;
  lit: boolean;
}

export interface KitLights {
  pieces: Record<PieceId, PieceLight>;
  others: Ref<OtherLight[]>;
  /** Lights what the given drum note keys play. */
  hitKeys(keys: readonly number[]): void;
  /** Turns every light off and forgets the "other" entries; `fileNames` names keys of the track that follows. */
  reset(fileNames?: ReadonlyMap<number, string>): void;
  dispose(): void;
}

export function createKitLights(): KitLights {
  const pieces = reactive(
    Object.fromEntries(PIECE_IDS.map((id) => [id, { lit: false, state: DEFAULT_STATE[id] }])),
  ) as Record<PieceId, PieceLight>;
  const others = ref<OtherLight[]>([]);
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let fileNames: ReadonlyMap<number, string> = new Map();

  function holdThenFade(timerKey: string, release: () => void): void {
    const running = timers.get(timerKey);
    if (running !== undefined) clearTimeout(running);
    timers.set(
      timerKey,
      setTimeout(() => {
        timers.delete(timerKey);
        release();
      }, LIT_HOLD_MS),
    );
  }

  function light(entry: KitLight): void {
    if (entry.kind === 'piece') {
      const target = pieces[entry.piece];
      target.state = entry.state;
      target.lit = true;
      holdThenFade(entry.piece, () => (target.lit = false));
      return;
    }
    if (!others.value.some((other) => other.key === entry.key)) {
      others.value.push({ key: entry.key, name: entry.name, lit: false });
      if (others.value.length > MAX_OTHER_ENTRIES) others.value.shift();
    }
    // Found through the ref so the write goes through Vue's tracking, not the plain pushed object.
    const shown = others.value.find((other) => other.key === entry.key)!;
    shown.lit = true;
    holdThenFade(`other:${entry.key}`, () => (shown.lit = false));
  }

  function clearTimers(): void {
    for (const timer of timers.values()) clearTimeout(timer);
    timers.clear();
  }

  return {
    pieces,
    others,
    hitKeys(keys) {
      for (const key of keys) light(lightForNoteKey(key, fileNames));
    },
    reset(names = new Map()) {
      clearTimers();
      fileNames = names;
      for (const id of PIECE_IDS) {
        pieces[id].lit = false;
        pieces[id].state = DEFAULT_STATE[id];
      }
      others.value = [];
    },
    dispose: clearTimers,
  };
}
