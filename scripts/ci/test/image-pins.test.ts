import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const read = (path: string): string => readFileSync(`${root}${path}`, 'utf8')
type Json = { [key: string]: Json | string | boolean | undefined }
const json = (path: string): Json => JSON.parse(read(path)) as Json
/** The string at a path of keys inside a JSON file. */
const at = (path: string, ...keys: string[]): string =>
  keys.reduce<Json | string | boolean | undefined>(
    (node, key) => (typeof node === 'object' ? node[key] : undefined),
    json(path),
  ) as string
const exact = (range: string): string => range.replace(/^[^0-9]*/, '')

describe('container image pins (openspec scorecard-hardening)', () => {
  const dockerfile = read('Dockerfile')

  it('pins every FROM line by digest', () => {
    const froms = dockerfile.split('\n').filter((l) => /^FROM\s/.test(l))
    expect(froms.length).toBeGreaterThan(0)
    for (const line of froms) {
      const image = line.split(/\s+/).find((word, i) => i > 0 && !word.startsWith('--')) ?? ''
      // A stage name (FROM build AS worker-build) is not an image.
      if (/^(build|worker-build)$/.test(image)) continue
      expect(image).toMatch(/@sha256:[0-9a-f]{64}$/)
    }
  })

  it('uses the same base image digest on every FROM line', () => {
    const digests = new Set(dockerfile.match(/@sha256:[0-9a-f]{64}/g))
    expect(digests.size).toBe(1)
  })

  // Node crashes under QEMU (release 1.91.1, "Illegal instruction"): it only ever runs on the build platform.
  it('never runs Node under emulation: only the stages on $BUILDPLATFORM run npm, pnpm or node', () => {
    const native = new Set<string>()
    for (const stage of dockerfile.split(/^(?=FROM\s)/m).filter((s) => s.startsWith('FROM'))) {
      const [, flag, base = '', name = ''] = /^FROM\s+(--platform=\S+\s+)?(\S+)(?:\s+AS\s+(\S+))?/.exec(stage) ?? []
      if (flag?.trim() === '--platform=$BUILDPLATFORM' || native.has(base)) {
        native.add(name)
        continue
      }
      const runs = stage
        .replace(/\\\n/g, ' ')
        .split('\n')
        .filter((l) => l.startsWith('RUN '))
      for (const run of runs) expect(run).not.toMatch(/(^RUN|&&|;|\|)\s*(npm|npx|pnpm|corepack|node)\s/)
    }
    expect(native.has('build')).toBe(true)
  })

  it('installs packages with npm ci from a lockfile, never npm install <package>', () => {
    expect(dockerfile).not.toMatch(/(^|[^p])npm install\b/m)
    expect(dockerfile).not.toMatch(/corepack@latest/)
    expect(dockerfile.match(/npm ci /g)?.length).toBe(3)
    expect(dockerfile.match(/npm ci [^\n]*--omit=dev --ignore-scripts/g)?.length).toBe(3)
  })

  it('keeps Wrangler at the version of the workspace', () => {
    const wanted = exact(at('package.json', 'devDependencies', 'wrangler'))
    expect(at('docker/runtime/package.json', 'dependencies', 'wrangler')).toBe(wanted)
    expect(at('docker/runtime/package-lock.json', 'packages', 'node_modules/wrangler', 'version')).toBe(wanted)
  })

  it('keeps ws at the version of the relay', () => {
    const wanted = exact(at('apps/relay/package.json', 'dependencies', 'ws'))
    expect(at('docker/relay/package.json', 'dependencies', 'ws')).toBe(wanted)
    expect(at('docker/relay/package-lock.json', 'packages', 'node_modules/ws', 'version')).toBe(wanted)
  })

  it('pins every locked package by integrity hash', () => {
    for (const dir of ['runtime', 'relay', 'tools']) {
      const packages = json(`docker/${dir}/package-lock.json`).packages as Record<string, { integrity?: string }>
      const entries = Object.entries(packages).filter(([name]) => name !== '')
      expect(entries.length).toBeGreaterThan(0)
      for (const [, entry] of entries) expect(entry.integrity).toMatch(/^sha512-/)
    }
  })

  it('has Dependabot watch the base image and each lockfile directory', () => {
    const dependabot = read('.github/dependabot.yml')
    expect(dependabot).toMatch(/package-ecosystem: docker/)
    for (const dir of ['/docker/runtime', '/docker/relay', '/docker/tools']) expect(dependabot).toContain(dir)
  })
})
