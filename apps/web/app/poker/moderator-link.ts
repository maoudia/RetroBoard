import type { SealedStorage } from '~/adapters/sealed-storage'
import { boardHash, inviteFromHash } from '~/utils/invite'

/**
 * The moderator key leaves the address bar (change moderator-key-out-of-the-address): whoever opens a copied address would sit in the moderator's seat.
 * The full link is sealed for this tab, so a reload still moderates; the library of this browser and the share panel keep it for later.
 * `hash` is the link the room works with, `shown` the one the address may hold. With no sealed storage the address stays as it is: hiding the
 * only copy of the key would lock the moderator out.
 */
export async function keepModeratorLink(
  hash: string,
  store: SealedStorage | undefined,
): Promise<{ hash: string; shown: string }> {
  const invite = inviteFromHash(hash)
  if (invite?.kind !== 'encrypted' || !store) return { hash, shown: hash }
  const key = `retroboard:poker-moderator:${invite.ring.roomId}`
  const participant = boardHash(invite)
  if (invite.ring.facilitatorSecret) {
    await store.write(key, hash)
    return { hash, shown: (await store.read(key, '')) === hash ? participant : hash }
  }
  const kept = await store.read(key, '')
  const own = inviteFromHash(kept)
  return { hash: own && boardHash(own) === participant ? kept : hash, shown: hash }
}
