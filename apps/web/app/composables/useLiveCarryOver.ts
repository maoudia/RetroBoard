/**
 * Fetch actions from a live board via a share link.
 * Creates a temporary transport connection to the board, extracts actions once synchronized,
 * then closes the connection.
 */
import { inviteFromHash, inviteRoomId } from '~/utils/invite'
import { isSolo } from '~/utils/solo'
import type { ImportedAction, Snapshot } from '@retroboard/domain'

/**
 * Extract room ID and keys from a board URL/hash.
 */
function parseBoardUrl(url: string): { roomId: string; hash: string } | null {
  try {
    // Handle both full URLs and just the hash
    let hash = url
    if (url.includes('#')) {
      hash = url.substring(url.indexOf('#'))
    } else if (url.includes('/board')) {
      // If it's a path without hash, return null
      return null
    }

    // Parse the invite from the hash
    const invite = inviteFromHash(hash)
    if (!invite) return null

    const roomId = inviteRoomId(invite)
    return { roomId, hash }
  } catch {
    return null
  }
}

/**
 * Extract ImportedAction[] from a board snapshot.
 * Returns only open actions (not done or dropped) with their status and owner.
 */
function extractActionsFromSnapshot(snap: Snapshot, boardTitle?: string): ImportedAction[] {
  const CLOSED_STATUSES = ['done', 'dropped']
  return Object.values(snap.actions ?? {})
    .filter((a) => !CLOSED_STATUSES.includes(a.status))
    .map((a) => ({
      text: a.text,
      owner: a.owner,
      status: a.status as ImportedAction['status'],
      ...(a.due ? { due: a.due } : {}),
      from: boardTitle,
    }))
}

/**
 * Composable to load actions from a live board URL.
 * Returns a function that accepts a board URL and returns a promise of ImportedAction[].
 * Returns null if the URL is invalid or the connection fails.
 */
export function useLiveCarryOver() {
  const { $ports } = useNuxtApp()

  /**
   * Reads a board once through a temporary transport (the local copy first, then the relay): resolves with the snapshot as soon as
   * `enough` accepts it, with the last one at the timeout, or null. Nothing is written to the board.
   */
  async function loadBoardSnapshot(
    boardUrl: string,
    enough: (snap: Snapshot) => boolean,
    timeoutMs = 5000,
  ): Promise<Snapshot | null> {
    if (!boardUrl.trim() || !$ports) return null
    const parsed = parseBoardUrl(boardUrl)
    if (!parsed) return null
    const invite = inviteFromHash(parsed.hash)
    if (!invite || invite.kind !== 'encrypted') return null
    try {
      // A passcode-protected board opens with the passcode this device remembers for it; without one it cannot be read.
      const passcode = invite.ring.passcode ? ((await $ports.vault.get(invite.ring.roomId)) ?? undefined) : undefined
      if (invite.ring.passcode && passcode === undefined) return null
      const channelFactory = $ports.encryptedChannelFactory(invite.ring, passcode, {
        solo: isSolo(invite.ring.roomId),
      })
      const { randomId } = await import('~/utils/storage')
      return await new Promise<Snapshot | null>((resolve) => {
        let last: Snapshot | null = null
        let transport: ReturnType<typeof channelFactory> | null = null
        let closed = false
        let timeoutHandle: ReturnType<typeof setTimeout> | null = null
        const finish = (snap: Snapshot | null) => {
          if (closed) return
          closed = true
          transport?.close()
          if (timeoutHandle) clearTimeout(timeoutHandle)
          resolve(snap)
        }
        timeoutHandle = setTimeout(() => finish(last), timeoutMs)
        const handleError = () => finish(null)
        try {
          const identity = { cid: randomId(16), hue: Math.random() * 360, name: 'Import', showName: false }
          const channel = channelFactory(parsed.roomId, {
            onSnapshot: (snap: Snapshot) => {
              last = snap
              if (enough(snap)) finish(snap)
            },
            onError: handleError,
            onStatus: () => {},
            onAccessDenied: handleError,
            onNotice: () => {},
            onCursor: () => {},
            onFocus: () => {},
            onPeerLeft: () => {},
            onRoomFull: handleError,
            onLinks: () => {},
            onReplica: () => {},
            onLocalCopy: () => {},
          })
          transport = channel
          channel.connect(identity)
        } catch {
          finish(null)
        }
      })
    } catch {
      return null
    }
  }

  /** The open actions of a live board, once synchronized (the carry-over of a new board). */
  async function loadFromLiveBoard(boardUrl: string, timeoutMs = 5000): Promise<ImportedAction[] | null> {
    const snap = await loadBoardSnapshot(boardUrl, (s) => (s.actions?.length ?? 0) > 0, timeoutMs)
    const actions = snap ? extractActionsFromSnapshot(snap, snap.settings?.title) : []
    return actions.length > 0 ? actions : null
  }

  return { loadFromLiveBoard, loadBoardSnapshot }
}
