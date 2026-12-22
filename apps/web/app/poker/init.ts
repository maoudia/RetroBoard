import { DECK_LOOKS, type DeckLook } from '@retroboard/application'
import type { Velocity } from '@retroboard/domain'
import { readVelocity } from '~/poker/velocity'

/** What the creation page hands to the room page in `retroboard:init:<roomId>` (sessionStorage, change poker-in-retroboard, S3): never the passcode, which goes in the device vault. */
export interface PokerInit {
  readonly kind: 'poker'
  readonly deck: readonly string[]
  readonly themeId: string
  readonly everyone?: boolean
  /** The velocity of the room's team, written into the room when it is not the default (change poker-team-velocity). */
  readonly velocity?: Velocity
  /** The look and the name of a deck made in the builder (a family brings its own look). */
  readonly look?: DeckLook
  readonly deckName?: string
  /** Stories the moderator adds once the room is live: what "Estimate in a room instead" carries from a board (change poker-in-retroboard, task 7.2). */
  readonly stories?: readonly string[]
}

/** The hand-off of a room, or null when there is none or it is not a poker one. */
export function readPokerInit(store: Pick<Storage, 'getItem'> | undefined, roomId: string): PokerInit | null {
  try {
    const raw = JSON.parse(store?.getItem(`retroboard:init:${roomId}`) ?? 'null') as Partial<PokerInit> | null
    if (!raw || raw.kind !== 'poker' || !Array.isArray(raw.deck) || typeof raw.themeId !== 'string') return null
    return {
      kind: 'poker',
      deck: raw.deck as string[],
      themeId: raw.themeId,
      ...(raw.everyone === true ? { everyone: true } : {}),
      ...(raw.velocity ? { velocity: readVelocity(raw.velocity) } : {}),
      ...(DECK_LOOKS.includes(raw.look as DeckLook) ? { look: raw.look as DeckLook } : {}),
      ...(Array.isArray(raw.stories)
        ? { stories: raw.stories.filter((x): x is string => typeof x === 'string').slice(0, 20) }
        : {}),
      ...(typeof raw.deckName === 'string' && raw.deckName ? { deckName: raw.deckName.slice(0, 24) } : {}),
    }
  } catch {
    return null
  }
}
