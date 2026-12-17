import { describe, expect, it } from 'vitest'
import { generatePassphrase } from '../app/utils/passphrase'

describe('generatePassphrase', () => {
  it('is at least 20 characters of grouped base32 and differs each time', () => {
    const a = generatePassphrase()
    expect(a).toMatch(/^([a-z2-7]{4}-){5}[a-z2-7]{4}$/)
    expect(a.length).toBeGreaterThanOrEqual(20)
    expect(generatePassphrase()).not.toBe(a)
  })
})
