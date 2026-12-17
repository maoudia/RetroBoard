import { describe, expect, it } from 'vitest'
import { type BadgeHost, canBadge, createBadgeAdapter } from '../app/utils/app-badge'

const host = (fail = false) => {
  const calls: (number | null)[] = []
  const h: BadgeHost = {
    setAppBadge: async (n) => {
      if (fail) throw new Error('blocked')
      calls.push(n ?? 0)
    },
    clearAppBadge: async () => {
      if (fail) throw new Error('blocked')
      calls.push(null)
    },
  }
  return { h, calls }
}

describe('app badge adapter', () => {
  it('sets the whole count, ignores a repeat and clears on zero', async () => {
    const { h, calls } = host()
    const b = createBadgeAdapter(h)
    await b.show(3)
    await b.show(3)
    await b.show(12)
    await b.restore()
    expect(calls).toEqual([3, 12, null])
  })

  it('does nothing without the API', async () => {
    expect(canBadge({})).toBe(false)
    expect(canBadge({ setAppBadge: async () => {} })).toBe(false)
    const b = createBadgeAdapter({})
    await expect(b.show(2)).resolves.toBeUndefined()
  })

  it('swallows a refusal', async () => {
    const { h } = host(true)
    const b = createBadgeAdapter(h)
    await expect(b.show(2)).resolves.toBeUndefined()
    await expect(b.restore()).resolves.toBeUndefined()
  })
})
