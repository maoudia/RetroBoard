import { createMemoryTarget } from '@retroboard/testkit'
import { describe, expect, it } from 'vitest'
import { PAIRING_TTL_MS, parsePairingCode } from '../src/pairing/code'
import {
  PAIRING_BOX_CHARS,
  type PairingMessage,
  type PairingSessionOptions,
  createPairingSession,
  parsePairingMessage,
} from '../src/pairing/session'
import {
  TRANSFER_CHUNK_BYTES,
  type TransferMessage,
  type TransferOptions,
  createTransfer,
  parseTransferMessage,
} from '../src/pairing/transfer'
import type { PairingCryptoPort, PairingKeys, PairingRole } from '../src/ports/pairing'

/** Keys that are readable text, so a test can see what each side did with them. */
function fakeCrypto(options: { noKeys?: boolean; throws?: boolean } = {}) {
  const secrets: string[] = []
  const keys = (role: PairingRole, secret: string): PairingKeys => {
    const other = role === 'issuer' ? 'joiner' : 'issuer'
    return {
      tag: async () => `tag:${role}:${secret}`,
      check: async (tag) => tag === `tag:${other}:${secret}`,
      seal: async (seq, text) => `${role}|${seq}|${text}`,
      open: async (seq, box) => (box.startsWith(`${other}|${seq}|`) ? box.slice(`${other}|${seq}|`.length) : null),
    }
  }
  const port: PairingCryptoPort = {
    sid: () => 'sid',
    async start({ secret, role }) {
      if (options.throws) throw new Error('no')
      secrets.push(secret)
      return { share: `share:${role}`, finish: async () => (options.noKeys ? null : keys(role, secret)) }
    },
  }
  return { port, secrets }
}

const code = { channel: '4821', words: ['orange', 'piano', 'animal'] }
const SECRET = 'orange piano animal'

function side(role: PairingRole, extra: Partial<PairingSessionOptions> = {}, crypto = fakeCrypto().port) {
  const sent: PairingMessage[] = []
  const log = { paired: 0, failed: [] as string[], data: [] as unknown[] }
  const session = createPairingSession({
    role,
    code,
    crypto,
    send: (m) => sent.push(m),
    onPaired: () => {
      log.paired++
    },
    onFail: (r) => {
      log.failed.push(r)
    },
    onData: (d) => {
      log.data.push(d)
    },
    ...extra,
  })
  return { session, sent, log }
}
const hello: PairingMessage = { t: 'hello', sid: 'sid', share: 'share:joiner' }
const share: PairingMessage = { t: 'share', share: 'share:issuer', tag: `tag:issuer:${SECRET}` }
const confirm: PairingMessage = { t: 'confirm', tag: `tag:joiner:${SECRET}` }

async function pairedIssuer() {
  const s = side('issuer')
  await s.session.receive(hello)
  await s.session.receive(confirm)
  return s
}

describe('pairing messages', () => {
  it('reads each kind and nothing else', () => {
    expect(parsePairingMessage({ t: 'share', share: 'a', tag: 'b', x: 1 })).toEqual({
      t: 'share',
      share: 'a',
      tag: 'b',
    })
    expect(parsePairingMessage({ t: 'confirm', tag: 'b', x: 1 })).toEqual({ t: 'confirm', tag: 'b' })
    expect(parsePairingMessage({ t: 'fail', x: 1 })).toEqual({ t: 'fail' })
    expect(parsePairingMessage({ t: 'other', seq: 1, box: 'x' })).toBeNull()
    expect(parsePairingMessage({ t: 'share', tag: 'b' })).toBeNull()
    expect(parsePairingMessage({ t: 'confirm', tag: 3 })).toBeNull()
    expect(parsePairingMessage({ t: 'confirm', tag: 'a'.repeat(200) })).not.toBeNull()
    expect(parsePairingMessage({ t: 'confirm', tag: 'a'.repeat(201) })).toBeNull()
    expect(parsePairingMessage({ t: 'sealed', seq: 2, box: 'x'.repeat(PAIRING_BOX_CHARS) })).not.toBeNull()
    expect(parsePairingMessage(undefined)).toBeNull()
  })

  it('a code is exactly four digits and three words, good for two minutes', () => {
    expect(PAIRING_TTL_MS).toBe(120_000)
    expect(parsePairingCode('12345 orange piano animal')).toBeNull()
    expect(parsePairingCode('a1234 orange piano animal')).toBeNull()
    expect(parsePairingCode('1234a orange piano animal')).toBeNull()
  })
})

describe('the guards of the handshake', () => {
  it('uses the words as the secret and pairs both sides', async () => {
    const crypto = fakeCrypto()
    const s = side('issuer', {}, crypto.port)
    await s.session.receive(hello)
    expect(crypto.secrets).toEqual([SECRET])
    expect(s.session.state()).toBe('confirming')
    expect(s.sent).toEqual([{ t: 'share', share: 'share:issuer', tag: `tag:issuer:${SECRET}` }])
    await s.session.receive(confirm)
    expect([s.session.state(), s.log.paired]).toEqual(['paired', 1])
  })

  it('a joiner ignores hello, confirm and an early share; an issuer ignores share and an early confirm', async () => {
    const joiner = side('joiner')
    for (const m of [hello, confirm, share]) await joiner.session.receive(m)
    expect([joiner.session.state(), joiner.sent.length, joiner.log.failed]).toEqual(['waiting', 0, []])
    const issuer = side('issuer')
    for (const m of [share, confirm]) await issuer.session.receive(m)
    expect([issuer.session.state(), issuer.sent.length, issuer.log.paired]).toEqual(['waiting', 0, 0])
    await issuer.session.receive(hello)
    await issuer.session.receive(share)
    expect([issuer.session.state(), issuer.log.paired, issuer.log.failed]).toEqual(['confirming', 0, []])
  })

  it('a joiner starts once, finishes on one share, and answers a confirm with nothing', async () => {
    const joiner = side('joiner')
    await joiner.session.start()
    await joiner.session.start()
    expect(joiner.sent).toEqual([{ t: 'hello', sid: 'sid', share: 'share:joiner' }])
    await joiner.session.receive(confirm)
    expect(joiner.log.paired).toBe(0)
    await joiner.session.receive(share)
    await joiner.session.receive(share)
    await joiner.session.receive(confirm)
    expect([joiner.log.paired, joiner.sent.length]).toEqual([1, 2])
    const issuer = side('issuer')
    await issuer.session.start()
    expect([issuer.session.state(), issuer.sent.length]).toEqual(['waiting', 0])
  })

  it('a joiner that was told of a failure takes no share afterwards', async () => {
    const joiner = side('joiner')
    await joiner.session.start()
    await joiner.session.receive({ t: 'fail' })
    await joiner.session.receive(share)
    expect([joiner.session.state(), joiner.log.paired, joiner.sent.length]).toEqual(['failed', 0, 1])
  })

  it('a share that arrives while the joiner is still starting is dropped', async () => {
    let release = () => {}
    const held = fakeCrypto()
    const slow: PairingCryptoPort = {
      sid: held.port.sid,
      start: async (i) => {
        await new Promise<void>((r) => {
          release = r
        })
        return held.port.start(i)
      },
    }
    const joiner = side('joiner', {}, slow)
    const starting = joiner.session.start()
    await joiner.session.receive(share)
    expect(joiner.log.failed).toEqual([])
    release()
    await starting
    expect(joiner.sent).toHaveLength(1)
  })

  it("tells the peer of its own failure, never of the peer's, and fails once", async () => {
    const wrong = side('issuer')
    await wrong.session.receive(hello)
    await wrong.session.receive({ t: 'confirm', tag: 'bad' })
    expect(wrong.sent.at(-1)).toEqual({ t: 'fail' })
    expect(wrong.log.failed).toEqual(['wrong-code'])
    const told = side('issuer')
    await told.session.receive({ t: 'fail' })
    await told.session.receive({ t: 'fail' })
    await told.session.receive(hello)
    expect([told.log.failed, told.sent, told.session.state()]).toEqual([['refused'], [], 'failed'])
    const joiner = side('joiner')
    await joiner.session.start()
    await joiner.session.receive({ ...share, tag: 'bad' })
    expect(joiner.sent.at(-1)).toEqual({ t: 'fail' })
    const nothing = side('issuer', {}, fakeCrypto({ noKeys: true }).port)
    await nothing.session.receive(hello)
    expect([nothing.log.failed, nothing.sent]).toEqual([['refused'], [{ t: 'fail' }]])
    const broken = side('issuer', {}, fakeCrypto({ throws: true }).port)
    await broken.session.receive(hello)
    expect([broken.log.failed, broken.sent]).toEqual([['refused'], [{ t: 'fail' }]])
  })

  it('expires strictly after the time it was given, by the clock it was given or the real one', async () => {
    const onTime = side('issuer', { expiresAt: 1000, now: () => 1000 })
    await onTime.session.receive(hello)
    expect(onTime.log.failed).toEqual([])
    const forever = side('issuer', { now: () => Number.MAX_SAFE_INTEGER })
    await forever.session.receive(hello)
    expect(forever.log.failed).toEqual([])
    const past = side('issuer', { expiresAt: 1 })
    await past.session.receive(hello)
    expect(past.log.failed).toEqual(['expired'])
  })

  it('reads sealed data only once paired, in order, and only what opens and parses', async () => {
    const box = (seq: number, text: string): PairingMessage => ({ t: 'sealed', seq, box: `joiner|${seq}|${text}` })
    const early = side('issuer')
    await early.session.receive(hello)
    await early.session.receive(box(0, '1'))
    expect(early.log.data).toEqual([])
    const s = await pairedIssuer()
    await s.session.receive({ t: 'sealed', seq: 0, box: 'nonsense' })
    await s.session.receive(box(0, 'not json'))
    await s.session.receive(box(1, '"one"'))
    await s.session.receive(box(1, '"again"'))
    await s.session.receive(box(2, '"two"'))
    expect(s.log.data).toEqual(['one', 'two'])
    expect(s.log.failed).toEqual([])
  })

  it('seals only once paired, counting up', async () => {
    const s = side('issuer')
    await s.session.send('too early')
    expect(s.sent).toEqual([])
    const paired = await pairedIssuer()
    await paired.session.send('a')
    await paired.session.send('b')
    expect(paired.sent.slice(1)).toEqual([
      { t: 'sealed', seq: 0, box: 'issuer|0|"a"' },
      { t: 'sealed', seq: 1, box: 'issuer|1|"b"' },
    ])
  })
})

const MAX_BYTES = 64 * 1024 * 1024
const MAX_CHUNKS = Math.ceil(MAX_BYTES / TRANSFER_CHUNK_BYTES)

describe('transfer messages', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => `a${i}`)
  it('refuses every malformed list and chunk', () => {
    const have = (objects: unknown, last: unknown = true) => parseTransferMessage({ k: 'have', last, objects })
    expect(have(many(60).map((p) => [p, 0]))).not.toBeNull()
    expect(have(many(61).map((p) => [p, 0]))).toBeNull()
    expect(have([['a', MAX_BYTES]])).not.toBeNull()
    expect(have([['a', MAX_BYTES + 1]])).toBeNull()
    expect(
      have([
        ['a', 1],
        ['B', 1],
      ]),
    ).toBeNull()
    expect(have([], 'yes')).toBeNull()
    expect(have('a')).toBeNull()
    const want = (paths: unknown, last: unknown = true) => parseTransferMessage({ k: 'want', last, paths })
    expect(want(many(60))).not.toBeNull()
    expect(want(many(61))).toBeNull()
    expect(want(['a', 'B'])).toBeNull()
    expect(want(['a'], 1)).toBeNull()
    expect(want('a')).toBeNull()
    const ack = (i: number) => parseTransferMessage({ k: 'ack', path: 'a', i })
    expect(ack(Math.floor(MAX_BYTES / TRANSFER_CHUNK_BYTES))).not.toBeNull()
    expect(ack(MAX_CHUNKS)).toBeNull()
    const chunk = (over: Record<string, unknown>) =>
      parseTransferMessage({ k: 'chunk', path: 'a', i: 0, n: 1, data: '', ...over })
    expect(chunk({ n: MAX_CHUNKS })).not.toBeNull()
    expect(chunk({ n: MAX_CHUNKS + 1 })).toBeNull()
    expect(chunk({ n: 'x' })).toBeNull()
    expect(chunk({ data: 5 })).toBeNull()
    expect(chunk({ data: ['a'] })).toBeNull()
    expect(chunk({ k: 'nope' })).toBeNull()
    expect(parseTransferMessage(null)).toBeNull()
  })
})

function end(extra: Partial<TransferOptions> = {}) {
  const store = createMemoryTarget()
  const sent: TransferMessage[] = []
  const log = { received: 0, sent: 0, progress: [] as number[][] }
  const transfer = createTransfer({
    send: (m) => sent.push(m),
    source: () => store,
    sink: store,
    onReceived: () => {
      log.received++
    },
    onSent: () => {
      log.sent++
    },
    onProgress: (a, b) => log.progress.push([a, b]),
    ...extra,
  })
  return { store, sent, log, transfer }
}
/** Delivers what each end sent until both are quiet. */
async function talk(a: ReturnType<typeof end>, b: ReturnType<typeof end>) {
  for (let more = true; more;) {
    more = false
    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const m = from.sent.shift()
      if (m) {
        more = true
        await to.transfer.receive(m)
      }
    }
  }
}
const read = async (e: ReturnType<typeof end>, path: string) => [...((await e.store.get(path))?.bytes ?? [])]
const b64 = (text: string) => Buffer.from(text).toString('base64')

describe('the transfer, step by step', () => {
  it('offers an empty store as one empty last page, and a full page as exactly one', async () => {
    const a = end()
    await a.transfer.offer()
    expect(a.sent).toEqual([{ k: 'have', last: true, objects: [] }])
    const full = end()
    for (let i = 0; i < 60; i++) await full.store.put(`o${i}`, new Uint8Array(1))
    await full.transfer.offer()
    expect(full.sent.map((m) => m.k === 'have' && m.last)).toEqual([true])
    const over = end()
    for (let i = 0; i < 61; i++) await over.store.put(`o${i}`, new Uint8Array(1))
    await over.transfer.offer()
    expect(over.sent.map((m) => m.k === 'have' && m.last)).toEqual([false, true])
  })

  it('counts progress object by object, and works without the optional callbacks', async () => {
    const a = end()
    const b = end({ onSent: undefined, onProgress: undefined })
    await a.store.put('x', new Uint8Array([1]))
    await a.store.put('y', new Uint8Array([2]))
    await a.transfer.offer()
    await talk(a, b)
    expect(a.log.progress).toEqual([
      [0, 2],
      [1, 2],
      [2, 2],
    ])
    expect([a.log.sent, b.log.received]).toEqual([1, 1])
    await b.store.put('z', new Uint8Array([3]))
    await b.transfer.offer()
    await talk(a, b)
    expect(await read(a, 'z')).toEqual([3])
  })

  it('a changed object is fetched again, unless only missing ones are asked for', async () => {
    for (const onlyMissing of [false, true]) {
      const a = end()
      const b = end(onlyMissing ? { onlyMissing } : {})
      await a.store.put('x', new Uint8Array(TRANSFER_CHUNK_BYTES + 1).fill(1))
      await a.transfer.offer()
      await talk(a, b)
      await a.store.put('x', new Uint8Array(TRANSFER_CHUNK_BYTES + 2).fill(2))
      await a.transfer.offer()
      await talk(a, b)
      expect((await read(b, 'x'))[0]).toBe(onlyMissing ? 1 : 2)
      expect(await read(b, 'x')).toHaveLength(TRANSFER_CHUNK_BYTES + (onlyMissing ? 1 : 2))
    }
  })

  it('writes nothing for a chunk out of place or unreadable, and acknowledges a repeated one', async () => {
    const b = end()
    await b.transfer.receive({ k: 'chunk', path: 'x', i: 1, n: 2, data: b64('b') })
    await b.transfer.receive({ k: 'chunk', path: 'x', i: 0, n: 1, data: '%%%' })
    expect(b.sent).toEqual([])
    expect(await b.store.get('x')).toBeNull()
    await b.transfer.receive({ k: 'chunk', path: 'x', i: 0, n: 1, data: b64('ab') })
    await b.transfer.receive({ k: 'chunk', path: 'x', i: 0, n: 1, data: b64('ab') })
    expect(b.sent).toEqual([
      { k: 'ack', path: 'x', i: 0 },
      { k: 'ack', path: 'x', i: 0 },
    ])
    expect(await read(b, 'x')).toEqual([97, 98])
  })

  it('moves on only for the acknowledgement of the chunk on its way, and does not restart on a repeated want', async () => {
    const a = end()
    await a.transfer.receive({ k: 'want', last: true, paths: ['x'] })
    await a.transfer.receive({ k: 'ack', path: 'x', i: 0 })
    expect(a.sent).toEqual([])
    await a.store.put('x', new Uint8Array(TRANSFER_CHUNK_BYTES * 2))
    await a.store.put('y', new Uint8Array([1]))
    await a.transfer.offer()
    a.sent.length = 0
    await a.transfer.receive({ k: 'want', last: true, paths: ['x', 'y', 'not-offered'] })
    expect(a.sent).toMatchObject([{ k: 'chunk', path: 'x', i: 0, n: 2 }])
    await a.transfer.receive({ k: 'want', last: true, paths: ['y'] })
    await a.transfer.receive({ k: 'ack', path: 'y', i: 0 })
    await a.transfer.receive({ k: 'ack', path: 'x', i: 1 })
    expect(a.sent).toHaveLength(1)
    await a.transfer.receive({ k: 'ack', path: 'x', i: 0 })
    expect(a.sent[1]).toMatchObject({ k: 'chunk', path: 'x', i: 1 })
    await a.transfer.receive({ k: 'ack', path: 'x', i: 1 })
    await a.transfer.receive({ k: 'ack', path: 'y', i: 0 })
    expect(a.sent.slice(2)).toMatchObject([{ k: 'chunk', path: 'y' }, { k: 'sent' }])
  })

  it('skips an object that went away after the offer', async () => {
    const a = end()
    await a.store.put('x', new Uint8Array([1]))
    await a.store.put('y', new Uint8Array([2]))
    await a.transfer.offer()
    await a.store.delete('x')
    a.sent.length = 0
    await a.transfer.receive({ k: 'want', last: true, paths: ['x', 'y'] })
    expect(a.sent).toMatchObject([{ k: 'chunk', path: 'y' }])
  })

  it('tells once that the peer has sent everything', async () => {
    const b = end()
    await b.transfer.receive({ k: 'sent' })
    await b.transfer.receive({ k: 'sent' })
    expect(b.log.received).toBe(1)
  })

  it('resends nothing before an offer or while the next object is being read, then what has no answer', async () => {
    let release = () => {}
    const inner = createMemoryTarget()
    await inner.put('x', new Uint8Array([1]))
    const slow = {
      ...inner,
      list: inner.list.bind(inner),
      get: async (p: string) => {
        await new Promise<void>((r) => {
          release = r
        })
        return inner.get(p)
      },
    }
    const a = end({ source: () => slow })
    a.transfer.resend()
    expect(a.sent).toEqual([])
    await a.transfer.offer()
    a.transfer.resend()
    expect(a.sent.map((m) => m.k)).toEqual(['have', 'have'])
    a.sent.length = 0
    const answering = a.transfer.receive({ k: 'want', last: true, paths: ['x'] })
    await new Promise((r) => setTimeout(r, 0))
    a.transfer.resend()
    expect(a.sent).toEqual([])
    release()
    await answering
    a.transfer.resend()
    expect(a.sent.map((m) => m.k)).toEqual(['chunk', 'chunk'])
    a.sent.length = 0
    await a.transfer.receive({ k: 'ack', path: 'x', i: 0 })
    a.transfer.resend()
    expect(a.sent.map((m) => m.k)).toEqual(['sent', 'sent'])
  })
})

describe('the bounds against a hostile peer', () => {
  const MAX = 20_000
  const pages = (n: number) => {
    const paths = Array.from({ length: n }, (_, i) => `o${i}`)
    return Array.from({ length: Math.ceil(n / 60) }, (_, i) => ({
      slice: paths.slice(i * 60, (i + 1) * 60),
      last: (i + 1) * 60 >= n,
    }))
  }

  it('asks for no more than twenty thousand objects of an offer', async () => {
    const b = end()
    for (const page of pages(MAX + 30))
      await b.transfer.receive({ k: 'have', last: page.last, objects: page.slice.map((p) => [p, 1] as const) })
    expect(b.sent.reduce((n, m) => n + (m.k === 'want' ? m.paths.length : 0), 0)).toBe(MAX)
  })

  it('takes no more than twenty thousand wanted paths', async () => {
    const a = end()
    await a.store.put('o20000', new Uint8Array([1]))
    await a.transfer.offer()
    a.sent.length = 0
    for (const page of pages(MAX + 1)) await a.transfer.receive({ k: 'want', last: page.last, paths: page.slice })
    // The one object it offered was named past the bound.
    expect(a.sent).toEqual([{ k: 'sent' }])
  })
})
