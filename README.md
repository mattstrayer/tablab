# Kitlight

A web app that opens a Guitar Pro (`.gp3`, `.gp4`, `.gp5`, `.gpx`, `.gp`) or MusicXML tab file from your own device, draws the drum track, plays it back and lights a drawn drum kit as each hit sounds. Files are read in the browser and never uploaded; the app has no accounts, analytics, ads or backend.

Built with Vite, Vue 3, TypeScript and [alphaTab](https://www.alphatab.net/) (MPL-2.0), which draws the notation and plays it with its synthesizer and the bundled GeneralUser GS sound font.

## Develop

```sh
pnpm install
pnpm dev          # local dev server
pnpm typecheck
pnpm test         # Vitest unit tests
pnpm test:e2e     # Playwright in Chromium, Firefox and WebKit (builds and serves the app)
pnpm make-samples # rewrite the sample files in tests/fixtures from the demo groove
```

## How it fits together

- `src/player/engine.ts` is the only module that creates and drives the alphaTab player (`src/kit/drumHits.ts` only reads its MIDI event types): it loads a file's bytes with `api.load`, draws the first percussion track, and plays with `PlayerMode.EnabledSynthesizer`.
- The sound font is fetched after the first paint. Audio starts on an audio worklet; if the worklet has not reported ready a few seconds after everything is loaded, `src/player/outputWatchdog.ts` rebuilds the player on `PlayerOutputMode.WebAudioScriptProcessor`.
- `src/demo/demoGroove.ts` is an original four-bar groove that plays when no file is open. No song is bundled.
- `tests/fixtures` holds sample files written for Kitlight, and two of alphaTab's own feature samples, `Drums.gp5` and `Percussion.gp`, copied unchanged from its repository (MPL-2.0).

## The lit drum kit

`src/kit/DrumKit.vue` draws an original kit as SVG, as the drummer sees it, and shows it only while the selected track is a percussion track. It lights from alphaTab's `midiEventsPlayed` event (note-on only), which reports a note when the visitor hears it, so lights follow the audio and never a timer of their own.

- `src/kit/mapping.ts` turns a General MIDI note key into a piece and a state (open and closed hi-hat, ride bow, bell and edge, cross-stick). Guitar Pro 6 to 8 articulations play their output MIDI number, so the same table serves them. A key with no piece, such as the cowbell, is shown by name on the "other" strip.
- `src/kit/drumHits.ts` keeps the heard hits of the followed track. alphaTab reports a heard event with the first track that used its channel and all drum tracks share channel 9, so each track's keys come from the MIDI file alphaTab generates (`midiLoad`). Two drum tracks that play the same key cannot be told apart.
- `src/kit/kitLights.ts` holds which pieces are lit. A piece fades in over 150 ms (CSS in `DrumKit.vue`), stays lit for `LIT_HOLD_MS` after its latest hit and fades out. With reduced motion set, pieces light with no fade.
