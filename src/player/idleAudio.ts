/** The part of an AudioContext that `IdleAudio` drives. */
export interface SuspendableContext {
  suspend(): Promise<void>;
  resume(): Promise<void>;
}

/**
 * Suspends the player's audio context a while after playback stops and resumes it whenever
 * playback starts, in place of alphaTab's own handling, which stalled playback in Firefox two ways:
 *
 * - alphaTab suspends the context 250 ms after a pause and, on play, resumes it only when its state
 *   is not 'running'. A context reads 'running' until a suspend has taken effect, so a play in that
 *   moment sent no resume, the suspend then went through, and playback stood still with no sound.
 *   Here resume is called on every start; the browser carries it out after a suspend still under way.
 * - Firefox under load now and then never finished resuming a context that had been suspended, so the
 *   delay here is long enough that a pause in practice never suspends the context at all.
 *
 * Reading the context from the player's output makes alphaTab leave it alone.
 */
export class IdleAudio {
  private _timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly _context: () => SuspendableContext | null,
    private readonly _delayMs: number,
  ) {}

  /** Playback starts, or a press of Play is about to start it. */
  playing(): void {
    this._cancel();
    run(this._context(), (context) => context.resume());
  }

  /** Playback paused or stopped: the context is suspended once `delayMs` pass without a start. */
  stopped(): void {
    this._cancel();
    this._timer = setTimeout(() => {
      this._timer = null;
      run(this._context(), (context) => context.suspend());
    }, this._delayMs);
  }

  dispose(): void {
    this._cancel();
  }

  private _cancel(): void {
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
  }
}

function run(context: SuspendableContext | null, change: (context: SuspendableContext) => Promise<void>): void {
  // A browser refuses a resume or a suspend only once the context is closed or its page is gone, and then there is nothing left to play.
  if (context) change(context).catch(() => {});
}
