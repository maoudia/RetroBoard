import type { Ref } from 'vue'
import { pt } from '~/poker/strings'

/**
 * A finished session worth keeping: when the cards turn over and the browser did not agree to keep this room (change
 * poker-in-retroboard, 8.1), a file is proposed once per room through the export door.
 */
export function usePokerDurability(roomId: Ref<string>, revealed: Ref<boolean | undefined>, openExport: () => void) {
  const persistence = usePersistenceStore()
  const { push } = useToasts()
  watch(revealed, (now, was) => {
    if (!now || was || persistence.persisted !== false || !roomId.value || !persistence.propose(roomId.value)) return
    push(pt('poker.durability.propose'), 'info', 15_000, {
      label: pt('poker.durability.save'),
      run: openExport,
      testid: 'durability-propose-save',
    })
  })
}
