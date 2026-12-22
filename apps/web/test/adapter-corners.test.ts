/* eslint-disable @typescript-eslint/no-explicit-any -- hand-made storage and IndexedDB doubles */
import { describe, expect, it, vi } from 'vitest'
import { fromBase64Url, sealTo, toBase64Url, utf8 } from '@retroboard/crypto'
import type { ReplicaStorePort } from '@retroboard/application'
import { withJournal } from '../app/adapters/replica-journal'
import { createIdbTarget } from '../app/adapters/sync/idb-target'
import { pairingCrypto } from '../app/adapters/pairing/pairing-crypto'
import { createSessionAgreement, createSessionSigner, ed25519Verifier } from '../app/adapters/signing'
import { openMoved, sealMoved } from '../app/transport/room-move'
import { formatInvite, movedRing, participantRing } from '@retroboard/domain'

const PREFIX = 'retroboard:rep-wal:'
const memoryStorage = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init))
  return {
    get length() {
      return m.size
    },
    key: (i: number) => [...m.keys()][i] ?? null,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  } as unknown as Storage
}
const fakeStore = (over: Partial<ReplicaStorePort> = {}): ReplicaStorePort => ({
  load: async () => [],
  append: async () => undefined,
  purge: async () => [],
  delete: async () => undefined,
  ...over,
})
const tick = () => new Promise((r) => setTimeout(r, 0))

describe('replica journal corners', () => {
  it('ignores a corrupt or non-array journal and a start that finds no rows', async () => {
    const storage = memoryStorage({ [`${PREFIX}a`]: '{not json', [`${PREFIX}b`]: '{"x":1}', other: 'z' })
    const append = vi.fn(async () => undefined)
    const journal = withJournal(fakeStore({ append }), storage)
    await tick()
    expect(append).not.toHaveBeenCalled()
    expect(await journal.load('a')).toEqual([])
  })
  it('leaves a row in the journal when the commit of the start fails, and survives unusable storage', async () => {
    const storage = memoryStorage({ [`${PREFIX}a`]: JSON.stringify([{ id: '1', data: 'd' }]) })
    withJournal(fakeStore({ append: () => Promise.reject(new Error('no')) }), storage)
    await tick()
    expect(storage.getItem(`${PREFIX}a`)).not.toBeNull()
    const broken = {
      get length(): number {
        throw new Error('blocked')
      },
    } as unknown as Storage
    expect(withJournal(fakeStore(), broken)).toBeDefined()
  })
  it('forwards purge and keeps staged rows the store lacks on load', async () => {
    const purge = vi.fn(async () => ['r'])
    const j = withJournal(fakeStore({ purge, load: async () => [{ id: '1', data: 'a' }] }), memoryStorage())
    expect(await j.purge(5)).toEqual(['r'])
    j.stage('r', [{ id: '2', data: 'b' }])
    expect((await j.load('r')).map((r) => r.id)).toEqual(['1', '2'])
  })
})

describe('idb target failures', () => {
  const stub = (how: 'request' | 'abort') =>
    Promise.resolve({
      transaction: () => {
        const tx: Record<string, any> = { error: new Error(how) }
        tx.objectStore = () => ({
          get: () => {
            const r: Record<string, any> = { error: new Error(how) }
            queueMicrotask(() => r.onerror())
            return r
          },
          put: () => queueMicrotask(() => (how === 'abort' ? tx.onabort() : tx.onerror())),
        })
        return tx
      },
    } as unknown as IDBDatabase)
  it('maps a failing request and a failing write to unreachable', async () => {
    await expect(createIdbTarget(stub('request')).get('a')).rejects.toMatchObject({ code: 'unreachable' })
    await expect(createIdbTarget(stub('abort')).put('a', new Uint8Array(1), {})).rejects.toMatchObject({
      code: 'unreachable',
    })
    await expect(createIdbTarget(stub('request')).put('a', new Uint8Array(1), {})).rejects.toMatchObject({
      code: 'unreachable',
    })
  })
})

describe('pairing crypto corners', () => {
  it('refuses a share that is not base64url, and tolerates a bad sid', async () => {
    const s = await pairingCrypto.start({ secret: 's', channel: '1', sid: '!!', role: 'joiner' })
    expect(await s.finish('!!')).toBeNull()
  })
  it('refuses a tag and a box that are not base64url', async () => {
    const a = await pairingCrypto.start({ secret: 's', channel: '1', sid: pairingCrypto.sid(), role: 'joiner' })
    const sid = pairingCrypto.sid()
    const j = await pairingCrypto.start({ secret: 's', channel: '1', sid, role: 'joiner' })
    const i = await pairingCrypto.start({ secret: 's', channel: '1', sid, role: 'issuer' })
    const keys = (await j.finish(i.share))!
    expect(await keys.check('!!')).toBe(false)
    expect(await keys.open(1, '!!')).toBeNull()
    expect(a.share).toBeTruthy()
  })
})

describe('room move corners', () => {
  const OLD = 'OldRoomIdOldRoomIdOldR1'
  const ring = movedRing(
    { roomId: OLD, roomKey: 'a'.repeat(22), facilitatorSecret: 'b'.repeat(22) },
    { roomId: 'NewRoomIdNewRoomIdNewR1', roomKey: 'c'.repeat(22) },
  )
  const link = formatInvite(participantRing(ring))
  const aad = utf8(`rb/room-moved/v1|${OLD}`)
  const sealRaw = async (to: string, plain: string) => toBase64Url(await sealTo(fromBase64Url(to)!, utf8(plain), aad))

  it('refuses a recipient key of the wrong length, and carries the proof of a hybrid signer', async () => {
    const hybrid = await createSessionSigner({ get: () => null, set: () => undefined }, true)
    const agreement = await createSessionAgreement()
    expect(await sealMoved(hybrid, OLD, ring, { conn: 'c', xkey: 'AAAA' }, link)).toBeNull()
    const ct = await sealMoved(hybrid, OLD, ring, { conn: 'c', xkey: agreement.publicKey }, link)
    expect(ct).toBeTruthy()
  })
  it('refuses payloads that are not a signed object', async () => {
    const me = await createSessionAgreement()
    const open = (plain: string) =>
      sealRaw(me.publicKey, plain).then((ct) => openMoved(me, ed25519Verifier, OLD, OLD, () => true, ct))
    expect(await open('not json')).toBeNull()
    expect(await open('null')).toBeNull()
    expect(await open('"s"')).toBeNull()
    expect(await open('{"link":"x","by":"y","sig":"z"}')).toBeNull()
  })
})
