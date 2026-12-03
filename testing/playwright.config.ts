import { defineConfig, devices } from '@playwright/test';

export const FRONTEND_URL = process.env.FRONTEND_URL ?? 'http://localhost:5173';
export const API_URL = process.env.API_URL ?? 'http://localhost:4000';

/**
 * This suite drives the real running product (never the source code) and judges
 * it by comparing what's on screen to the backend's own truth — see support/oracle.ts.
 * No fixed sleeps: every wait is either Playwright's own auto-waiting locators or
 * expect.poll against a real condition.
 */
export default defineConfig({
  testDir: './tests',
  // The backend's fault-injection endpoints (socket-kick/refuse/drop, sim-offline) are global —
  // they affect every incident's socket at once, not just the one under test. Running fully
  // parallel would let one spec's fault injection corrupt another's assertions. Serial execution
  // trades wall-clock time for determinism, which "keep cost and flakiness down" is explicitly
  // asking for — a deliberate choice, not an oversight (see docs/agent-log.md).
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['list'],
  ],
  // This dev machine renders WebGL in software (headless Chromium has no real GPU here —
  // "GPU stall due to ReadPixels" shows up in its own console repeatedly), so Cesium map
  // interactions genuinely take longer than they would on a machine with hardware
  // acceleration, especially with two map instances open across two browser contexts.
  // These timeouts are sized for that, not padding over flakiness in the app itself.
  //
  // Tracing is off, not just "off on success": continuously snapshotting two actively
  // rendering Cesium/WebGL canvases for a test's full duration turned out to be the actual
  // bottleneck (confirmed with --trace=off dropping one test from 2.5min to 12s), and
  // finalizing a large trace zip for a still-rendering context was itself slow enough to
  // produce a truncated/corrupt trace file. Screenshot + video on failure are lighter-weight
  // and still real evidence; see docs/agent-log.md for the full story.
  timeout: 45_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: FRONTEND_URL,
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    actionTimeout: 20_000,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    cwd: '..',
    url: `${API_URL}/api/health`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
