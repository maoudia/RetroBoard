import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '../../..')
const read = (f: string) => readFileSync(join(root, f), 'utf8')
const TOKENS = ['lit', 'shade', 'plate', 'rim', 'hollow', 'hollow-in', 'chip-bg', 'chip-shadow']

describe('the material of the controls (change component-material)', () => {
  it('defines each token from the colours of the theme, and no theme sets one', () => {
    const controls = read('packages/ui/src/controls.css')
    for (const t of TOKENS) expect(controls, t).toMatch(new RegExp(`^\\s+--${t}:`, 'm'))
    for (const f of globSync('packages/themes/src/*.ts', { cwd: root }))
      expect(read(f), f).not.toMatch(new RegExp(`--(${TOKENS.join('|')})\\b`))
  })

  it('the chosen segment is a raised chip, and no component draws an accent underline instead', () => {
    expect(read('packages/ui/src/controls.css')).toMatch(/\.pick-seg button\.on \{\s+background: var\(--chip-bg\);/)
    for (const f of globSync('apps/web/app/**/*.vue', { cwd: root }))
      expect(read(f), f).not.toMatch(/inset 0 -\d+px 0 var\(--accent/)
  })
})
