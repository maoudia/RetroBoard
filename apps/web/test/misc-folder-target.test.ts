import { describe, expect, it } from 'vitest'
import type { DirectoryHandleLike, FileHandleLike, WritableLike } from '@retroboard/application'
import { createFakeDirectory } from '@retroboard/testkit'
import { createFolderTarget, nameHash } from '../app/adapters/sync/folder-target'

const bytes = (...n: number[]) => new Uint8Array(n)

interface Hooks {
  removeEntry?: (name: string) => never
  writable?: () => Partial<WritableLike>
}

/** Every directory below the root answers like the real one, except for what the hooks replace. */
function tamper(dir: DirectoryHandleLike, hooks: Hooks): DirectoryHandleLike {
  return new Proxy(dir, {
    get(t, p) {
      const v = Reflect.get(t, p) as unknown
      if (p === 'removeEntry' && hooks.removeEntry) return async (name: string) => hooks.removeEntry!(name)
      if (p === 'getDirectoryHandle')
        return async (...a: unknown[]) =>
          tamper(await (v as (...x: unknown[]) => Promise<DirectoryHandleLike>).apply(t, a), hooks)
      if (p === 'getFileHandle' && hooks.writable)
        return async (...a: unknown[]) => {
          const handle = await (v as (...x: unknown[]) => Promise<FileHandleLike>).apply(t, a)
          return {
            kind: 'file',
            name: handle.name,
            getFile: () => handle.getFile(),
            createWritable: async () => ({ ...(await handle.createWritable()), ...hooks.writable!() }),
          }
        }
      return typeof v === 'function' ? (v as (...x: unknown[]) => unknown).bind(t) : v
    },
  })
}

const domError = (name: string) => () => {
  throw new DOMException('simulated', name)
}

describe('folder target gaps', () => {
  it('hands out the bytes of a manifest conflict copy under its own name', async () => {
    const dir = createFakeDirectory()
    const target = createFolderTarget(dir)
    dir.drop('m/abcd1234 (conflicted copy).rbm', bytes(8))
    const copy = `m/abcd1234.copy-${nameHash('abcd1234 (conflicted copy).rbm')}.rbm`
    expect((await target.get(copy))?.bytes).toEqual(bytes(8))
    expect((await target.stat(copy))?.size).toBe(1)
  })

  it('does not take for a copy a file whose name merely hashes the same', async () => {
    const dir = createFakeDirectory()
    const target = createFolderTarget(dir)
    dir.drop('m/other.rbs', bytes(1))
    expect(await target.get(`m/abcd1234.copy-${nameHash('other.rbs')}.rbm`)).toBeNull()
  })

  it('reports a folder that cannot be opened, other than a missing one', async () => {
    const dir = createFakeDirectory()
    const target = createFolderTarget(dir)
    await target.put('m/abcd1234.rbm', bytes(1))
    dir.permission = 'denied'
    await expect(target.list('m/').next()).rejects.toMatchObject({ code: 'permission-needed' })
    dir.permission = 'granted'
    expect((await target.list('s/zzzzzzzz/').next()).done).toBe(true)
  })

  it('aborts a write that fails half way, whether or not the file can abort', async () => {
    for (const abort of [vi_fn(), undefined, () => Promise.reject(new Error('abort failed'))]) {
      const dir = tamper(createFakeDirectory(), {
        writable: () => ({ write: domError('QuotaExceededError') as never, abort: abort as never }),
      })
      await expect(createFolderTarget(dir).put('m/abcd1234.rbm', bytes(1))).rejects.toMatchObject({
        code: 'target-full',
      })
    }
  })

  it('leaves a file that is already gone, and fails on any other error', async () => {
    const real = createFakeDirectory()
    await createFolderTarget(real).put('m/abcd1234.rbm', bytes(1))
    await expect(
      createFolderTarget(tamper(real, { removeEntry: domError('NotFoundError') })).delete('m/abcd1234.rbm'),
    ).resolves.toBeUndefined()
    await expect(
      createFolderTarget(tamper(real, { removeEntry: domError('NotAllowedError') })).delete('m/abcd1234.rbm'),
    ).rejects.toMatchObject({ code: 'permission-needed' })
  })
})

function vi_fn() {
  let called = 0
  return () => {
    called++
    return Promise.resolve(called)
  }
}
