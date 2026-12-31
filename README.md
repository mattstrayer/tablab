# Kitlight

A web app that opens a Guitar Pro (`.gp3`, `.gp4`, `.gp5`, `.gpx`, `.gp`) or MusicXML tab file from your own device, draws the drum track and plays it back. Files are read in the browser and never uploaded; the app has no accounts, analytics, ads or backend.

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

- `src/player/engine.ts` is the only module that talks to alphaTab: it loads a file's bytes with `api.load`, draws the first percussion track, and plays with `PlayerMode.EnabledSynthesizer`.
- The sound font is fetched after the first paint. Audio starts on an audio worklet; if the worklet has not reported ready a few seconds after everything is loaded, `src/player/outputWatchdog.ts` rebuilds the player on `PlayerOutputMode.WebAudioScriptProcessor`.
- `src/demo/demoGroove.ts` is an original four-bar groove that plays when no file is open. No song is bundled.
- `tests/fixtures` holds sample files written for Kitlight.
