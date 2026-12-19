import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = fileURLToPath(new URL('.', import.meta.url))

/** Nuxt sets `import.meta.client` and `import.meta.server` at build time. Under vitest they read a global a test sets (`globalThis.__client = true`, `__server`), false by default, so a file can run its browser or prerender branches. */
const nuxtClientFlag = {
  name: 'nuxt-client-flag',
  enforce: 'pre' as const,
  transform(code: string, id: string) {
    if (!id.includes('/apps/web/app/') || !/import\.meta\.(client|server)/.test(code)) return null
    return code
      .replaceAll('import.meta.client', '(globalThis as { __client?: boolean }).__client === true')
      .replaceAll('import.meta.server', '(globalThis as { __server?: boolean }).__server === true')
  },
}

export default defineConfig({
  plugins: [nuxtClientFlag],
  resolve: {
    alias: {
      '~~': `${root}apps/web`,
      '~': `${root}apps/web/app`,
      // Resolve workspace packages to sources relative to this config, so mutation testing
      // (which copies the repo to a sandbox) runs the mutated copies, not the originals.
      '@retroboard/exporters/poker': `${root}packages/exporters/src/poker.ts`,
      ...Object.fromEntries(
        ['domain', 'application', 'protocol', 'exporters', 'crypto', 'sync', 'i18n', 'themes', 'testkit'].map((p) => [
          `@retroboard/${p}`,
          `${root}packages/${p}/src/index.ts`,
        ]),
      ),
    },
  },
  test: {
    // Raw Allure results for the aggregated report; off unless the CI sets ALLURE_RESULTS_DIR (Stryker runs untouched).
    ...(process.env.ALLURE_RESULTS_DIR
      ? {
          setupFiles: ['allure-vitest/setup'],
          reporters: ['default', 'json', ['allure-vitest/reporter', { resultsDir: process.env.ALLURE_RESULTS_DIR }]],
          outputFile: { json: 'reports/unit/results.json' },
        }
      : {}),
    include: ['apps/*/test/**/*.test.ts', 'packages/*/test/**/*.test.ts', 'scripts/*/test/**/*.test.ts'],
    environment: 'node',
    // Key derivation in the vault tests is slow on a shared CI runner under coverage: the default 5 s timed out there.
    testTimeout: 30_000,
    environmentMatchGlobs: undefined,
    coverage: {
      provider: 'v8',
      include: ['apps/relay/src/**', 'packages/*/src/**', 'apps/web/app/{stores,composables,utils}/**'],
      reporter: ['text-summary', 'json-summary', 'html'],
      // Ratchet: every statement, branch, function and line of the sources is covered. Never lower it. A line that cannot be
      // reached is dead code and is removed; nothing is excluded to hide a gap.
      thresholds: {
        'packages/*/src/**': { statements: 100, branches: 100, functions: 100, lines: 100 },
        'apps/relay/src/**': { statements: 100, branches: 100, functions: 100, lines: 100 },
        // The web stores, composables and utils (change code-health-for-agents): measured on 2026-12-19 (97.8 / 93.7 / 94.9 / 98.3),
        // set just under it. A ratchet: raise it with every test added, never lower it.
        'apps/web/app/**': { statements: 97, branches: 93, functions: 94, lines: 98 },
      },
    },
  },
})
