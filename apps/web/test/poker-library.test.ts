import { formatInvite } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import { pokerLibraryEntry } from '../app/poker/library'

const ring = { roomId: 'r'.repeat(22), roomKey: 'k'.repeat(22), facilitatorSecret: 'f'.repeat(22) }
const creator = `#${formatInvite(ring, 'facilitator')}`
const joiner = `#${formatInvite({ roomId: ring.roomId, roomKey: ring.roomKey }, 'participant')}`
const base = { title: 'Poker', phase: 'paused' as const, now: 5, saveJoined: false }

describe('the library entry of a poker room', () => {
  it('lists a room the person created, as paused or finished', () => {
    const e = pokerLibraryEntry({ ...base, hash: creator })!
    expect(e).toMatchObject({
      boardId: ring.roomId,
      kind: 'poker',
      phase: 'paused',
      role: 'facilitator',
      origin: 'created',
      fragment: creator,
      hasPasscode: false,
      solo: false,
      lastActivityAt: 5,
    })
    expect(pokerLibraryEntry({ ...base, hash: creator, phase: 'finished' })!.phase).toBe('finished')
  })
  it('leaves a joined room out unless the person saves joined boards or the room is listed already', () => {
    expect(pokerLibraryEntry({ ...base, hash: joiner })).toBeNull()
    expect(pokerLibraryEntry({ ...base, hash: joiner, saveJoined: true })).toMatchObject({
      role: 'participant',
      origin: 'joined',
    })
    const known = {
      ...pokerLibraryEntry({ ...base, hash: joiner, saveJoined: true })!,
      title: 'Kept',
      createdAt: 1,
      archived: false,
      keepOffline: false,
      stamp: { at: 1, device: 'd' },
      solo: false,
      lastActivityAt: 1,
    }
    expect(pokerLibraryEntry({ ...base, hash: joiner, known })).toMatchObject({ title: 'Kept', origin: 'joined' })
  })
  it('keeps the title and the origin the library already holds', () => {
    const known = {
      ...pokerLibraryEntry({ ...base, hash: creator })!,
      title: 'Sprint 12',
      createdAt: 1,
      archived: false,
      keepOffline: true,
      stamp: { at: 1, device: 'd' },
      solo: false,
      lastActivityAt: 1,
    }
    expect(pokerLibraryEntry({ ...base, hash: creator, known })).toMatchObject({
      title: 'Sprint 12',
      origin: 'created',
    })
  })
  it('notes a passcode and ignores anything that is not an encrypted room link', () => {
    expect(
      pokerLibraryEntry({ ...base, hash: `#${formatInvite({ ...ring, passcode: 'abc' }, 'facilitator')}` }),
    ).toMatchObject({ hasPasscode: true })
    expect(pokerLibraryEntry({ ...base, hash: '#nonsense' })).toBeNull()
    expect(pokerLibraryEntry({ ...base, hash: '' })).toBeNull()
  })
})
