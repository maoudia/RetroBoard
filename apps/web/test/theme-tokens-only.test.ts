import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Themes are token sets (change design-system-components, 3.3; docs/design-system.md): no component CSS lives in a theme file. */
const repo = join(__dirname, '..', '..', '..')
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]))
const themeFiles = walk(join(repo, 'packages', 'themes', 'src')).filter((f) => f.endsWith('.ts'))
const appFiles = walk(join(repo, 'apps', 'web', 'app')).filter((f) => /\.(vue|css)$/.test(f))
const rel = (f: string) => f.replace(`${repo}/`, '')

describe('themes hold tokens only', () => {
  it('has theme files to check', () => {
    expect(themeFiles.length).toBeGreaterThan(15)
  })

  it('a theme file imports nothing but fonts, its own types and the domain: no stylesheet of ours, no framework', () => {
    const bad = themeFiles
      .flatMap((f) =>
        [...readFileSync(f, 'utf8').matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map((m) => ({
          f: rel(f),
          spec: m[1]!,
        })),
      )
      .filter(
        ({ spec }) =>
          !(spec.startsWith('./') && !spec.endsWith('.css')) &&
          !spec.startsWith('@fontsource') &&
          spec !== '@retroboard/domain',
      )
    expect(bad.map((b) => `${b.f}: ${b.spec}`)).toEqual([])
  })

  it('a theme file carries no CSS rule, selector or style block (a texture or a motion is a name, drawn by the shared stylesheet)', () => {
    const bad = themeFiles.filter((f) =>
      /<style|\[data-|:hover|:focus|@media|querySelector|\.btn\b|\.note\b|!important/.test(readFileSync(f, 'utf8')),
    )
    expect(bad.map(rel)).toEqual([])
  })

  it('a rule written for one theme only sets custom properties, never component styles', () => {
    const offenders: string[] = []
    for (const f of appFiles) {
      for (const m of readFileSync(f, 'utf8').matchAll(/\[data-theme[^\]]*\][^{}]*\{([^{}]*)\}/g)) {
        const decls = m[1]!
          .split(';')
          .map((d) => d.trim())
          .filter(Boolean)
        if (decls.some((d) => !d.startsWith('--'))) offenders.push(`${rel(f)}: ${m[0].slice(0, 80)}`)
      }
    }
    expect(offenders).toEqual([])
  })
})
