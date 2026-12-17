/**
 * The library entry of a poker room (change scrum-poker, task 4.2): a room the person created is listed on its own, a room joined by link only when the
 * person chose to save the boards they join, as for a board. The entry carries where the room stands (paused or finished) and the link to reopen it.
 */
import type { LibraryEntry, NewEntry } from '@retroboard/application'
import { inviteFromHash } from '~/utils/invite'

export interface PokerLibraryInput {
  /** The full link fragment of the room, keys included. */
  readonly hash: string
  readonly title: string
  readonly phase: 'paused' | 'finished'
  readonly now: number
  /** The entry the library already holds for the room, if any. */
  readonly known?: LibraryEntry | undefined
  /** The preference "save the boards I join". */
  readonly saveJoined: boolean
}

export function pokerLibraryEntry(i: PokerLibraryInput): NewEntry | null {
  const invite = inviteFromHash(i.hash)
  if (invite?.kind !== 'encrypted') return null
  const created = !!invite.ring.facilitatorSecret
  if (!created && !i.known && !i.saveJoined) return null
  return {
    boardId: invite.ring.roomId,
    title: i.known?.title ?? i.title,
    kind: 'poker',
    phase: i.phase,
    role: created ? 'facilitator' : 'participant',
    origin: i.known?.origin ?? (created ? 'created' : 'joined'),
    fragment: i.hash,
    hasPasscode: !!invite.ring.passcode,
    solo: false,
    lastActivityAt: i.now,
  }
}
