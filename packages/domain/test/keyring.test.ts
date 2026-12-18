import { describe, expect, it } from 'vitest'
import {
  formatInvite,
  isFacilitatorRing,
  isEventSignerId,
  isHybridId,
  isIdentityKey,
  meetsFloor,
  isSealKey,
  KEY_RE,
  upgradedRing,
  type KeyRing,
  movedRing,
  parseInvite,
  participantRing,
  signingRoom,
} from '../src'

const roomId = 'Ab3dEfGhIjKlMnOpQrStUv'
const roomKey = 'k'.repeat(42) + 'A'
const facilitatorSecret = 'f'.repeat(42) + 'Q'
const full: KeyRing = { roomId, roomKey, facilitatorSecret }

describe('invite links', () => {
  it('participant link never contains the facilitator secret', () => {
    const link = formatInvite(full)
    expect(link).toBe(`r=${roomId}&k=${roomKey}`)
    expect(link).not.toContain(facilitatorSecret)
    expect(formatInvite(participantRing(full), 'participant')).toBe(link)
    expect(participantRing(full)).not.toHaveProperty('facilitatorSecret')
  })

  it('facilitator link round-trips', () => {
    const link = formatInvite(full, 'facilitator')
    expect(parseInvite(`#${link}`)).toEqual({ kind: 'encrypted', ring: full })
    expect(isFacilitatorRing(full)).toBe(true)
    expect(isFacilitatorRing(participantRing(full))).toBe(false)
  })

  it('participant link round-trips without the f field', () => {
    expect(parseInvite(formatInvite(full))).toEqual({ kind: 'encrypted', ring: { roomId, roomKey } })
  })

  it('accepts legacy bare room ids, including caller-defined local ones', () => {
    expect(parseInvite(`#${roomId}`)).toEqual({ kind: 'legacy', roomId })
    expect(parseInvite('#local-abc')).toBeNull()
    expect(parseInvite('#local-abc', (id) => id.startsWith('local-'))).toEqual({ kind: 'legacy', roomId: 'local-abc' })
  })

  it.each([
    '',
    '#',
    'r=short&k=' + roomKey,
    `r=${roomId}`,
    `r=${roomId}&k=short`,
    `r=${roomId}&k=${roomKey}&f=bad`,
    `r=${roomId}&k=${roomKey}&x=1`,
    `r=${roomId}&k=${roomKey}&k=${roomKey}`,
    `r=${roomId}&&k=${roomKey}`,
    `r=${roomId}&k=${roomKey.slice(1)}+`,
    '=abc',
    `r=${roomId}/../x&k=${roomKey}`,
  ])('rejects malformed fragment %j', (fragment) => {
    expect(parseInvite(fragment)).toBeNull()
  })

  it('flags a passcode in the link without carrying it', () => {
    const ring: KeyRing = { ...full, passcode: true }
    expect(formatInvite(ring)).toBe(`r=${roomId}&k=${roomKey}&p=1`)
    expect(parseInvite(formatInvite(ring, 'facilitator'))).toEqual({ kind: 'encrypted', ring })
    expect(participantRing(ring)).toEqual({ roomId, roomKey, passcode: true })
    expect(parseInvite(`r=${roomId}&k=${roomKey}&p=0`)).toBeNull()
  })

  it('refuses to format invalid rings', () => {
    expect(() => formatInvite({ roomId: 'x', roomKey })).toThrow()
    expect(() => formatInvite({ roomId, roomKey: 'x' })).toThrow()
    expect(() => formatInvite({ roomId, roomKey }, 'facilitator')).toThrow(/facilitator/)
    expect(() => formatInvite({ roomId, roomKey, facilitatorSecret: 'x' }, 'facilitator')).toThrow()
  })
})

describe('compact links (ADR-0029)', () => {
  const key128 = 'k'.repeat(21) + 'A'
  const secret128 = 'f'.repeat(21) + 'Q'
  const compact: KeyRing = { roomId, roomKey: key128, facilitatorSecret: secret128 }

  it('is shorter than the long form, positional, and never carries the facilitator secret for a participant', () => {
    const link = formatInvite(compact)
    expect(link).toBe(`c=${roomId}${key128}`)
    expect(link.length).toBe(46)
    expect(link).not.toContain(secret128)
    expect(formatInvite(compact, 'facilitator')).toBe(`c=${roomId}${key128}${secret128}`)
    expect(formatInvite(compact, 'facilitator').length).toBe(68)
  })

  it('round-trips for both roles and with a passcode flag', () => {
    expect(parseInvite(`#${formatInvite(compact)}`)).toEqual({ kind: 'encrypted', ring: { roomId, roomKey: key128 } })
    expect(parseInvite(formatInvite(compact, 'facilitator'))).toEqual({ kind: 'encrypted', ring: compact })
    const withCode: KeyRing = { ...compact, passcode: true }
    expect(formatInvite(withCode)).toBe(`c=${roomId}${key128}&p=1`)
    expect(parseInvite(formatInvite(withCode, 'facilitator'))).toEqual({ kind: 'encrypted', ring: withCode })
  })

  it('keeps the long form when a part has another size, and reads both forms of the same ring', () => {
    const long: KeyRing = { roomId: 'x'.repeat(30), roomKey: key128 }
    expect(formatInvite(long)).toBe(`r=${'x'.repeat(30)}&k=${key128}`)
    expect(parseInvite(formatInvite(long))).toEqual({ kind: 'encrypted', ring: long })
    expect(formatInvite({ roomId, roomKey: key128, facilitatorSecret: roomKey }, 'facilitator')).toBe(
      `r=${roomId}&k=${key128}&f=${roomKey}`,
    )
    expect(parseInvite(`r=${roomId}&k=${key128}&f=${secret128}`)).toEqual({ kind: 'encrypted', ring: compact })
  })

  it('does not take a compact link for a legacy bare room id', () => {
    expect(parseInvite(`#${roomId}${key128}`)).toMatchObject({ kind: 'legacy' })
    expect(parseInvite(`#c=${roomId}${key128}`)).toMatchObject({ kind: 'encrypted' })
  })

  it.each([
    'c=',
    `c=${roomId}`,
    `c=${roomId}${key128}x`,
    `c=${roomId}${key128}${secret128}x`,
    `c=${roomId}${key128}${secret128}${secret128}`,
    `c=${roomId}${key128.slice(1)}+`,
    `c=${roomId}${key128}&k=${key128}`,
    `c=${roomId}${key128}&r=${roomId}`,
    `c=${roomId}${key128}&x=1`,
    `c=${roomId}${key128}&c=${roomId}${key128}`,
    `c=${roomId}${key128}&p=0`,
    `c=${roomId}/${key128.slice(1)}`,
  ])('rejects malformed compact fragment %j', (fragment) => {
    expect(parseInvite(fragment)).toBeNull()
  })
})

describe('keys and links, exactly', () => {
  it('a 256-bit key is exactly 43 base64url characters', () => {
    const k = 'k'.repeat(43)
    expect(KEY_RE.test(k)).toBe(true)
    for (const bad of [`!${k}`, `${k}!`, k.slice(1), `${k}k`, `${k.slice(1)}+`])
      expect(KEY_RE.test(bad), bad).toBe(false)
  })

  it('names the problem when a ring cannot be turned into a link', () => {
    expect(() => formatInvite({ roomId: 'x', roomKey })).toThrow('invalid key ring')
    expect(() => formatInvite({ roomId, roomKey }, 'facilitator')).toThrow('missing facilitator secret')
  })

  it('reads a participant link into a ring that has no facilitator secret at all, not even an empty one', () => {
    const ring = (parseInvite(formatInvite(full)) as { ring: KeyRing }).ring
    expect(Object.keys(ring).sort()).toEqual(['roomId', 'roomKey'])
    const compact = (parseInvite(`c=${roomId}${'k'.repeat(21)}A`) as { ring: KeyRing }).ring
    expect(Object.keys(compact).sort()).toEqual(['roomId', 'roomKey'])
  })

  it('refuses a part with no name or no equals sign', () => {
    for (const bad of [`=${roomKey}`, `r=${roomId}&${roomKey}`, `r=${roomId}&k=${roomKey}&f`, `${roomId}&k=${roomKey}`])
      expect(parseInvite(bad), bad).toBeNull()
  })
})

describe('moved board (ADR-0035)', () => {
  const room2 = 'Zz9dEfGhIjKlMnOpQrStUv'
  const key2 = 'm'.repeat(21) + 'B'
  const compactFull: KeyRing = { roomId, roomKey: 'k'.repeat(21) + 'A', facilitatorSecret: 'f'.repeat(21) + 'Q' }

  it('signs for its own room unless the ring names another', () => {
    expect(signingRoom(full)).toBe(roomId)
    expect(signingRoom({ roomId: room2, signRoomId: roomId })).toBe(roomId)
  })

  it('moves to a new room and key, keeping the facilitator secret, the passcode flag and the signing room of the first room', () => {
    const moved = movedRing({ ...compactFull, passcode: true }, { roomId: room2, roomKey: key2 })
    expect(moved).toEqual({
      roomId: room2,
      roomKey: key2,
      facilitatorSecret: compactFull.facilitatorSecret,
      passcode: true,
      signRoomId: roomId,
    })
    // Moving again keeps the first room as the signing room, however many times the board moves.
    const third = movedRing(moved, { roomId: 'Yy9dEfGhIjKlMnOpQrStUv', roomKey: 'n'.repeat(21) + 'C' })
    expect(third.signRoomId).toBe(roomId)
    expect(Object.keys(movedRing({ roomId, roomKey }, { roomId: room2, roomKey: key2 })).sort()).toEqual([
      'roomId',
      'roomKey',
      'signRoomId',
    ])
  })

  it('writes the signing room as d and reads it back, for participants and facilitators, with a passcode too', () => {
    const moved = movedRing({ ...compactFull, passcode: true }, { roomId: room2, roomKey: key2 })
    const link = formatInvite(participantRing(moved))
    expect(link).toBe(`r=${room2}&k=${key2}&d=${roomId}&p=1`)
    expect(link).not.toContain(compactFull.facilitatorSecret!)
    expect(parseInvite(link)).toEqual({
      kind: 'encrypted',
      ring: { roomId: room2, roomKey: key2, passcode: true, signRoomId: roomId },
    })
    expect(parseInvite(formatInvite(moved, 'facilitator'))).toEqual({ kind: 'encrypted', ring: moved })
    expect(participantRing(moved)).not.toHaveProperty('facilitatorSecret')
    expect(participantRing(moved).signRoomId).toBe(roomId)
  })

  it('never uses the compact syntax for a moved board, and refuses to mix it with d', () => {
    const moved = movedRing(compactFull, { roomId: room2, roomKey: key2 })
    expect(formatInvite(moved)).toMatch(/^r=/)
    expect(formatInvite(compactFull)).toMatch(/^c=/)
    expect(parseInvite(`c=${room2}${key2}&d=${roomId}`)).toBeNull()
  })

  it('refuses a malformed or repeated signing room', () => {
    expect(parseInvite(`r=${room2}&k=${key2}&d=short`)).toBeNull()
    expect(parseInvite(`r=${room2}&k=${key2}&d=${roomId}&d=${roomId}`)).toBeNull()
    expect(() => formatInvite({ roomId: room2, roomKey: key2, signRoomId: 'short' })).toThrow('invalid key ring')
  })
})

describe('participant cap in the link (change board-creation-v2)', () => {
  const ring128: KeyRing = { roomId, roomKey: 'k'.repeat(22), facilitatorSecret: 'f'.repeat(22) }

  it('adds &m=<n> to the long and the compact link, for the facilitator and for the participant', () => {
    expect(formatInvite({ ...full, maxParticipants: 12 })).toBe(`r=${roomId}&k=${roomKey}&m=12`)
    expect(formatInvite({ ...full, maxParticipants: 12 }, 'facilitator')).toBe(
      `r=${roomId}&k=${roomKey}&f=${facilitatorSecret}&m=12`,
    )
    expect(formatInvite({ ...ring128, maxParticipants: 5 })).toBe(`c=${roomId}${'k'.repeat(22)}&m=5`)
    expect(formatInvite({ ...ring128, maxParticipants: 5, passcode: true }, 'facilitator')).toBe(
      `c=${roomId}${'k'.repeat(22)}${'f'.repeat(22)}&p=1&m=5`,
    )
  })

  it('round-trips in every form and keeps the cap through participantRing and movedRing', () => {
    for (const ring of [
      { ...full, maxParticipants: 30 },
      { ...ring128, maxParticipants: 2 },
      { ...full, maxParticipants: 9, passcode: true, signRoomId: 'Zz3dEfGhIjKlMnOpQrStUv' },
    ]) {
      expect(parseInvite(`#${formatInvite(ring, 'facilitator')}`)).toEqual({ kind: 'encrypted', ring })
    }
    expect(participantRing({ ...full, maxParticipants: 7 })).toEqual({ roomId, roomKey, maxParticipants: 7 })
    expect(
      movedRing({ ...full, maxParticipants: 7 }, { roomId: 'Zz3dEfGhIjKlMnOpQrStUv', roomKey: 'z'.repeat(22) })
        .maxParticipants,
    ).toBe(7)
    expect(movedRing(full, { roomId: 'Zz3dEfGhIjKlMnOpQrStUv', roomKey: 'z'.repeat(22) })).not.toHaveProperty(
      'maxParticipants',
    )
  })

  it('leaves a link without a cap as it was', () => {
    expect(formatInvite(full)).toBe(`r=${roomId}&k=${roomKey}`)
    expect(parseInvite(formatInvite(full))).toEqual({ kind: 'encrypted', ring: { roomId, roomKey } })
    expect(participantRing(full)).not.toHaveProperty('maxParticipants')
  })

  it.each([1, 0, 31, 2.5, -1])('refuses to write the cap %s', (maxParticipants) => {
    expect(() => formatInvite({ ...full, maxParticipants })).toThrow('invalid key ring')
  })

  it.each(['&m=', '&m=1', '&m=31', '&m=abc', '&m=012', '&m=2.5', '&m=-3', '&m=100', '&m=5&m=6'])(
    'rejects the malformed cap fragment %j',
    (tail) => {
      expect(parseInvite(`r=${roomId}&k=${roomKey}${tail.startsWith('&') ? tail : `&${tail}`}`)).toBeNull()
      expect(parseInvite(`c=${roomId}${'k'.repeat(22)}${tail.startsWith('&') ? tail : `&${tail}`}`)).toBeNull()
    },
  )
})

describe('post-quantum links (change post-quantum-encryption)', () => {
  const room = 'Ab3dEfGhIjKlMnOpQrStUv'
  const key = 'k'.repeat(42) + 'A'
  const secret = 'f'.repeat(42) + 'Q'
  const pq: KeyRing = { roomId: room, roomKey: key, facilitatorSecret: secret, pq: true }

  it('is positional with 256-bit secrets: 65 characters for a participant, 108 for a facilitator', () => {
    const participant = formatInvite(pq)
    expect(participant).toBe(`q=${room}${key}`)
    expect(participant).toHaveLength(2 + 65)
    expect(formatInvite(pq, 'facilitator')).toBe(`q=${room}${key}${secret}`)
    expect(formatInvite(pq, 'facilitator')).toHaveLength(2 + 108)
    expect(participant).not.toContain(secret)
  })
  it('round-trips for both roles with every parameter', () => {
    const ring: KeyRing = { ...pq, passcode: true, maxParticipants: 12, signRoomId: 'Zz3dEfGhIjKlMnOpQrStUv' }
    for (const role of ['participant', 'facilitator'] as const) {
      const link = formatInvite(ring, role)
      const parsed = parseInvite(`#${link}`)
      expect(parsed).toEqual({ kind: 'encrypted', ring: role === 'participant' ? participantRing(ring) : ring })
    }
    expect(parseInvite(formatInvite(pq))).toEqual({ kind: 'encrypted', ring: { roomId: room, roomKey: key, pq: true } })
  })
  it('keeps the post-quantum flag through participantRing and movedRing', () => {
    expect(participantRing(pq).pq).toBe(true)
    const moved = movedRing(pq, { roomId: 'Yy3dEfGhIjKlMnOpQrStUv', roomKey: 'm'.repeat(42) + 'B' })
    expect(moved.pq).toBe(true)
    expect(formatInvite(moved).startsWith('q=')).toBe(true)
    expect(movedRing(full, { roomId: 'Yy3dEfGhIjKlMnOpQrStUv', roomKey: 'm'.repeat(42) + 'B' }).pq).toBeUndefined()
  })
  it('refuses to format a ring whose parts are not 22 + 43 (+ 43) characters', () => {
    expect(() => formatInvite({ ...pq, roomKey: 'k'.repeat(22) })).toThrow('invalid key ring')
    expect(() => formatInvite({ ...pq, roomId: 'a'.repeat(30) })).toThrow('invalid key ring')
    expect(() => formatInvite({ ...pq, facilitatorSecret: 's'.repeat(30) }, 'facilitator')).toThrow()
  })
  it('refuses a malformed, mixed or repeated post-quantum link and never reads it as another syntax', () => {
    expect(parseInvite(`q=${room}${key.slice(1)}`)).toBeNull()
    expect(parseInvite(`q=${room}${key}${'f'.repeat(10)}`)).toBeNull()
    expect(parseInvite(`q=${room}${key}&c=${room}${'k'.repeat(22)}`)).toBeNull()
    expect(parseInvite(`q=${room}${key}&r=${room}`)).toBeNull()
    expect(parseInvite(`q=${room}${key}&q=${room}${key}`)).toBeNull()
    expect(parseInvite(`q=${room}${key}&p=2`)).toBeNull()
    expect(parseInvite(`q=${room}${key}&m=1`)).toBeNull()
    expect(parseInvite(`q=${room}${key}&d=bad`)).toBeNull()
    expect(parseInvite(`q=${room}${'*'.repeat(43)}`)).toBeNull()
  })
  it('old links keep their meaning and carry no post-quantum flag', () => {
    expect((parseInvite(`c=${room}${'k'.repeat(22)}`) as { ring: KeyRing }).ring.pq).toBeUndefined()
    expect((parseInvite(`r=${room}&k=${key}`) as { ring: KeyRing }).ring.pq).toBeUndefined()
  })
})

describe('the upgrade of an old board to post-quantum (group 5)', () => {
  const old: KeyRing = {
    roomId: 'Ab3dEfGhIjKlMnOpQrStUv',
    roomKey: 'k'.repeat(22),
    facilitatorSecret: 'f'.repeat(22),
    passcode: true,
    maxParticipants: 9,
  }
  const next = { roomId: 'Zz3dEfGhIjKlMnOpQrStUv', roomKey: 'm'.repeat(42) + 'B' }
  it('is a move to a new room under a 256-bit key that keeps the facilitator secret, the signing room, the passcode and the cap, with no s=2', () => {
    const ring = upgradedRing(old, next)
    expect(ring).toEqual({
      ...next,
      facilitatorSecret: old.facilitatorSecret,
      passcode: true,
      maxParticipants: 9,
      signRoomId: old.roomId,
      pq: true,
    })
    const link = formatInvite(ring, 'facilitator')
    expect(link).toHaveLength(2 + 22 + 43 + 22 + `&d=${old.roomId}&p=1&m=9`.length)
    expect(parseInvite(link)).toEqual({ kind: 'encrypted', ring })
  })
  it('reads an 87-character facilitator link and nothing between the three lengths', () => {
    const base = `q=${next.roomId}${next.roomKey}`
    expect(parseInvite(`${base}${'f'.repeat(22)}`)).toMatchObject({ ring: { facilitatorSecret: 'f'.repeat(22) } })
    for (const n of [1, 21, 23, 42, 44]) expect(parseInvite(`${base}${'f'.repeat(n)}`), String(n)).toBeNull()
  })
})

describe('the keys something can be sealed to', () => {
  it('are a 43-character key or a hybrid bundle of exactly 2136 base64url characters, and nothing around either', () => {
    expect(isSealKey('k'.repeat(43))).toBe(true)
    expect(isSealKey('b'.repeat(2136))).toBe(true)
    for (const bad of ['b'.repeat(2135), 'b'.repeat(2137), `!${'b'.repeat(2136)}`, `${'b'.repeat(2136)}!`])
      expect(isSealKey(bad), bad.slice(0, 3)).toBe(false)
  })
})

describe('the floor of a hybrid board', () => {
  const hybrid = `A${'g'}${'a'.repeat(42)}`
  it('refuses a genesis that names no facilitator or a classical one, accepts a hybrid one, and leaves other events and old boards alone', () => {
    expect(meetsFloor({ sig: 2 }, { t: 'genesis' })).toBe(false)
    expect(meetsFloor({ sig: 2 }, { t: 'genesis', facilitatorKey: 'a'.repeat(43) })).toBe(false)
    expect(meetsFloor({ sig: 2 }, { t: 'genesis', facilitatorKey: hybrid })).toBe(true)
    expect(meetsFloor({ sig: 2 }, { t: 'cmd' })).toBe(true)
    expect(meetsFloor({}, { t: 'genesis' })).toBe(true)
  })
})

describe('the shape of a hybrid identity, exactly', () => {
  const tail = (n: number, c = 'a') => c.repeat(n)
  it('is A, one of g to v, then 42 url-safe characters, and nothing around it', () => {
    for (const second of ['g', 'v', 'k']) expect(isHybridId(`A${second}${tail(42)}`)).toBe(true)
    expect(isHybridId(`Ag${'-_0Zz'.repeat(8)}ab`)).toBe(true)
    for (const second of ['f', 'w', 'A', '0']) expect(isHybridId(`A${second}${tail(42)}`)).toBe(false)
    expect(isHybridId(`Bg${tail(42)}`)).toBe(false)
    expect(isHybridId(`Ag${tail(41)}`)).toBe(false)
    expect(isHybridId(`Ag${tail(43)}`)).toBe(false)
    expect(isHybridId(`xAg${tail(42)}`)).toBe(false)
    expect(isHybridId(`Ag${tail(42)}x`)).toBe(false)
    expect(isHybridId(`Ag${tail(41)}+`)).toBe(false)
    expect(isHybridId(`Ag${tail(41)}\n`)).toBe(false)
  })
})

describe('the shape of an event signer identity, exactly', () => {
  const tail = (n: number, c = 'a') => c.repeat(n)
  it('is A, one of w to z, 0 to 9, - or _, then 42 url-safe characters, and nothing around it', () => {
    for (const second of ['w', 'z', '0', '9', '-', '_']) expect(isEventSignerId(`A${second}${tail(42)}`)).toBe(true)
    expect(isEventSignerId(`Aw${'-_0Zz'.repeat(8)}ab`)).toBe(true)
    for (const second of ['g', 'v', 'A', 'a', 'Z', 'f']) expect(isEventSignerId(`A${second}${tail(42)}`)).toBe(false)
    expect(isEventSignerId(`Bw${tail(42)}`)).toBe(false)
    expect(isEventSignerId(`Aw${tail(41)}`)).toBe(false)
    expect(isEventSignerId(`Aw${tail(43)}`)).toBe(false)
    expect(isEventSignerId(`xAw${tail(42)}`)).toBe(false)
    expect(isEventSignerId(`Aw${tail(42)}x`)).toBe(false)
    expect(isEventSignerId(`Aw${tail(41)}+`)).toBe(false)
    expect(isEventSignerId(`Aw${tail(41)}\n`)).toBe(false)
  })
  it('is an identity of its own, beside a classical key and a facilitator identity', () => {
    expect(isIdentityKey(`Aw${tail(42)}`)).toBe(true)
    expect(isIdentityKey(`Ag${tail(42)}`)).toBe(true)
    expect(isIdentityKey(tail(43))).toBe(true)
    expect(isIdentityKey(`Af${tail(42)}`)).toBe(false)
  })
})
