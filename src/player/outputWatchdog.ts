/**
 * alphaTab plays through an audio worklet when it can. A worklet that never reports ready
 * leaves the player silent forever, so once the sound font has finished downloading and a
 * score is loaded the worklet gets `timeoutMs` to report ready before `onStall` switches to
 * the ScriptProcessor output.
 *
 * The clock starts only after both, because a slow sound font download must not read as a
 * stalled worklet. Both are facts the page observes itself: a stalled worklet never starts
 * the synthesizer, so alphaTab's own "loaded" events never fire.
 */
export class OutputWatchdog {
  private readonly _loaded = new Set<'soundFont' | 'score'>();
  private _timer: ReturnType<typeof setTimeout> | null = null;
  private _settled = false;

  constructor(
    private readonly _timeoutMs: number,
    private readonly _onStall: () => void,
  ) {}

  loaded(what: 'soundFont' | 'score'): void {
    this._loaded.add(what);
    if (this._settled || this._timer !== null) return;
    if (this._loaded.has('soundFont') && this._loaded.has('score')) {
      this._timer = setTimeout(() => {
        this._timer = null;
        if (this._settled) return;
        this._settled = true;
        this._onStall();
      }, this._timeoutMs);
    }
  }

  ready(): void {
    this.dispose();
  }

  dispose(): void {
    this._settled = true;
    if (this._timer !== null) clearTimeout(this._timer);
    this._timer = null;
  }
}
