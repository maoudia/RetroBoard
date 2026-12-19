import type { RoomEstimate } from '@retroboard/application'
import type { SealedStorage } from '~/adapters/sealed-storage'

/**
 * The hand-off of a room's estimates to a board of the library (change poker-in-retroboard, task 7.3): the pairs of story title and card wait on this
 * device, sealed with the device key (they are board content, never in clear and never on a server), until the board page applies them. A
 * BroadcastChannel nudge tells a board tab that is already open.
 */
export const BACK_CHANNEL = 'retroboard:estimates-back'
const slot = (boardId: string) => `retroboard:estimates-back:${boardId}`

const valid = (x: unknown): x is RoomEstimate =>
  typeof x === 'object' &&
  x !== null &&
  typeof (x as RoomEstimate).title === 'string' &&
  typeof (x as RoomEstimate).card === 'string'

/** Leaves the estimates for the board and nudges its open tabs. */
export async function leaveEstimates(
  sealed: SealedStorage,
  boardId: string,
  estimates: readonly RoomEstimate[],
  nudge: (boardId: string) => void,
): Promise<void> {
  await sealed.write(slot(boardId), estimates)
  nudge(boardId)
}

/** What waits for the board, and forget it: a hand-off is applied once. */
export async function takeEstimates(sealed: SealedStorage, boardId: string): Promise<RoomEstimate[]> {
  const found = await sealed.read<unknown>(slot(boardId), [])
  sealed.remove(slot(boardId))
  return Array.isArray(found) ? found.filter(valid) : []
}

/** Whether estimates wait for the board, without taking them. */
export async function hasEstimates(sealed: SealedStorage, boardId: string): Promise<boolean> {
  const found = await sealed.read<unknown>(slot(boardId), [])
  return Array.isArray(found) && found.some(valid)
}
