/**
 * The session of a poker room as the exporters read it (change poker-in-retroboard, task 4.1): stories, rounds, estimates, verdicts and a count of
 * participants. Pure. What each person played is kept out of the model unless the caller asks for it (`voters`), so a writer cannot leak it by accident.
 */
import {
  cardValue,
  consensusLevel,
  type ConsensusLevel,
  specialVerdict,
  type SpecialVerdict,
  type Statistics,
} from './statistics'

export type SessionVerdict = ConsensusLevel | SpecialVerdict
export interface SessionStoryInput {
  readonly id: string
  readonly title: string
  readonly key: string | null
}
export interface SessionRoundInput {
  /** The story of the list the round was played on, or null. */
  readonly story: string | null
  readonly revote: boolean
  readonly decided: string | null
  /** Statistics of the revealed round, null while it is not revealed. */
  readonly stats: Statistics | null
  /** What each seat played, null while the ballots are not open. */
  readonly cards: readonly { readonly voter: string; readonly card: string }[] | null
}
export interface PokerSessionInput {
  readonly title: string
  /** YYYY-MM-DD. */
  readonly date: string
  readonly deck: readonly string[]
  /** The column of the tracker the estimates belong to (Story Points by default). */
  readonly estimateField: string | null
  readonly stories: readonly SessionStoryInput[]
  readonly rounds: readonly SessionRoundInput[]
  /** Seats that vote: a count, never names. */
  readonly participants: number
}

export interface SessionRound {
  readonly n: number
  readonly revote: boolean
  readonly verdict: SessionVerdict | null
  readonly decided: string | null
  readonly average: number | null
  readonly median: number | null
  /** Present only when the session was built with `voters`. */
  readonly cards?: readonly { readonly voter: string; readonly card: string }[]
}
/** estimated: has an estimate; split: no estimate and the room said to split it; parked: played without an estimate; open: not played. */
export type StoryStatus = 'estimated' | 'split' | 'parked' | 'open'
export interface SessionStory {
  readonly key: string | null
  readonly title: string
  readonly status: StoryStatus
  readonly estimate: string | null
  readonly rounds: number
  readonly roundsToConsensus: number | null
  readonly verdict: SessionVerdict | null
  readonly history: readonly SessionRound[]
}
export interface PokerSession {
  readonly title: string
  readonly date: string
  readonly deck: readonly string[]
  readonly estimateField: string
  readonly participants: number
  readonly stories: readonly SessionStory[]
  readonly estimated: number
  readonly total: number
  readonly rounds: number
  readonly withVoters: boolean
}

export const DEFAULT_ESTIMATE_FIELD = 'Story Points'

/** The room's verdict on a round: what the special cards say when they carry it, else the level of agreement. */
const verdictOf = (stats: Statistics | null): SessionVerdict | null =>
  stats ? (specialVerdict(stats) ?? consensusLevel(stats)) : null

function story(key: string | null, title: string, rounds: readonly SessionRoundInput[], voters: boolean): SessionStory {
  const history = rounds.map((r, i): SessionRound => ({
    n: i + 1,
    revote: r.revote,
    verdict: verdictOf(r.stats),
    decided: r.decided,
    average: r.stats?.average ?? null,
    median: r.stats?.median ?? null,
    ...(voters && r.cards ? { cards: r.cards.map(({ voter, card }) => ({ voter, card })) } : {}),
  }))
  const estimate = rounds.reduce<string | null>((card, r) => r.decided ?? card, null)
  const unanimous = rounds.findIndex((r) => (r.stats?.consensus ?? 0) >= 1)
  const revealed = history.filter((h, i) => rounds[i]!.stats !== null)
  const verdict = revealed.length ? revealed[revealed.length - 1]!.verdict : null
  const status: StoryStatus =
    estimate !== null ? 'estimated' : verdict === 'split' ? 'split' : rounds.length ? 'parked' : 'open'
  return {
    key,
    title,
    status,
    estimate,
    rounds: rounds.length,
    roundsToConsensus: unanimous === -1 ? null : unanimous + 1,
    verdict,
    history,
  }
}

/** One item per story of the list, then the rounds played on no story of it, a first round and its re-votes being one item. */
export function buildPokerSession(input: PokerSessionInput, o: { voters?: boolean } = {}): PokerSession {
  const voters = o.voters === true
  const known = new Set<string | null>(input.stories.map((s) => s.id))
  const items: SessionStory[] = input.stories.map((s) =>
    story(
      s.key,
      s.title,
      input.rounds.filter((r) => r.story === s.id),
      voters,
    ),
  )
  const loose: SessionRoundInput[][] = []
  for (const r of input.rounds.filter((x) => !known.has(x.story))) {
    if (r.revote && loose.length) loose[loose.length - 1]!.push(r)
    else loose.push([r])
  }
  // A loose item has no title: the writers name it "Item n" by its position.
  for (const g of loose) items.push(story(null, '', g, voters))
  const estimates = items.flatMap((s) => (s.estimate === null ? [] : [s.estimate]))
  return {
    title: input.title,
    date: input.date,
    deck: [...input.deck],
    estimateField: input.estimateField?.trim() || DEFAULT_ESTIMATE_FIELD,
    participants: input.participants,
    stories: items,
    estimated: estimates.length,
    total: estimates.reduce((sum, c) => sum + (cardValue(c) ?? 0), 0),
    rounds: input.rounds.length,
    withVoters: voters,
  }
}

/** "Estimates only": the decided stories alone; the total is unchanged because only estimates count in it. */
export const estimatesOnly = (s: PokerSession): PokerSession => ({
  ...s,
  stories: s.stories.filter((x) => x.status === 'estimated'),
})

/** Stories with no tracker key: the CSV keeps them with an empty key and the dialog says how many. */
export const unkeyed = (s: PokerSession): number => s.stories.filter((x) => x.key === null).length
