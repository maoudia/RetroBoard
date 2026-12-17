import type { Ref } from 'vue'
import { safeStorage } from '~/utils/storage'

/**
 * Nobody else holds this board, no folder mirrors it and the browser may clear it: a board file is proposed once per board,
 * after a quiet moment so it never lands on the first notes (the delay is lowered by the e2e suite).
 */
export function useDurabilityProposal(roomId: Ref<string>) {
  const { t } = useT()
  const board = useBoardStore()
  const persistence = usePersistenceStore()
  const vault = useVaultStore()
  const ui = useUiStore()
  const { push } = useToasts()
  let proposeTimer: ReturnType<typeof setTimeout> | undefined
  watch(
    () =>
      [
        persistence.persisted,
        board.ready,
        board.noteCount > 0,
        board.peers.length <= 1,
        vault.connected,
        board.canUseBoardFile(),
        roomId.value,
      ] as const,
    ([persisted, ready, content, alone, synced, exportable, room]) => {
      clearTimeout(proposeTimer)
      if (persisted !== false || !ready || !content || !alone || synced || !exportable || !room) return
      proposeTimer = setTimeout(
        () => {
          if (persistence.propose(room))
            push(t('durability.propose'), 'info', 15_000, {
              label: t('durability.propose.save'),
              run: () => ui.openExport('backup'),
              testid: 'durability-propose-save',
            })
        },
        safeStorage.get('retroboard:durability-delay', 20_000),
      )
    },
    { immediate: true },
  )
  onBeforeUnmount(() => clearTimeout(proposeTimer))
}
