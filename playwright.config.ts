import { readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { defineConfig, devices } from '@playwright/test'
import { SCREENS } from './tests/e2e/screens'

const port = Number(process.env.E2E_PORT ?? 8787)

// The relay under test (change portable-relay-core): `workerd` is `wrangler dev` (the Worker and the Durable Object, the default),
// `node` is the Node adapter serving the same generated site. The specs are the same on both; only the server differs.
const target = process.env.E2E_TARGET ?? 'workerd'
// The fake Microsoft (change user-drive-storage, group 3): the site offers OneDrive with this client id, the endpoints point at the
// fake, and the worker script of the provider may connect to it. Production sets none of this.
const graphPort = Number(process.env.E2E_GRAPH_PORT ?? 8789)
const fakeProvider = {
  ONEDRIVE_CLIENT_ID: '11111111-2222-4333-8444-555555555555',
  DROPBOX_CLIENT_ID: 'e2eappkey000001',
  GDRIVE_CLIENT_ID: '1234567890-e2eclient.apps.googleusercontent.com',
  FAKE_PROVIDER_ORIGINS: `http://127.0.0.1:${graphPort}`,
}
if (target !== 'workerd' && target !== 'node') throw new Error(`E2E_TARGET must be workerd or node, got "${target}"`)
// The Node target bundles the adapter first. Its per-address caps are off: every test of a worker comes from 127.0.0.1.
const servers = {
  workerd: {
    command: `npx wrangler dev --port ${port} --ip 127.0.0.1 ${Object.entries(fakeProvider)
      .map(([k, v]) => `--var ${k}:${v}`)
      .join(' ')}`,
    env: {},
  },
  node: {
    command: 'pnpm --filter @retroboard/relay build:node && node apps/relay/dist/node.mjs',
    env: {
      PORT: String(port),
      HOST: '127.0.0.1',
      PUBLIC_DIR: 'apps/web/.output/public',
      RATE_LIMIT_PER_MIN: '0',
      MAX_CONNECTIONS_PER_ADDRESS: '0',
      MAX_CONNECTS_PER_MINUTE: '0',
      ...fakeProvider,
    },
  },
}
// CI keeps one worker unless the job says otherwise: the gate of a change sets E2E_WORKERS=3 (e2e.yml, the runners of a public
// repository have 4 cores), the nightly engines stay at one because WebKit renders in software there.
// Every test uses its own room, so a developer machine runs a third of its cores (at most 4): the core gate takes a
// couple of minutes, not a quarter of an hour. E2E_WORKERS overrides both.
const workers = Number(
  process.env.E2E_WORKERS ?? (process.env.CI ? 1 : Math.min(4, Math.max(1, Math.floor(availableParallelism() / 3)))),
)

// The nightly run (.github/workflows/nightly.yml, workflow name "Nightly") has its own gate (docs/roadmap.md, docs/quality.md):
// two retries (a test that needs one is reported flaky) and a quarantine list that does not fail the run.
const nightly = process.env.GITHUB_WORKFLOW === 'Nightly'

// Desktop Chromium (`chromium`) runs every spec; the other engines (firefox, webkit) and the device classes (phone, tablet, tv)
// run the layout specs only (tests/e2e/layout.json): layout, overflow, touch, navigation and the main journeys.
const layout = (JSON.parse(readFileSync('tests/e2e/layout.json', 'utf8')) as { specs: string[] }).specs.map(
  (s) => `**/${s}.spec.ts`,
)

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  // Every test has its own room and its own browser context: tests of one file run side by side and the shards are even.
  fullyParallel: true,
  workers,
  // Parallel workers load the machine and the dev server: a test that fails once and passes again is reported as flaky.
  retries: nightly ? 2 : process.env.CI || workers > 1 ? 1 : 0,
  // CI keeps everything for the quality site (GitHub Pages) and the run artifacts.
  reporter: process.env.CI
    ? [
        ['github'],
        ['html', { open: 'never' }],
        ['json', { outputFile: 'playwright-report/results.json' }],
        ['junit', { outputFile: 'playwright-report/junit.xml' }],
        // Raw Allure results, aggregated with the unit results into one report (quality.yml, change allure-report-aggregation).
        ...(process.env.ALLURE_RESULTS_DIR
          ? [
              [
                'allure-playwright',
                { resultsDir: process.env.ALLURE_RESULTS_DIR, detail: false, suiteTitle: false },
              ] as const,
            ]
          : []),
        ...(nightly ? [['./scripts/quality/quarantine-reporter.mjs'] as const] : []),
      ]
    : 'list',
  use: {
    locale: 'fr-FR',
    baseURL: `http://127.0.0.1:${port}`,
    // The suite exercises every option: start in advanced mode (the product default is simple, change simple-advanced-mode).
    // The default theme is pinned: without it the app picks the seasonal one (noel in December), a dark surface that breaks the contrast audits.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: `http://127.0.0.1:${port}`,
          localStorage: [
            { name: 'retroboard:settings', value: JSON.stringify({ uiMode: 'advanced', defaultTheme: 'studio' }) },
          ],
        },
      ],
    },
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // E2E_NO_VIDEO: CI-like runs on machines without Playwright's ffmpeg.
    video: process.env.CI && !process.env.E2E_NO_VIDEO ? 'retain-on-failure' : 'off',
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  // Locally only Chromium is installed. CI runs the other projects (see .github/workflows/e2e.yml).
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.E2E_REDUCED_MOTION ? { contextOptions: { reducedMotion: 'reduce' as const } } : {}),
      },
    },
    ...(process.env.CI
      ? [
          { name: 'firefox', testMatch: layout, use: { ...devices['Desktop Firefox'] } },
          // WebKit on Linux CI renders in software: continuous effects (ambient canvas, blur,
          // infinite animations) made every test 4 to 5 times slower. Reduced motion is a
          // supported mode of the app, and Chromium and Firefox still cover the animated paths.
          // Slow software rendering on the Linux runners: the same checks, more time to see them, and two retries (a spec that needs one is reported flaky).
          {
            name: 'webkit',
            testMatch: layout,
            timeout: 90_000,
            retries: 2,
            expect: { timeout: 20_000 },
            use: { ...devices['Desktop Safari'], contextOptions: { reducedMotion: 'reduce' } },
          },
          // The device classes: a phone, a tablet, a TV. Layout specs only (tests/e2e/layout.json).
          { name: 'phone', testMatch: layout, use: { ...devices['Pixel 7'] } },
          {
            name: 'tablet',
            testMatch: layout,
            use: { ...devices['Desktop Chrome'], viewport: SCREENS.tablet },
          },
          {
            name: 'tv',
            testMatch: layout,
            use: { ...devices['Desktop Chrome'], viewport: SCREENS.tv },
          },
        ]
      : []),
  ],
  // Serves the generated site and the relay: the Worker and the Durable Object exactly like production, or the Node adapter.
  webServer: [
    {
      ...servers[target],
      url: `http://127.0.0.1:${port}/healthz`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
    // The fake Microsoft the OneDrive specs sign in to.
    {
      command: 'node tests/e2e/support/run-fake-graph.mjs',
      url: `http://127.0.0.1:${graphPort}/healthz`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: { E2E_GRAPH_PORT: String(graphPort), E2E_PORT: String(port) },
    },
  ],
})
