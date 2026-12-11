import { describe, expect, it } from 'vitest'
import { formatAgentInvite, formatInvite, type KeyRing, parseAgentInvite } from '../src'

const ring: KeyRing = { roomId: 'Ab3dEfGhIjKlMnOpQrStUv', roomKey: 'K'.repeat(22), facilitatorSecret: 'F'.repeat(22) }
const seed = 's'.repeat(42) + 'A'

describe('agent link', () => {
  it('is the participants link followed by the agent seed', () => {
    const link = formatAgentInvite(ring, seed)
    expect(link).toBe(`${formatInvite({ roomId: ring.roomId, roomKey: ring.roomKey })}&a=${seed}`)
    expect(link).not.toContain('F'.repeat(22))
  })
  it('reads back, with or without the hash', () => {
    const link = formatAgentInvite(ring, seed)
    const read = { ring: { roomId: ring.roomId, roomKey: ring.roomKey }, seed }
    expect(parseAgentInvite(link)).toEqual(read)
    expect(parseAgentInvite(`#${link}`)).toEqual(read)
  })
  it.each([
    ['no seed', formatInvite(ring)],
    ['a short seed', `${formatInvite(ring)}&a=abc`],
    ['a facilitator link', `${formatInvite(ring, 'facilitator')}&a=${seed}`],
    ['a legacy link', `${ring.roomId}&a=${seed}`],
    ['nothing before the seed', `&a=${seed}`],
    ['text that only ends like a seed', `x${seed}`],
    ['no marker, though the tail is a seed', `xy${seed}`],
  ])('refuses %s', (_, link) => {
    expect(parseAgentInvite(link)).toBeNull()
  })
})
