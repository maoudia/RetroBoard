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
  const route = useRoute()
  const { $ports } = useNuxtApp()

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
