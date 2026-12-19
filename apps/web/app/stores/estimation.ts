/** The estimation phase of the board you are in (change board-estimation-phase): the session of `~/estimation/session`, as a store the components read. */
import { createLocalSealer } from '~/adapters/device-key'
import { createSealedStorage } from '~/adapters/sealed-storage'
import { EstimationSession } from '~/estimation/session'

export const useEstimationStore = defineStore('estimation', () => {
  const board = useBoardStore()
  const identity = useIdentityStore()
  const sealed = typeof indexedDB === 'undefined' ? undefined : createSealedStorage(createLocalSealer(), sessionStorage)
  const s = new EstimationSession(board, () => identity.identity.name || '?', sealed)
  watch(
    () => [board.ledger, s.running.value] as const,
    () => s.onChange(),
    { flush: 'post' },
  )
  return {
    tab: s.tab,
    state: s.state,
    estimates: s.estimates,
    running: s.running,
    progress: s.progress,
    roundOpen: s.roundOpen,
    leaving: s.leaving,
    column: s.column,
    nextPhase: () => s.nextPhase(),
    facilitator: s.facilitator,
    keyed: s.keyed,
    enterable: s.enterable,
    view: s.view,
    signer: s.signer,
    bind: (ring: Parameters<EstimationSession['bind']>[0]) => s.bind(ring),
    begin: (plan: Parameters<EstimationSession['begin']>[0]) => s.begin(plan),
    vote: (index: number) => s.vote(index),
    reveal: () => s.reveal(),
    startRound: (item: string, revote = false) => s.startRound(item, revote),
    decide: (card: string) => s.decide(card),
    writeEstimates: (pairs: Parameters<EstimationSession['writeEstimates']>[0]) => s.writeEstimates(pairs),
    command: (cmd: Parameters<EstimationSession['command']>[0]) => s.command(cmd),
  }
})
