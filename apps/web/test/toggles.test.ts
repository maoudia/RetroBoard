import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Every on/off control is the rounded Toggle switch (owner, 2026-11-01; change design-system-components, 3.1). */
const root = join(__dirname, '..', 'app')
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) =>
    statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : n.endsWith('.vue') ? [join(dir, n)] : [],
  )
const all = files(root).map((f) => ({ f: f.replace(`${root}/`, ''), s: readFileSync(f, 'utf8') }))

/** Checkboxes that are not settings: a list tick (selection, done), a consent the person must give, a pill that filters. They stay checkboxes. */
const CHECKBOX_OK = new Set([
  'components/CheckPill.vue',
  'components/ActionsDrawer.vue',
  'components/CarryOverPicker.vue',
  'components/poker/PokerFromRetro.vue',
  'components/SyncSettings.vue',
  'components/AgendaRing.vue',
])

describe('on/off controls', () => {
  it('the app switch is the Toggle primitive, not a styled checkbox', () => {
    const sw = all.find((x) => x.f === 'components/ToggleSwitch.vue')!.s
    expect(sw).toMatch(/@retroboard\/ui\/Toggle\.vue/)
    expect(sw).not.toMatch(/type="checkbox"/)
  })

  it('no setting is a raw checkbox or a hand-drawn switch', () => {
    const bad = all.filter(
      ({ f, s }) =>
        !CHECKBOX_OK.has(f) &&
        (/type="checkbox"/.test(s) ||
          /class="[^"]*\bswitch\b/.test(s) ||
          (/role="switch"/.test(s) && f !== 'components/ToggleSwitch.vue')),
    )
    expect(
      bad.map((b) => b.f),
      'use <ToggleSwitch> (packages/ui Toggle)',
    ).toEqual([])
  })

  it('no button reads as an enable or disable command for a setting', () => {
    const bad = all.filter(({ s }) => /<button[^>]*>\s*\{\{\s*t\('[\w.]*\.(enable|disable)'\)/.test(s))
    expect(bad.map((b) => b.f)).toEqual([])
  })
})
