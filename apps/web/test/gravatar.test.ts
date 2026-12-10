import { describe, expect, it } from 'vitest'
import { gravatarHash, isGravatarHash } from '../app/utils/gravatar'

describe('Gravatar hash (change profile-avatars-and-team-space, 1.4)', () => {
  it('is the SHA-256 of the trimmed, lower-cased address', async () => {
    const hash = await gravatarHash('  Alice@Example.com ')
    expect(hash).toBe('ff8d9819fc0e12bf0d24892e45987e249a28dce836a85cad60e28eaaa8c6d976')
    expect(await gravatarHash('alice@example.com')).toBe(hash)
    expect(isGravatarHash(hash)).toBe(true)
  })
  it('refuses what is not an address, and anything that is not a hash', async () => {
    for (const bad of ['', 'alice', 'a@b', 'a b@c.de']) expect(await gravatarHash(bad)).toBe('')
    expect(isGravatarHash('')).toBe(false)
    expect(isGravatarHash('../x')).toBe(false)
    expect(isGravatarHash('F'.repeat(64))).toBe(false)
  })
})
