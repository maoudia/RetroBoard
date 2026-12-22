// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nuxtEnv } from './nuxt-env'

const { fresh } = await nuxtEnv()
const { PLAIN_KEY, takeLegacyPlain, usePlainCards } = await import('../app/poker/plain')

const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!
afterEach(() => {
  Object.defineProperty(globalThis, 'localStorage', original)
  localStorage.clear()
})

describe('the plain-cards setting', () => {
  it('reads the old key from the local storage of the browser by default', () => {
    localStorage.setItem(PLAIN_KEY, '1')
    expect(takeLegacyPlain()).toBe(true)
    expect(localStorage.getItem(PLAIN_KEY)).toBeNull()
  })

  it('says off when the browser refuses the local storage', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('denied')
      },
    })
    expect(takeLegacyPlain()).toBe(false)
  })

  it('carries the old answer over once into the shared setting, then follows the setting', () => {
    fresh()
    ;(globalThis as { __client?: boolean }).__client = true
    localStorage.setItem(PLAIN_KEY, '1')
    const cards = usePlainCards()
    expect(cards.plain.value).toBe(true)
    cards.set(false)
    expect(cards.plain.value).toBe(false)
    expect(usePlainCards().plain.value).toBe(false)
    ;(globalThis as { __client?: boolean }).__client = false
  })

  it('leaves the setting alone when it is already on', async () => {
    vi.resetModules()
    const again = await import('../app/poker/plain')
    fresh()
    ;(globalThis as { __client?: boolean }).__client = true
    again.usePlainCards().set(true)
    localStorage.setItem(again.PLAIN_KEY, '1')
    expect(again.usePlainCards().plain.value).toBe(true)
    ;(globalThis as { __client?: boolean }).__client = false
  })
})
