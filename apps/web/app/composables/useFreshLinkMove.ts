import type { KeyRing } from '@retroboard/domain'
import { inviteFromHash } from '~/utils/invite'

/**
 * Moving the team to a fresh link (ADR-0035), shared by "remove and move" and by the upgrade to post-quantum: what belongs to this board on this
 * device (drafts, remembered passcode) follows to the new room before the old one closes, then this tab opens the new link.
 */
export function useFreshLinkMove() {
  const board = useBoardStore()
  const drafts = useDraftsStore()
  const ui = useUiStore()
  const library = useLibraryStore()
  const route = useRoute()
  const { $ports } = useNuxtApp()

  /**
   * The library entry of the old room is listed again under the new link (sealed by the vault with the new entry, whatever the vault's format) and the old
   * one is forgotten, so the library never keeps a link that no longer opens. A library that cannot be written does not fail the move.
   */
  async function relink(from: string, to: string, fragment: string): Promise<void> {
    try {
      const old = library.get(from)
      if (!old) return
      await library.save({ ...old, boardId: to, fragment })
      await library.forget(from)
    } catch { /* the board is moved; the old entry stays listed */ }
  }

  /** `next` makes the new ring from the current one; `before` runs once the new room is ready to be written (the removal). False when it failed. */
  async function move(
    next: (current: KeyRing) => KeyRing,
    removing: string | null,
    before: () => boolean = () => true,
  ): Promise<boolean> {
    const invite = inviteFromHash(route.hash)
    if (invite?.kind !== 'encrypted') return false
    ui.moving = true
    try {
      const ring = next(invite.ring)
      drafts.copyTo(ring.roomId)
      const code = await $ports.vault.get(invite.ring.roomId)
      if (code !== null) await $ports.vault.set(ring.roomId, code)
      if (!before()) return false
      const result = await board.moveToFreshLink(removing, ring)
      if (!result) return false
      await relink(invite.ring.roomId, ring.roomId, result.hash)
      await navigateTo(`/boards#${result.hash}`)
      return true
    } catch {
      return false
    } finally {
      ui.moving = false
    }
  }

  return { move }
}
