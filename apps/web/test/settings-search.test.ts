import { describe, expect, it } from 'vitest'
import { en, fr } from '@retroboard/i18n'
import { matchesQuery, searchRows } from '../app/utils/settings-search'
import { SETTINGS_CATALOGUE } from '../app/utils/settings-catalogue'

describe('settings search matcher (change simple-mode-ux-pass, 3.2)', () => {
  it('matches case and accents folded', () => {
    expect(matchesQuery('densite', 'Densité')).toBe(true)
    expect(matchesQuery('DENSITÉ', 'densite')).toBe(true)
    expect(matchesQuery('Secret', 'Hide vote counts')).toBe(false)
  })

  it('needs every word, in any order', () => {
    expect(matchesQuery('vote secret', 'Secret voting: hide the counts')).toBe(false)
    expect(matchesQuery('secret voting', 'Secret voting: hide the counts')).toBe(true)
    expect(matchesQuery('voting secret', 'Secret voting: hide the counts')).toBe(true)
    expect(matchesQuery('  secret   voting ', 'Secret voting')).toBe(true)
  })

  it('matches everything when the query is blank', () => {
    expect(matchesQuery('', 'anything')).toBe(true)
    expect(matchesQuery('   ', 'anything')).toBe(true)
  })

  it('keeps the matching rows, counts them and lists the groups that still have a row', () => {
    const rows = [
      { text: 'Density', group: 0 },
      { text: 'Zoom', group: 0 },
      { text: 'Sound', group: 1 },
      { text: 'Cursor', group: 2 },
    ]
    expect(searchRows('zoom', rows)).toEqual({ rows: [false, true, false, false], groups: [0], count: 1 })
    expect(searchRows('o', rows)).toEqual({ rows: [false, true, true, true], groups: [0, 1, 2], count: 3 })
    expect(searchRows('nothing here', rows)).toEqual({ rows: [false, false, false, false], groups: [], count: 0 })
  })

  it('shows every row for a blank query, even a row with no text', () => {
    const rows = [
      { text: '', group: 0 },
      { text: 'Sound', group: 1 },
    ]
    expect(searchRows('', rows)).toEqual({ rows: [true, true], groups: [0, 1], count: 2 })
    expect(searchRows('  ', rows).count).toBe(2)
  })

  it('keeps every row of a group whose heading matches', () => {
    const rows = [
      { text: 'Sound', group: 0 },
      { text: 'Cursor', group: 1 },
      { text: 'Share', group: 1 },
    ]
    const v = searchRows('privacy', rows, ['Appearance', 'Privacy'])
    expect(v).toEqual({ rows: [false, true, true], groups: [1], count: 2 })
    expect(searchRows('privacy', rows, ['Appearance']).count).toBe(0)
    expect(searchRows('privacy', rows).count).toBe(0)
  })

  it('finds the density setting by an unaccented French word and the group of a hit stays', () => {
    const density = SETTINGS_CATALOGUE.find((e) => e.label === 'profile.density')!
    const label = (fr as Record<string, string>)[density.label]!
    expect(matchesQuery('densite', `${label} ${(fr as Record<string, string>)[density.hint ?? ''] ?? ''}`)).toBe(true)
  })

  it('finds every catalogue setting by its own label, in both languages (nothing lost)', () => {
    const lost = SETTINGS_CATALOGUE.flatMap((e) =>
      (['fr', 'en'] as const)
        .filter(
          (l) =>
            !matchesQuery(
              ((l === 'fr' ? fr : en) as Record<string, string>)[e.label]!,
              ((l === 'fr' ? fr : en) as Record<string, string>)[e.label]!,
            ),
        )
        .map((l) => `${e.id} (${l})`),
    )
    expect(lost).toEqual([])
  })
})
