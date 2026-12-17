import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { Envelope } from '@retroboard/protocol'
import { chunk, EnvelopeBuffer } from '@retroboard/protocol'

const env = (i: number, ct = 'AAAA'): Envelope => ({
  v: 2,
  room: 'Ab3dEfGhIjKlMnOpQrStUv',
  id: `01J${String(i).padStart(23, '0')}`,
  hlc: i,
  ct,
})

describe('EnvelopeBuffer', () => {
  it('dedups by id and returns only fresh envelopes', () => {
    const b = new EnvelopeBuffer()
    expect(b.add([env(1), env(2)])).toHaveLength(2)
    expect(b.add([env(2), env(3)]).map((e) => e.hlc)).toEqual([3])
    expect(b.size).toBe(3)
  })

  it('evicts the oldest past the count and byte budgets', () => {
    const b = new EnvelopeBuffer(3, 10_000)
    b.add([1, 2, 3, 4, 5].map((i) => env(i)))
    expect(b.history()[0]).toMatchObject({ t: 'hist', done: true })
    expect((b.history()[0] as { envs: Envelope[] }).envs.map((e) => e.hlc)).toEqual([3, 4, 5])
    const small = new EnvelopeBuffer(100, 300)
    small.add([env(1, 'A'.repeat(100)), env(2, 'A'.repeat(100))])
    expect(small.size).toBe(1)
  })

  it('forgets everything on clear, the byte count included', () => {
    const b = new EnvelopeBuffer(100, 300)
    b.add([env(1, 'A'.repeat(100)), env(2, 'A'.repeat(100))])
    b.clear()
    expect(b.size).toBe(0)
    expect(b.history()).toEqual([{ t: 'hist', envs: [], done: true }])
    // The byte budget starts from zero again: a single envelope that fits is kept.
    expect(b.add([env(3, 'A'.repeat(100))])).toHaveLength(1)
    expect(b.size).toBe(1)
  })

  it('pages history and always ends with done', () => {
    expect(new EnvelopeBuffer().history()).toEqual([{ t: 'hist', envs: [], done: true }])
    const b = new EnvelopeBuffer()
    b.add(Array.from({ length: 450 }, (_, i) => env(i)))
    const pages = b.history()
    expect(pages.map((p) => (p as { envs: unknown[] }).envs.length)).toEqual([200, 200, 50])
    expect(pages.map((p) => (p as { done: boolean }).done)).toEqual([false, false, true])
  })
})

describe('chunk', () => {
  it('splits by bytes', () => {
    expect(chunk([env(1, 'A'.repeat(600)), env(2, 'A'.repeat(600))], 1000)).toHaveLength(2)
  })
})

describe('no server-side storage (docs/PLAN.md 5.3)', () => {
  it('the v2 relay never references the storage API', () => {
    for (const f of ['core/room.ts', 'adapters/cloudflare.ts']) {
      const src = readFileSync(fileURLToPath(new URL(`../src/${f}`, import.meta.url).href), 'utf8')
      expect(src.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')).not.toMatch(/\bstorage\b|\bsetAlarm\b|\bKV\b|\bD1\b|\bR2\b/)
    }
  })
})
