import { defineConfig } from 'vitest/config';

// Kept apart from vite.config.ts so unit tests do not run the alphaTab Vite plugin,
// which copies the sound font and fonts into public/ on every start.
export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
});
