import { createBoardCommands, type ConnectionStatus, type RoomMarks } from '@retroboard/application'
import type { Command, Snapshot } from '@retroboard/domain'

/**
 * The room tools (chat, timer, talk turn) read the board's session, or a poker room that registers itself while it is open (change
 * poker-in-retroboard, S4). The chat store, the chat panel, the timer and the talk banner ask `useRoomBoard` and never the board store directly.
 */
export interface RoomTools {
  /** The room tools' side of the ledger as a board snapshot. */
  snapshot: Snapshot
  links: { readonly p2p: boolean; readonly direct?: readonly string[] } | null
  status: ConnectionStatus
  canSteer: boolean
  openFacilitation: boolean
  marks: RoomMarks
  send: (cmd: Command) => boolean
}

/** The room that is open now, or null: a poker page sets it when its client connects and clears it when it leaves. */
export const roomTools = shallowRef<RoomTools | null>(null)

/** The board's use cases over the room's send, reading the room's own snapshot for the author checks. */
let roomCommandSet: ReturnType<typeof createBoardCommands> | null = null
const roomCommands = () =>
  (roomCommandSet ??= createBoardCommands({
    channel: () => {
      const r = roomTools.value
      return r ? ({ send: r.send } as never) : null
    },
    view: () =>
      roomTools.value
        ? ({ ...roomTools.value.snapshot, access: { canSteer: roomTools.value.canSteer } } as never)
        : null,
  }))

/** What the shared widgets read, from the room when one is open and from the board's session otherwise. */
export function useRoomBoard() {
  const board = useBoardStore()
  const room = () => roomTools.value
  return {
    get ready() {
      return room() ? true : board.ready
    },
    get snapshot(): Snapshot | null {
      return room()?.snapshot ?? board.snapshot
    },
    get skew() {
      return room() ? 0 : board.skew
    },
    get settings() {
      return room() ? room()!.snapshot.settings : board.settings
    },
    get timer() {
      return room() ? room()!.snapshot.timer : board.timer
    },
    get myKey() {
      return room() ? (room()!.snapshot.peers.find((p) => p.me)?.key ?? null) : board.myKey
    },
    get peers() {
      return room()?.snapshot.peers ?? board.peers
    },
    get links() {
      return room() ? room()!.links : (board.links ?? null)
    },
    get status() {
      return room()?.status ?? board.status
    },
    get access() {
      return room() ? { canSteer: room()!.canSteer } : board.access
    },
    get openFacilitation() {
      return room()?.openFacilitation ?? !!board.settings?.openFacilitation
    },
    get commands() {
      return room() ? roomCommands() : board.commands
    },
  }
}
