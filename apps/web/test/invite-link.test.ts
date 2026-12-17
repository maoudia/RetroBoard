import { describe, expect, it } from 'vitest'
import { boardHash, hashFromScan, inviteFromHash, newKeyRing, participantLink } from '../app/utils/invite'

describe('board links', () => {
  const invite = { kind: 'encrypted' as const, ring: newKeyRing() }

  it('uses the /boards path, a post-quantum fragment and never carries the facilitator secret', () => {
    const link = participantLink(invite, 'https://retroboard.maoudia.com')
    expect(link.startsWith('https://retroboard.maoudia.com/boards#q=')).toBe(true)
    expect(link.split('#')[1]).toHaveLength(71)
    expect(link.endsWith('&s=2')).toBe(true)
    expect(link).not.toContain(invite.ring.facilitatorSecret)
  })

  it('makes 256-bit secrets, and reads the post-quantum link back for both roles', () => {
    expect(invite.ring.roomId).toHaveLength(22)
    expect(invite.ring.roomKey).toHaveLength(43)
    expect(invite.ring.facilitatorSecret).toHaveLength(43)
    expect(invite.ring.pq).toBe(true)
    expect(invite.ring.sig).toBe(2)
    expect(inviteFromHash(boardHash(invite, 'facilitator'))).toEqual(invite)
  })

  it('still reads a link of an earlier version: compact, 128-bit, never post-quantum', () => {
    const old = {
      kind: 'encrypted' as const,
      ring: { roomId: 'Ab3dEfGhIjKlMnOpQrStUv', roomKey: 'k'.repeat(22), facilitatorSecret: 'f'.repeat(22) },
    }
    expect(boardHash(old, 'facilitator').startsWith('#c=')).toBe(true)
    expect(inviteFromHash(boardHash(old, 'facilitator'))).toEqual(old)
    expect(inviteFromHash('#r=Ab3dEfGhIjKlMnOpQrStUv&k=' + 'k'.repeat(43))).toMatchObject({
      ring: { roomKey: 'k'.repeat(43) },
    })
    expect((inviteFromHash(boardHash(old)) as { ring: { pq?: true } }).ring.pq).toBeUndefined()
  })

  it('reads the board from the hash alone, so the path of an older link does not matter', () => {
    const hash = boardHash(invite, 'participant')
    expect(inviteFromHash(hash)).toMatchObject({
      kind: 'encrypted',
      ring: { roomId: invite.ring.roomId, roomKey: invite.ring.roomKey },
    })
  })

  it('takes the board hash out of a scanned QR code, and nothing else', () => {
    const link = participantLink(invite, 'https://retroboard.maoudia.com')
    expect(hashFromScan(link)).toBe(boardHash(invite, 'participant'))
    expect(hashFromScan(`  ${link}  `)).toBe(boardHash(invite, 'participant'))
    expect(hashFromScan(boardHash(invite, 'participant'))).toBe(boardHash(invite, 'participant'))
    for (const text of [
      '',
      'https://example.com',
      'https://example.com/#hello',
      'RB-7KQ2M9',
      'WIFI:T:WPA;S:x;P:y;;',
      `${link}&x=1`,
    ])
      expect(hashFromScan(text)).toBeNull()
  })
})
