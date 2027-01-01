# Kitlight

A web app that opens a Guitar Pro (`.gp3`, `.gp4`, `.gp5`, `.gpx`, `.gp`) or MusicXML tab file from your own device, draws the drum track as notation and as a drum tab, plays it back and lights a drawn drum kit as each hit sounds. Files are read in the browser and never uploaded; the app has no accounts, analytics, ads or backend.

Built with Vite, Vue 3, TypeScript and [alphaTab](https://www.alphatab.net/) (MPL-2.0), which draws the notation and plays it with its synthesizer, the bundled GeneralUser GS sound font and a choice of recorded drum kits (Rock and Jazz).

The site is published at https://mattstrayer.github.io/kitlight/. The workflow in `.github/workflows/pages.yml` builds it and deploys it to GitHub Pages on every merge to `main`, with the sub-path set by `KITLIGHT_BASE`.

Kitlight's own code is all rights reserved, copyright 2026 Kitlight, and is not published under an open-source licence. The third-party parts keep their own licences, credited on the site's About page with their licence texts in `public/licences`: alphaTab (MPL-2.0), GeneralUser GS (its own licence v2.0), the Bravura font (SIL Open Font License 1.1) and the drum recordings of the kit sounds (CC0 1.0 Universal; see [Kit sounds](#kit-sounds)). Kitlight is not affiliated with TabToolkit or Agile Partners.

## Develop

```sh
pnpm install
pnpm dev          # local dev server
pnpm typecheck
pnpm test         # Vitest unit tests
pnpm test:e2e     # Playwright (also covers the About page and the sound font cache): a desktop window in Chromium, Firefox and WebKit, and an iPhone-sized window in Chromium and WebKit (builds and serves the app)
pnpm make-samples # rewrite the sample files in tests/fixtures from alphaTex written for Kitlight
pnpm make-kits    # rebuild the kit sounds in public/kits from their recordings (needs git and ffmpeg with libvorbis)
```

## How it fits together

- `src/player/engine.ts` is the only module that creates and drives the alphaTab player (`src/kit/drumHits.ts` reads its MIDI events and runs alphaTab's MIDI generator on its own, never the player): it loads a file's bytes with `api.load`, draws the first percussion track, and plays with `PlayerMode.EnabledSynthesizer`.
- `public/sw.js` keeps the sound font and each kit sound in the browser's cache after its first download, so later visits read them from the device. It is registered from `src/main.ts`.
- `src/player/usePlayer.ts` loads `engine.ts`, and with it alphaTab's 1.6 MB script, after the page's first paint, so the controls appear before the script arrives. A file picked before the engine loads waits and opens as soon as it does.
- `vite.config.ts` copies only the Bravura woff2 and the default sound font from alphaTab's package into `public/`; alphaTab's plugin would copy all of its fonts and sound fonts.
- The sound font and the picked kit sound are fetched after the first paint. Audio starts on an audio worklet; if the worklet has not reported ready a few seconds after everything is loaded, `src/player/outputWatchdog.ts` rebuilds the player on `PlayerOutputMode.WebAudioScriptProcessor`. The rebuilt player loads the open score again and keeps the visitor's track, position and loop.
- alphaTab reports playback positions only from its audio thread, which sends none until the audio worklet has loaded. Until then `engine.ts` shows each move of playback itself (a loop, the arrow keys, a click on the notation or the drum tab) on the bar readout, the clock, the drum tab and the notation cursor, the last through alphaTab's own cursor update, which has no public API.
- alphaTab scrolls the notation to its cursor only while a song plays. For a move of playback while paused (a loop, the arrow keys, a click on the drum tab), `engine.ts` scrolls the notation as playback would, through alphaTab's `scrollToBeat`, when the bar moved to is not wholly in view.
- `src/player/idleAudio.ts` suspends the audio 30 seconds after playback stops and resumes it on every Play. alphaTab's own handling suspended it 250 ms after a pause and sent no resume for a Play during that suspend, which left Firefox playing nothing.
- `src/demo/demoGroove.ts` is an original four-bar groove that plays when no file is open. No song is bundled.
- `tests/fixtures` holds sample files written for Kitlight (`repeat-groove.gp` has repeat signs and a first and second ending), and two of alphaTab's own feature samples, `Drums.gp5` and `Percussion.gp`, copied unchanged from its repository (MPL-2.0).

## Kit sounds

The Kit sound control (`src/KitSoundPicker.vue`), in the top bar beside the track picker and on an upright phone in the More sheet, picks what the drums play with: Rock, Jazz or General MIDI. Rock and Jazz are recordings of real drums; General MIDI is the percussion of GeneralUser GS, which was all the drums had before.

| Kit sound | Recordings | By | Licence | Source, at the commit the kit is built from |
| --- | --- | --- | --- | --- |
| Rock, `public/kits/rock.sf3` | Big Rusty Drums | Karoryfer Samples | CC0 1.0 Universal | https://github.com/sfzinstruments/karoryfer.big-rusty-drums at `f07ce00df34a46b6b08375be56fe116cf15782bc` |
| Jazz, `public/kits/jazz.sf3` | Virtuosity Drums | Versilian Studios and Karoryfer Samples | CC0 1.0 Universal | https://github.com/sfzinstruments/virtuosity_drums at `9f04cf9a734527edfbb0a4eee1f674e45bbf71bc` |

Both libraries carry the CC0 1.0 Universal text as their `LICENSE` file, kept here as `public/licences/CC0-1.0.txt`. Every key a kit does not record keeps the percussion of GeneralUser GS 2.0.3 by S. Christian Collins, copied unchanged from alphaTab's default sound font; its licence v2.0 (`public/licences/GeneralUser-GS-licence.txt`) allows the bank to be modified and repackaged. Each kit file names its sources and licences in its own comment field, and the About page credits them.

- `scripts/kits/kits.mjs` says which recording plays each General MIDI key: the 21 keys of the drawn kit (`src/kit/mapping.ts`), with two to five recordings per piece from soft to loud, which microphones are mixed, and where each piece sits from left to right.
- `scripts/make-kits.mjs` fetches only those recordings at the commits above, mixes each hit's microphones to one channel with ffmpeg, trims it, brings it to one peak level, encodes it as Ogg Vorbis and writes one SF3 sound font per kit with `scripts/kits/soundfont.mjs`. It then plays every key through alphaTab's own synthesizer and attenuates each kit key to the loudness of the GeneralUser GS key it replaces, so the balance inside the kit and against the band stays the one tabs were written for. A recorded hit at full level is still quieter than a GeneralUser GS one, so the whole kit is built that much lower, and the gain that makes it up is written to `src/player/kitSoundGains.json`.
- `src/player/kitSounds.ts` lists the choices. `src/player/engine.ts` gives the player GeneralUser GS and then the picked kit's file: alphaTab plays a preset from the sound font loaded last, so the kit's percussion preset takes the place of the first one's. It multiplies the drum tracks' volume, the click and the count-in by the kit's gain. alphaTab pauses a playing song when it is given a sound font, so after a pick the engine plays on from the same place, without a count-in. A kit whose file cannot be fetched leaves the drums on General MIDI and says so.
- The pick is saved with the other practice settings.

## The lit drum kit

`src/kit/DrumKit.vue` draws an original kit as SVG, as the drummer sees it, and shows it only while the selected track is a percussion track. It lights from alphaTab's `midiEventsPlayed` event (note-on only), which reports a note when the visitor hears it, so lights follow the audio and never a timer of their own.

- `src/kit/mapping.ts` turns a General MIDI note key into a piece and a state (open and closed hi-hat, ride bow, bell and edge, cross-stick). Guitar Pro 6 to 8 articulations play their output MIDI number, so the same table serves them. A key with no piece, such as the cowbell, is shown by name on the "other" strip. The exceptions are ride strokes alphaTab's default kit plays on another stroke's key: Ride (edge) plays key 51 like the bow, and Ride Cymbal 2's middle, bell and choke play key 59, which the kit lights as the edge. `articulationLight` in `drumHits.ts` lights a ride articulation by its notation instead: the cymbal-edge symbol lights the edge, a diamond notehead the bell and a cross notehead the bow.
- `src/kit/drumHits.ts` keeps the heard hits of the followed track. alphaTab reports a heard event with the first track that used its channel and all drum tracks share channel 9, so each track's notes, by key and tick, come from the MIDI file alphaTab generates (`midiLoad`). A heard note-on keeps the tick of its event in that file, so a hit lights when the followed track plays its key at its tick, and two drum tracks that play the same key at different times light apart.
- A heard note-on carries its key but not its articulation. When a drum track plays such a ride articulation, `tracedLightsByTrack` generates the MIDI file once more with each such articulation on a key of its own and keeps the light of each of its notes by tick and key; a heard hit at that tick and key takes that light. Files that play no such articulation skip this step.
- `src/kit/kitLights.ts` holds which pieces are lit. A piece fades in over 150 ms (CSS in `DrumKit.vue`), stays lit for `LIT_HOLD_MS` after its latest hit and fades out. With reduced motion set, pieces light with no fade. A lit piece, and a lit name on the "other" strip, is drawn in red (`--lit` in `DrumKit.vue`), a hue none of the kit's greys and golds share.

## The drum tab

alphaTab 1.10 draws a percussion track only as drum notation (it turns tablature off for percussion staves, and its tab renderer needs fretted strings), so Kitlight draws the drum tab itself, beside the notation, for the followed percussion track.

- `src/tab/drumTab.ts` turns the track's bars into one tab line per kit piece the song plays, in the drummer's order (CH, SP, C1 and C2 or CC, RD, HH, SD, T1 to T3, FT, BD, HF), with the piece and stroke read as the kit reads them: by key, or by `articulationLight` for a ride stroke played on another stroke's key. A sound with no kit piece, such as the cowbell, gets a line of its own named in full. Marks: `x` cymbal or closed hi-hat (and cross-stick on the snare line), `o` drum or open hi-hat, `b` ride bell, `g` ghost note, `f` flam (a grace note before a drum hit), and a capital for an accented hit. Each column sits at its tick in the bar, with 960 ticks to the quarter note.
- `src/tab/tabLayout.ts` spaces each bar by its closest pair of hits and its beats, and sizes the rows to the height of the box so every line shows without scrolling down.
- `src/tab/DrumTab.vue` draws the tab as SVG, shades the playing bar, moves a cursor through it and brightens the column the cursor is on. The engine sends `onDrumTab` when it follows a track and `onTabCursor` with every alphaTab position report, and with each move of playback before the audio worklet has loaded (`barPlaceAtTick` in `src/practice/bars.ts` turns the tick into a bar and a tick in that bar, repeats included). Between reports the cursor glides to the end of the bar at the playing tempo, which the next report corrects; with reduced motion set it jumps from report to report. The tab scrolls sideways to keep the playing bar in view. While a song plays, a scroll of the tab by hand (wheel, scroll bar, key or touch) holds it where it was put until 3 seconds after the last scroll, so a bar away from the playing one can be clicked; a click on a bar ends the hold. While paused, every move of playback is followed at once.
- A click or tap on a bar of the tab sends `moveToBar` with its number, and the engine's `moveToBar` moves playback to the start of that bar, where it first plays, paused or playing. While a loop is set it goes no further than the looped bars, as a tap on the notation and the arrow keys stay inside the loop.

## Practice controls and layout

- `src/TransportBar.vue` holds the controls: play and pause, speed from 25% to 125% in steps of 5, a loop over a range of bars (the From and To bar fields, or a drag across the notation), a one-bar count-in, a metronome click, and separate volumes for the drums and for every other track, with a button that mutes the drums. A muted or silenced drum track still lights the kit, so a drummer can play along.
- `src/practice/usePractice.ts` keeps their state. `src/practice/settings.ts` saves speed, count-in, click, the two volumes, the drum mute and the kit sound in local storage under `kitlight.practice.v1`; the loop, the open file and its name are never stored. `src/player/engine.ts` hands the state to alphaTab (`playbackSpeed`, `playbackRange` with `isLooping`, `countInVolume`, `metronomeVolume`, `changeTrackVolume`, `changeTrackMute`). A new score starts every track at full volume, so the engine applies the saved mix on each `scoreLoaded`. Bars inside repeat signs play more than once, so a loop is the stretch of the timeline that plays only its bars (`loopSpan` in `src/practice/bars.ts`): a loop over the bars after a repeat does not play the repeated bars again.
- Keyboard shortcuts, in `src/practice/shortcuts.ts`: Space plays and pauses, the arrow keys move by bar (inside the loop while one is set, and within the pass of a repeat that is playing), L toggles the loop, minus and plus change the speed. A control that has focus keeps the keys it uses itself, and Ctrl, Command and Alt combinations stay with the browser.
- Layout: a phone held upright (`PHONE_QUERY` in `src/practice/usePhoneLayout.ts`) gets alphaTab's horizontal layout, the kit under it and thumb-sized buttons, with count-in, loop bars, the kit sound and volumes in a sheet opened by More, and a Tab button that lays the drum tab over the notation and back. Every other window, a phone held sideways included, gets the desktop arrangement: top bar, notation and drum tab side by side, kit, transport, with no page scroll. A window at most 520px tall (`SHORT_QUERY`) also shows the notation as one line, since a wrapped page would fill its short notation box with the title. The layout in use is on `.app` as `data-layout`.
- The Playwright tests read the audio the page sends to the speakers (`tests/e2e/audioMeter.ts`), so mute, volume, count-in and click are checked by what is heard, and read the colours the page draws (`tests/e2e/contrast.ts`) against WCAG AA.
