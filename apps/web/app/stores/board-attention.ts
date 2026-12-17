import {
  type AttentionCategory,
  type BoardAttention,
  type BoardAttentionMap,
  cleanBoardAttention,
  trimBoardAttention,
  withBoardOverride,
} from '@retroboard/application'
import { safeStorage } from '~/utils/storage'

const KEY = 'retroboard:attention-boards'
const KEEP = 50

/**
 * Per-board changes to the notification centre (change attention-and-notifications): mute one board or flip a category for it.
 * Local to this device, keyed by the board id like the recents; the relay and the other devices never see it.
 */
export const useBoardAttentionStore = defineStore('boardAttention', () => {
  const map = ref<BoardAttentionMap>(cleanBoardAttention(safeStorage.get<unknown>(KEY, {})))
  const persist = (next: BoardAttentionMap) => {
    map.value = trimBoardAttention(next, KEEP)
    safeStorage.set(KEY, map.value)
  }
  const of = (boardId: string | null): BoardAttention | undefined => (boardId ? map.value[boardId] : undefined)
  const mute = (boardId: string, muted: boolean) => persist(withBoardOverride(map.value, boardId, { muted }))
  /** `on` null puts the category back to the person's global choice. */
  const setCategory = (boardId: string, id: AttentionCategory, on: boolean | null) =>
    persist(withBoardOverride(map.value, boardId, { cat: { id, on } }))
  return { map, of, mute, setCategory }
})
