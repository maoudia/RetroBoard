/**
 * The estimation phase of the board you are in (change board-estimation-phase, ADR-0046). It reads the board's ledger (`estimation`), opens the
 * ballots a reveal published, and writes what only this device can write: a seat, a sealed card, a round key. The rounds are the poker room's own
 * (same crypto, same statistics); the page draws them with the poker components through the `PokerView` it builds.
 */
import { openRound as openBallots, type OpenedRound, ticketKey } from '@retroboard/application'
import { fromBase64Url } from '@retroboard/crypto'
import {
  type EstimationCommand,
  type EstimationState,
  estimationRunning,
  type KeyRing,
  openRound,
} from '@retroboard/domain'
import type { SealedStorage } from '~/adapters/sealed-storage'
import { signerFor } from '~/adapters/signing'
import { type EntryPlan, entryPlan, withEstimate } from '~/estimation/entry'
import { openWith, revealKey, roundPub, sealTo } from '~/estimation/keys'
import { importedEstimates, takeEstimates } from '~/estimation/ticket-estimates'
import { estimationView } from '~/estimation/view'

export interface QueuePlan {
  readonly items: readonly string[]
  readonly sources: readonly string[]
  readonly deck?: readonly string[]
}

export class EstimationSession {
  private ring: KeyRing | null = null
  private readonly secret = shallowRef<Uint8Array | null>(null)
  private queue: Promise<void> = Promise.resolve()
  private readonly sent = new Set<string>()
  /** The key the facilitator link signs the privileged events with: the opener of a round, so the one that may reveal it. */
  readonly signer = ref<string | null>(null)
  readonly opened = shallowRef(new Map<string, { key: string; cards: OpenedRound }>())
  readonly mine = ref<{ round: string; index: number } | null>(null)
  /** The column the starter opens on, once (the column menu); null: every column that holds notes. */
  readonly column = ref<string | null>(null)
  /** The facilitator asked to leave the phase with a vote open: the page asks to confirm. */
  readonly leaving = ref(false)
  /** The board shows its columns or the estimation: each person may look at the board and come back. */
  readonly tab = ref<'phase' | 'board'>('phase')

  constructor(
    private readonly board: ReturnType<typeof useBoardStore>,
    private readonly name: () => string,
    /** Where my card of the open round is kept, sealed with the device key; absent in a private mode: kept in memory only. */
    private readonly sealed?: SealedStorage,
  ) {}

  readonly state = computed<EstimationState | null>(() => this.board.ledger?.estimation ?? null)
  /** The decided estimates by note id, for the badges of the notes (they stay on the board once the phase is over). */
  readonly estimates = computed(() => this.state.value?.estimates ?? {})
  /** "Ticket n of total" while tickets are queued: the estimated ones count before it. */
  readonly progress = computed(() => {
    const e = this.state.value
    if (!e?.queue.length) return null
    const done = Object.keys(e.estimates).length
    return { n: done + 1, total: done + e.queue.length }
  })
  /** A vote is open (cast but not revealed): leaving the phase now would abandon it. */
  readonly roundOpen = computed(() => this.running.value && !!openRound(this.state.value ?? undefined))
  readonly running = computed(() => estimationRunning(this.board.snapshot?.agenda ?? null))
  private readonly me = computed(() => (this.board.ledger ? this.board.actorKey() : null))
  /** The facilitators write the queue, open rounds, reveal and decide. */
  readonly facilitator = computed(() => {
    const keys = [this.signer.value, this.me.value].filter((k): k is string => k !== null)
    return !!this.board.ledger && keys.some((k) => this.board.ledger!.facilitators.includes(k))
  })
  /** This device holds the secret the round keys come from. */
  readonly keyed = computed(() => this.secret.value !== null)
  /** The phase can be entered from here (see `entryPlan`). */
  readonly enterable = computed(() => entryPlan(this.board.snapshot?.agenda ?? null) !== null)
  readonly view = computed(() => {
    const { ledger, snapshot } = this.board
    if (!ledger?.estimation || !snapshot || this.me.value === null) return null
    return estimationView({
      ledger,
      snapshot,
      opened: this.opened.value,
      me: this.me.value,
      facilitator: this.facilitator.value,
      signer: this.signer.value,
      keyed: this.keyed.value,
      mine: this.mine.value,
    })
  })

  private readonly slot = (ring: KeyRing) => `retroboard:estimate:card:${ring.roomId}`

  async bind(ring: KeyRing): Promise<void> {
    this.ring = ring
    this.mine.value = (await this.sealed?.read<typeof this.mine.value>(this.slot(ring), null)) ?? null
    this.sent.clear()
    this.opened.value = new Map()
    this.secret.value = ring.facilitatorSecret ? fromBase64Url(ring.facilitatorSecret) : null
    const signer = ring.facilitatorSecret ? await signerFor(ring.facilitatorSecret, ring.sig !== undefined) : null
    this.signer.value = signer?.publicKey ?? null
  }

  /** The ledger or the phase changed: open the ballots a reveal published, then write what only I can write. */
  onChange(): void {
    this.enqueue(async () => {
      await this.openRevealed()
      await this.settle()
    })
  }

  private enqueue(job: () => Promise<void>): void {
    this.queue = this.queue.then(job).catch(() => {})
  }

  private send(cmd: EstimationCommand): boolean {
    return this.board.sendBody({ t: 'estimation', cmd })
  }

  /** Every replica opens the ballots of a revealed round itself, with the key the reveal published. */
  private async openRevealed(): Promise<void> {
    if (!this.ring) return
    const next = new Map(this.opened.value)
    for (const round of this.state.value?.poker.rounds ?? []) {
      if (round.revealKey === null || next.get(round.id)?.key === round.revealKey) continue
      const cards = await openBallots(round, (r, voter, sealed) =>
        openWith(this.ring!)(r.revealKey!, r.pub, voter, sealed),
      )
      next.set(round.id, { key: round.revealKey, cards })
    }
    if (next.size !== this.opened.value.size) this.opened.value = next
  }

  /** What I write for the room by myself: a seat, and the card kept in this tab when the room lost it. Each at most once. */
  private async settle(): Promise<void> {
    const e = this.state.value
    const me = this.me.value
    if (!e || !this.running.value || !this.ring || me === null) return
    if (!e.poker.seats.some((s) => s.key === me) && !this.sent.has('seat')) {
      this.sent.add('seat')
      this.send({ t: 'seat.join', name: this.name() })
    }
    const round = openRound(e)
    const kept = this.mine.value
    if (!round || kept?.round !== round.id || me in round.ballots || this.sent.has(`vote:${round.id}`)) return
    this.sent.add(`vote:${round.id}`)
    await this.sendCard(round.pub, round.id, kept.index)
  }

  private async sendCard(pub: string, round: string, index: number): Promise<void> {
    this.send({ t: 'vote.seal', round, sealed: await sealTo(this.ring!, pub, this.me.value!, index) })
  }

  /** Picks (or changes) my card before the reveal. */
  vote(index: number): void {
    const round = openRound(this.state.value ?? undefined)
    const seat = this.state.value?.poker.seats.find((s) => s.key === this.me.value)
    if (!round || !seat?.voter || !Number.isInteger(index) || index < 0 || index >= round.deck.length) return
    this.mine.value = { round: round.id, index }
    void this.sealed?.write(this.slot(this.ring!), this.mine.value)
    this.enqueue(() => this.sendCard(round.pub, round.id, index))
  }

  /** The device that opened the round shows every card at once, by publishing the private half of the round key. */
  reveal(): void {
    const round = openRound(this.state.value ?? undefined)
    const secret = this.secret.value
    if (!round || !secret || !this.ring || round.opener !== this.signer.value) return
    this.enqueue(async () => {
      this.send({ t: 'round.reveal', round: round.id, key: await revealKey(this.ring!, secret, round.id) })
    })
  }

  /** Opens a round on a ticket of the queue (a new vote on the same ticket when `revote`). */
  startRound(item: string, revote = false): void {
    const e = this.state.value
    const secret = this.secret.value
    if (!secret || !this.ring || !this.facilitator.value || !e?.queue.includes(item)) return
    const id = `r${e.poker.rounds.length + 1}`
    this.enqueue(async () => {
      const pub = await roundPub(this.ring!, secret, id)
      this.send({ t: 'round.start', round: id, pub, item, ...(revote ? { revote } : {}) })
    })
  }

  /** A command of the queue or a flag (move, skip, pick, add, put back, park, split): the facilitator's alone. */
  command(cmd: EstimationCommand): void {
    if (this.facilitator.value) this.send(cmd)
  }

  /** The facilitator leaves the phase for the next one: with a vote open, once they have said they mean it. */
  nextPhase(): void {
    if (this.roundOpen.value) this.leaving.value = true
    else this.board.commands.nextPhase()
  }

  /** Writes the estimates a room handed over onto the notes they belong to (task 7.3); false when this device may not write them. */
  writeEstimates(pairs: readonly { item: string; card: string }[]): boolean {
    if (!this.facilitator.value) return false
    for (const e of pairs) this.send({ t: 'estimate.set', ...e, source: 'import' })
    return true
  }

  /** Keeps a card of the deck as the ticket's estimate, once. */
  decide(card: string): void {
    const round = this.state.value?.poker.rounds.at(-1)
    if (!round || round.revealKey === null || round.decided !== null || !this.facilitator.value) return
    if (round.deck.includes(card)) this.send({ t: 'estimate.decide', round: round.id, card })
  }

  /**
   * The facilitator starts the estimation: enters the phase (an agenda of one when there is none), writes the queue and the deck, opens the round of
   * the first ticket and writes the estimates an import carried. False when the phase cannot be entered or there is nothing to estimate.
   */
  begin(plan: QueuePlan): boolean {
    const entry = this.running.value ? null : entryPlan(this.board.snapshot?.agenda ?? null)
    if (!this.canBegin(plan) || (!this.running.value && !entry)) return false
    if (entry) this.enter(entry)
    this.writeQueue(plan)
    return true
  }

  private canBegin(plan: QueuePlan): boolean {
    return this.facilitator.value && this.secret.value !== null && plan.items.length > 0 && !!this.board.snapshot
  }

  /** The agenda steps that bring the board to its estimate phase. */
  private enter(entry: EntryPlan): void {
    const { commands } = this.board
    if (entry.set) commands.setAgenda([{ kind: 'estimate', minutes: 40 }])
    if (entry.insert) commands.setAgenda(withEstimate(this.board.snapshot!.agenda!))
    if (entry.start) commands.startAgenda()
    for (let n = 0; n < entry.steps; n++) commands.nextPhase()
  }

  private writeQueue(plan: QueuePlan): void {
    const { board } = this
    this.send({
      t: 'queue.set',
      items: [...plan.items],
      sources: [...plan.sources],
      ...(plan.deck ? { deck: [...plan.deck] } : {}),
    })
    const waiting = board.roomId ? takeEstimates(board.roomId) : {}
    for (const e of importedEstimates(board.snapshot?.notes ?? [], plan.items, waiting, ticketKey))
      this.send({ t: 'estimate.set', ...e, source: 'import' })
    const first = plan.items[0]!
    const id = `r${(this.state.value?.poker.rounds.length ?? 0) + 1}`
    this.enqueue(async () => {
      this.send({ t: 'round.start', round: id, pub: await roundPub(this.ring!, this.secret.value!, id), item: first })
    })
  }
}
