import { describe, expect, it, vi } from 'vitest'
import { LocalRelaySocket } from '../app/transport/local-relay'
import { folderAccess, pickFolder, requestFolderAccess } from '../app/adapters/sync/folder-handle'
import type { DirectoryHandleLike } from '@retroboard/application'

const tick = () => new Promise((r) => setTimeout(r, 0))

describe('local relay edges', () => {
  it('does not open when closed first, and ignores sends before open', async () => {
    const s = new LocalRelaySocket('/ws?room=edge-a')
    const onopen = vi.fn()
    s.onopen = onopen
    s.send('ping')
    s.close()
    s.close()
    await tick()
    expect(onopen).not.toHaveBeenCalled()
  })
  it('answers ping, closes on a bad frame and works without a room or handlers', async () => {
    const s = new LocalRelaySocket('/ws')
    await tick()
    const got: string[] = []
    s.onmessage = (e) => got.push(e.data as string)
    s.send('ping')
    expect(got).toEqual(['pong'])
    const closed = vi.fn()
    s.onclose = closed
    s.send('x'.repeat(2_000_000))
    expect(closed).toHaveBeenCalled()
    const bare = new LocalRelaySocket('/ws?room=edge-b')
    await tick()
    bare.send('ping')
    bare.close()
  })
})

describe('folder handle edges', () => {
  it('refuses on a named error, rethrows the others', async () => {
    const fail = (name?: string) => ({
      showDirectoryPicker: () => Promise.reject(name === undefined ? null : Object.assign(new Error(), { name })),
    })
    expect(await pickFolder(fail('AbortError'))).toEqual({ kind: 'refused' })
    await expect(pickFolder(fail('Boom'))).rejects.toBeDefined()
    await expect(pickFolder(fail())).rejects.toBeNull()
  })
  it('maps access failures', async () => {
    const throwing = (name?: string): DirectoryHandleLike =>
      ({
        entries: () => ({
          [Symbol.asyncIterator]: () => ({
            next: () => Promise.reject(name === undefined ? null : Object.assign(new Error(), { name })),
          }),
        }),
      }) as unknown as DirectoryHandleLike
    expect(await folderAccess(throwing('NotFoundError'))).toBe('missing')
    expect(await folderAccess(throwing('Other'))).toBe('denied')
    expect(await folderAccess(throwing())).toBe('denied')
    const denied = {
      requestPermission: () => Promise.resolve('denied'),
      entries: throwing().entries,
    } as unknown as DirectoryHandleLike
    expect(await requestFolderAccess(denied)).toBe('denied')
  })
})
