import { defineConfig, devices } from '@playwright/test'

// Visual regression (tests/visual, change visual-regression): not part of the e2e suite, run by `pnpm visual`.
// The server runs here, the browser runs in the pinned Linux image (scripts/quality/visual.mjs), so a macOS laptop and
// the CI runner compare against the same pictures. Rendering on another platform would only produce noise: refused.
const ws = process.env.VISUAL_WS
if (!ws)
  throw new Error('Run the visual checks with `pnpm visual` (the browser has to be the one of the pinned Linux image).')
const port = Number(process.env.E2E_PORT ?? 8790)

export default defineConfig({
  testDir: 'tests/visual',
  // One file name per picture, no platform suffix: there is one rendering platform.
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  outputDir: 'test-results/visual',
  timeout: 120_000,
  // A missing baseline fails (it is written only by `pnpm visual:update`).
  updateSnapshots: 'none',
  // A full-page picture of a busy runner can take seconds: more time than the e2e checks.
  expect: { timeout: 30_000, toHaveScreenshot: { animations: 'disabled', caret: 'hide', scale: 'css' } },
  fullyParallel: true,
  workers: Number(process.env.E2E_WORKERS ?? 2),
  retries: 0,
  reporter: process.env.CI
    ? [['github'], ['html', { open: 'never', outputFolder: 'playwright-report/visual' }]]
    : 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 800 },
    baseURL: `http://127.0.0.1:${port}`,
    // The browser lives in a container: its 127.0.0.1 is forwarded to the server of this machine.
    connectOptions: { wsEndpoint: ws, exposeNetwork: '<loopback>' },
    contextOptions: { reducedMotion: 'reduce' },
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
    video: 'off',
  },
  webServer: {
    command: `npx wrangler dev --port ${port} --ip 127.0.0.1`,
    url: `http://127.0.0.1:${port}/healthz`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
