import { describe, expect, it, vi } from 'vitest'
import { PLAIN_KEY, readPlain, writePlain } from '../app/poker/plain'

vi.hoisted(() => {
  ;(globalThis as { ref?: unknown }).ref = (value: unknown) => ({ value })
})

/** "Plain cards" is a person's own, kept by the poker pages (change poker-deck-studio, task 1.4). */
const memory = () => {
  const kept = new Map<string, string>()
  return {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => {
      kept.set(k, v)
    },
  }
}
const broken = {
  getItem: () => {
    throw new Error('no storage')
  },
  setItem: () => {
    throw new Error('no storage')
  },
}

describe('plain cards', () => {
  it('is off by default and survives a reload once on', () => {
    const store = memory()
    expect(readPlain(store)).toBe(false)
    writePlain(true, store)
    expect(store.getItem(PLAIN_KEY)).toBe('1')
    expect(readPlain(store)).toBe(true)
    writePlain(false, store)
    expect(readPlain(store)).toBe(false)
  })

  it('does not throw where the browser keeps nothing', () => {
    expect(readPlain(broken)).toBe(false)
    expect(() => writePlain(true, broken)).not.toThrow()
    expect(readPlain(null)).toBe(false)
    expect(() => writePlain(true, null)).not.toThrow()
    // No storage in this environment at all.
    expect(readPlain()).toBe(false)
    expect(() => writePlain(true)).not.toThrow()
  })
})
