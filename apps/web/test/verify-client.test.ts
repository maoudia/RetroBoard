import {
  hybridSigningKeys,
  signHybrid,
  utf8,
  verifyHybrid,
  useHybridVerifier,
  verifyHybridHere,
} from '@retroboard/crypto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { installVerifyWorkers, verifyPoolSize, type WorkerLike } from '../app/adapters/verify-client'

/** The pool that verifies hybrid signatures off the main thread (task 2.5), with workers that run the same check in this thread. */
const seed = Uint8Array.from({ length: 32 }, (_, i) => (i * 7 + 3) & 255)
const message = utf8('rb/event/v1\nroom\n{}')

class FakeWorker implements WorkerLike {
  static made: FakeWorker[] = []
  onmessage: WorkerLike['onmessage'] = null
  onerror: WorkerLike['onerror'] = null
  terminated = false
  jobs: { id: number }[] = []
  constructor() {
    FakeWorker.made.push(this)
  }
  postMessage(m: { id: number; author: string; signature: Uint8Array; proof: Uint8Array; message: Uint8Array }) {
    this.jobs.push({ id: m.id })
    void verifyHybridHere(m.author, m.signature, m.proof, m.message).then((ok) =>
      this.onmessage?.({ data: { id: m.id, ok } }),
    )
  }
  terminate() {
    this.terminated = true
  }
}

afterEach(() => {
  useHybridVerifier(null)
  FakeWorker.made = []
  vi.useRealTimers()
})

const signed = async () => {
  const k = await hybridSigningKeys(seed, 'event')
  const { signature, proof } = await signHybrid(k, message)
  return { id: k.id, signature, proof }
}

describe('the verification pool', () => {
  it('verifies in a worker, and a bad signature or message is refused there', async () => {
    const stop = installVerifyWorkers(() => new FakeWorker(), 2)
    const { id, signature, proof } = await signed()
    expect(await verifyHybrid(id, signature, proof, message)).toBe(true)
    expect(FakeWorker.made).toHaveLength(1)
    expect(await verifyHybrid(id, signature, proof, utf8('another'))).toBe(false)
    expect(
      await verifyHybrid(
        id,
        Uint8Array.from(signature, (v, i) => (i === 2 ? v ^ 1 : v)),
        proof,
        message,
      ),
    ).toBe(false)
    stop()
  })

  it('does not check the same bytes twice, and a changed message is checked again', async () => {
    const stop = installVerifyWorkers(() => new FakeWorker(), 2)
    const { id, signature, proof } = await signed()
    expect(await verifyHybrid(id, signature, proof, message)).toBe(true)
    expect(await verifyHybrid(id, signature, proof, message)).toBe(true)
    expect(FakeWorker.made[0]?.jobs).toHaveLength(1)
    expect(await verifyHybrid(id, signature, proof, utf8('another'))).toBe(false)
    expect(FakeWorker.made[0]?.jobs).toHaveLength(2)
    // A refusal is never remembered as an acceptance.
    expect(await verifyHybrid(id, signature, proof, utf8('another'))).toBe(false)
    expect(FakeWorker.made[0]?.jobs).toHaveLength(3)
    stop()
  })

  it('spreads concurrent checks over the pool and never beyond its size', async () => {
    const stop = installVerifyWorkers(() => new FakeWorker(), 3)
    const { id, signature, proof } = await signed()
    const results = await Promise.all(
      Array.from({ length: 9 }, (_, i) => verifyHybrid(id, signature, proof, utf8(`m${i}`))),
    )
    expect(results.every((r) => r === false)).toBe(true)
    expect(FakeWorker.made).toHaveLength(3)
    expect(FakeWorker.made.map((w) => w.jobs.length)).toEqual([3, 3, 3])
    stop()
  })

  it('ends its workers when idle and when stopped, and starts again on the next check', async () => {
    vi.useFakeTimers()
    const stop = installVerifyWorkers(() => new FakeWorker(), 1, 1_000)
    const { id, signature, proof } = await signed()
    const first = verifyHybrid(id, signature, proof, utf8('a'))
    await vi.advanceTimersByTimeAsync(10)
    expect(await first).toBe(false)
    await vi.advanceTimersByTimeAsync(999)
    expect(FakeWorker.made[0]?.terminated).toBe(false)
    await vi.advanceTimersByTimeAsync(2)
    expect(FakeWorker.made[0]?.terminated).toBe(true)
    const second = verifyHybrid(id, signature, proof, utf8('b'))
    await vi.advanceTimersByTimeAsync(10)
    expect(await second).toBe(false)
    expect(FakeWorker.made).toHaveLength(2)
    stop()
    expect(FakeWorker.made[1]?.terminated).toBe(true)
  })

  it('a worker that fails is not an answer: the check is made in this thread', async () => {
    const dead = new (class extends FakeWorker {
      override postMessage() {
        queueMicrotask(() => this.onerror?.({}))
      }
    })()
    const stop = installVerifyWorkers(() => dead, 1)
    const { id, signature, proof } = await signed()
    expect(await verifyHybrid(id, signature, proof, message)).toBe(true)
    expect(await verifyHybrid(id, signature, proof, utf8('other'))).toBe(false)
    stop()
  })

  it('sizes the pool to the machine and keeps a core for the page', () => {
    expect([1, 2, 3, 5, 8, 64].map(verifyPoolSize)).toEqual([1, 1, 2, 4, 4, 4])
  })
})
