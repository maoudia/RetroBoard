import { describe, expect, it, vi } from 'vitest'
import {
  type Library,
  type StampedMap,
  type UnlockedVault,
  createVault,
  libraryCodec,
  mergeIncoming,
  mergeIncomingLibrary,
  saveEntry,
  stampedCodec,
  syncVault,
  unlockVault,
} from '@retroboard/application'
import {
  type BoardEvent,
  type EngineMemory,
  type StreamCodec,
  type VaultLocal,
  VaultFileError,
  boardCodec,
  boardStream,
  isBoardStream,
  mergeEvents,
  readVaultFile,
  writeVaultFile,
} from '@retroboard/sync'
import { createFakeDirectory } from '@retroboard/testkit'
import { createFolderTarget } from '../app/adapters/sync/folder-target'
import { createVaultKit } from '../app/adapters/sync/vault-kit'
import {
  buildVaultFile,
  createMemoryVaultTarget,
  lastBackupAt,
  LAST_BACKUP_KEY,
  openVaultFile,
  rememberBackup,
  saveVaultFile,
  vaultFileName,
} from '../app/adapters/sync/vault-file'

const PASSWORD = 'correct horse battery staple'
const CANARIES = ['CANARY-title-7f3a', 'CANARY-note-91bc']
const clock = { now: 1_700_000_000_000 }

class Browser implements VaultLocal {
  library: Library = {}
  settings: StampedMap = {}
  events = new Map<string, BoardEvent[]>()
  memory: EngineMemory | null = null
  n = 0
  constructor(
    readonly device: string,
    readonly target = createFolderTarget(createFakeDirectory()),
  ) {}
  codec(stream: string) {
    return (isBoardStream(stream)
      ? boardCodec
      : stream === 'library'
        ? libraryCodec
        : stampedCodec) as unknown as StreamCodec
  }
  async eager() {
    return ['library', 'settings', ...this.events.keys()].map((s) =>
      s === 'library' || s === 'settings' ? s : boardStream(s),
    )
  }
  async read(stream: string): Promise<unknown> {
    return isBoardStream(stream)
      ? (this.events.get(stream.slice(6)) ?? [])
      : stream === 'library'
        ? this.library
        : this.settings
  }
  async apply(stream: string, delta: unknown) {
    if (isBoardStream(stream))
      this.events.set(stream.slice(6), mergeEvents(this.events.get(stream.slice(6)) ?? [], delta as BoardEvent[]))
    else if (stream === 'library') this.library = mergeIncomingLibrary(this.library, delta as Library, clock.now)
    else this.settings = mergeIncoming(this.settings, delta as StampedMap, clock.now)
  }
  deps(target = this.target) {
    const crypto = createVaultKit({
      target,
      local: this,
      memory: {
        load: async () => this.memory,
        save: async (m) => {
          this.memory = structuredClone(m)
        },
      },
      device: this.device,
      deviceName: this.device,
      now: () => clock.now,
      random: () => (this.n++).toString(16).padStart(8, '0'),
    })
    return { target, crypto, clock: { now: () => clock.now } }
  }
}

async function source() {
  const a = new Browser('aaaaaaaaaaaaa')
  const created = await createVault(a.deps(), PASSWORD)
  if (!created.ok) throw new Error('create')
  a.library = saveEntry(
    a.library,
    {
      boardId: 'board-1',
      title: CANARIES[0]!,
      role: 'facilitator',
      origin: 'created',
      fragment: '#c=x',
      hasPasscode: false,
    },
    clock.now,
    a.device,
  )
  a.events.set('board-1', [{ id: 'e1', data: CANARIES[1]! }])
  await syncVault(a.deps(), created.vault, { open: [boardStream('board-1')] })
  return { a, vault: created.vault as UnlockedVault }
}

describe('a vault as a file', () => {
  it('carries a vault to a device that has none: password, library and board, nothing readable on the way', async () => {
    const { a } = await source()
    const file = await buildVaultFile(a.target)
    const text = new TextDecoder('latin1').decode(file)
    for (const c of CANARIES) expect(text.includes(c)).toBe(false)

    const b = new Browser('bbbbbbbbbbbbb')
    const { target } = await openVaultFile(file)
    const deps = b.deps(target)
    expect(await unlockVault(deps, { password: 'wrong wrong wrong wrong' })).toEqual({
      ok: false,
      error: 'wrong-secret',
    })
    const opened = await unlockVault(deps, { password: PASSWORD })
    if (!opened.ok) throw new Error('unlock')
    expect((await syncVault(deps, opened.vault)).status).toBe('synced')
    expect(Object.keys(b.library)).toEqual(['board-1'])
    await syncVault(deps, opened.vault, { open: [boardStream('board-1')] })
    expect(b.events.get('board-1')?.map((e) => e.id)).toEqual(['e1'])
  })

  it('refuses a vault that is not the expected one, a truncated file and a file with no vault', async () => {
    const { a } = await source()
    const file = await buildVaultFile(a.target)
    await expect(openVaultFile(file, 'another-vault')).rejects.toMatchObject({ code: 'wrong-vault' })
    await expect(openVaultFile(file.slice(0, file.length - 3))).rejects.toMatchObject({ code: 'truncated' })
    await expect(buildVaultFile(createMemoryVaultTarget())).rejects.toBeInstanceOf(VaultFileError)
    const noVaultId = createMemoryVaultTarget()
    await noVaultId.put('info.json', new TextEncoder().encode('not json'))
    await expect(buildVaultFile(noVaultId)).rejects.toMatchObject({ code: 'no-info' })
    expect(readVaultFile(file, { expectVaultId: readVaultFile(file).vaultId }).objects.length).toBeGreaterThan(2)
  })
})

describe('the memory target', () => {
  it('honours create-only and etag writes, lists by prefix in order, and copies what it stores', async () => {
    const t = createMemoryVaultTarget()
    const bytes = new Uint8Array([1, 2])
    const first = await t.put('m/a.rbm', bytes, { ifMatch: 'absent' })
    bytes[0] = 9
    expect((await t.get('m/a.rbm'))!.bytes[0]).toBe(1)
    await expect(t.put('m/a.rbm', bytes, { ifMatch: 'absent' })).rejects.toMatchObject({ code: 'precondition-failed' })
    await expect(t.put('m/a.rbm', bytes, { ifMatch: 'nope' })).rejects.toMatchObject({ code: 'precondition-failed' })
    const second = await t.put('m/a.rbm', bytes, { ifMatch: first.etag })
    expect(second.etag).not.toBe(first.etag)
    await t.put('s/x', bytes)
    await t.put('m/0.rbm', bytes)
    expect((await Array.fromAsync(t.list('m/'))).map((o) => o.path)).toEqual(['m/0.rbm', 'm/a.rbm'])
    expect((await t.stat('s/x'))?.size).toBe(2)
    expect(await t.stat('none')).toBeNull()
    expect(await t.get('none')).toBeNull()
    await t.delete('s/x')
    expect(await t.stat('s/x')).toBeNull()
  })
})

describe('saving the file', () => {
  const bytes = new Uint8Array([1, 2, 3])
  const file = (canShare: boolean | undefined, share?: () => Promise<void>) => ({
    nav: { ...(canShare === undefined ? {} : { canShare: () => canShare }), ...(share ? { share } : {}) },
    download: vi.fn(),
  })

  it('uses the share sheet when it can share files', async () => {
    const share = vi.fn(async () => {})
    const env = file(true, share)
    expect(await saveVaultFile(bytes, 'x.rbv', env)).toBe('shared')
    expect(share).toHaveBeenCalledOnce()
    expect(env.download).not.toHaveBeenCalled()
  })

  it('downloads when it cannot share files, has no share at all, or the sheet fails for another reason', async () => {
    for (const env of [
      file(false, async () => {}),
      file(undefined),
      file(true, async () => {
        throw new Error('boom')
      }),
    ]) {
      expect(await saveVaultFile(bytes, 'x.rbv', env)).toBe('downloaded')
      expect(env.download).toHaveBeenCalledWith('x.rbv', bytes)
    }
  })

  it('treats a closed sheet as a cancel, not a failure and not a download', async () => {
    const env = file(true, async () => {
      throw Object.assign(new Error('closed'), { name: 'AbortError' })
    })
    expect(await saveVaultFile(bytes, 'x.rbv', env)).toBe('cancelled')
    expect(env.download).not.toHaveBeenCalled()
  })

  it('names the file by the local day and nothing else', () => {
    expect(vaultFileName(new Date(2026, 0, 5))).toBe('retroboard-2026-01-05.rbv')
    expect(vaultFileName(new Date(2026, 10, 25))).toBe('retroboard-2026-11-25.rbv')
  })

  it('remembers when the last file was saved, and ignores a damaged value', () => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v)
      },
      removeItem: (k: string) => {
        store.delete(k)
      },
    })
    expect(lastBackupAt()).toBeNull()
    rememberBackup(1234)
    expect(lastBackupAt()).toBe(1234)
    store.set(LAST_BACKUP_KEY, '"yesterday"')
    expect(lastBackupAt()).toBeNull()
    vi.unstubAllGlobals()
  })
})

describe('the writer is the one the format tests pin', () => {
  it('a file of the adapter equals the pure writer over the same objects', async () => {
    const { a } = await source()
    const file = await buildVaultFile(a.target)
    const back = readVaultFile(file)
    expect(writeVaultFile(back.vaultId, back.objects)).toEqual(file)
  })
})
