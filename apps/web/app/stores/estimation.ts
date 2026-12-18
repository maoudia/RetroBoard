/** The estimation phase of the board you are in (change board-estimation-phase): the session of `~/estimation/session`, as a store the components read. */
import { EstimationSession } from '~/estimation/session'

export const useEstimationStore = defineStore('estimation', () => {
  const board = useBoardStore()
  const identity = useIdentityStore()
  const s = new EstimationSession(board, () => identity.identity.name || '?')
  /** The facilitator leaves the phase for the next one: with a vote open, once they have said they mean it. */
  const leaving = ref(false)
  const nextPhase = () => (s.roundOpen.value ? (leaving.value = true) : board.commands.nextPhase())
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
    leaving,
    nextPhase,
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
    command: (cmd: Parameters<EstimationSession['command']>[0]) => s.command(cmd),
  }
})
