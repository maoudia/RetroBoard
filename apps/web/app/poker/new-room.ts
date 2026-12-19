import { DEFAULT_PRESET, presetCards } from '@retroboard/application'
import { randomBytes, toBase64Url } from '@retroboard/crypto'
import { formatInvite } from '@retroboard/domain'
import type { PokerInit } from '~/poker/init'

/** A room is made here, in the browser: its id, its key and the moderator secret never leave this tab except in the link. `stories` are added once the room is live. */
export function openNewRoom(themeId: string, stories?: readonly string[]): void {
  const part = () => toBase64Url(randomBytes(16))
  const long = () => toBase64Url(randomBytes(32))
  const ring = { roomId: part(), roomKey: long(), facilitatorSecret: long(), pq: true as const }
  const init: PokerInit = {
    kind: 'poker',
    deck: presetCards(DEFAULT_PRESET),
    themeId,
    ...(stories?.length ? { stories } : {}),
  }
  try {
    sessionStorage.setItem(`retroboard:init:${ring.roomId}`, JSON.stringify(init))
  } catch {
    /* the room starts with the default deck */
  }
  void navigateTo({ path: '/poker/room', hash: `#${formatInvite(ring, 'facilitator')}` })
}
