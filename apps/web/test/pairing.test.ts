import { describe, expect, it, vi } from 'vitest'
import {
  type PairingCode,
  type PairingFailure,
  type PairingMessage,
  type PairingRole,
  type PairingSession,
  createPairingSession,
  createTransfer,
  formatPairingCode,
  newPairingCode,
  pairingHash,
  parsePairingCode,
  parsePairingMessage,
  parseTransferMessage,
  PAIRING_WORDS,
  TRANSFER_CHUNK_BYTES,
  type Transfer,
  type TransferMessage,
} from '@retroboard/application'
import { createMemoryTarget } from '@retroboard/testkit'
import { pairingCrypto } from '../app/adapters/pairing/pairing-crypto'

const code: PairingCode = { channel: '4821', words: ['orange', 'piano', 'animal'] }

function pair(options: { joinerCode?: PairingCode; expiresAt?: number; now?: () => number } = {}) {
  const wire: string[] = []
  const events: Record<PairingRole, { paired: number; failed: PairingFailure[]; data: unknown[] }> = {
    issuer: { paired: 0, failed: [], data: [] },
    joiner: { paired: 0, failed: [], data: [] },
  }
  const sessions = {} as Record<PairingRole, PairingSession>
  const pending: Promise<void>[] = []
  const make = (role: PairingRole, c: PairingCode) =>
    createPairingSession({
      role,
      code: c,
      crypto: pairingCrypto,
      send: (m) => {
        wire.push(JSON.stringify(m))
        const to = sessions[role === 'issuer' ? 'joiner' : 'issuer']
        pending.push(Promise.resolve().then(() => to.receive(m)))
      },
      onPaired: () => {
        events[role].paired++
      },
      onFail: (reason) => {
        events[role].failed.push(reason)
      },
      onData: (d) => {
        events[role].data.push(d)
      },
      ...(role === 'issuer' ? { expiresAt: options.expiresAt, now: options.now } : {}),
    })
  sessions.issuer = make('issuer', code)
  sessions.joiner = make('joiner', options.joinerCode ?? code)
  const settle = async () => {
    while (pending.length) await pending.shift()
  }
  return { sessions, events, wire, settle }
}

describe('pairing code', () => {
  it('has 256 distinct plain words, so a random byte picks one evenly', () => {
    expect(new Set(PAIRING_WORDS).size).toBe(256)
    expect(PAIRING_WORDS.every((w) => /^[a-z]+$/.test(w))).toBe(true)
  })

  it('makes, shows and reads back a code, however it is typed', () => {
    const made = newPairingCode((n) => new Uint8Array(n).fill(1))
    expect(made).toEqual({ channel: '0257', words: ['action', 'action', 'action'] })
    expect(parsePairingCode(formatPairingCode(code))).toEqual(code)
    expect(parsePairingCode('  4821-Orange  PIANO, ànimal ')).toEqual(code)
    expect(parsePairingCode(pairingHash(code).slice('#pair='.length))).toEqual(code)
    for (const bad of [
      '',
      '4821 orange piano',
      '482 orange piano animal',
      '4821 orange piano zzzz',
      'orange piano animal 4821',
    ])
      expect(parsePairingCode(bad)).toBeNull()
  })

  it('reads only well-formed messages', () => {
    expect(parsePairingMessage({ t: 'hello', sid: 'a', share: 'b', extra: 1 })).toEqual({
      t: 'hello',
      sid: 'a',
      share: 'b',
    })
    expect(parsePairingMessage({ t: 'sealed', seq: 0, box: 'x' })).toEqual({ t: 'sealed', seq: 0, box: 'x' })
    for (const bad of [
      null,
      3,
      {},
      { t: 'hello', sid: '', share: 'b' },
      { t: 'share', share: 'a' },
      { t: 'confirm' },
      { t: 'sealed', seq: -1, box: 'x' },
      { t: 'sealed', seq: 1, box: 'x'.repeat(15_001) },
    ])
      expect(parsePairingMessage(bad)).toBeNull()
  })
})

describe('pairing handshake', () => {
  it('pairs two devices that hold the same code and carries sealed data both ways', async () => {
    const { sessions, events, wire, settle } = pair()
    await sessions.joiner.start()
    await settle()
    expect([sessions.issuer.state(), sessions.joiner.state()]).toEqual(['paired', 'paired'])
    expect([events.issuer.paired, events.joiner.paired]).toEqual([1, 1])
    await sessions.issuer.send({ secret: 'CANARY-vault-key' })
    await sessions.joiner.send({ hello: 'CANARY-reply' })
    await settle()
    expect(events.joiner.data).toEqual([{ secret: 'CANARY-vault-key' }])
    expect(events.issuer.data).toEqual([{ hello: 'CANARY-reply' }])
    // A relay that records everything learns neither the data nor the words.
    for (const secret of ['CANARY', 'orange', 'piano']) expect(wire.join('')).not.toContain(secret)
  })

  it('drops a replayed message', async () => {
    const { sessions, events, wire, settle } = pair()
    await sessions.joiner.start()
    await settle()
    await sessions.issuer.send({ n: 1 })
    await settle()
    await sessions.joiner.receive(JSON.parse(wire.at(-1)!) as PairingMessage)
    expect(events.joiner.data).toEqual([{ n: 1 }])
  })

  it('fails both sides on a wrong word and burns the code', async () => {
    const { sessions, events, settle, wire } = pair({
      joinerCode: { channel: '4821', words: ['orange', 'piano', 'album'] },
    })
    await sessions.joiner.start()
    await settle()
    expect(events.joiner.failed).toEqual(['wrong-code'])
    expect(events.issuer.failed).toEqual(['refused'])
    expect([events.issuer.paired, events.joiner.paired]).toEqual([0, 0])
    const before = wire.length
    await sessions.issuer.receive(JSON.parse(wire[0]!) as PairingMessage)
    expect(wire.length).toBe(before)
  })

  it('answers one hello only', async () => {
    const { sessions, wire, settle } = pair()
    await sessions.joiner.start()
    await settle()
    const hello = JSON.parse(wire[0]!) as PairingMessage
    const before = wire.length
    await sessions.issuer.receive(hello)
    expect(wire.length).toBe(before)
  })

  it('refuses a code that expired', async () => {
    const { sessions, events, settle } = pair({ expiresAt: 1_000, now: () => 1_001 })
    await sessions.joiner.start()
    await settle()
    expect(events.issuer.failed).toEqual(['expired'])
    expect(events.joiner.failed).toEqual(['refused'])
  })

  it('fails on a share that is not a point, and on a wrong confirmation', async () => {
    const { sessions, events } = pair()
    await sessions.issuer.receive({ t: 'hello', sid: 'c2lk', share: 'AAAA' })
    expect(events.issuer.failed).toEqual(['refused'])

    const other = pair()
    await other.sessions.joiner.start()
    await other.sessions.issuer.receive(JSON.parse(other.wire[0]!) as PairingMessage)
    await other.sessions.issuer.receive({ t: 'confirm', tag: 'AAAA' })
    expect(other.events.issuer.failed).toEqual(['wrong-code'])
    expect(sessions.issuer.state()).toBe('failed')
  })
})

async function listAll(target: ReturnType<typeof createMemoryTarget>) {
  const out: Record<string, number[]> = {}
  for (const [path, bytes] of target.objects()) out[path] = [...bytes]
  return out
}

function link(drop: (m: TransferMessage, n: number) => boolean = () => false) {
  const a = createMemoryTarget()
  const b = createMemoryTarget()
  const got = { a: vi.fn(), b: vi.fn() }
  const sent = vi.fn()
  const pending: Promise<void>[] = []
  let n = 0
  let ends = {} as { a: Transfer; b: Transfer }
  const wire = (to: 'a' | 'b') => (m: TransferMessage) => {
    expect(parseTransferMessage(JSON.parse(JSON.stringify(m)))).toEqual(m)
    if (drop(m, n++)) return
    pending.push(Promise.resolve().then(() => ends[to].receive(m)))
  }
  ends = {
    a: createTransfer({ send: wire('b'), source: () => a, sink: a, onReceived: got.a, onSent: sent }),
    b: createTransfer({ send: wire('a'), source: () => b, sink: b, onReceived: got.b }),
  }
  const settle = async () => {
    while (pending.length) await pending.shift()
  }
  return { a, b, got, sent, ends, settle }
}

const big = Uint8Array.from({ length: TRANSFER_CHUNK_BYTES * 2 + 5 }, (_, i) => i % 251)

describe('pairing transfer', () => {
  it('sends only what the other side lacks, in chunks, and tells both ends', async () => {
    const { a, b, got, sent, ends, settle } = link()
    await a.put('info.json', new Uint8Array([1, 2]))
    await a.put('s/x/one.rbs', big)
    await a.put('s/x/empty.rbs', new Uint8Array(0))
    await b.put('info.json', new Uint8Array([1, 2]))
    const before = b.seenBodies.length
    await ends.a.offer()
    await settle()
    expect(await listAll(b)).toEqual(await listAll(a))
    expect(b.seenBodies.length - before).toBe(2)
    expect(got.b).toHaveBeenCalledTimes(1)
    expect(sent).toHaveBeenCalledTimes(1)
    expect(got.a).not.toHaveBeenCalled()
  })

  it('resumes after lost messages without starting again', async () => {
    // Every message of the run is lost once, one at a time.
    for (let lost = 0; lost < 12; lost++) {
      const { a, b, got, ends, settle } = link((_, n) => n === lost)
      await a.put('s/x/one.rbs', big)
      await a.put('s/x/two.rbs', new Uint8Array([7]))
      await ends.a.offer()
      await settle()
      for (let i = 0; i < 3; i++) {
        ends.a.resend()
        await settle()
      }
      expect(await listAll(b), `message ${lost} lost`).toEqual(await listAll(a))
      expect(got.b).toHaveBeenCalledTimes(1)
    }
  })

  it('pages a long list', async () => {
    const { a, b, ends, settle } = link()
    for (let i = 0; i < 130; i++) await a.put(`s/x/o${i}.rbs`, new Uint8Array([i]))
    await ends.a.offer()
    await settle()
    expect(b.objects().size).toBe(130)
  })

  it('refuses paths and sizes that are not a vault object', () => {
    for (const bad of [
      null,
      {},
      { k: 'have', last: true, objects: [['../x', 1]] },
      { k: 'want', last: true, paths: ['A'] },
      { k: 'chunk', path: 'a', i: 1, n: 1, data: '' },
      { k: 'chunk', path: 'a', i: 0, n: 1, data: 'x'.repeat(10_001) },
      { k: 'ack', path: 'a', i: -1 },
      { k: 'nope', path: 'a', i: 0 },
    ])
      expect(parseTransferMessage(bad)).toBeNull()
  })
})
