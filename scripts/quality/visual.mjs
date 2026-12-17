/**
 * Runs the visual regression (change visual-regression): starts the browser of the pinned Playwright Linux image in a
 * container, runs tests/visual against it and stops it. Extra arguments go to Playwright (`--update-snapshots=all`).
 */
import { spawn, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

// The image of the e2e jobs (.github/workflows/e2e.yml): one tag and digest to bump, with @playwright/test.
const workflow = readFileSync(new URL('../../.github/workflows/e2e.yml', import.meta.url), 'utf8')
const image = /image: (mcr\.microsoft\.com\/playwright:v([\d.]+)-noble@sha256:[0-9a-f]{64})/.exec(workflow)
if (!image) throw new Error('No pinned Playwright image in .github/workflows/e2e.yml')
const [, ref, version] = image

const wsPort = Number(process.env.VISUAL_WS_PORT ?? 3939)
const name = `retroboard-visual-${wsPort}`
const docker = process.env.DOCKER ?? 'docker'

const started = spawnSync(
  docker,
  [
    'run',
    '--detach',
    '--rm',
    '--init',
    '--ipc=host',
    '--name',
    name,
    '--publish',
    `127.0.0.1:${wsPort}:${wsPort}`,
    ref,
    'npx',
    '--yes',
    `playwright@${version}`,
    'run-server',
    '--port',
    String(wsPort),
    '--host',
    '0.0.0.0',
  ],
  { stdio: ['ignore', 'ignore', 'inherit'] },
)
if (started.status !== 0) process.exit(started.status ?? 1)

const stop = () => spawnSync(docker, ['rm', '--force', name], { stdio: 'ignore' })
process.on('SIGINT', () => {
  stop()
  process.exit(130)
})
process.on('SIGTERM', () => {
  stop()
  process.exit(143)
})

try {
  // The server prints its address once it listens (the package is downloaded first).
  const deadline = Date.now() + 180_000
  for (;;) {
    const logs = spawnSync(docker, ['logs', name], { encoding: 'utf8' })
    if (logs.status !== 0) throw new Error('The browser container stopped before it listened')
    if (logs.stdout.includes('Listening on')) break
    if (Date.now() > deadline) throw new Error(`The browser server did not start:\n${logs.stdout}${logs.stderr}`)
    await sleep(500)
  }
  const code = await new Promise((resolve) => {
    spawn('pnpm', ['exec', 'playwright', 'test', '--config', 'playwright.visual.config.ts', ...process.argv.slice(2)], {
      stdio: 'inherit',
      env: { ...process.env, VISUAL_WS: `ws://127.0.0.1:${wsPort}/` },
    }).on('close', (status) => resolve(status ?? 1))
  })
  stop()
  process.exit(code)
} finally {
  stop()
}
