import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EXPORTER_KEYS, pokerLabels } from '../app/utils/poker-export'
import { pokerEn, pokerFr } from '../app/poker/strings'

describe('the words of the poker exporters', () => {
  it('list every key the writers and the report ask for, and each exists in both languages', () => {
    const asked = ['poker-session.ts', 'poker-report.ts'].flatMap((f) =>
      [
        ...readFileSync(new URL(`../../../packages/exporters/src/${f}`, import.meta.url), 'utf8').matchAll(
          /'(poker\.[a-zA-Z.]+)'/g,
        ),
      ].map((m) => m[1]!),
    )
    // The verdicts and statuses are built from a variable: their whole families are listed.
    const known = new Set<string>(EXPORTER_KEYS)
    expect(asked.filter((k) => !known.has(k))).toEqual([])
    for (const k of EXPORTER_KEYS) {
      expect(pokerFr).toHaveProperty([k])
      expect(pokerEn).toHaveProperty([k])
    }
  })
  it('routes the shared words of the report shell to the shared dictionary', () => {
    expect(pokerLabels('poker.export.none')).toBe('-')
    expect(pokerLabels('report.footer')).not.toBe('report.footer')
  })
})
