import { describe, expect, it } from 'vitest'
import { parseThrow, THROW_EMOJI } from '../src'

const key = 'A'.repeat(43)
describe('the throw of a poker room', () => {
  it('reads a throw of the fixed list and nothing else', () => {
    for (const emoji of THROW_EMOJI) expect(parseThrow({ t: 'throw', key, emoji })).toEqual({ t: 'throw', key, emoji })
    expect(parseThrow({ t: 'throw', key, emoji: '\u{1F4A9}' })).toBeNull()
    expect(parseThrow({ t: 'throw', key, emoji: THROW_EMOJI[0], extra: 1 })).toBeNull()
    expect(parseThrow({ t: 'throw', key: 'short', emoji: THROW_EMOJI[0] })).toBeNull()
    expect(parseThrow(null)).toBeNull()
    expect(parseThrow(undefined)).toBeNull()
    expect(parseThrow({ t: 'throw', key: [key], emoji: THROW_EMOJI[0] })).toBeNull()
    expect(parseThrow({ t: 'throw', key: key + '!', emoji: THROW_EMOJI[0] })).toBeNull()
    expect(parseThrow('throw')).toBeNull()
    expect(parseThrow({ t: 'other', key, emoji: THROW_EMOJI[0] })).toBeNull()
    expect(parseThrow({ t: 'throw', key, emoji: 5 })).toBeNull()
    expect(parseThrow({ t: 'throw', key: 5, emoji: THROW_EMOJI[0] })).toBeNull()
  })
})
