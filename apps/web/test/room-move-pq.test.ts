import { describe, expect, it } from 'vitest'
import {
  fromBase64Url,
  hybridKeyPair,
  randomKey,
  sealTo,
  agreementKeyPair,
  toBase64Url,
  utf8,
} from '@retroboard/crypto'
import { formatInvite, type KeyRing, movedRing, participantRing } from '@retroboard/domain'
import type { Presence } from '@retroboard/protocol'
import { createSessionAgreement, createSessionSigner, ed25519Verifier, signerFor } from '../app/adapters/signing'
import { moveRecipients, openMoved, type Recipient, sealMoved, type SessionAgreement } from '../app/transport/room-move'

const OLD = 'OldRoomIdOldRoomIdOldR'
const NEW = 'NewRoomIdNewRoomIdNewR'
const SECRET = 'b'.repeat(43)
const ring: KeyRing = movedRing(
  { roomId: OLD, roomKey: 'a'.repeat(43), facilitatorSecret: SECRET, pq: true },
  { roomId: NEW, roomKey: 'c'.repeat(43) },
)
const link = formatInvite(participantRing(ring))

async function person(pq = true) {
  let seed: string | null = null
  const store = {
    get: () => seed,
    set: (v: string) => {
      seed = v
    },
  }
  const signer = await createSessionSigner(store)
  const agreement = await createSessionAgreement(store, pq)
  return { signer, agreement }
}
const to = (a: SessionAgreement, conn = 'c0000000002'): Recipient => ({
  conn,
  xkey: a.hybrid!.keyId,
  bundle: a.hybrid!.bundle,
})
const leads = (k: string) => k === facilitatorKey
let facilitatorKey = ''

describe('the hand-off of a move on a post-quantum board', () => {
  it('reaches its recipient sealed to the hybrid key, signed by the lead, and names a post-quantum link', async () => {
    const f = (await signerFor(SECRET))!
    facilitatorKey = f.publicKey
    const bob = await person()
    const ct = await sealMoved(f, OLD, ring, to(bob.agreement), link)
    expect(fromBase64Url(ct!)![0]).toBe(2)
    const opened = await openMoved(bob.agreement, ed25519Verifier, OLD, OLD, leads, ct!, true)
    expect(opened?.ring).toEqual(participantRing(ring))
    expect(opened?.ring.pq).toBe(true)
  })

  it('the session key is stable across a reload and has its own key id', async () => {
    let seed: string | null = null
    const store = {
      get: () => seed,
      set: (v: string) => {
        seed = v
      },
    }
    await createSessionSigner(store)
    const a = await createSessionAgreement(store, true)
    const b = await createSessionAgreement(store, true)
    expect(a.hybrid!.keyId).toBe(b.hybrid!.keyId)
    expect(a.hybrid!.keyId).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect((await createSessionAgreement(store, false)).hybrid).toBeUndefined()
  })

  it('cannot be opened by another participant, nor by the removed one', async () => {
    const f = (await signerFor(SECRET))!
    facilitatorKey = f.publicKey
    const bob = await person()
    const eve = await person()
    const ct = await sealMoved(f, OLD, ring, to(bob.agreement), link)
    expect(await openMoved(eve.agreement, ed25519Verifier, OLD, OLD, leads, ct!, true)).toBeNull()
  })

  it('refuses to seal to a bundle that does not hash to the announced id, and to a recipient with no bundle', async () => {
    const f = (await signerFor(SECRET))!
    const bob = await person()
    const eve = await person()
    expect(
      await sealMoved(
        f,
        OLD,
        ring,
        { conn: 'c1', xkey: bob.agreement.hybrid!.keyId, bundle: eve.agreement.hybrid!.bundle },
        link,
      ),
    ).toBeNull()
    expect(await sealMoved(f, OLD, ring, { conn: 'c1', xkey: bob.agreement.hybrid!.keyId }, link)).toBeNull()
    const classical = await agreementKeyPair()
    expect(
      await sealMoved(
        f,
        OLD,
        ring,
        { conn: 'c1', xkey: toBase64Url(classical.publicKey), bundle: toBase64Url(classical.publicKey) },
        link,
      ),
    ).toBeNull()
  })

  it('a classical X25519 blob is never accepted on a post-quantum board, even from the lead, and a classical link is refused', async () => {
    const f = (await signerFor(SECRET))!
    facilitatorKey = f.publicKey
    const bob = await person()
    const classicalAgreement = await person(false)
    const oldRing = movedRing(
      { roomId: OLD, roomKey: 'a'.repeat(22), facilitatorSecret: 'b'.repeat(22) },
      { roomId: NEW, roomKey: 'c'.repeat(22) },
    )
    const classicCt = await sealMoved(
      f,
      OLD,
      oldRing,
      { conn: 'c1', xkey: classicalAgreement.agreement.publicKey },
      formatInvite(participantRing(oldRing)),
    )
    expect(await openMoved(bob.agreement, ed25519Verifier, OLD, OLD, leads, classicCt!, true)).toBeNull()
    // A hybrid hand-off that points to an old-syntax link would take a post-quantum board back to a weaker one.
    const down = await sealMoved(
      f,
      OLD,
      { ...ring, pq: true },
      to(bob.agreement),
      formatInvite(participantRing(oldRing)),
    )
    expect(await openMoved(bob.agreement, ed25519Verifier, OLD, OLD, leads, down!, true)).toBeNull()
  })

  it('a session without a hybrid key cannot open anything on a post-quantum board', async () => {
    const f = (await signerFor(SECRET))!
    facilitatorKey = f.publicKey
    const bob = await person()
    const old = await person(false)
    const ct = await sealMoved(f, OLD, ring, to(bob.agreement), link)
    expect(await openMoved(old.agreement, ed25519Verifier, OLD, OLD, leads, ct!, true)).toBeNull()
  })

  it('the hand-off does not open as a plain X25519 blob and the hybrid key does not open an old one', async () => {
    const bob = await person()
    const x = await agreementKeyPair()
    const classic = await sealTo(x.publicKey, utf8('x'), utf8('a'))
    expect(await bob.agreement.hybrid!.open(classic, utf8('a'), 'rb/room-moved')).toBeNull()
    expect((await hybridKeyPair(randomKey())).keyId).not.toBe(bob.agreement.hybrid!.keyId)
  })
})

describe('who receives the new link on a post-quantum board', () => {
  const ledger = { removed: [] as string[], hidden: [] as string[] }
  const presence = (over: Record<string, Partial<Presence>>) =>
    new Map(
      Object.entries(over).map(([conn, p]) => [
        conn,
        { t: 'presence', conn, name: null, showName: false, key: `k-${conn}`, ...p } as Presence,
      ]),
    )
  const me = { conn: 'me', key: 'k-me' }
  it('addresses only the participants that announced a hybrid key and its bundle', () => {
    const p = presence({ a: { kid: 'ida', bundle: 'bundle-a' }, b: { xkey: 'x-b' }, c: { kid: 'idc' } })
    expect(moveRecipients(ledger, p, new Set(['a', 'b', 'c']), me, null, true)).toEqual([
      { conn: 'a', xkey: 'ida', bundle: 'bundle-a' },
    ])
  })
  it('on an old board it still addresses the X25519 key, as before', () => {
    const p = presence({ a: { kid: 'ida', bundle: 'bundle-a' }, b: { xkey: 'x-b' } })
    expect(moveRecipients(ledger, p, new Set(['a', 'b']), me, null, false)).toEqual([{ conn: 'b', xkey: 'x-b' }])
  })
  it('skips the removed, the hidden and the sender', () => {
    const p = presence({
      a: { kid: 'i', bundle: 'b' },
      b: { kid: 'i', bundle: 'b' },
      c: { kid: 'i', bundle: 'b' },
      me: { kid: 'i', bundle: 'b' },
    })
    const got = moveRecipients({ removed: ['k-a'], hidden: ['k-b'] }, p, new Set(['a', 'b', 'c', 'me']), me, null, true)
    expect(got.map((r) => r.conn)).toEqual(['c'])
  })
})
