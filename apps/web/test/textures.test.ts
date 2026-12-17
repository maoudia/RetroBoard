import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { THEMES } from '@retroboard/themes'

const css = readFileSync(join(__dirname, '..', 'app', 'assets', 'css', 'textures.css'), 'utf8')
const celebration = readFileSync(join(__dirname, '..', 'app', 'assets', 'css', 'celebration.css'), 'utf8')

describe('note textures (change themes-pop-culture)', () => {
  it('has a stylesheet rule for every texture a theme uses', () => {
    for (const t of THEMES) {
      if (!t.texture || t.texture === 'flat') continue
      expect(css, `${t.id} uses ${t.texture}`).toContain(`[data-texture='${t.texture}']`)
    }
  })

  it('keeps every texture a faint overlay: no rule darker than 8% black and no image or remote url', () => {
    for (const m of css.matchAll(/rgb\(0 0 0 \/ \.(\d+)\)/g))
      expect(Number(`0.${m[1]}`), m[0]).toBeLessThanOrEqual(0.08)
    expect(css).not.toMatch(/url\(|@import|http/)
  })

  it('styles the check mark of every celebration that has no drawing of its own', () => {
    for (const id of ['nightrace', 'neoncity']) expect(celebration, id).toContain(`.cele-${id} .cele-neon`)
  })
})
