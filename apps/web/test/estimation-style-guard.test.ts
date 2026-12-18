import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** The estimation components borrow the product's look (change board-estimation-phase, task 4.3): no rule of their own for a button, chip, panel, menu or dialog, no colour or size written by hand. */
const dir = join(__dirname, '../app/components/estimation')
const files = readdirSync(dir).filter((f) => f.endsWith('.vue'))
const styleOf = (f: string) => readFileSync(join(dir, f), 'utf8').match(/<style[^>]*>([\s\S]*?)<\/style>/)?.[1] ?? ''

describe('components/estimation styles', () => {
  it('has components to guard', () => {
    expect(files.length).toBeGreaterThan(5)
  })

  it.each(files)('%s writes no colour by hand and no size off the scale', (f) => {
    const css = styleOf(f)
    expect(css.match(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|oklch\(|(?<![-\w])(white|black)(?![-\w])/gi) ?? []).toEqual([])
    const values = (prop: string) => [...css.matchAll(new RegExp(`${prop}:\\s*([^;]+);`, 'g'))].map((m) => m[1]!.trim())
    expect(values('font-size').filter((v) => !/^(calc\()?var\(--fs-/.test(v))).toEqual([])
    expect(values('border-radius').filter((v) => !/^(var\(--r-|0$|50%|inherit)/.test(v))).toEqual([])
  })

  it.each(files)('%s defines no look of the shared controls', (f) => {
    const selectors = [...styleOf(f).matchAll(/(^|\})\s*([^{}@]+)\{/g)].map((m) => m[2]!.trim())
    const own = selectors.filter(
      (s) => /(^|[\s,>.])(btn|chip|panel|menu|dd-item|dlg|dialog|seg|badge)\b/.test(s) || /^(button|dialog)\b/.test(s),
    )
    expect(own).toEqual([])
  })
})
