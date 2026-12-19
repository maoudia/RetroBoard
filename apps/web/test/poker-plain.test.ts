import { describe, expect, it } from 'vitest'
import { PLAIN_KEY, takeLegacyPlain } from '../app/poker/plain'

/** "Plain cards" is a person's own setting; the key of the first version is read once and dropped (change poker-in-retroboard, D15). */
const memory = (start?: string) => {
  const kept = new Map<string, string>(start === undefined ? [] : [[PLAIN_KEY, start]])
  return {
    kept,
    getItem: (k: string) => kept.get(k) ?? null,
    removeItem: (k: string) => {
      kept.delete(k)
    },
  }
}
const broken = {
  getItem: () => {
    throw new Error('no storage')
  },
  removeItem: () => {
    throw new Error('no storage')
  },
}

describe('plain cards', () => {
  it('carries over an old "on" once and drops the old key', () => {
    const store = memory('1')
    expect(takeLegacyPlain(store)).toBe(true)
    expect(store.kept.has(PLAIN_KEY)).toBe(false)
    expect(takeLegacyPlain(store)).toBe(false)
  })

  it('drops an old "off" and says off when there is no old key', () => {
    const store = memory('0')
    expect(takeLegacyPlain(store)).toBe(false)
    expect(store.kept.has(PLAIN_KEY)).toBe(false)
    expect(takeLegacyPlain(memory())).toBe(false)
  })

  it('does not throw where the browser keeps nothing', () => {
    expect(takeLegacyPlain(broken)).toBe(false)
    expect(takeLegacyPlain(null)).toBe(false)
    expect(takeLegacyPlain()).toBe(false)
  })
})
