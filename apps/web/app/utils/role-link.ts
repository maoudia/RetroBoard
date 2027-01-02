import { shallowRef } from 'vue'
import type { SealedStorage } from '~/adapters/sealed-storage'
import { boardHash, inviteFromHash } from '~/utils/invite'

/**
 * The key of a role leaves the address bar (changes moderator-key-out-of-the-address and facilitator-key-out-of-the-address): a copied address is
 * the participant link. The full link is sealed for this tab, so a reload keeps the role; the library of this browser and the share panel keep it
 * for later.
 */
const held = shallowRef('')
const participantOf = (hash: string) => {
  const invite = inviteFromHash(hash)
  return invite && boardHash(invite)
}
/** The link the page works with, for the one its address shows: the full link of the room on screen when this tab holds it. */
export const fullHash = (shown: string): string =>
  held.value && participantOf(held.value) === shown ? held.value : shown

/**
 * `hash` is the link the room works with, `shown` the one the address may hold. With no sealed storage the address stays as it is: hiding the only
 * copy of the key would lock the person out. `remembered` is the link the library of this browser has for the room.
 */
export async function keepRoleLink(
  hash: string,
  store: SealedStorage | undefined,
  remembered?: (roomId: string) => Promise<string | undefined>,
): Promise<{ hash: string; shown: string }> {
  const invite = inviteFromHash(hash)
  if (invite?.kind !== 'encrypted') return { hash, shown: hash }
  const key = `retroboard:role-link:${invite.ring.roomId}`
  const shared = boardHash(invite)
  let shown = hash
  if (invite.ring.facilitatorSecret) {
    await store?.write(key, hash)
    if (store && (await store.read(key, '')) === hash) shown = shared
  } else {
    for (const kept of [await store?.read(key, ''), await remembered?.(invite.ring.roomId)])
      if (kept && kept !== hash && participantOf(kept) === shared) {
        hash = kept
        break
      }
  }
  held.value = hash
  return { hash, shown }
}
