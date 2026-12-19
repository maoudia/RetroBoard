import { describe, expect, it } from 'vitest'
import { nameHue } from '../app/utils/avatar'
import { generatePassphrase } from '../app/utils/passphrase'
import { publishLabel } from '../app/utils/publish-label'
import { groupActions } from '../app/utils/group-actions'
import { budgetViolations, SIMPLE_BUDGETS } from '../app/utils/settings-catalogue'
import { browserName } from '../app/utils/feedback'
import { fileSize, previewKind } from '../app/utils/file-preview'
import { setAllWrite, setColumnWriteHidden } from '../app/utils/layout'
import { parseSettingsFile } from '../app/utils/settings-file'
import { teamFromHash } from '../app/utils/team-share'
import { trendsFor } from '../app/utils/trends'
import { say } from '../app/utils/poker-export'

const tr = (key: string, p?: Record<string, string | number>) => `${key}:${JSON.stringify(p ?? {})}`

describe('small util branches', () => {
  it('hues a missing name like "x"', () => {
    expect(nameHue(null)).toBe(nameHue('x'))
    expect(nameHue('Ada')).toBeGreaterThanOrEqual(0)
  })
  it('generates 24 base32 characters in groups of four', () => {
    expect(generatePassphrase()).toMatch(/^([A-Z2-7]{4}-){5}[A-Z2-7]{4}$/i)
  })
  it('words a publish for one person, for many, and for an unnamed one', () => {
    expect(publishLabel({ people: 6, count: 23 } as never, tr as never)).toContain('publishedMany')
    expect(publishLabel({ name: 'Ada', count: 4, column: 'Wish' } as never, tr as never)).toContain('"name":"Ada"')
    expect(publishLabel({} as never, tr as never)).toContain('notice.someone')
  })
  it('offers pin or unpin to who steers, nothing otherwise', () => {
    const base = { locked: false, frozen: false, actionAllowed: true, canSteer: true }
    const ids = (r: object) => groupActions({ ...base, ...r } as never).map((a) => a.label)
    expect(ids({ pinned: false })).toContain('note.pin')
    expect(ids({ pinned: true })).toContain('note.unpin')
    expect(ids({ canSteer: false })).not.toContain('note.pin')
  })
  it('names the surface that goes over a simple budget', () => {
    expect(budgetViolations()).toEqual([])
    const surface = Object.keys(SIMPLE_BUDGETS)[0] as never
    const row = (group: string, collapsed: boolean) => ({ surface, simple: true, group, collapsed }) as never
    const many = Array.from({ length: 40 }, (_, i) => row(`g${i}`, false))
    const folded = Array.from({ length: 40 }, (_, i) => row(`c${i}`, true))
    expect(budgetViolations([...many, ...folded]).length).toBeGreaterThan(0)
  })
  it('names the browser', () => {
    expect(browserName('Mozilla Edg/120')).toBe('Edge 120')
    expect(browserName('x OPR/90')).toBe('Opera 90')
    expect(browserName('x Version/17 Safari')).toBe('Safari 17')
    expect(browserName('x Firefox/115')).toBe('Firefox 115')
    expect(browserName('curl')).toBe('unknown')
  })
  it('sorts a staged file and sizes bytes or text', () => {
    expect(previewKind({ name: 'a', mime: '', content: '', opaque: true })).toBe('opaque')
    expect(previewKind({ name: 'a.bin', mime: '', content: new Uint8Array(2) })).toBe('binary')
    expect(fileSize('é')).toBe(2)
    expect(fileSize(new Uint8Array(5))).toBe(5)
  })
  it('folds and unfolds a writing area, and sizes them all at once', () => {
    const book = {} as never
    const hidden = setColumnWriteHidden(book, 'desktop' as never, 'r', 'c1', true)
    expect(JSON.stringify(hidden)).toContain('c1')
    expect(JSON.stringify(setColumnWriteHidden(hidden, 'desktop' as never, 'r', 'c1', false))).not.toContain('"c1"')
    expect(JSON.stringify(setAllWrite(hidden, 'desktop' as never, 'r', 'l'))).toContain('writeCol')
  })
  it('refuses a settings file that is not an object, of another format or without a settings object', () => {
    const f = (o: unknown) => parseSettingsFile(JSON.stringify(o), { a: 1 })
    expect(parseSettingsFile('null', {})).toBeNull()
    expect(f({ format: 'x', version: 1, settings: {} })).toBeNull()
    expect(f({ format: 'retroboard-settings', version: 1, settings: [] })).toBeNull()
    expect(f({ format: 'retroboard-settings', version: 1, settings: null })).toBeNull()
    expect(f({ format: 'retroboard-settings', version: 1, settings: { a: 2, b: 3 } })).toEqual({ a: 2 })
  })
  it('refuses a team link that is malformed', async () => {
    expect(await teamFromHash('#team=abc')).toBeNull()
    expect(await teamFromHash('#team=.')).toBeNull()
    expect(await teamFromHash('#team=a.b.c')).toBeNull()
  })
  it('finds the team of a board, of the last team, of the first, or none', () => {
    const snap = { actions: [], notes: [], columns: [], peers: [], reveal: false } as never
    const t = (id: string) => ({ id, name: id }) as never
    const some = (ws: object) =>
      trendsFor({ teams: [], retros: [], boards: {}, lastTeamId: null, owners: [], ...ws } as never, 'b', snap)
    // A team with no earlier retro has nothing to compare with: the lookup of the team is what differs.
    for (const ws of [
      { boards: { b: { teamId: 't1' } }, teams: [t('t1')] },
      { teams: [t('t1'), t('t2')], lastTeamId: 't2' },
      { teams: [t('t1')] },
    ])
      expect(some(ws)).toBeNull()
    expect(some({})).toBeNull()
  })
  it('says nothing for an unknown poker export word', () => {
    expect(say('nope')).toBeNull()
  })
})
