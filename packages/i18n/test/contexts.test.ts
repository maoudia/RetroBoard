import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { fr } from '../src/fr'

const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const files = import.meta.glob('../src/fr/*.ts', { eager: true }) as Record<
  string,
  Record<string, Record<string, string>>
>
const enFiles = import.meta.glob('../src/en/*.ts', { eager: true }) as Record<
  string,
  Record<string, Record<string, string>>
>
const dictOf = (mod: Record<string, Record<string, string>>) => Object.values(mod)[0]!

describe('dictionaries split per context (change code-health-for-agents)', () => {
  it('has the same files in both languages', () => {
    const names = (o: object) =>
      Object.keys(o)
        .map((p) => p.split('/').pop())
        .sort()
    expect(names(enFiles)).toEqual(names(files))
  })

  for (const [path, mod] of Object.entries(files)) {
    const name = path.split('/').pop()!
    it(`${name}: same keys and placeholders in fr and en`, () => {
      const f = dictOf(mod)
      const e = dictOf(enFiles[path.replace('/fr/', '/en/')]!)
      expect(Object.keys(e).sort()).toEqual(Object.keys(f).sort())
      for (const k of Object.keys(f)) expect(params(e[k]!), k).toEqual(params(f[k]!))
    })
  }

  it('keeps a key in one file only', () => {
    const all = Object.values(files).flatMap((m) => Object.keys(dictOf(m)))
    expect(new Set(all).size).toBe(all.length)
    expect(all.length).toBe(Object.keys(fr).length)
  })
})

/** Unused keys: a ratchet (the baseline only goes down). A key counts as used when its text, its plural base or a dynamic prefix appears in the sources. */
const ROOTS = ['apps/web/app', 'apps/web/test', 'apps/relay/src', 'apps/mcp/src', 'packages', 'tests', 'scripts']
const SKIP = new Set(['node_modules', '.nuxt', '.output', 'dist', 'coverage', 'i18n'])
function* walk(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    if (SKIP.has(n)) continue
    const p = join(dir, n)
    const s = statSync(p)
    if (s.isDirectory()) yield* walk(p)
    else if (/\.(ts|vue|mjs)$/.test(n)) yield p
  }
}

describe('unused message keys', () => {
  it('stays under the baseline', () => {
    const root = join(__dirname, '../../..')
    let src = ''
    for (const r of ROOTS) {
      try {
        for (const f of walk(join(root, r))) src += readFileSync(f, 'utf8') + '\n'
      } catch {
        /* a root that does not exist */
      }
    }
    const dynamic = [...src.matchAll(/['"`]([\w.-]+\.)\$\{/g)].map((m) => m[1]!)
    const unused = Object.keys(fr).filter((k) => {
      const base = k.replace(/\.(one|other)$/, '')
      return (
        !src.includes(`'${base}'`) &&
        !src.includes(`"${base}"`) &&
        !src.includes(`\`${base}\``) &&
        !dynamic.some((d) => k.startsWith(d))
      )
    })
    expect(unused.length, unused.slice(0, 20).join(', ')).toBeLessThanOrEqual(UNUSED_BASELINE)
  })
})
const UNUSED_BASELINE = 117
