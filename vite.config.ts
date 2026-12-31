import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { alphaTab } from '@coderline/alphatab-vite';

// GitHub Pages serves a project site from a sub-path, so the deploy workflow sets KITLIGHT_BASE.
export default defineConfig({
  base: process.env.KITLIGHT_BASE ?? '/',
  plugins: [vue(), alphaTab()],
});
