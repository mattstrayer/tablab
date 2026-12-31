<script setup lang="ts">
// The About page: where the files stay, who made the parts Kitlight is built from, and their licences.
// Each licence text is a plain file in public/licences, so it opens in the browser without a server.
</script>

<template>
  <section class="about" aria-labelledby="about-title" data-testid="about">
    <p class="about-back"><a class="button" href="#">Back to the player</a></p>
    <h2 id="about-title">About Kitlight</h2>

    <h3>Your files never leave this device</h3>
    <p>
      Kitlight reads the tab file you open in your own browser. The file is never uploaded, and the site has no
      accounts, analytics, ads or backend. The page loads the app and its sound font from the site, and nothing else.
    </p>

    <h3>Credits and licences</h3>
    <ul class="credits">
      <li>
        <b>alphaTab</b> reads the tab file, draws the notation and plays it back. It is licensed under the
        Mozilla Public License 2.0 (MPL-2.0).
        Source code: <a href="https://github.com/CoderLine/alphaTab">github.com/CoderLine/alphaTab</a>.
        Licence text: <a href="licences/alphaTab-MPL-2.0.txt">MPL-2.0</a>.
      </li>
      <li>
        <b>GeneralUser GS</b> version 2.0.3, by S. Christian Collins, is the sound font the drums and the band play
        with. It is licensed under the GeneralUser GS License v2.0.
        Website: <a href="https://www.schristiancollins.com/generaluser.php">schristiancollins.com</a>.
        Licence text: <a href="licences/GeneralUser-GS-licence.txt">GeneralUser GS License v2.0</a>.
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
  </section>
</template>

<style scoped>
.about {
  position: fixed;
  inset: 0;
  /* alphaTab draws its playback cursor at z-index 1000, so the page must sit above it. */
  z-index: 1100;
  overflow: auto;
  padding: 24px 24px 48px;
  background: var(--bg);
  color: var(--text);
  line-height: 1.55;
}

.about > * {
  max-width: 46rem;
}

.about h2 {
  margin: 0.5rem 0 1.25rem;
  font-size: 1.6rem;
}

.about h3 {
  margin: 1.75rem 0 0.5rem;
  font-size: 1.1rem;
  color: var(--accent);
}

.about a:not(.button) {
  color: var(--focus);
}

.credits {
  padding-left: 1.25rem;
}

.credits li {
  margin-bottom: 0.9rem;
}
</style>
