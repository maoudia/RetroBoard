import { readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
// @ts-expect-error plain node module shared with the render script
import { accent, brandName, OTHER_OUTPUTS, PUBLISHED, RENDERS, SCREENSHOTS, sourceHashes, VARIANTS } from '../lib.mjs'

// The committed renders are made from the SVG sources by `pnpm brand:render` (change brand-identity): a source that changed
// without a new render fails here, with the command to run.
const recorded = JSON.parse(readFileSync('docs/brand/renders.json', 'utf8')) as {
  sources: Record<string, string>
  renders: string[]
}
const now = sourceHashes() as Record<string, string>
const png = (f: string) => {
  const b = readFileSync(f)
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20), signature: b.subarray(1, 4).toString() }
}

describe('brand renders', () => {
  it.each(Object.keys(now))('%s: the renders are not older than this source (run pnpm brand:render)', (source) => {
    expect(recorded.sources[source]).toBe(now[source])
  })

  it('records every render the script writes', () => {
    expect(recorded.renders).toEqual(Object.keys(RENDERS).sort())
  })

  it.each(Object.entries(RENDERS) as [string, [number, number]][])('%s is a PNG of %j', (file, [width, height]) => {
    expect(png(file)).toEqual({ width, height, signature: 'PNG' })
  })

  it('keeps the share images under 200 kB', () => {
    for (const lang of ['fr', 'en']) expect(statSync(`apps/web/public/og/${lang}.png`).size).toBeLessThan(200_000)
  })

  it('serves the brand kit files as the charter holds them', () => {
    for (const f of PUBLISHED as string[])
      expect(readFileSync(`apps/web/public/brand/${f}`).equals(readFileSync(`docs/brand/${f}`)), f).toBe(true)
  })

  it('writes the other outputs', () => {
    for (const f of OTHER_OUTPUTS as string[]) expect(statSync(f).size).toBeGreaterThan(0)
  })

  it('has the press-kit screenshots', () => {
    for (const name of SCREENSHOTS as string[])
      for (const variant of VARIANTS as string[])
        expect(statSync(`docs/brand/screenshots/${name}-${variant}.webp`).size).toBeGreaterThan(1000)
  })

  it('takes the manifest name and theme colour from the brand name and the accent token', () => {
    const manifest = JSON.parse(readFileSync('apps/web/public/manifest.webmanifest', 'utf8'))
    expect(manifest).toMatchObject({ name: brandName(), short_name: brandName(), theme_color: accent() })
  })

  it('has no black in the marks: the darkest colour is the night blue of the charter', () => {
    for (const f of ['favicon', 'mark', 'lockup', 'mark-mono', 'lockup-mono']) {
      const svg = readFileSync(`docs/brand/${f}.svg`, 'utf8')
      expect(svg, f).not.toMatch(/#0{3}\b|#0{6}|#020618/i)
      if (!f.endsWith('mono')) expect(svg, f).toContain('linearGradient')
    }
  })
})
