/**
 * What the page draws of an estimation phase: a `PokerView` (so the table, the hand and the results of the poker room are used as they are)
 * plus the ticket the round is about. Pure: the ledger, the snapshot, the ballots this device opened and who I am go in, a view comes out.
 */
import {
  consensusLevel,
  type OpenedRound,
  outliers as outliersOf,
  type Outliers,
  roundStatistics,
  sessionPhase,
  sessionSummary,
  specialVerdict,
  SPECIAL_CARDS,
} from '@retroboard/application'
import { DEFAULT_VELOCITY, type Ledger, type Round, type Snapshot } from '@retroboard/domain'
import { seatNames } from '~/poker/people'
import type { PokerView, RoundView, SeatView, SpecialPlay } from '~/poker/client'
import { peerHue } from '~/utils/avatar'

export interface EstimationInput {
  readonly ledger: Ledger
  readonly snapshot: Snapshot
  readonly opened: ReadonlyMap<string, { key: string; cards: OpenedRound }>
  readonly me: string
  readonly facilitator: boolean
  /** The key the facilitator link signs with, or null. */
  readonly signer: string | null
  /** This device holds the secret the round keys come from. */
  readonly keyed: boolean
  readonly mine: { round: string; index: number } | null
}

export interface EstimationView extends PokerView {
  /** The ticket (note id) the round on the table is about, or the next one to open; null when the queue is empty. */
  readonly item: string | null
  /** Tickets still to estimate, the one on the table included. */
  readonly left: number
  /** A round is open or revealed and not decided: the ticket on the table belongs to it. */
  readonly onTable: boolean
}

type Played = { seat: { key: string; name: string; voter: boolean }; card: string | null }

/** Who played what in the round on the table (names resolved, the card only once the ballots are open). */
function playedOf(i: EstimationInput, cards: OpenedRound | undefined): Played[] {
  const { poker } = i.ledger.estimation!
  const round = poker.rounds.at(-1)
  const named = seatNames(poker.seats, i.ledger.selfNames, i.ledger.names)
  return poker.seats.map((s) => {
    const index = cards?.picks[s.key]
    return { seat: { ...s, name: named.get(s.key)! }, card: index === undefined ? null : (round!.deck[index] ?? null) }
  })
}

const outlierOf = (card: string | null, far: Outliers | null): SeatView['outlier'] =>
  card === null ? null : far?.highest?.card === card ? 'highest' : far?.lowest?.card === card ? 'lowest' : null

function seatsOf(i: EstimationInput, played: Played[], far: Outliers | null): SeatView[] {
  const round = i.ledger.estimation!.poker.rounds.at(-1)
  return played.map(({ seat: s, card }) => {
    const peer = i.snapshot.peers.find((p) => p.key === s.key)
    return {
      key: s.key,
      name: s.name,
      me: s.key === i.me,
      moderator: false,
      voter: s.voter,
      voted: !!round && s.key in round.ballots,
      card,
      hue: peerHue({ hue: peer?.hue, name: s.name }),
      presence: peer || s.key === i.me ? 'relay' : 'reconnecting',
      outlier: outlierOf(card, far),
    }
  })
}

function roundOf(i: EstimationInput, seats: SeatView[]): RoundView | null {
  const poker = i.ledger.estimation!.poker
  const round = poker.rounds.at(-1)
  if (!round) return null
  return {
    n: poker.rounds.length,
    look: round.look,
    revealed: round.revealKey !== null,
    revote: round.revote,
    voted: Object.keys(round.ballots).length,
    voters: seats.filter((s) => s.voter).length,
    deck: round.deck,
    decided: round.decided,
    at: round.at,
    countdown: round.countdown,
  }
}

/** The results of the revealed round: the statistics, the verdicts and who played the special cards. */
function resultsOf(round: Round | undefined, cards: OpenedRound | undefined, played: Played[]) {
  const stats =
    round && round.revealKey !== null && cards ? roundStatistics(round.deck, Object.values(cards.picks)) : null
  const far = stats
    ? outliersOf(
        stats,
        played.flatMap((p) => (p.card === null ? [] : [{ voter: p.seat.name, card: p.card }])),
      )
    : null
  const signals: SpecialPlay[] = stats
    ? SPECIAL_CARDS.flatMap(({ token, id }) => {
        const names = played.filter((p) => p.card === token).map((p) => p.seat.name)
        return names.length ? [{ id, names }] : []
      })
    : []
  return {
    stats,
    far,
    signals,
    verdict: stats ? consensusLevel(stats) : null,
    special: stats ? specialVerdict(stats) : null,
  }
}

/** Only the device that opened the round (it holds the round key) may reveal it. */
const canRevealOf = (i: EstimationInput, round: Round | undefined): boolean =>
  !!round && round.revealKey === null && i.keyed && round.opener === i.signer

/** The deck index of my own card in the round on the table. */
const mineOf = (i: EstimationInput, round: Round | undefined): number | null =>
  round && i.mine?.round === round.id ? i.mine.index : null

export function estimationView(i: EstimationInput): EstimationView {
  const e = i.ledger.estimation!
  const { poker } = e
  const round = poker.rounds.at(-1)
  const cards = round ? i.opened.get(round.id)?.cards : undefined
  const played = playedOf(i, cards)
  const res = resultsOf(round, cards, played)
  const seats = seatsOf(i, played, res.far)
  // The round stays on the table until its ticket is decided, taken out of the queue or left for another one (a pick).
  const onTable = !!round && (round.revealKey === null || round.decided === null) && e.items[round.id] === e.current
  const summary = sessionSummary(
    poker.rounds.map((r) => ({ story: r.story, revote: r.revote, decided: r.decided, consensus: null })),
  )
  return {
    status: 'live',
    moderator: i.facilitator,
    steerer: i.facilitator,
    everyone: false,
    autoReveal: !!poker.autoReveal,
    countdown: poker.countdown ?? 0,
    quick: false,
    canReveal: canRevealOf(i, round),
    seats,
    round: roundOf(i, seats),
    stories: [],
    story: null,
    jiraSite: null,
    estimateField: null,
    themeId: null,
    velocity: DEFAULT_VELOCITY,
    deck: poker.deck,
    look: poker.look,
    deckName: poker.deckName,
    mine: mineOf(i, round),
    voter: !!poker.seats.find((s) => s.key === i.me)?.voter,
    stats: res.stats,
    verdict: res.verdict,
    outliers: res.far,
    special: res.special,
    signals: res.signals,
    unreadable: cards?.unreadable.length ?? 0,
    history: [],
    summary,
    phase: sessionPhase(summary.items.map((x) => x.estimate)),
    played: poker.rounds.filter((r) => r.revealKey !== null).length,
    links: { p2p: false, peers: i.snapshot.peers.length, direct: [] },
    net: 'open',
    manageRoles: false,
    closed: false,
    removed: false,
    tools: i.snapshot,
    item: onTable ? (e.items[round!.id] ?? null) : e.current,
    left: e.queue.length,
    onTable,
  }
}
