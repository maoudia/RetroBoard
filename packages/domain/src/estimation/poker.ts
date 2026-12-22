/**
 * The state of a poker room and its reducer (change scrum-poker, ADR-0042). Pure and deterministic: every replica that folds the same
 * events reaches the same state, and an event that breaks a rule is ignored, silently, by all of them. The estimation context imports
 * nothing from the board contexts except the key and sealed-ballot shapes of the access context.
 *
 * A vote is a sealed card: the voter seals the card to the key of the round, the reveal publishes the private half of that key. The fold
 * never sees a card, only who has voted. The pure fold cannot check that the published key matches the round key (no crypto in the
 * domain); the application read model flags a wrong key and a new round repairs it.
 */
import { isSealKey, KEY_RE } from '../access/keyring'
import { LIMITS } from '../shared/limits'
import { isSealed } from '../voting/sealed'
import { DEFAULT_VELOCITY, isPointsPerDay, type Velocity } from './velocity'

/** Voters per room (ADR-0042, finding 3): the 21st seat is an observer. The relay allows 30 connections, observers share the other 10. */
export const VOTER_CAP = 20
/** Seats of every kind: the relay's connection cap. A seat beyond it is ignored. */
export const MAX_SEATS = LIMITS.maxConnections
/** Rounds kept in a room: bounds the state and the replay. */
export const MAX_ROUNDS = 200
/** The longest countdown of a round, in seconds (task 3.3). 0 is no countdown. */
export const COUNTDOWN_MAX = 600
/** Cards of a deck, and code points of a card. A card travels as its index (two digits). */
export const DECK_MIN = 2
export const DECK_MAX = 24
export const CARD_MAX = 6
/** The longest name of a deck, in code points. */
export const DECK_NAME_MAX = 24
export const ROUND_ID_RE = /^[A-Za-z0-9_-]{1,16}$/
/** Stories of the backlog (task 4.1): the list, a title, an id, and what one batch event may carry (50 stories, 16 KiB of JSON). */
export const MAX_STORIES = 200
export const STORY_TITLE_MAX = 120
export const STORY_BATCH_MAX = 50
export const STORY_BATCH_BYTES = 16_384
/** A tracker key such as `PAY-123`: it names a story and is what an export or a Jira import matches on. */
export const STORY_KEY_RE = /^[A-Z][A-Z0-9_]{1,19}-[0-9]{1,9}$/
/** What an imported story keeps besides its key and title (change jira-estimation-import): the issue type and the estimate the issue already holds (a card). */
export const STORY_TYPE_MAX = 30
/** The name of the room's estimate field in Jira (the column header "Story point estimate"), in code points. */
export const ESTIMATE_FIELD_MAX = 60

/** The Jira site of a room: an `https` origin in lower case (`https://acme.atlassian.net`): a dotted host, an optional port, no login, no path. The room only links the keys of its stories to it. */
export const JIRA_SITE_RE = /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}(?::[0-9]{1,5})?$/
export const isJiraSite = (site: unknown): site is string =>
  typeof site === 'string' && site.length <= 200 && JIRA_SITE_RE.test(site)

/** How the scale of a deck is drawn on the cards (change poker-deck-studio, S1). `plain` is the label alone. */
export const DECK_LOOKS = ['plain', 'spiral', 'cairn', 'doubles', 'tee', 'peaks', 'hourglass', 'focus'] as const
export type DeckLook = (typeof DECK_LOOKS)[number]

/** A theme id on the wire: a short slug. The fold keeps any slug; the page resolves an unknown one to the default theme (change poker-in-retroboard, S2). */
export const THEME_ID_RE = /^[a-z0-9-]{1,32}$/

/** The deck of a room before anyone chooses one. It stays as it was: every replica of an older room replays its indexes against it. */
export const DEFAULT_DECK: readonly string[] = ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', '☕']

/** What a story is on the wire: the id is chosen by the author, the key is optional. */
export interface StoryInput {
  readonly id: string
  readonly title: string
  readonly key?: string
  readonly type?: string
  readonly prior?: string
}

export type PokerCommand =
  | { readonly t: 'seat.join'; readonly name: string }
  | {
      readonly t: 'story.add'
      readonly id: string
      readonly title: string
      readonly key?: string
      readonly type?: string
      readonly prior?: string
    }
  /** A pasted list, at most STORY_BATCH_MAX stories and STORY_BATCH_BYTES of JSON per event: all of it or none of it. */
  | { readonly t: 'story.import'; readonly stories: readonly StoryInput[] }
  /** How the cards of the deck are drawn and what the deck is called, from the next round (change poker-deck-studio, S10). */
  | { readonly t: 'deck.style'; readonly look: DeckLook; readonly name?: string }
  /** The room's theme, imposed on every seat like a board's (change poker-in-retroboard, S2). */
  | { readonly t: 'room.theme'; readonly themeId: string }
  /** The team's velocity in points per workday and its switch, one conversion for the whole room (change poker-team-velocity). */
  | { readonly t: 'room.velocity.set'; readonly pointsPerDay: number; readonly enabled: boolean }
  | { readonly t: 'story.select'; readonly id: string }
  | { readonly t: 'story.edit'; readonly id: string; readonly title: string; readonly key?: string }
  | { readonly t: 'story.remove'; readonly id: string }
  /** Moves a story to a position (0 is the first) of the list. */
  | { readonly t: 'story.move'; readonly id: string; readonly to: number }
  /**
   * `hue` was written for a few hours by the first version of the card colours and is ignored: a room's cards follow the theme. It stays in the type so that an older client's event still folds.
   * `jiraSite` (an https origin) and `estimateField` (the column the estimates are read from and written to) belong to change jira-estimation-import; null clears them.
   */
  | {
      readonly t: 'settings.update'
      readonly deck?: readonly string[]
      readonly autoReveal?: boolean
      readonly everyone?: boolean
      readonly countdown?: number
      readonly quick?: boolean
      readonly hue?: number
      readonly jiraSite?: string | null
      readonly estimateField?: string | null
    }
  /** `revote`: the round votes again on the same item as the one before it. */
  | { readonly t: 'round.start'; readonly round: string; readonly pub: string; readonly revote?: boolean }
  | { readonly t: 'vote.seal'; readonly round: string; readonly sealed: string }
  | { readonly t: 'round.reveal'; readonly round: string; readonly key: string }
  /** The moderator's estimate of a revealed round: one card of the deck, once per round (change poker-design-v2, "Use 5"). */
  | { readonly t: 'estimate.decide'; readonly round: string; readonly card: string }

export type PokerCommandType = PokerCommand['t']

/** Moderator commands; seating and voting are open to everyone. */
export const POKER_PRIVILEGED: ReadonlySet<PokerCommandType> = new Set<PokerCommandType>([
  'settings.update',
  'deck.style',
  'room.theme',
  'room.velocity.set',
  'round.start',
  'round.reveal',
  'estimate.decide',
  'story.add',
  'story.import',
  'story.select',
  'story.edit',
  'story.remove',
  'story.move',
])

/** What "everyone moderates" opens to every seat: the rounds. The settings stay with the moderator, whoever opens a round holds its key and alone reveals it. */
export const POKER_OPEN_TO_ALL: ReadonlySet<PokerCommandType> = new Set<PokerCommandType>([
  'round.start',
  'round.reveal',
  'estimate.decide',
])

export interface Seat {
  readonly key: string
  readonly name: string
  /** One of the first VOTER_CAP seats in log order. A later seat watches. */
  readonly voter: boolean
}

export interface Story {
  readonly id: string
  readonly title: string
  /** A tracker key (`PAY-123`) or null. A key names one story of the list: importing it again updates the story. */
  readonly key: string | null
  /** The issue type read from the import (`Bug`), or null. */
  readonly type: string | null
  /** The estimate the issue already held when it was imported (a card), or null. */
  readonly prior: string | null
}

export interface Round {
  readonly id: string
  /** The story the round estimates (the selected one when it opened), or null for a room that has no list. */
  readonly story: string | null
  /** Device that opened the round: it holds the round key and alone can reveal it. */
  readonly opener: string
  /** Public half of the round key, base64url. */
  readonly pub: string
  /** The round votes again on what the round before it voted on. */
  readonly revote: boolean
  /** The deck of the round, frozen when it opened. */
  readonly deck: readonly string[]
  /** Time of the event that opened the round (hybrid clock, milliseconds): every replica counts the countdown from it. */
  readonly at: number
  /** Seconds the round lasts before the device that opened it reveals what is in (0 is no countdown), frozen when it opened. */
  readonly countdown: number
  /** The sealed card of each voter, by key. The last card of a voter replaces the earlier one. */
  readonly ballots: Readonly<Record<string, string>>
  /** Private half of the round key, published at the reveal; its presence is what "revealed" means. */
  readonly revealKey: string | null
  /** The card the moderator kept as the estimate of the revealed round, or null: the next round starts without one. */
  readonly decided: string | null
  /** How the cards of the round are drawn, frozen when it opened. */
  readonly look: DeckLook
}

export interface PokerState {
  readonly seats: readonly Seat[]
  readonly deck: readonly string[]
  /** The look a new round takes, and the name of the deck (null for none). */
  readonly look: DeckLook
  readonly deckName: string | null
  /** The room's theme id, or null for the default theme. */
  readonly themeId: string | null
  /** Points per workday and its switch: on at 1 by default. */
  readonly velocity: Velocity
  readonly autoReveal: boolean
  /** Seconds a new round lasts before the reveal, or 0 (task 3.3). */
  readonly countdown: number
  /** Quick-estimate mode (task 3.3): a round the whole room agrees on is kept as the estimate and the next story opens by itself. */
  readonly quick: boolean
  /** "Everyone moderates": any seat may open a round and decide (the moderator keeps the settings and the roles). */
  readonly everyone: boolean
  readonly rounds: readonly Round[]
  /** The backlog, in the order the moderator keeps it. */
  readonly stories: readonly Story[]
  /** The selected story: the next round estimates it. Null while the list is empty or the selected one was removed. */
  readonly story: string | null
  /** The Jira site the stories' keys link to (an https origin), or null. */
  readonly jiraSite: string | null
  /** The column of the Jira export the estimates are read from and written back under, or null. */
  readonly estimateField: string | null
}

export const emptyPoker = (): PokerState => ({
  seats: [],
  deck: DEFAULT_DECK,
  look: 'plain',
  deckName: null,
  themeId: null,
  velocity: DEFAULT_VELOCITY,
  autoReveal: false,
  countdown: 0,
  quick: false,
  everyone: false,
  rounds: [],
  stories: [],
  story: null,
  jiraSite: null,
  estimateField: null,
})

/** Who signed the event and whether the ledger lets them steer the room. */
export interface PokerActor {
  readonly key: string
  readonly moderator: boolean
  /** Time of the event (hybrid clock, milliseconds). */ readonly at: number
}

export type PokerReduce = { readonly ok: true; readonly state: PokerState } | { readonly ok: false }

const no: PokerReduce = { ok: false }
const yes = (state: PokerState): PokerReduce => ({ ok: true, state })

const cardLength = (card: string): number => [...card].length

/** A card: 1 to 6 characters, no comma, no control character, no padding space. */
export const isCard = (card: unknown): card is string =>
  typeof card === 'string' &&
  card === card.trim() &&
  card !== '' &&
  cardLength(card) <= CARD_MAX &&
  // eslint-disable-next-line no-control-regex -- control characters are exactly what a card must not hold
  !/[,\u0000-\u001f\u007f]/.test(card)

/** A deck of 2 to 24 different cards. */
export function isValidDeck(deck: unknown): deck is readonly string[] {
  if (!Array.isArray(deck) || deck.length < DECK_MIN || deck.length > DECK_MAX) return false
  const seen = new Set<string>()
  for (const card of deck as unknown[]) {
    if (!isCard(card) || seen.has(card)) return false
    seen.add(card)
  }
  return true
}

const current = (s: PokerState): Round | undefined => s.rounds[s.rounds.length - 1]
const replaceCurrent = (s: PokerState, round: Round): PokerState => ({
  ...s,
  rounds: [...s.rounds.slice(0, -1), round],
})

/** Voters who have not sealed a card in this round yet: what the auto-reveal waits for. */
const everyoneVoted = (s: PokerState, round: Round): boolean =>
  s.seats.every((seat) => !seat.voter || seat.key in round.ballots)

const cleanTitle = (title: unknown): string =>
  typeof title === 'string' ? [...title.replace(/\s+/g, ' ').trim()].slice(0, STORY_TITLE_MAX).join('') : ''

// eslint-disable-next-line no-control-regex -- control characters are exactly what an imported label must not hold
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/

/** A short label (an issue type, an estimate field name): one line, at most `max` code points, no control character; empty when it has none. */
const cleanLabel = (value: unknown, max: number): string => {
  const line = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : ''
  return CONTROL.test(line) ? '' : [...line].slice(0, max).join('')
}

/** A story from the wire, or null when its id, title, key or estimate breaks a rule. A type that is no clean label is dropped, not the story. */
function toStory(input: unknown): Story | null {
  const { id, title, key, type, prior } = (input ?? {}) as {
    id?: unknown
    title?: unknown
    key?: unknown
    type?: unknown
    prior?: unknown
  }
  const clean = cleanTitle(title)
  if (typeof id !== 'string' || !ROUND_ID_RE.test(id) || !clean) return null
  if (key !== undefined && (typeof key !== 'string' || !STORY_KEY_RE.test(key))) return null
  if (prior !== undefined && !isCard(prior)) return null
  if (type !== undefined && typeof type !== 'string') return null
  return { id, title: clean, key: key ?? null, type: cleanLabel(type, STORY_TYPE_MAX) || null, prior: prior ?? null }
}

/** Selects a story. A round nobody has voted in yet follows the selection, so choosing the first story of a room needs no new round. */
function select(s: PokerState, id: string | null): PokerState {
  const round = current(s)
  // A revealed round has a card in it (the reveal needs one), so "no card yet" is also "not revealed".
  const follows = round !== undefined && Object.keys(round.ballots).length === 0
  return { ...s, story: id, rounds: follows ? [...s.rounds.slice(0, -1), { ...round, story: id }] : s.rounds }
}

/**
 * Adds stories, all or none. A story whose key the list already holds (or that an earlier story of the same batch holds) updates that story's title, type
 * and estimate instead of being added again: importing the same issue twice never duplicates it (change jira-estimation-import). Only new stories count against the cap.
 */
function addStories(s: PokerState, input: readonly unknown[]): PokerReduce {
  const list: Story[] = [...s.stories]
  let first: string | null = null
  for (const raw of input) {
    const story = toStory(raw)
    if (!story || list.some((x) => x.id === story.id)) return no
    const same = story.key === null ? -1 : list.findIndex((x) => x.key === story.key)
    if (same !== -1) {
      list[same] = { ...story, id: list[same]!.id }
      continue
    }
    list.push(story)
    first ??= story.id
  }
  if (list.length > MAX_STORIES) return no
  const next = { ...s, stories: list }
  // The first story of an empty list is the selected one.
  // Stryker disable next-line ConditionalExpression: with no new story, selecting `null` of an empty selection changes nothing
  return yes(s.story === null && first !== null ? select(next, first) : next)
}

function reduceStory(s: PokerState, cmd: Extract<PokerCommand, { t: `story.${string}` }>): PokerReduce {
  switch (cmd.t) {
    case 'story.add':
      return addStories(s, [{ id: cmd.id, title: cmd.title, key: cmd.key }])
    case 'story.import': {
      if (
        !Array.isArray(cmd.stories) ||
        cmd.stories.length === 0 ||
        cmd.stories.length > STORY_BATCH_MAX ||
        JSON.stringify(cmd.stories).length > STORY_BATCH_BYTES
      )
        return no
      return addStories(s, cmd.stories)
    }
    case 'story.select':
      return s.stories.some((x) => x.id === cmd.id) ? yes(select(s, cmd.id)) : no
    case 'story.edit': {
      const old = s.stories.find((x) => x.id === cmd.id)
      const next =
        old &&
        toStory({
          id: cmd.id,
          title: cmd.title,
          key: cmd.key,
          ...(old.type ? { type: old.type } : {}),
          ...(old.prior ? { prior: old.prior } : {}),
        })
      // A key names one story: giving a story the key another one holds is refused.
      return next && !s.stories.some((x) => x.id !== next.id && next.key !== null && x.key === next.key)
        ? yes({ ...s, stories: s.stories.map((x) => (x.id === next.id ? next : x)) })
        : no
    }
    case 'story.remove': {
      if (!s.stories.some((x) => x.id === cmd.id)) return no
      const without = { ...s, stories: s.stories.filter((x) => x.id !== cmd.id) }
      return yes(s.story === cmd.id ? select(without, null) : without)
    }
    case 'story.move': {
      const from = s.stories.findIndex((x) => x.id === cmd.id)
      if (from === -1 || !Number.isInteger(cmd.to) || cmd.to < 0 || cmd.to >= s.stories.length) return no
      const list = s.stories.filter((x) => x.id !== cmd.id)
      list.splice(cmd.to, 0, s.stories[from]!)
      return yes({ ...s, stories: list })
    }
  }
}

export function reducePoker(s: PokerState, cmd: PokerCommand, actor: PokerActor): PokerReduce {
  if (POKER_PRIVILEGED.has(cmd.t) && !actor.moderator && !(s.everyone && POKER_OPEN_TO_ALL.has(cmd.t))) return no
  switch (cmd.t) {
    case 'story.add':
    case 'story.import':
    case 'story.select':
    case 'story.edit':
    case 'story.remove':
    case 'story.move':
      return reduceStory(s, cmd)
    case 'seat.join': {
      const name = typeof cmd.name === 'string' ? cmd.name.trim().slice(0, LIMITS.displayName) : ''
      if (!name) return no
      const known = s.seats.some((seat) => seat.key === actor.key)
      if (!known && s.seats.length >= MAX_SEATS) return no
      if (known) return yes({ ...s, seats: s.seats.map((seat) => (seat.key === actor.key ? { ...seat, name } : seat)) })
      // The voters are always the first seats in log order, so the room has a free voter seat while it has fewer seats than the cap.
      return yes({ ...s, seats: [...s.seats, { key: actor.key, name, voter: s.seats.length < VOTER_CAP }] })
    }
    case 'deck.style': {
      if (!DECK_LOOKS.includes(cmd.look)) return no
      const name = cmd.name === undefined ? null : cleanLabel(cmd.name, DECK_NAME_MAX + 1)
      if (name === '' || (name !== null && [...name].length > DECK_NAME_MAX)) return no
      return yes({ ...s, look: cmd.look, deckName: name })
    }
    case 'room.theme':
      return typeof cmd.themeId === 'string' && THEME_ID_RE.test(cmd.themeId) ? yes({ ...s, themeId: cmd.themeId }) : no
    case 'room.velocity.set':
      return isPointsPerDay(cmd.pointsPerDay) && typeof cmd.enabled === 'boolean'
        ? yes({ ...s, velocity: { pointsPerDay: cmd.pointsPerDay, enabled: cmd.enabled } })
        : no
    case 'settings.update': {
      if (cmd.deck !== undefined && !isValidDeck(cmd.deck)) return no
      if (cmd.autoReveal !== undefined && typeof cmd.autoReveal !== 'boolean') return no
      if (cmd.everyone !== undefined && typeof cmd.everyone !== 'boolean') return no
      if (cmd.quick !== undefined && typeof cmd.quick !== 'boolean') return no
      if (
        cmd.countdown !== undefined &&
        (!Number.isInteger(cmd.countdown) || cmd.countdown < 0 || cmd.countdown > COUNTDOWN_MAX)
      )
        return no
      if (cmd.jiraSite !== undefined && cmd.jiraSite !== null && !isJiraSite(cmd.jiraSite)) return no
      const field =
        cmd.estimateField === undefined || cmd.estimateField === null
          ? cmd.estimateField
          : cleanLabel(cmd.estimateField, ESTIMATE_FIELD_MAX)
      if (field === '') return no
      // A round nobody has voted in yet takes the new deck, as it takes the selected story: a deck chosen by an import applies to the round on the table.
      const round = current(s)
      const follows = cmd.deck !== undefined && round !== undefined && Object.keys(round.ballots).length === 0
      return yes({
        ...s,
        rounds: follows ? [...s.rounds.slice(0, -1), { ...round, deck: cmd.deck! }] : s.rounds,
        deck: cmd.deck ?? s.deck,
        autoReveal: cmd.autoReveal ?? s.autoReveal,
        everyone: cmd.everyone ?? s.everyone,
        countdown: cmd.countdown ?? s.countdown,
        quick: cmd.quick ?? s.quick,
        jiraSite: cmd.jiraSite === undefined ? s.jiraSite : cmd.jiraSite,
        estimateField: field === undefined ? s.estimateField : field,
      })
    }
    case 'round.start': {
      if (cmd.revote !== undefined && typeof cmd.revote !== 'boolean') return no
      if (
        !ROUND_ID_RE.test(cmd.round) ||
        !isSealKey(cmd.pub) ||
        s.rounds.length >= MAX_ROUNDS ||
        s.rounds.some((r) => r.id === cmd.round)
      )
        return no
      return yes({
        ...s,
        rounds: [
          ...s.rounds,
          {
            id: cmd.round,
            story: s.story,
            opener: actor.key,
            pub: cmd.pub,
            revote: cmd.revote === true && s.rounds.length > 0,
            deck: s.deck,
            at: actor.at,
            countdown: s.countdown,
            ballots: {},
            revealKey: null,
            decided: null,
            look: s.look,
          },
        ],
      })
    }
    case 'vote.seal': {
      // Nothing counts after the reveal, for an older round, from an observer or from a stranger.
      const round = current(s)
      if (!round || round.revealKey !== null || cmd.round !== round.id || !isSealed(cmd.sealed)) return no
      if (!s.seats.some((seat) => seat.key === actor.key && seat.voter)) return no
      return yes(replaceCurrent(s, { ...round, ballots: { ...round.ballots, [actor.key]: cmd.sealed } }))
    }
    case 'round.reveal': {
      const round = current(s)
      if (!round || round.revealKey !== null || cmd.round !== round.id || !KEY_RE.test(cmd.key)) return no
      // The round key is the opener's: nobody else can have the private half, so nobody else reveals.
      if (round.opener !== actor.key || Object.keys(round.ballots).length === 0) return no
      // With auto-reveal the round waits for every voter, unless it has a countdown: the end of the countdown is the other way to reveal.
      if (s.autoReveal && round.countdown === 0 && !everyoneVoted(s, round)) return no
      return yes(replaceCurrent(s, { ...round, revealKey: cmd.key }))
    }
    case 'estimate.decide': {
      // Only a revealed round that has no estimate yet, only for a card of its deck: a second decision, an older round and a stranger's card are ignored.
      const round = current(s)
      if (
        !round ||
        round.revealKey === null ||
        round.decided !== null ||
        cmd.round !== round.id ||
        !round.deck.includes(cmd.card)
      )
        return no
      return yes(replaceCurrent(s, { ...round, decided: cmd.card }))
    }
  }
}

/** The round being played, or undefined before the first one. */
export const currentRound = current
