import { describe, expect, it } from 'vitest'
import { ulid } from '../src'

const zeros = () => new Uint8Array(16)

describe('ulid', () => {
  it('is 26 Crockford characters: 10 of time, then 16 random', () => {
    expect(ulid(0, zeros)).toBe('0'.repeat(26))
    expect(ulid(1, zeros)).toBe('0'.repeat(9) + '1' + '0'.repeat(16))
    expect(ulid(32, zeros)).toBe('0'.repeat(8) + '10' + '0'.repeat(16))
    expect(ulid(32 ** 9 * 31, zeros)).toBe('Z' + '0'.repeat(25))
    expect(ulid(1_700_000_000_000, zeros).slice(0, 10)).toBe('01HF7YAT00')
  })
  it('maps each random byte modulo 32', () => {
    const bytes = new Uint8Array(16).map((_, i) => i * 3 + 31)
    expect(ulid(0, () => bytes).slice(10)).toBe(
      [...bytes].map((b) => '0123456789ABCDEFGHJKMNPQRSTVWXYZ'[b % 32]).join(''),
    )
    expect(ulid(0, () => new Uint8Array(16).fill(255)).slice(10)).toBe('Z'.repeat(16))
  })
  it('sorts by time and draws its own random bytes by default', () => {
    expect(ulid(1000) < ulid(2000)).toBe(true)
    expect(ulid(1000)).not.toBe(ulid(1000))
    expect(ulid()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/)
  })
})
