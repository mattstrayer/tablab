import { cp, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import vue from '@vitejs/plugin-vue';
import { alphaTab } from '@coderline/alphatab-vite';

// GitHub Pages serves a project site from a sub-path, so the deploy workflow sets KITLIGHT_BASE.
export default defineConfig({
  base: process.env.KITLIGHT_BASE ?? '/',
  plugins: [vue(), ...alphaTabWithoutFullCopy()],
});

// The alphaTab plugin copies every font and sound font in its package into public/. The app reads only the
// Bravura woff2 and the default sound font, so those two files are copied instead and the rest stay out of the build.
function alphaTabWithoutFullCopy(): Plugin[] {
  const copyNeeded: Plugin = {
    name: 'kitlight-alphatab-assets',
    enforce: 'pre',
    async buildStart() {
      const distDir = path.dirname(fileURLToPath(import.meta.resolve('@coderline/alphatab')));
      const publicDir = path.resolve('public');
      // Clears the copies an earlier build left, so a file dropped from the list does not stay in public/.
      await rm(path.join(publicDir, 'font'), { recursive: true, force: true });
      await rm(path.join(publicDir, 'soundfont'), { recursive: true, force: true });
      await mkdir(path.join(publicDir, 'font'), { recursive: true });
      await mkdir(path.join(publicDir, 'soundfont'), { recursive: true });
      await cp(path.join(distDir, 'font/Bravura.woff2'), path.join(publicDir, 'font/Bravura.woff2'));
      await cp(path.join(distDir, 'soundfont/default.sf3'), path.join(publicDir, 'soundfont/default.sf3'));
    },
  };
  return alphaTab()
    .filter((plugin) => plugin.name !== 'vite-plugin-alphatab-copy')
    .concat(copyNeeded);
}
