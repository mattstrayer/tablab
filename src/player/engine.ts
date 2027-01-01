import {
  AlphaTabApi,
  LayoutMode,
  PlayerMode,
  PlayerOutputMode,
  midi,
  synth,
  type model,
} from '@coderline/alphatab';
import { DEMO_GROOVE_NAME, DEMO_GROOVE_TEX } from '../demo/demoGroove';
import { doubleKickTracks, drumHits, lightsOfHit, lightsOfTrack, percussionNotesByTrack, playOneRideOnFirstRideKeys, routeDoubleKicks, tracedLightsByTrack, type TracedLights, type TrackNotes } from '../kit/drumHits';
import { planKit, type KitPlan } from '../kit/kitPlan';
import type { KitLight } from '../kit/mapping';
import { barTempos, sectionMarks, type SectionMark } from '../practice/marks';
import { barAfterStep, barNumberAtTick, barPlaceAtTick, barSpansOf, barWithinLoop, loopSpan, stepTick, type BarRange, type BarSpan } from '../practice/bars';
import type { PracticeSettings } from '../practice/settings';
import { QUARTER_NOTE_TICKS, drumTabOf, type DrumTab, type TabCursor } from '../tab/drumTab';
import { IdleAudio } from './idleAudio';
import { kitSoundOf, type KitSoundId } from './kitSounds';
import { OutputWatchdog } from './outputWatchdog';
import { unreadableFileMessage } from './tabFiles';
import { articulationNames, defaultTrackIndex, isPercussionTrack, trackChoices, type TrackChoice } from './tracks';

export type SoundState = 'idle' | 'loading' | 'ready' | 'failed';
export type AudioOutput = 'worklet' | 'script-processor';

export interface EngineOptions {
  practice: PracticeSettings;
  /** One scrolling line of notation, for a phone held upright or a window too short for a page; otherwise the notation wraps to the page. */
  horizontal: boolean;
}

export interface EngineEvents {
  onScore(info: {
    name: string;
    tracks: TrackChoice[];
    selectedTrack: number;
    barCount: number;
    /** The tempo in force as each bar starts. */
    tempos: number[];
    /** The bars that start a section the file names. */
    sections: SectionMark[];
    hasDrums: boolean;
    hasBand: boolean;
  }): void;
  onBar(bar: number): void;
  /** The bars being looped; null when no loop is set. Also reports a range the visitor selected on the notation. */
  onLoopRange(range: BarRange | null): void;
  onTrackSelected(trackIndex: number): void;
  /** The kit the selected track plays, which the kit drawing follows; null when that track is not percussion. */
  onKitTrack(plan: KitPlan | null): void;
  /** The drum tab of the selected track; null when the selected track is not percussion. */
  onDrumTab(tab: DrumTab | null): void;
  /** Where playback is in the score, for the drum tab's cursor. */
  onTabCursor(cursor: TabCursor): void;
  /** What the drum hits the visitor is hearing now light, for the selected track. */
  onDrumHits(lights: KitLight[]): void;
  onPlaying(playing: boolean): void;
  onPosition(currentMs: number, endMs: number): void;
  onSound(state: SoundState): void;
  onAudioOutput(output: AudioOutput): void;
  /** The kit sound the player has loaded and plays the drums with: General MIDI when the picked kit's file could not be fetched. */
  onKitSound(id: KitSoundId): void;
  onMessage(message: string | null): void;
}

const SOUND_FONT_FILE = 'soundfont/default.sf3';

// alphaTab's own selection ends its range this many ticks before the next beat, so the next
// beat does not sound at the end of the range; a loop over whole bars does the same.
const RANGE_END_MARGIN_TICKS = 50;

// Long enough for a phone to decode the sound font, short enough that a silent page is not left waiting.
const WORKLET_TIMEOUT_MS = 6000;

// How long the audio keeps running after playback stops: longer than a pause in practice usually lasts,
// so playing on needs no resume (see IdleAudio), and a longer pause still frees the audio device.
const IDLE_SUSPEND_MS = 30_000;

/**
 * The only module that talks to alphaTab. It draws the selected track, plays it with
 * alphaTab's synthesizer and reports state through `EngineEvents`.
 */
export class KitlightEngine {
  private _api!: AlphaTabApi;
  private _watchdog!: OutputWatchdog;
  private _idleAudio!: IdleAudio;
  private _soundFontRequested = false;
  /** Sound files asked for, by path. One that could not be fetched is asked for again the next time it is wanted. */
  private _soundFiles = new Map<string, Promise<Uint8Array | null>>();
  /** What the player was last given to play with: GeneralUser GS, and on top of it the file of `kit` when it has one. */
  private _sound: { font: Uint8Array; kit: ReturnType<typeof kitSoundOf>; kitFile: Uint8Array | null } | null = null;
  /** Sound fonts given to the player that it has not loaded yet. */
  private _soundLoads = 0;
  /** The song was playing when the player was given new sound fonts, which pauses it. */
  private _resumeAfterSound = false;
  private _kitSoundFailed = false;
  private _soundReady = false;
  private _pending: { name: string; bytes: Uint8Array } | null = null;
  private _current: { name: string; bytes: Uint8Array | null } = { name: DEMO_GROOVE_NAME, bytes: null };
  private _selectedTrack = -1;
  private _drumNotesByTrack = new Map<number, TrackNotes>();
  private _doubleKickTracks = new Set<number>();
  private _stereoKicks = false;
  private _tracedLights = new Map<number, TracedLights>();
  private _fileNames: ReadonlyMap<number, string> = new Map();
  private _destroyed = false;
  private _practice: PracticeSettings;
  private _horizontal: boolean;
  private _loop: BarRange | null = null;
  private _currentBar = 1;
  private _spans: { lookup: unknown; bars: BarSpan[] } = { lookup: null, bars: [] };
  /** The tick to restore after reloading the timeline for a rebuilt player or a change between General MIDI and a recorded kit. */
  private _resumeAt: number | null = null;

  constructor(
    private readonly _host: HTMLElement,
    private readonly _viewport: HTMLElement,
    private readonly _events: EngineEvents,
    options: EngineOptions,
  ) {
    this._practice = { ...options.practice };
    this._horizontal = options.horizontal;
    this._create('worklet');
    this._loadCurrent();
  }

  /** Starts fetching the bundled sound font and the picked kit sound; call it after the first paint. */
  loadSoundFont(): void {
    if (this._soundFontRequested || this._destroyed) return;
    this._soundFontRequested = true;
    this._events.onSound('loading');
    void this._loadSound();
  }

  openBytes(name: string, bytes: Uint8Array): void {
    this._pending = { name, bytes };
    this._events.onMessage(null);
    // A file alphaTab cannot read arrives through the error event, handled in _onError.
    this._api.load(bytes);
  }

  selectTrack(trackIndex: number): void {
    const track = this._api.score?.tracks[trackIndex];
    if (!track) return;
    this._api.renderTracks([track]);
    this._followTrack(track);
    this._events.onTrackSelected(trackIndex);
  }

  playPause(): void {
    // The visitor's own press decides from here on whether the song plays.
    this._resumeAfterSound = false;
    // Resumed inside the press itself: some browsers allow a resume only there.
    if (this._api.playerState !== synth.PlayerState.Playing) this._idleAudio.playing();
    this._api.playPause();
  }

  setPractice(settings: PracticeSettings): void {
    const kitSoundChanged = settings.kitSound !== this._practice.kitSound;
    this._practice = { ...settings };
    this._applyPractice();
    this._applyMix();
    // Before the sound is asked for, loadSoundFont reads the pick itself.
    if (kitSoundChanged && this._soundFontRequested) void this._loadSound();
  }

  /** Loops the given bars, or stops looping when `range` is null. */
  setLoop(range: BarRange | null): void {
    const api = this._api;
    const aligned = range ? this._rangeTicks(range) : null;
    const from = api.tickPosition;
    this._loop = aligned ? range : null;
    api.isLooping = aligned !== null;
    api.playbackRange = aligned;
    // Asked for a loop before the player has its timeline: say so, so the controls do not show a loop that is not set.
    if (range && !aligned) this._events.onLoopRange(null);
    if (range && aligned && (api.tickPosition < aligned.startTick || api.tickPosition > aligned.endTick)) {
      this._moveTo(aligned.startTick);
    } else if (api.tickPosition !== from) {
      // With the sound loaded, the player moves into the new range itself as the range is set.
      this._scrollNotationTo(api.tickPosition);
    }
  }

  /** Moves one bar earlier or later; inside a loop it stays within the looped bars. */
  stepBar(direction: 1 | -1): void {
    const count = this._api.score?.masterBars.length ?? 0;
    if (count === 0) return;
    const target = barAfterStep(this._currentBar, direction, count, this._loop);
    const tick = stepTick(this._barSpans(), this._api.tickPosition, target, direction);
    if (tick === null) return;
    this._moveTo(tick);
  }

  /**
   * Moves playback to the start of `bar`, numbered from 1, where the bar first plays. While a loop
   * is set it goes no further than the looped bars, as a tap on the notation stays inside the loop.
   */
  moveToBar(bar: number): void {
    const bars = this._api.score?.masterBars;
    const lookup = this._api.tickCache;
    if (!bars || bars.length === 0 || !lookup) return;
    const target = barWithinLoop(bar, bars.length, this._loop);
    this._moveTo(lookup.getMasterBar(bars[target - 1]).start);
  }

  /** Switches between the wrapped page and the single scrolling line, keeping the open score. */
  setHorizontal(horizontal: boolean): void {
    if (horizontal === this._horizontal) return;
    this._horizontal = horizontal;
    this._api.updateSettings((settings) => {
      settings.display.layoutMode = horizontal ? LayoutMode.Horizontal : LayoutMode.Page;
    });
  }

  destroy(): void {
    this._destroyed = true;
    this._watchdog.dispose();
    this._idleAudio.dispose();
    this._api.destroy();
  }

  private _create(output: AudioOutput): void {
    this._soundReady = false;
    this._soundLoads = 0;
    this._watchdog = new OutputWatchdog(WORKLET_TIMEOUT_MS, () => this._fallBackToScriptProcessor());
    this._events.onAudioOutput(output);

    const api = new AlphaTabApi(this._host, {
      core: { fontDirectory: `${import.meta.env.BASE_URL}font/` },
      display: { layoutMode: this._horizontal ? LayoutMode.Horizontal : LayoutMode.Page },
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
        // A tap in the notation only moves the position; the loop is changed by its own controls or by a drag.
        resetPlaybackRangeOnClick: false,
      },
    });
    this._api = api;
    this._idleAudio = new IdleAudio(() => audioContextOf(api), IDLE_SUSPEND_MS);
    this._applyPractice();

    api.midiLoad.on((file) => {
      const notes = percussionNotesByTrack(file);
      this._doubleKickTracks = doubleKickTracks(notes);
      this._stereoKicks = Boolean(this._sound?.kitFile) && this._doubleKickTracks.size > 0;
      if (this._stereoKicks) routeDoubleKicks(file, this._doubleKickTracks);
      this._drumNotesByTrack = this._stereoKicks ? percussionNotesByTrack(file) : notes;
      // midiLoad comes with the score and settings this file was generated from.
      this._tracedLights = api.score ? tracedLightsByTrack(api.score, api.settings) : new Map();
    });
    // Only note-on events are wanted; the player reports them as the visitor hears them.
    api.midiEventsPlayedFilter = [midi.MidiEventType.NoteOn];
    api.midiEventsPlayed.on((e) => {
      const hits = drumHits(e.events, this._drumNotesByTrack.get(this._selectedTrack));
      if (hits.length === 0) return;
      const traced = this._tracedLights.get(this._selectedTrack);
      const stereoKicks = this._stereoKicks && this._doubleKickTracks.has(this._selectedTrack);
      this._events.onDrumHits(hits.flatMap((hit) => lightsOfHit(hit, traced, this._fileNames, stereoKicks)));
    });
    api.scoreLoaded.on((score) => this._onScoreLoaded(score));
    api.midiLoaded.on(() => this._onRebuiltTimeline());
    api.error.on(() => this._onError());
    api.soundFontLoaded.on(() => {
      if (this._soundLoads > 0) this._soundLoads--;
      if (this._soundLoads > 0 || !this._sound) return;
      this._events.onKitSound(this._sound.kit.id);
      this._resumeAfterNewSound();
    });
    api.playerReady.on(() => {
      this._watchdog.ready();
      this._soundReady = true;
      this._events.onSound('ready');
    });
    api.playerStateChanged.on((e) => {
      const playing = e.state === synth.PlayerState.Playing;
      if (playing) this._idleAudio.playing();
      else this._idleAudio.stopped();
      this._events.onPlaying(playing);
    });
    api.playerPositionChanged.on((e) => {
      // alphaTab calls a handler with the player's latest position as it is added. On a rebuilt player that is the
      // start of the song, as are its reports until it is sent back to the visitor's position.
      if (this._resumeAt !== null) return;
      // modifiedTempo is quarter notes per minute with the playback speed applied.
      this._showPosition(e.currentTick, e.currentTime, e.endTime, (e.modifiedTempo * QUARTER_NOTE_TICKS) / 60_000);
    });
    // A click on the notation moves playback inside alphaTab, which moves its own cursor at once but reports the
    // move to the page only from its audio thread.
    api.beatMouseUp.on(() => this._showUnreportedMove(api.tickPosition));
    api.playbackRangeChanged.on((e) => this._onRangeChanged(e.playbackRange));
  }

  private _applyPractice(): void {
    const { speedPercent, countIn, metronome } = this._practice;
    const gain = this._percussionGain();
    this._api.playbackSpeed = speedPercent / 100;
    // The count-in and the click are percussion of the kit sound too.
    this._api.countInVolume = countIn ? gain : 0;
    this._api.metronomeVolume = metronome ? gain : 0;
  }

  /** What makes up for the level a recorded kit is built under; 1 until the player has been given one. */
  private _percussionGain(): number {
    return this._sound?.kit.gain ?? 1;
  }

  /** Drum tracks and the rest of the band are set apart by whether their staff is percussion. */
  private _applyMix(): void {
    const score = this._api.score;
    if (!score) return;
    const drums = score.tracks.filter(isPercussionTrack);
    const band = score.tracks.filter((track) => !isPercussionTrack(track));
    // alphaTab sets volume and mute per MIDI channel, and every drum track shares channel 9, so each is one call.
    if (drums.length > 0) {
      this._api.changeTrackVolume(drums, (this._practice.drumsVolume / 100) * this._percussionGain());
      this._api.changeTrackMute(drums, this._practice.drumsMuted);
    }
    if (band.length > 0) this._api.changeTrackVolume(band, this._practice.bandVolume / 100);
  }

  private _barSpans(): BarSpan[] {
    const lookup = this._api.tickCache;
    if (!lookup) return [];
    if (this._spans.lookup !== lookup) this._spans = { lookup, bars: barSpansOf(lookup) };
    return this._spans.bars;
  }

  private _setCurrentBar(bar: number): void {
    if (bar === this._currentBar) return;
    this._currentBar = bar;
    this._events.onBar(bar);
  }

  /** Shows a position on the clock, the bar readout and the drum tab; alphaTab moves the notation cursor on a report of its own. */
  private _showPosition(tick: number, currentMs: number, endMs: number, ticksPerMs: number): void {
    this._events.onPosition(currentMs, endMs);
    const place = barPlaceAtTick(this._barSpans(), tick);
    this._setCurrentBar((place?.index ?? 0) + 1);
    if (place) this._events.onTabCursor({ barIndex: place.index, tick: place.tick, ticksPerMs });
  }

  private _moveTo(tick: number): void {
    this._api.tickPosition = tick;
    // The arrow keys step from the bar the readout shows, so it moves before the player reports the move.
    this._setCurrentBar(barNumberAtTick(this._barSpans(), tick));
    this._showUnreportedMove(tick);
    this._scrollNotationTo(tick);
  }

  /**
   * alphaTab scrolls the notation to its cursor only while the song plays. For a move while paused it scrolls here,
   * as playback would scroll it, and only when the bar is not wholly in view, so a step along a line in view leaves
   * the notation where the visitor put it.
   */
  private _scrollNotationTo(tick: number): void {
    const api = this._api;
    // While the song plays, alphaTab scrolls to the cursor itself when the player reports the move.
    if (api.playerState === synth.PlayerState.Playing) return;
    const beat = api.tickCache?.findBeat(new Set([this._selectedTrack]), tick)?.beat;
    // No bounds until alphaTab has drawn the score.
    const bounds = beat ? api.boundsLookup?.findBeat(beat) : null;
    if (!beat || !bounds) return;
    if (!whollyInView(bounds.barBounds.masterBarBounds.visualBounds, this._host, this._viewport)) api.scrollToBeat(beat);
  }

  /**
   * alphaTab reports positions from its audio thread, which sends none before the audio worklet has loaded,
   * so until then a move of playback is shown here. The times are the ones the player reports: song time
   * over the playback speed.
   */
  private _showUnreportedMove(tick: number): void {
    const api = this._api;
    const lookup = api.tickCache;
    if (api.player?.isReady || !lookup) return;
    const endTick = this._barSpans().at(-1)?.end ?? 0;
    const speed = api.playbackSpeed;
    // Nothing plays before the player is ready, so the drum tab's cursor has no tempo to glide at.
    this._showPosition(tick, lookup.tickToTime(tick) / speed, lookup.tickToTime(endTick) / speed, 0);
    moveNotationCursor(api, tick);
  }

  /** The ticks of whole bars, from where the first begins to just before the one after the last. */
  private _rangeTicks(range: BarRange): { startTick: number; endTick: number } | null {
    const span = loopSpan(this._barSpans(), range);
    if (!span) return null;
    return { startTick: span.start, endTick: span.end - RANGE_END_MARGIN_TICKS };
  }

  /**
   * A range from a drag across the notation starts and ends on beats; it is snapped to the bars
   * it touches, so the loop controls and the notation always show the same bars.
   */
  private _onRangeChanged(range: { startTick: number; endTick: number } | null): void {
    if (this._destroyed) return;
    if (!range) {
      this._loop = null;
      this._api.isLooping = false;
      this._events.onLoopRange(null);
      return;
    }
    const spans = this._barSpans();
    if (spans.length === 0) return;
    const bars = { fromBar: barNumberAtTick(spans, range.startTick), toBar: barNumberAtTick(spans, range.endTick) };
    const whole = this._rangeTicks(bars);
    if (whole && (whole.startTick !== range.startTick || whole.endTick !== range.endTick)) {
      this.setLoop(bars);
      return;
    }
    this._loop = bars;
    this._api.isLooping = true;
    this._events.onLoopRange(bars);
  }

  /** Rebuilds the player on the ScriptProcessor output, keeping the open score, the sound font and the visitor's track, position and loop. */
  private _fallBackToScriptProcessor(): void {
    if (this._destroyed || this._soundReady) return;
    this._resumeAt = this._api.tickPosition;
    this._idleAudio.dispose();
    this._api.destroy();
    this._create('script-processor');
    this._loadCurrent();
    if (this._sound) {
      this._events.onSound('loading');
      this._giveSoundToPlayer();
    }
  }

  /**
   * Fetches GeneralUser GS and the file of the picked kit sound, then gives both to the player. A kit whose file
   * cannot be fetched leaves the drums to GeneralUser GS and says so.
   */
  private async _loadSound(): Promise<void> {
    const kit = kitSoundOf(this._practice.kitSound);
    const [font, kitFile] = await Promise.all([
      this._soundFile(SOUND_FONT_FILE),
      // The old worker can still control a page while its replacement activates.
      kit.file ? this._soundFile(`${kit.file}?v=2`) : null,
    ]);
    // A later pick overtook this one while its file was on the way.
    if (this._destroyed || kit.id !== this._practice.kitSound) return;
    if (!font) {
      // Without a sound font there is no sound at all; a kit that fails after the first one keeps the sound there is.
      if (!this._sound) this._events.onSound('failed');
      return;
    }
    const failed = kit.file !== null && kitFile === null;
    if (failed) this._events.onMessage(`The ${kit.label} kit sound could not load, so the drums play General MIDI for now.`);
    else if (this._kitSoundFailed) this._events.onMessage(null);
    this._kitSoundFailed = failed;
    this._sound = { font, kit: kitFile ? kit : kitSoundOf('midi'), kitFile };
    if (this._doubleKickTracks.size > 0 && this._stereoKicks !== Boolean(kitFile)) {
      const api = this._api;
      // General MIDI has no stereo kick keys. Loading new MIDI resets the timeline as well as pausing it.
      if (api.playerState === synth.PlayerState.Playing) this._resumeAfterSound = true;
      this._resumeAt ??= api.tickPosition;
      api.loadMidiForScore();
    }
    this._giveSoundToPlayer();
  }

  // alphaTab's download by URL gives no signal that it finished, and the watchdog starts its
  // clock from that moment, so the page fetches the sound files itself.
  private _soundFile(path: string): Promise<Uint8Array | null> {
    let request = this._soundFiles.get(path);
    if (!request) {
      request = fetchBytes(`${import.meta.env.BASE_URL}${path}`);
      this._soundFiles.set(path, request);
      void request.then((bytes) => {
        if (!bytes) this._soundFiles.delete(path);
      });
    }
    return request;
  }

  private _giveSoundToPlayer(): void {
    const sound = this._sound;
    if (!sound) return;
    const api = this._api;
    // alphaTab pauses a playing song when it is given a sound font after its first.
    if (api.playerState === synth.PlayerState.Playing) this._resumeAfterSound = true;
    // Copies, because the player may take ownership of a buffer it is given.
    api.loadSoundFont(sound.font.slice(), false);
    this._soundLoads++;
    if (sound.kitFile) {
      // alphaTab plays a preset from the sound font loaded last, so the kit's percussion takes the place of the first font's.
      api.loadSoundFont(sound.kitFile.slice(), true);
      this._soundLoads++;
    }
    this._applyPractice();
    this._applyMix();
    this._watchdog.loaded('soundFont');
  }

  /** Plays on from where the new sound fonts paused the song, without a count-in: the song was already playing. */
  private _resumeAfterNewSound(): void {
    if (!this._resumeAfterSound) return;
    this._resumeAfterSound = false;
    this._api.countInVolume = 0;
    this._api.play();
    this._applyPractice();
  }

  private _loadCurrent(): void {
    if (this._current.bytes) this._api.load(this._current.bytes);
    else this._api.tex(DEMO_GROOVE_TEX);
  }

  private _onScoreLoaded(score: model.Score): void {
    playOneRideOnFirstRideKeys(score);
    if (this._pending) {
      this._current = this._pending;
      this._pending = null;
      this._resumeAt = null;
    }
    this._watchdog.loaded('score');
    // Every load starts each track at full volume, so the saved mix is applied to it here.
    this._applyMix();
    if (this._resumeAt !== null) {
      // The same score on a rebuilt player: the visitor's track, bar and loop stay, and so do the controls.
      this._showTrack(score.tracks[this._selectedTrack] ?? score.tracks[0]);
      return;
    }
    const name = this._current.name;
    const selected = defaultTrackIndex(score.tracks);
    // A new score has no loop.
    this._loop = null;
    this._currentBar = 1;
    this._events.onTabCursor({ barIndex: 0, tick: 0, ticksPerMs: 0 });
    this._events.onScore({
      name,
      tracks: trackChoices(score.tracks),
      selectedTrack: selected,
      barCount: score.masterBars.length,
      tempos: barTempos(score),
      sections: sectionMarks(score.masterBars),
      hasDrums: score.tracks.some(isPercussionTrack),
      hasBand: score.tracks.some((track) => !isPercussionTrack(track)),
    });
    this._showTrack(score.tracks[selected]);
  }

  /** Draws `track` after a load, which draws the first track, and points the kit and the drum tab at it. */
  private _showTrack(track: model.Track): void {
    if (track.index !== 0) this._api.renderTracks([track]);
    this._followTrack(track);
  }

  /**
   * The player has the reloaded timeline: the loop is set on it again and the position
   * goes back to where the visitor was, kept inside the loop by the player.
   */
  private _onRebuiltTimeline(): void {
    const tick = this._resumeAt;
    if (tick === null) return;
    this._resumeAt = null;
    if (this._loop) this.setLoop(this._loop);
    this._moveTo(tick);
  }

  /** Points the kit and the drum tab at the track that is now drawn; they show only for a percussion track. */
  private _followTrack(track: model.Track): void {
    this._selectedTrack = track.index;
    const drums = isPercussionTrack(track);
    this._fileNames = drums ? articulationNames(track) : new Map();
    this._events.onKitTrack(drums ? planKit(lightsOfTrack(track, this._fileNames)) : null);
    this._events.onDrumTab(drums ? drumTabOf(track, track.score.masterBars, this._fileNames) : null);
  }

  private _onError(): void {
    const name = this._pending?.name;
    this._pending = null;
    this._events.onMessage(name ? unreadableFileMessage(name) : 'Tablab hit a problem drawing this tab.');
  }
}

/**
 * Moves the notation cursor to `tick` as a report of a seek from the player would. alphaTab has no public way
 * to do this; it makes the same call for a click on the notation while paused, before the player answers.
 */
function moveNotationCursor(api: AlphaTabApi, tick: number): void {
  const cursor = api as unknown as {
    _cursorUpdateTick(tick: number, stop: boolean, cursorSpeed: number, shouldScroll: boolean, forceUpdate: boolean): void;
  };
  cursor._cursorUpdateTick(tick, false, 1, false, true);
}

/**
 * Whether `box` of the drawn notation lies wholly in the part of `viewport` in view. alphaTab's bounds are CSS
 * pixels from the top left of the element it draws in, `host`.
 */
function whollyInView(box: { x: number; y: number; w: number; h: number }, host: HTMLElement, viewport: HTMLElement): boolean {
  const drawn = host.getBoundingClientRect();
  const frame = viewport.getBoundingClientRect();
  // The client box leaves out the borders and the scroll bars.
  const left = frame.left + viewport.clientLeft;
  const top = frame.top + viewport.clientTop;
  const x = drawn.left + box.x;
  const y = drawn.top + box.y;
  return x >= left && x + box.w <= left + viewport.clientWidth && y >= top && y + box.h <= top + viewport.clientHeight;
}

/** The bytes at `url`, or null when they cannot be fetched. */
async function fetchBytes(url: string): Promise<Uint8Array | null> {
  try {
    const response = await fetch(url);
    return response.ok ? new Uint8Array(await response.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/** The audio context of the player's Web Audio output. Once it is read, alphaTab no longer suspends the context itself. */
function audioContextOf(api: AlphaTabApi): AudioContext | null {
  const output = api.player?.output;
  return output && 'context' in output ? (output as synth.IWebAudioSynthOutput).context : null;
}
