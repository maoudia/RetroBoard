import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { baseline, LOCALES, SCREENS, VARIANTS } from '../../../tests/visual/screens'

/** Visual regression (change visual-regression): every screen x locale x variant has a committed baseline, and nothing else. */
describe('visual baselines', () => {
  it('commits exactly the pictures the screens name', () => {
    const wanted = SCREENS.flatMap((s) => LOCALES.flatMap((l) => VARIANTS.map((v) => baseline(s, l, v)))).sort()
    const have = readdirSync(join(__dirname, '..', '..', '..', 'tests', 'visual', '__screenshots__')).sort()
    expect(have).toEqual(wanted)
    expect(wanted).toHaveLength(72)
  })
})
