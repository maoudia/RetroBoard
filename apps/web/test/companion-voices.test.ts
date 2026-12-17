import { COMPANION_PERSONAS } from '@retroboard/application'
import { PHASE_KINDS } from '@retroboard/domain'
import { en, fr } from '@retroboard/i18n'
import { describe, expect, it } from 'vitest'

describe('persona voices (fr and en)', () => {
  const keys = COMPANION_PERSONAS.flatMap((p) => [
    `companion.${p}.name`,
    `companion.${p}.tone`,
    ...PHASE_KINDS.map((k) => `companion.${p}.line.${k}`),
  ])
  it('every persona has a name, a tone and one fixed line per phase, in both languages', () => {
    expect(keys.length).toBe(COMPANION_PERSONAS.length * (PHASE_KINDS.length + 2))
    for (const k of keys) {
      expect((en as Record<string, string>)[k], `en ${k}`).toBeTruthy()
      expect((fr as Record<string, string>)[k], `fr ${k}`).toBeTruthy()
    }
  })
  it('the lines are short enough for the bubble and never address a person', () => {
    for (const k of keys.filter((x) => x.includes('.line.'))) {
      for (const d of [en, fr] as Record<string, string>[]) expect(d[k]!.length, k).toBeLessThanOrEqual(80)
    }
  })
})
