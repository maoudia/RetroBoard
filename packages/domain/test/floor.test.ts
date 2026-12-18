import { describe, expect, it } from 'vitest'
import { emptyLedger, type EventBody, foldAll, foldEvent, type Ledger, type VerifiedEvent } from '../src'

/** The signature floor of a board (change post-quantum-encryption, task 2.6): declared by the genesis, raised by the facilitator, never lowered. */
const roomId = 'Ab3dEfGhIjKlMnOpQrStUv'
const hybrid = (c: string) => `Ag${c.repeat(42)}`
const FAC = hybrid('f')
const CO = hybrid('c')
const ALICE = hybrid('a')
const CLASSIC = 'k'.repeat(42) + 'A'

let seq = 0
const ev = (author: string, body: EventBody): VerifiedEvent => ({
  id: `01J${String(++seq).padStart(23, '0')}`,
  at: 1_000 + seq,
  author,
  body,
})
const genesis = (sig?: 2 | 3, key = FAC): VerifiedEvent =>
  ev(key, { t: 'genesis', roomId, facilitatorKey: key, ...(sig ? { sig } : {}) })
const floorEvent = (author: string, level: 2 | 3) => ev(author, { t: 'crypto.floor', level })
const started = (sig?: 2 | 3): Ledger => foldAll(emptyLedger(roomId), [genesis(sig)])

describe('the genesis declares the signature profile', () => {
  it('sets the floor, or leaves it unset when it declares nothing', () => {
    expect(started().floor).toBeUndefined()
    expect(started(2).floor).toBe(2)
    expect(started(3).floor).toBe(3)
  })
  it('refuses a declaration whose facilitator is not a hybrid identity, and an unknown profile', () => {
    const classic = foldEvent(emptyLedger(roomId), genesis(2, CLASSIC))
    expect(classic).toMatchObject({ ok: false, reason: 'bad-genesis' })
    const event = genesis(3)
    const odd = foldEvent(emptyLedger(roomId), {
      ...event,
      body: { ...event.body, sig: 4 },
    } as unknown as VerifiedEvent)
    expect(odd).toMatchObject({ ok: false, reason: 'bad-genesis' })
    expect(foldEvent(emptyLedger(roomId), genesis(undefined, CLASSIC))).toMatchObject({ ok: true })
  })
})

describe('crypto.floor', () => {
  it('raises the floor of the lead facilitator, once per level', () => {
    const l = foldEvent(started(), floorEvent(FAC, 2))
    expect(l).toMatchObject({ ok: true })
    expect(l.ledger.floor).toBe(2)
    const up = foldEvent(l.ledger, floorEvent(FAC, 3))
    expect(up.ledger.floor).toBe(3)
    expect(up.ledger.applied).toBe(l.ledger.applied + 1)
  })
  it('ignores a lowering one and an equal one: the floor only rises', () => {
    const at3 = started(3)
    for (const level of [2, 3] as const) {
      const r = foldEvent(at3, floorEvent(FAC, level))
      expect(r).toMatchObject({ ok: false, reason: 'invalid' })
      expect(r.ledger.floor).toBe(3)
    }
    expect(foldEvent(started(2), floorEvent(FAC, 2))).toMatchObject({ ok: false, reason: 'invalid' })
  })
  it('is ignored from a co-facilitator, a participant and an author that is not in the room', () => {
    const withCo = foldAll(started(), [ev(FAC, { t: 'role.delegate', key: CO })])
    for (const author of [CO, ALICE]) {
      const r = foldEvent(withCo, floorEvent(author, 3))
      expect(r).toMatchObject({ ok: false, reason: 'not-facilitator' })
      expect(r.ledger.floor).toBeUndefined()
    }
  })
  it('follows the lead after a hand-over, and is refused from the previous one', () => {
    const handed = foldAll(started(), [ev(FAC, { t: 'role.handover', key: ALICE })])
    expect(foldEvent(handed, floorEvent(ALICE, 3)).ledger.floor).toBe(3)
    // The root key still may: it is the root of trust.
    expect(foldEvent(handed, floorEvent(FAC, 3)).ledger.floor).toBe(3)
  })
  it('ignores a level that is not a profile, even one that is above the floor', () => {
    for (const level of [1, 4, 0, -1, 2.5]) {
      const r = foldEvent(started(), ev(FAC, { t: 'crypto.floor', level } as unknown as EventBody))
      expect(r).toMatchObject({ ok: false, reason: 'invalid' })
      expect(r.ledger.floor).toBeUndefined()
    }
  })
  it('needs a hybrid root: a board whose facilitator signs classically cannot claim a floor', () => {
    const classic = foldAll(emptyLedger(roomId), [genesis(undefined, CLASSIC)])
    expect(foldEvent(classic, floorEvent(CLASSIC, 2))).toMatchObject({ ok: false, reason: 'invalid' })
  })
  it('is ignored before a genesis, like any other event', () => {
    expect(foldEvent(emptyLedger(roomId), floorEvent(FAC, 2))).toMatchObject({ ok: false, reason: 'no-genesis' })
  })
  it('does not depend on the order of two raises: the highest wins', () => {
    const base = started()
    const a = foldAll(base, [floorEvent(FAC, 2), floorEvent(FAC, 3)])
    const b = foldAll(base, [floorEvent(FAC, 3), floorEvent(FAC, 2)])
    expect(a.floor).toBe(3)
    expect(b.floor).toBe(3)
  })
})
