/**
 * The estimation phase of a board (change board-estimation-phase, ADR-0046). The board's ledger holds an `EstimationState` next to its
 * board: the poker state of the rounds (folded by `reducePoker`, unchanged) plus the queue of tickets, the item of each round, the decided
 * estimates and the parked or split flags. Pure and deterministic like the poker reducer: an event that breaks a rule is ignored by every
 * replica. The estimation context imports nothing from the board contexts except the agenda, to know that the phase is running.
 */
import { type AgendaState, agendaRunning } from '../facilitation/agenda'
import {
  emptyPoker,
  isCard,
  type PokerActor,
  type PokerCommand,
  type PokerState,
  reducePoker,
  type Round,
} from './poker'

/** Tickets a queue holds. */
export const MAX_QUEUE = 100
/** The note and column ids on the wire. */
const ID_RE = /^[A-Za-z0-9_-]{4,32}$/
/** Columns a board has, so the sources of a queue. */
const MAX_SOURCES = 8

export type EstimateSource = 'round' | 'import'
export type EstimateFlag = 'parked' | 'split'

/** What was decided for a ticket: the card, the round it came from (null for a typed or imported value), who set it and when. */
export interface Estimate {
  readonly card: string
  readonly round: string | null
  readonly by: string
  readonly at: number
  readonly source: EstimateSource
}

export interface EstimationState {
  /** The seats, the deck, the look and the rounds: the poker room's state, folded by the poker reducer. */
  readonly poker: PokerState
  /** The columns the queue was made from. */
  readonly sources: readonly string[]
  /** Notes still to estimate, in order. */
  readonly queue: readonly string[]
  /** The ticket of the open round, or the next one: always in the queue, or null. */
  readonly current: string | null
  /** The ticket each round estimates, by round id. */
  readonly items: Readonly<Record<string, string>>
  /** The decided estimates, by note id. */
  readonly estimates: Readonly<Record<string, Estimate>>
  /** Tickets taken out of the queue without an estimate. */
  readonly flags: Readonly<Record<string, EstimateFlag>>
}

export const emptyEstimation = (): EstimationState => ({
  poker: emptyPoker(),
  sources: [],
  queue: [],
  current: null,
  items: {},
  estimates: {},
  flags: {},
})

/** The poker commands a board folds as they are (the stories, the room theme and the room-wide switches belong to a poker room). */
type PassedPoker = Extract<
  PokerCommand,
  { t: 'seat.join' | 'deck.style' | 'vote.seal' | 'round.reveal' | 'estimate.decide' }
>
/** The settings a board takes: the deck, the auto-reveal and the countdown. `everyone` would open the rounds to every seat, which a board never does. */
export interface EstimationSettings {
  readonly t: 'settings.update'
  readonly deck?: readonly string[]
  readonly autoReveal?: boolean
  readonly countdown?: number
  readonly hue?: number
}
/** A round names the ticket it estimates. */
export interface EstimationRoundStart {
  readonly t: 'round.start'
  readonly round: string
  readonly pub: string
  readonly revote?: boolean
  readonly item: string
}

export type EstimationCommand =
  | PassedPoker
  | EstimationSettings
  | EstimationRoundStart
  | {
      readonly t: 'queue.set'
      readonly items: readonly string[]
      readonly sources: readonly string[]
      readonly deck?: readonly string[]
    }
  | { readonly t: 'queue.add'; readonly items: readonly string[] }
  | { readonly t: 'queue.move'; readonly item: string; readonly to: number }
  | { readonly t: 'queue.skip'; readonly item: string }
  | { readonly t: 'queue.pick'; readonly item: string }
  | { readonly t: 'item.flag'; readonly item: string; readonly flag: EstimateFlag | null }
  | { readonly t: 'estimate.set'; readonly item: string; readonly card: string; readonly source: 'import' }
  | { readonly t: 'estimate.clear'; readonly item: string }

export type EstimationCommandType = EstimationCommand['t']

/** Everyone who is in the room may take a seat and play a card; the rest is the facilitators' (even on a board that lets everyone facilitate). */
const OPEN: ReadonlySet<EstimationCommandType> = new Set<EstimationCommandType>(['seat.join', 'vote.seal'])
export const isEstimationPrivileged = (type: string): boolean => !OPEN.has(type as EstimationCommandType)

/** Who signed the event, whether the ledger counts them among the facilitators, and when. */
export interface EstimationActor {
  readonly key: string
  readonly facilitator: boolean
  readonly at: number
}

export type EstimationReduce = { readonly ok: true; readonly state: EstimationState } | { readonly ok: false }
const no: EstimationReduce = { ok: false }
const yes = (state: EstimationState): EstimationReduce => ({ ok: true, state })

/** The phase is running: the agenda is on a phase of the kind `estimate`. */
export const estimationRunning = (a: AgendaState | null): boolean =>
  agendaRunning(a) && a.phases[a.current]?.kind === 'estimate'

const isId = (x: unknown): x is string => typeof x === 'string' && ID_RE.test(x)
const isIds = (x: unknown, max: number): x is readonly string[] =>
  Array.isArray(x) && x.length <= max && x.every(isId) && new Set(x as string[]).size === x.length

const without = <K extends string, V>(record: Readonly<Record<K, V>>, key: string): Record<string, V> => {
  const { [key as K]: _gone, ...rest } = record
  return rest
}

/** The open round, if there is one: the last round of the poker state with no revealed key. */
export const openRound = (e: EstimationState | undefined): Round | undefined => {
  const last = e?.poker.rounds.at(-1)
  return last && last.revealKey === null ? last : undefined
}

/** The ticket at the head of a queue, or null. */
const next = (queue: readonly string[]): string | null => queue[0] ?? null

/** Takes `item` out of the queue; the current ticket becomes the head of what is left when it was the one taken out. */
function leave(s: EstimationState, item: string): Pick<EstimationState, 'queue' | 'current'> {
  const queue = s.queue.filter((x) => x !== item)
  return { queue, current: s.current === item ? next(queue) : s.current }
}

type Exists = (id: string) => boolean
type Queue<T extends string> = Extract<EstimationCommand, { t: T }>

const dropFlags = (flags: EstimationState['flags'], ids: readonly string[]): EstimationState['flags'] =>
  Object.fromEntries(Object.entries(flags).filter(([id]) => !ids.includes(id)))

function queueSet(s: EstimationState, cmd: Queue<'queue.set'>, exists: Exists): EstimationReduce {
  if (!isIds(cmd.items, MAX_QUEUE) || !isIds(cmd.sources, MAX_SOURCES) || !cmd.items.every(exists)) return no
  const deck = cmd.deck === undefined ? null : reducePoker(s.poker, { t: 'settings.update', deck: cmd.deck }, SETTINGS)
  if (deck && !deck.ok) return no
  const poker = deck?.ok ? deck.state : s.poker
  return yes({
    ...s,
    poker,
    sources: cmd.sources,
    queue: cmd.items,
    current: next(cmd.items),
    flags: dropFlags(s.flags, cmd.items),
  })
}

function queueAdd(s: EstimationState, cmd: Queue<'queue.add'>, exists: Exists): EstimationReduce {
  if (!isIds(cmd.items, MAX_QUEUE) || !cmd.items.every(exists)) return no
  const fresh = cmd.items.filter((id) => !s.queue.includes(id))
  if (s.queue.length + fresh.length > MAX_QUEUE) return no
  const queue = [...s.queue, ...fresh]
  return yes({ ...s, queue, flags: dropFlags(s.flags, fresh), current: s.current ?? next(queue) })
}

function queueMove(s: EstimationState, cmd: Queue<'queue.move'>): EstimationReduce {
  if (!s.queue.includes(cmd.item) || !Number.isInteger(cmd.to) || cmd.to < 0 || cmd.to >= s.queue.length) return no
  const queue = s.queue.filter((x) => x !== cmd.item)
  queue.splice(cmd.to, 0, cmd.item)
  return yes({ ...s, queue })
}

function queueSkip(s: EstimationState, cmd: Queue<'queue.skip'>): EstimationReduce {
  if (!s.queue.includes(cmd.item)) return no
  const queue = [...s.queue.filter((x) => x !== cmd.item), cmd.item]
  return yes({ ...s, queue, current: s.current === cmd.item ? next(queue) : s.current })
}

function itemFlag(s: EstimationState, cmd: Queue<'item.flag'>): EstimationReduce {
  if (cmd.flag === null) {
    // Put back: only a flagged ticket comes back, at the end of the queue.
    if (!(cmd.item in s.flags) || s.queue.length >= MAX_QUEUE) return no
    return yes({
      ...s,
      queue: [...s.queue, cmd.item],
      flags: without(s.flags, cmd.item),
      current: s.current ?? cmd.item,
    })
  }
  if ((cmd.flag !== 'parked' && cmd.flag !== 'split') || !s.queue.includes(cmd.item)) return no
  return yes({ ...s, ...leave(s, cmd.item), flags: { ...s.flags, [cmd.item]: cmd.flag } })
}

/** The moderator of the settings the deck passes through: the privilege was checked before. */
const SETTINGS = { key: '', moderator: true, at: 0 } as const

const SETTING_KEYS = new Set(['t', 'deck', 'autoReveal', 'countdown', 'hue'])

function roundStart(s: EstimationState, cmd: EstimationRoundStart, who: PokerActor, exists: Exists): EstimationReduce {
  // A round estimates a ticket of the queue whose note is still on the board.
  if (!s.queue.includes(cmd.item) || !exists(cmd.item)) return no
  const { item, ...start } = cmd
  const out = reducePoker(s.poker, start, who)
  return out.ok ? yes({ ...s, poker: out.state, current: item, items: { ...s.items, [cmd.round]: item } }) : no
}

function decide(s: EstimationState, cmd: Queue<'estimate.decide'>, who: PokerActor): EstimationReduce {
  const out = reducePoker(s.poker, cmd, who)
  const item = s.items[cmd.round]
  if (!out.ok || item === undefined) return no
  const estimate: Estimate = { card: cmd.card, round: cmd.round, by: who.key, at: who.at, source: 'round' }
  // A decision takes the ticket out of the queue and replaces an earlier estimate of it.
  return yes({
    ...s,
    poker: out.state,
    ...leave(s, item),
    estimates: { ...s.estimates, [item]: estimate },
    flags: without(s.flags, item),
  })
}

function setEstimate(
  s: EstimationState,
  cmd: Queue<'estimate.set'>,
  who: PokerActor,
  exists: Exists,
): EstimationReduce {
  if (cmd.source !== 'import' || !isId(cmd.item) || !exists(cmd.item) || !isCard(cmd.card)) return no
  const estimate: Estimate = { card: cmd.card, round: null, by: who.key, at: who.at, source: 'import' }
  return yes({ ...s, estimates: { ...s.estimates, [cmd.item]: estimate } })
}

/** The poker reducer is the judge of the commands this passes through unchanged. */
function viaPoker(s: EstimationState, cmd: PokerCommand, who: PokerActor): EstimationReduce {
  const out = reducePoker(s.poker, cmd, who)
  return out.ok ? yes({ ...s, poker: out.state }) : no
}

function settings(s: EstimationState, cmd: EstimationSettings, who: PokerActor): EstimationReduce {
  // Only the deck, the auto-reveal and the countdown: a switch of a room (everyone moderates, the Jira site) has no meaning on a board.
  return Object.keys(cmd).every((k) => SETTING_KEYS.has(k)) ? viaPoker(s, cmd, who) : no
}

type QueueCommand = Extract<EstimationCommand, { t: `queue.${string}` | 'item.flag' }>
const isQueueCommand = (cmd: EstimationCommand): cmd is QueueCommand =>
  cmd.t.startsWith('queue.') || cmd.t === 'item.flag'

/** The commands that keep the queue. */
function reduceQueue(
  s: EstimationState,
  cmd: Extract<EstimationCommand, { t: `queue.${string}` | 'item.flag' }>,
  exists: Exists,
): EstimationReduce {
  switch (cmd.t) {
    case 'queue.set':
      return queueSet(s, cmd, exists)
    case 'queue.add':
      return queueAdd(s, cmd, exists)
    case 'queue.move':
      return queueMove(s, cmd)
    case 'queue.skip':
      return queueSkip(s, cmd)
    case 'queue.pick':
      return s.queue.includes(cmd.item) ? yes({ ...s, current: cmd.item }) : no
    case 'item.flag':
      return itemFlag(s, cmd)
  }
}

/** Folds one estimation command. The caller (the ledger) says whether the phase is running; this checks the rest. */
export function reduceEstimation(
  s: EstimationState,
  cmd: EstimationCommand,
  actor: EstimationActor,
  /** Whether a note is on the board. */
  exists: Exists,
): EstimationReduce {
  if (isEstimationPrivileged(cmd.t) && !actor.facilitator) return no
  const who = { key: actor.key, moderator: actor.facilitator, at: actor.at }
  if (isQueueCommand(cmd)) return reduceQueue(s, cmd, exists)
  switch (cmd.t) {
    case 'settings.update':
      return settings(s, cmd, who)
    case 'round.start':
      return roundStart(s, cmd, who, exists)
    case 'estimate.decide':
      return decide(s, cmd, who)
    case 'estimate.set':
      return setEstimate(s, cmd, who, exists)
    case 'estimate.clear':
      return cmd.item in s.estimates ? yes({ ...s, estimates: without(s.estimates, cmd.item) }) : no
    default:
      return viaPoker(s, cmd, who)
  }
}

/** A ticket whose note was deleted leaves the queue, the flags and the current ticket; its estimate stays as an orphan that nothing draws or exports. */
export function pruneEstimation(s: EstimationState, exists: (id: string) => boolean): EstimationState {
  if (s.queue.every(exists) && Object.keys(s.flags).every(exists)) return s
  const queue = s.queue.filter(exists)
  return {
    ...s,
    queue,
    current: s.current !== null && queue.includes(s.current) ? s.current : next(queue),
    flags: Object.fromEntries(Object.entries(s.flags).filter(([id]) => exists(id))),
  }
}

/** The ticket of a round, or null. */
export const itemOf = (s: EstimationState, round: string): string | null => s.items[round] ?? null
