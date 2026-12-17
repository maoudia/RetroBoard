/** What the creation page hands to the room page in `retroboard:init:<roomId>` (sessionStorage, change poker-in-retroboard, S3): never the passcode, which goes in the device vault. */
export interface PokerInit {
  readonly kind: 'poker'
  readonly deck: readonly string[]
  readonly themeId: string
  readonly everyone?: boolean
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
    }
  } catch {
    return null
  }
}
