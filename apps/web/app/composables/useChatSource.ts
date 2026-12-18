import { createBoardCommands } from '@retroboard/application'
import type { ConnectionStatus, RoomMarks } from '@retroboard/application'
import type { Command, Peer, SnapshotChatMessage } from '@retroboard/domain'

/**
 * Where the chat reads its lines, people and actions: the board's session, or a poker room that registers itself while it is open (change
 * poker-in-retroboard, S4). The chat store, the panel and the message row ask this and never the board store directly.
 */
export interface ChatSource {
  readonly ready: boolean
  readonly messages: readonly SnapshotChatMessage[]
  readonly peers: readonly Peer[]
  readonly links: { readonly p2p: boolean; readonly direct?: readonly string[] } | null
  readonly status: ConnectionStatus
  readonly canSteer: boolean
  readonly openFacilitation: boolean
  readonly commands: Pick<
    ReturnType<typeof createBoardCommands>,
    'postChat' | 'editChatMessage' | 'deleteChatMessage' | 'clearChat'
  >
}

/** The room that is open now, or null: a poker page sets it when its client connects and clears it when it leaves. */
export const roomChat = shallowRef<{
  messages: readonly SnapshotChatMessage[]
  peers: readonly Peer[]
  links: ChatSource['links']
  status: ConnectionStatus
  canSteer: boolean
  openFacilitation: boolean
  marks: RoomMarks
  send: (cmd: Command) => boolean
} | null>(null)

/** The commands of a room: the board's use cases over the room's send, reading its own chat for the author checks. */
const roomCommands = (() => {
  let commands: ChatSource['commands'] | null = null
  return () =>
    (commands ??= createBoardCommands({
      channel: () => {
        const r = roomChat.value
        return r ? ({ send: r.send } as never) : null
      },
      view: () =>
        roomChat.value
          ? ({ chat: roomChat.value.messages, access: { canSteer: roomChat.value.canSteer } } as never)
          : null,
    }))
})()

export function useChatSource(): ChatSource {
  const board = useBoardStore()
  return {
    get ready() {
      return roomChat.value ? true : board.ready
    },
    get messages() {
      return roomChat.value?.messages ?? board.snapshot?.chat ?? []
    },
    get peers() {
      return roomChat.value?.peers ?? board.peers
    },
    get links() {
      return roomChat.value ? roomChat.value.links : (board.links ?? null)
    },
    get status() {
      return roomChat.value?.status ?? board.status
    },
    get canSteer() {
      return roomChat.value?.canSteer ?? board.access.canSteer
    },
    get openFacilitation() {
      return roomChat.value?.openFacilitation ?? !!board.settings?.openFacilitation
    },
    get commands() {
      return roomChat.value ? roomCommands() : board.commands
    },
  }
}
