import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.KITLIGHT_E2E_PORT ?? 4173);

// The iPhone-sized window in Chromium: the iPhone's size, touch and user agent without its engine.
// Chromium gates the build, so the phone layout is held there; `iphone-webkit` runs it on WebKit too.
const { defaultBrowserType: _engine, ...iPhone } = devices['iPhone 15'];

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  retries: 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure' },
  webServer: {
    command: `pnpm build && pnpm preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    // A server already on the port may be another checkout's build, so every run starts its own build here
    // and stops, with an error, when something else already holds the port.
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /phone\.spec/ },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: /phone\.spec/ },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /phone\.spec/ },
    { name: 'iphone', use: { ...iPhone, browserName: 'chromium' }, testMatch: /phone\.spec/ },
    { name: 'iphone-webkit', use: { ...devices['iPhone 15'] }, testMatch: /phone\.spec/ },
  ],
});
