import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { createExportActions, type ExportPorts } from '../app/utils/export-action'
import { dayOf, FILE_KINDS, fileName, kindOf, slugOf } from '../app/utils/file-kind'
import { openSealedFile, parseSealed, unsealText } from '../app/utils/sealed-file'

const FAST = { id: 'pbkdf2-sha256', iterations: 600_000 } as const
const words = {
  saved: (n: string) => `saved ${n}`,
  saveFailed: 'save failed',
  copied: 'copied',
  copyFailed: 'copy failed',
  weakPassphrase: 'too short',
}
const setup = (ports: Partial<ExportPorts> = {}) => {
  const all = { save: vi.fn(), writeText: vi.fn(async () => {}), writeRich: vi.fn(async () => {}), ...ports }
  const notify = vi.fn()
  return { ports: all, notify, actions: createExportActions(all, notify, words, FAST) }
}
const day = new Date(2026, 11, 9, 23, 30)

describe('file names', () => {
  it('is <board>-<date>.<ext>, with the date of this device', () => {
    expect(dayOf(day)).toBe('2026-12-09')
    expect(fileName('Sprint 42!', 'csv', day)).toBe('sprint-42-2026-12-09.csv')
    expect(fileName('Sprint 42', 'csv', day, 'actions')).toBe('sprint-42-actions-2026-12-09.csv')
    expect(fileName('???', 'md', day)).toBe('retro-2026-12-09.md')
    expect(slugOf('', 'team')).toBe('team')
  })

  it('knows the kind of a name; an unknown one is text', () => {
    for (const kind of Object.keys(FILE_KINDS)) expect(kindOf(`a.${kind}`)).toBe(kind)
    expect(kindOf('A.CSV')).toBe('csv')
    expect(kindOf('a.rbv')).toBe('txt')
    expect(kindOf('a.toString')).toBe('txt')
  })
})

describe('the shared export action', () => {
  const file = { name: 'a.csv', content: 'x,y\n', mime: 'text/csv' }

  it('saves the very bytes and says so', () => {
    const { ports, notify, actions } = setup()
    expect(actions.save(file)).toBe(true)
    expect(ports.save).toHaveBeenCalledWith('a.csv', 'x,y\n', 'text/csv')
    expect(notify).toHaveBeenCalledWith('saved a.csv', 'ok')
  })

  it('says a save that failed', () => {
    const { notify, actions } = setup({
      save: () => {
        throw new Error('no')
      },
    })
    expect(actions.save(file)).toBe(false)
    expect(notify).toHaveBeenCalledWith('save failed', 'warn')
  })

  it('copies plain or rich text, with its own confirmation, and says a refusal', async () => {
    const { ports, notify, actions } = setup()
    expect(await actions.copy({ text: 't' })).toBe(true)
    expect(await actions.copy({ text: 't', html: '<b>t</b>', done: 'link copied' })).toBe(true)
    expect(ports.writeText).toHaveBeenCalledTimes(1)
    expect(ports.writeRich).toHaveBeenCalledWith('<b>t</b>', 't')
    expect(notify).toHaveBeenNthCalledWith(1, 'copied', 'ok')
    expect(notify).toHaveBeenNthCalledWith(2, 'link copied', 'ok')

    const refused = setup({
      writeText: async () => {
        throw new Error('denied')
      },
      writeRich: undefined,
    })
    expect(await refused.actions.copy({ text: 't', html: '<b>t</b>' })).toBe(false)
    expect(refused.notify).toHaveBeenCalledWith('copy failed', 'warn')
  })

  it('leaves a file alone without a passphrase, or when it is encrypted already', async () => {
    const { actions } = setup()
    expect(await actions.protect(file)).toBe(file)
    const locked = { ...file, encrypted: true }
    expect(await actions.protect(locked, 'a long passphrase')).toBe(locked)
  })

  it('refuses a short passphrase instead of saving the file readable', async () => {
    const { notify, actions } = setup()
    expect(await actions.protect(file, 'short')).toBeNull()
    expect(notify).toHaveBeenCalledWith('too short', 'warn')
  })

  it('seals a file under the passphrase, and only that passphrase gives it back', async () => {
    const { actions } = setup()
    const sealed = (await actions.protect(file, 'a long passphrase'))!
    expect(sealed).toMatchObject({ name: 'a.csv.sealed', encrypted: true, opaque: true })
    expect(sealed.content).not.toContain('x,y')
    const envelope = parseSealed(sealed.content as string)!
    expect(await openSealedFile(envelope, 'another passphrase')).toBeNull()
    const opened = await openSealedFile(envelope, 'a long passphrase')
    expect(opened).toMatchObject({ name: 'a.csv', mime: 'text/csv' })
    expect(new TextDecoder().decode(opened!.content)).toBe('x,y\n')
    expect(await unsealText(sealed.content as string, 'a long passphrase')).toBe('x,y\n')
    // The name is authenticated with the content.
    expect(await openSealedFile({ ...envelope, name: 'b.html' }, 'a long passphrase')).toBeNull()
  }, 30_000)

  it('seals binary files byte for byte', async () => {
    const { actions } = setup()
    const bytes = new Uint8Array([0, 255, 1, 128])
    const sealed = (await actions.protect(
      { name: 'a.sqlite', content: bytes, mime: 'application/vnd.sqlite3' },
      'a long passphrase',
    ))!
    const opened = await openSealedFile(parseSealed(sealed.content as string)!, 'a long passphrase')
    expect([...opened!.content]).toEqual([...bytes])
  }, 30_000)

  it('reads a text that is not sealed as itself, and refuses parameters below the floor', async () => {
    expect(await unsealText('{"a":1}', '')).toBe('{"a":1}')
    expect(parseSealed('nope')).toBeNull()
    const weak = {
      format: 'retroboard-sealed',
      version: 1,
      name: 'a',
      mime: 'b',
      salt: 'c',
      data: 'd',
      kdf: { id: 'pbkdf2-sha256', iterations: 1 },
    }
    expect(parseSealed(JSON.stringify(weak))).toBeNull()
  })
})

describe('guard: one save path (change export-consolidation)', () => {
  const root = join(import.meta.dirname, '..', 'app')
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? sources(join(dir, e.name)) : /\.(ts|vue)$/.test(e.name) ? [join(dir, e.name)] : [],
    )
  /** The composable that is the shared action, and the composition root that builds the ports. */
  const ALLOWED = ['composables/useExportAction.ts', 'plugins/ports.client.ts']

  it('calls the file and clipboard ports from the shared action only (use useExportAction or ExportAction.vue)', () => {
    const offenders = sources(root)
      .filter((path) => /ports\.(file|clipboard)\b|navigator\.clipboard\.write/.test(readFileSync(path, 'utf8')))
      .map((path) => path.slice(root.length + 1))
      .filter((path) => !ALLOWED.includes(path))
    expect(offenders, 'save and copy through useExportAction() or <ExportAction>').toEqual([])
  })
})
