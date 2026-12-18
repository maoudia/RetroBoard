/**
 * The page's side of the verification workers (`verify-worker.ts`): installs a small pool as the crypto layer's off-thread verifier, and remembers
 * what it verified. Where there is no `Worker` (an old browser, a test) nothing is installed and the check runs in the page, as before.
 */
import { sha384, toBase64Url, useHybridVerifier, utf8 } from '@retroboard/crypto'

interface Reply {
  id: number
  ok: boolean
}

export interface WorkerLike {
  postMessage(message: unknown): void
  onmessage: ((event: { data: Reply }) => void) | null
  onerror: ((event: unknown) => void) | null
  terminate(): void
}

/** Verified events remembered by the hash of everything they were checked over; a replay of the same bytes is not checked twice. */
const REMEMBERED = 20_000

export function installVerifyWorkers(make: () => WorkerLike, size: number, idleMs = 30_000): () => void {
  const pool: { worker: WorkerLike; busy: number }[] = []
  const waiting = new Map<
    number,
    { resolve: (ok: boolean) => void; reject: (e: Error) => void; slot: { busy: number } }
  >()
  const verified = new Set<string>()
  let idle: ReturnType<typeof setTimeout> | null = null
  let next = 1

  const end = () => {
    for (const { worker } of pool) worker.terminate()
    pool.length = 0
    if (idle) clearTimeout(idle)
    idle = null
  }
  const fail = () => {
    for (const job of waiting.values()) job.reject(new Error('verify-failed'))
    waiting.clear()
    end()
  }
  function slot() {
    const free = pool.find((s) => s.busy === 0)
    if (free) return free
    if (pool.length < size) {
      const worker = make()
      const entry = { worker, busy: 0 }
      worker.onmessage = ({ data }) => {
        const job = waiting.get(data.id)
        waiting.delete(data.id)
        if (job) {
          job.slot.busy--
          job.resolve(data.ok)
        }
        if (waiting.size === 0) idle = setTimeout(end, idleMs)
      }
      worker.onerror = fail
      pool.push(entry)
      return entry
    }
    return pool.reduce((a, b) => (b.busy < a.busy ? b : a))
  }

  useHybridVerifier(async (author, signature, proof, message) => {
    const key = toBase64Url(await sha384(utf8(`${author}\n`), signature, proof, message))
    if (verified.has(key)) return true
    if (idle) {
      clearTimeout(idle)
      idle = null
    }
    const s = slot()
    s.busy++
    const ok = await new Promise<boolean>((resolve, reject) => {
      const id = next++
      waiting.set(id, { resolve, reject, slot: s })
      s.worker.postMessage({ id, author, signature, proof, message })
    })
    if (ok) {
      if (verified.size >= REMEMBERED) verified.delete(verified.values().next().value as string)
      verified.add(key)
    }
    return ok
  })
  return () => {
    useHybridVerifier(null)
    end()
  }
}

/** The real worker, when the browser has one. */
export const createVerifyWorker = (): WorkerLike =>
  new Worker(new URL('./verify-worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike

/** A pool as large as the machine allows without taking its last core from the page. */
export const verifyPoolSize = (cores: number): number => Math.min(4, Math.max(1, cores - 1))
