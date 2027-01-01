<script setup lang="ts">
// The About page: where the files stay, the keys that work the player, who made the parts Kitlight is built
// from, and their licences. Each licence text is a plain file in public/licences, so it opens in the browser
// without a server.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import UiIcon from './UiIcon.vue';

const back = ref<HTMLAnchorElement | null>(null);

function closeOnEscape(event: KeyboardEvent): void {
  if (event.key === 'Escape') window.location.hash = '';
}

onMounted(() => {
  // The page covers the player, so the keyboard starts on it instead of on the controls behind.
  back.value?.focus();
  window.addEventListener('keydown', closeOnEscape);
});

onBeforeUnmount(() => window.removeEventListener('keydown', closeOnEscape));
</script>

<template>
  <section class="about" aria-labelledby="about-title" data-testid="about">
    <div class="about-page">
      <p class="about-back">
        <a ref="back" class="button" href="#"><UiIcon name="back" />Back to the player</a>
      </p>
      <h2 id="about-title">About Kitlight</h2>

      <h3>Your files never leave this device</h3>
      <p>
        Kitlight reads the tab file you open in your own browser. The file is never uploaded, and the site has no
        accounts, analytics, ads or backend. The page loads the app and its sounds from the site, and nothing else.
      </p>

      <h3>Keyboard shortcuts</h3>
      <dl class="shortcuts" data-testid="shortcuts">
        <div>
          <dt><kbd>Space</kbd></dt>
          <dd>Play or pause</dd>
        </div>
        <div>
          <dt><kbd>←</kbd><kbd>→</kbd></dt>
          <dd>Go back or forward one bar</dd>
        </div>
        <div>
          <dt><kbd>L</kbd></dt>
          <dd>Turn the loop on or off</dd>
        </div>
        <div>
          <dt><kbd>−</kbd><kbd>+</kbd></dt>
          <dd>Play slower or faster</dd>
        </div>
        <div>
          <dt><kbd>Esc</kbd></dt>
          <dd>Close this page</dd>
        </div>
      </dl>

      <h3>Credits and licences</h3>
      <ul class="credits">
        <li>
          <b>alphaTab</b> reads the tab file, draws the notation and plays it back. It is licensed under the
          Mozilla Public License 2.0 (MPL-2.0).
          Source code: <a href="https://github.com/CoderLine/alphaTab">github.com/CoderLine/alphaTab</a>.
          Licence text: <a href="licences/alphaTab-MPL-2.0.txt">MPL-2.0</a>.
        </li>
        <li>
          <b>GeneralUser GS</b> version 2.0.3, by S. Christian Collins, is the sound font the band plays with, and the
          drums too when the kit sound is General MIDI. The recorded kit sounds keep its percussion for every sound
          that is not a piece of the drawn kit, such as a conga, and for the click. It is licensed under the
          GeneralUser GS License v2.0.
          Website: <a href="https://www.schristiancollins.com/generaluser.php">schristiancollins.com</a>.
          Licence text: <a href="licences/GeneralUser-GS-licence.txt">GeneralUser GS License v2.0</a>.
        </li>
        <li data-testid="kit-sound-credits">
          The <b>Rock</b>, <b>Jazz</b>, <b>Metal</b>, <b>Studio</b> and <b>Brushes</b> kit sounds are recordings of
          real drums. For Kitlight, each hit's microphones are mixed to one channel, trimmed, brought to one level and
          packed into a sound font.
          <ul class="kit-sources">
            <li>
              Rock plays <b>Big Rusty Drums</b> by Karoryfer Samples, Jazz plays <b>Virtuosity Drums</b> by Versilian
              Studios and Karoryfer Samples, and Brushes plays <b>Swirly Drums</b> by Karoryfer Samples. The Rock, Metal
              and Studio kits play the cowbell of Virtuosity Drums, and every kit plays the tambourine of
              <b>VCSL</b> (Versilian Community Sample Library) by Versilian Studios. These libraries are dedicated to the
              public domain under CC0 1.0 Universal.
              Sources:
              <a href="https://github.com/sfzinstruments/karoryfer.big-rusty-drums">github.com/sfzinstruments/karoryfer.big-rusty-drums</a>,
              <a href="https://github.com/sfzinstruments/virtuosity_drums">github.com/sfzinstruments/virtuosity_drums</a>,
              <a href="https://github.com/sfzinstruments/karoryfer.swirly-drums">github.com/sfzinstruments/karoryfer.swirly-drums</a>
              and
              <a href="https://github.com/sgossner/VCSL">github.com/sgossner/VCSL</a>.
              Licence text: <a href="licences/CC0-1.0.txt">CC0 1.0 Universal</a>.
            </li>
            <li>
              Metal plays <b>MuldjordKit</b> by Lars Muldjord and the DrumGizmo team, with the cross-stick and the
              hi-hat pedal of DRSKit, and Studio plays <b>DRSKit</b> by the DrumGizmo team (Lars Muldjord and Bent
              Bisballe Nyeng) and Jes Eiler of DRSDrums. Both are used in the SFZ ports by kinwie and are licensed
              under Creative Commons Attribution 4.0 International (CC BY 4.0). Their makers are not connected with
              Kitlight and have not endorsed it.
              Sources:
              <a href="https://github.com/sfzinstruments/DrumGizmo.MuldjordKit">github.com/sfzinstruments/DrumGizmo.MuldjordKit</a>
              and
              <a href="https://github.com/sfzinstruments/DrumGizmo.DRSKit">github.com/sfzinstruments/DrumGizmo.DRSKit</a>.
              Licence text: <a href="licences/CC-BY-4.0.txt">CC BY 4.0</a>.
            </li>
          </ul>
        </li>
        <li>
          <b>Bravura</b> is the music font the notation is drawn with, by Steinberg Media Technologies GmbH. It is
          licensed under the SIL Open Font License 1.1.
          Source: <a href="https://github.com/steinbergmedia/bravura">github.com/steinbergmedia/bravura</a>.
          Licence text: <a href="licences/Bravura-OFL-1.1.txt">SIL Open Font License 1.1</a>.
        </li>
      </ul>

      <h3>Not affiliated</h3>
      <p>Kitlight is not affiliated with TabToolkit or Agile Partners.</p>

      <h3>Kitlight's own code</h3>
      <p>Copyright 2026 Kitlight. All rights reserved. The code is not published under an open-source licence.</p>
    </div>
  </section>
</template>

<style scoped>
.about {
  position: fixed;
  inset: 0;
  /* alphaTab draws its playback cursor at z-index 1000, so the page must sit above it. */
  z-index: 1100;
  overflow: auto;
  padding: 0 24px 64px;
  background: var(--bg);
  color: var(--text);
  line-height: 1.6;
}

/* One column of a width that reads well, in the middle of the window. */
.about-page {
  max-width: 44rem;
  margin: 0 auto;
}

/* The way back stays in reach however far the credits are scrolled. */
.about-back {
  position: sticky;
  top: 0;
  z-index: 1;
  margin: 0;
  padding: 16px 0 12px;
  background: var(--bg);
}

.about h2 {
  margin: 1rem 0 1.5rem;
  font-size: 1.9rem;
  line-height: 1.2;
}

.about h3 {
  margin: 2.25rem 0 0.6rem;
  font-size: 1.1rem;
  color: var(--accent);
}

.about p {
  margin: 0 0 0.9rem;
}

.about a:not(.button) {
  color: var(--focus);
}

/* Each key and what it does, side by side; the keys take the width of the widest of them. */
.shortcuts {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 10px 20px;
  margin: 0;
}

.shortcuts div {
  display: contents;
}

.shortcuts dt {
  display: flex;
  gap: 6px;
}

.shortcuts dd {
  margin: 0;
  align-self: center;
}

kbd {
  display: inline-grid;
  place-items: center;
  min-width: 1.9rem;
  height: 1.9rem;
  padding: 0 0.5rem;
  border: 1px solid var(--control-border);
  border-bottom-width: 2px;
  border-radius: 6px;
  background: var(--raised);
  font: inherit;
  font-size: 0.9rem;
}

.credits {
  padding-left: 1.25rem;
}

.credits li {
  margin-bottom: 0.9rem;
}

.kit-sources {
  margin-top: 0.5rem;
  padding-left: 1.25rem;
}

.kit-sources li {
  margin-bottom: 0.5rem;
}

@media (max-width: 640px) {
  .about {
    padding: 0 16px 48px;
  }
}
</style>
