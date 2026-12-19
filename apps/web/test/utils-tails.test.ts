// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { seal, toBase64Url, utf8, randomKey } from '@retroboard/crypto'
import { THEMES } from '@retroboard/themes'
import { pokerLabels, say } from '../app/utils/poker-export'
import { themeText } from '../app/utils/themeText'
import { safeStorage } from '../app/utils/storage'
import { markdownToHtml } from '../app/utils/file-preview'
import { openSealedFile, sealFile } from '../app/utils/sealed-file'
import { teamFromHash } from '../app/utils/team-share'
import { createFaviconAdapter } from '../app/utils/favicon'
import { deriveRingContentKey } from '../app/utils/content-key'
import { generatePassphrase } from '../app/utils/passphrase'

const g = globalThis as Record<string, unknown>

describe('util tails', () => {
  it('words every destination hint and how-to', () => {
    const ids = ['hint.files', 'hint.report', 'hint.jira', 'hint.sheets', 'how.docs', 'how.sheets', 'how.slack']
    for (const id of ids) expect(typeof say(id)).toBe('string')
  })
  it('reads the poker words from the poker pages and the rest from the shared dictionary', () => {
    expect(pokerLabels('poker.export.hint.files')).not.toBe('poker.export.hint.files')
    expect(typeof pokerLabels('no.such.key')).toBe('string')
  })
  it('gives the text of a theme in the UI language', () => {
    expect(themeText(THEMES[0]!)).toBeDefined()
  })
  it('reads nothing while prerendering', () => {
    localStorage.setItem('k', '1')
    g.__server = true
    expect(safeStorage.get('k', 'fallback')).toBe('fallback')
    g.__server = false
    expect(safeStorage.get('k', 'fallback')).toBe(1)
  })
  it('shows front matter, an empty one and an open fence in a preview', () => {
    expect(markdownToHtml('---\ntitle: x\n---\ntext')).toContain('<pre>title: x</pre>')
    expect(markdownToHtml('---\n---\ntext')).not.toContain('<pre>')
    expect(markdownToHtml('```\ncode\n```')).toContain('<pre>code</pre>')
    expect(markdownToHtml('```\nopen')).toContain('<pre>open</pre>')
  })
  it('names an opened file after the last segment of its path, or "file"', async () => {
    const FAST = { id: 'pbkdf2-sha256', iterations: 600_000 } as const
    const open = async (name: string) =>
      openSealedFile(JSON.parse(await sealFile({ name, mime: 'text/plain', content: 'x' }, 'pw', FAST)), 'pw')
    expect((await open('a/b\\c.txt'))!.name).toBe('c.txt')
    expect((await open('dir/'))!.name).toBe('file')
  })
  it('refuses a team link that holds no JSON', async () => {
    const key = randomKey()
    const sealed = await seal(key, utf8('not json'), utf8('retroboard:team:v1'))
    expect(await teamFromHash(`#team=${toBase64Url(key)}.${toBase64Url(sealed)}`)).toBeNull()
  })
  it('shows a drawn favicon again from its cache, and nothing when the host drew nothing', async () => {
    const host = { render: vi.fn(async (l: string) => (l === '2' ? null : `href-${l}`)), setHref: vi.fn() }
    const f = createFaviconAdapter(host)
    await f.show(1)
    await f.show(0)
    await f.show(1)
    expect(host.render).toHaveBeenCalledTimes(1)
    await f.show(2)
    expect(host.setHref).toHaveBeenLastCalledWith(null)
  })
  it('derives the content key of a ring with and without a passcode', async () => {
    const ring = { roomId: 'r', roomKey: toBase64Url(new Uint8Array(32).fill(1)), passcode: false }
    const a = await deriveRingContentKey(ring as never)
    const b = await deriveRingContentKey({ ...ring, passcode: true, pq: true } as never, 'pc')
    expect(a).not.toEqual(b)
    expect(await deriveRingContentKey({ ...ring, passcode: false } as never, 'ignored')).toEqual(a)
  })
  it('makes a passphrase of 24 characters', () => {
    expect(generatePassphrase().replaceAll('-', '')).toHaveLength(24)
  })
})
