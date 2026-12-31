import {
  AlphaTabApi,
  LayoutMode,
  PlayerMode,
  PlayerOutputMode,
  synth,
  type model,
} from '@coderline/alphatab';
import { DEMO_GROOVE_NAME, DEMO_GROOVE_TEX } from '../demo/demoGroove';
import { OutputWatchdog } from './outputWatchdog';
import { unreadableFileMessage } from './tabFiles';
import { defaultTrackIndex, trackChoices, type TrackChoice } from './tracks';

export type SoundState = 'idle' | 'loading' | 'ready' | 'failed';
export type AudioOutput = 'worklet' | 'script-processor';

export interface EngineEvents {
  onScore(info: { name: string; tracks: TrackChoice[]; selectedTrack: number }): void;
  onTrackSelected(trackIndex: number): void;
  onPlaying(playing: boolean): void;
  onPosition(currentMs: number, endMs: number): void;
  onSound(state: SoundState): void;
  onAudioOutput(output: AudioOutput): void;
  onMessage(message: string | null): void;
}

export interface EngineOptions {
  /** How long a worklet that has everything loaded may stay silent before the fallback. */
  workletTimeoutMs?: number;
}

const SOUND_FONT_FILE = 'soundfont/default.sf3';

/**
 * The only module that talks to alphaTab. It draws the selected track, plays it with
 * alphaTab's synthesizer and reports state through `EngineEvents`.
 */
export class KitlightEngine {
  private _api!: AlphaTabApi;
  private _watchdog!: OutputWatchdog;
  private _soundFontRequested = false;
  private _soundBytes: Uint8Array | null = null;
  private _soundReady = false;
  private _pending: { name: string; bytes: Uint8Array } | null = null;
  private _current: { name: string; bytes: Uint8Array | null } = { name: DEMO_GROOVE_NAME, bytes: null };
  private _destroyed = false;
  private readonly _workletTimeoutMs: number;

  constructor(
    private readonly _host: HTMLElement,
    private readonly _viewport: HTMLElement,
    private readonly _events: EngineEvents,
    options: EngineOptions = {},
  ) {
    this._workletTimeoutMs = options.workletTimeoutMs ?? 6000;
    this._create('worklet');
    this._loadCurrent();
  }

  /** Starts fetching the bundled sound font; call it after the first paint. */
  loadSoundFont(): void {
    if (this._soundFontRequested || this._destroyed) return;
    this._soundFontRequested = true;
    this._events.onSound('loading');
    void this._downloadSoundFont();
  }

  openBytes(name: string, bytes: Uint8Array): void {
    this._pending = { name, bytes };
    this._events.onMessage(null);
    const accepted = this._api.load(bytes);
    if (!accepted) this._failLoad(name);
  }

  selectTrack(trackIndex: number): void {
    const track = this._api.score?.tracks[trackIndex];
    if (!track) return;
    this._api.renderTracks([track]);
    this._events.onTrackSelected(trackIndex);
  }

  playPause(): void {
    this._api.playPause();
  }

  destroy(): void {
    this._destroyed = true;
    this._watchdog.dispose();
    this._api.destroy();
  }

  private _create(output: AudioOutput): void {
    this._soundReady = false;
    this._watchdog = new OutputWatchdog(this._workletTimeoutMs, () => this._fallBackToScriptProcessor());
    this._events.onAudioOutput(output);

    const api = new AlphaTabApi(this._host, {
      core: { fontDirectory: `${import.meta.env.BASE_URL}font/` },
      display: { layoutMode: LayoutMode.Page },
      player: {
        playerMode: PlayerMode.EnabledSynthesizer,
        outputMode:
          output === 'worklet' ? PlayerOutputMode.WebAudioAudioWorklets : PlayerOutputMode.WebAudioScriptProcessor,
        // The sound font is fetched after the first paint, in loadSoundFont.
        soundFont: null,
        scrollElement: this._viewport,
        enableCursor: true,
        enableAnimatedBeatCursor: true,
        enableElementHighlighting: true,
      },
    });
    this._api = api;

    api.scoreLoaded.on((score) => this._onScoreLoaded(score));
    api.error.on(() => this._onError());
    api.playerReady.on(() => {
      this._watchdog.ready();
      this._soundReady = true;
      this._events.onSound('ready');
    });
    api.playerStateChanged.on((e) => this._events.onPlaying(e.state === synth.PlayerState.Playing));
    api.playerPositionChanged.on((e) => this._events.onPosition(e.currentTime, e.endTime));
  }

  /** Rebuilds the player on the ScriptProcessor output, keeping the open score and the sound font. */
  private _fallBackToScriptProcessor(): void {
    if (this._destroyed || this._soundReady) return;
    this._api.destroy();
    this._create('script-processor');
    this._loadCurrent();
    if (this._soundFontRequested && this._soundBytes) {
      this._events.onSound('loading');
      this._giveSoundFontToPlayer();
    }
  }

  // alphaTab's download by URL gives no signal that it finished, and the watchdog starts its
  // clock from that moment, so the page fetches the sound font itself.
  private async _downloadSoundFont(): Promise<void> {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}${SOUND_FONT_FILE}`);
      if (!response.ok) throw new Error(`Sound font request failed with status ${response.status}`);
      this._soundBytes = new Uint8Array(await response.arrayBuffer());
    } catch {
      if (!this._destroyed) this._events.onSound('failed');
      return;
    }
    if (!this._destroyed) this._giveSoundFontToPlayer();
  }

  private _giveSoundFontToPlayer(): void {
    if (!this._soundBytes) return;
    // A copy, because the player may take ownership of the buffer it is given.
    this._api.loadSoundFont(this._soundBytes.slice(), false);
    this._watchdog.loaded('soundFont');
  }

  private _loadCurrent(): void {
    if (this._current.bytes) this._api.load(this._current.bytes);
    else this._api.tex(DEMO_GROOVE_TEX);
  }

  private _onScoreLoaded(score: model.Score): void {
    if (this._pending) {
      this._current = this._pending;
      this._pending = null;
    }
    this._watchdog.loaded('score');
    const name = this._current.name;
    const selected = defaultTrackIndex(score.tracks);
    this._events.onScore({ name, tracks: trackChoices(score.tracks), selectedTrack: selected });
    // api.load and api.tex draw the first track; switch to the drums when they are elsewhere.
    if (selected !== 0) this._api.renderTracks([score.tracks[selected]]);
  }

  private _onError(): void {
    const name = this._pending?.name;
    this._pending = null;
    this._events.onMessage(name ? unreadableFileMessage(name) : 'Kitlight hit a problem drawing this tab.');
  }

  private _failLoad(name: string): void {
    this._pending = null;
    this._events.onMessage(unreadableFileMessage(name));
  }
}
