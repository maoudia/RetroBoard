/**
 * Replicated board fold with capabilities (docs/architecture.md 5.1, 5.2).
 *
 * Every peer folds the same verified events in the same order and must reach the same
 * state, so every decision here is deterministic and depends only on the events:
 * - the first event must be a genesis signed by the facilitator key it announces;
 * - privileged events count only when signed by the facilitator or a delegated co-facilitator;
 * - the actor of a command is its signing key, so "only the author edits" holds without a server.
 *
 * Signature checks happen before this fold (application layer): `author` is the key that
 * produced a valid signature over the event. The domain never sees bytes or crypto.
 */
import { isParticipantCap } from './plan'
import { createBoard } from '../facilitation/board'
import { reduce } from '../reducer'
import type { Command, CommandType } from '../shared/commands'
import { allowedInPhase } from '../facilitation/agenda'
import { LIMITS } from '../shared/limits'
import type { BoardState, ErrorCode } from '../shared/types'
import {
  emptyPoker,
  POKER_OPEN_TO_ALL,
  POKER_PRIVILEGED,
  type PokerCommand,
  type PokerState,
  reducePoker,
} from '../estimation/poker'
import {
  type EstimationCommand,
  type EstimationState,
  emptyEstimation,
  estimationRunning,
  isEstimationPrivileged,
  pruneEstimation,
  reduceEstimation,
} from '../estimation/estimation'
import { ROOM_ID_RE, isHybridId, isIdentityKey } from './keyring'
import {
  type AgentExtendBody,
  type AgentGrant,
  type AgentInviteBody,
  type AgentRevokeBody,
  checkAgentCommand,
  validAgentInvite,
} from './agents'

/**
 * Version of the fold rules. A signed snapshot carries the ledger a fold produced: a joiner only trusts one made with its own
 * rules, so bump this whenever a change alters what folding the same events yields (ADR-0037).
 */
export const LEDGER_VERSION = 3

/** The kind of room is written once, in the genesis: absent means a board, `poker` a Scrum Poker room (ADR-0042). It travels inside the encrypted payload. */
export type RoomKind = 'poker'
export interface GenesisBody {
  readonly t: 'genesis'
  readonly roomId: string
  readonly facilitatorKey: string
  readonly kind?: RoomKind
  /** Most participants the facilitator allows (change board-creation-v2): the relay enforces it at admission, the peers again from here. Absent: the relay's own cap. */
  readonly maxParticipants?: number
  /**
   * The signature profile the board declares (change post-quantum-encryption, task 2.6): 2 when its facilitator signs with a hybrid identity, 3 when every
   * participant does too (ADR-0054). Only a genesis whose facilitator is a hybrid identity may declare one. Absent: nothing is declared.
   */
  readonly sig?: SignatureFloor
}
/** The weakest signature profile a board accepts: 2 hybrid facilitator, 3 hybrid facilitator and participants. */
export type SignatureFloor = 2 | 3
/** Raises the floor of the board (facilitator only). A lower or equal one is ignored by every replica, so the floor only rises. */
export interface FloorBody {
  readonly t: 'crypto.floor'
  readonly level: SignatureFloor
}
export interface CommandBody {
  readonly t: 'cmd'
  readonly cmd: Command
  readonly name: string | null
  readonly showName: boolean
}
/**
 * Role events, by session public key: delegate (co-facilitator), revoke, hand over (the key
 * becomes the facilitator, the previous one stays co-facilitator), claim (take over with the
 * facilitator link: same effect as a hand-over, but only the capability key may sign it, and the
 * last claim in the total order wins), hide/unhide a participant.
 */
export interface RoleBody {
  readonly t:
    | 'role.delegate'
    | 'role.revoke'
    | 'role.handover'
    | 'role.claim'
    | 'participant.hide'
    | 'participant.unhide'
    | 'participant.remove'
  readonly key: string
}
/** Facilitator-set display name of a participant, on this board only (an empty name clears it). */
export interface RenameBody {
  readonly t: 'participant.rename'
  readonly key: string
  readonly name: string
}
/** My own display name on this board, applied to the signed notes I already published (an empty name clears it). */
export interface SelfNameBody {
  readonly t: 'participant.self'
  readonly name: string
}
/** How a participant acts: a person, or through an AI agent. */
export type ParticipantKind = 'human' | 'agent'
/** Declares how this session key acts from now on: `agent` while an AI agent (WebMCP) works through it, `human` to go back (change agents-first-class). Signed, so every peer agrees. */
export interface KindBody {
  readonly t: 'participant.kind'
  readonly kind: ParticipantKind
}
/** @deprecated name kept for readers of earlier code: same as RoleBody. */
export type DelegateBody = RoleBody
/** A command of the estimation context: only a poker room folds it, only a board folds a `cmd`. */
export interface PokerBody {
  readonly t: 'poker'
  readonly cmd: PokerCommand
}
/** A command of the estimation phase of a board (change board-estimation-phase, ADR-0046): only a board whose running phase is `estimate` folds it. */
export interface EstimationBody {
  readonly t: 'estimation'
  readonly cmd: EstimationCommand
}
export type EventBody =
  | GenesisBody
  | CommandBody
  | RoleBody
  | RenameBody
  | SelfNameBody
  | KindBody
  | PokerBody
  | EstimationBody
  | AgentInviteBody
  | AgentRevokeBody
  | AgentExtendBody
  | FloorBody

export interface VerifiedEvent {
  /** Globally unique, sortable (ULID). Seeds deterministic ids created by this event. */
  readonly id: string
  /** Event clock (ms), used as `now` by the reducer. */
  readonly at: number
  /** Public signing key (base64url) that signed this event. */
  readonly author: string
  readonly body: EventBody
}

export interface Ledger {
  readonly roomId: string
  /** Genesis key (root of trust, the creator's facilitator link). null until a valid genesis. */
  readonly facilitatorKey: string | null
  /** Current facilitator: the genesis key, or whoever it was handed over to. */
  readonly lead: string | null
  /** Facilitator, root and co-facilitators: may steer the board. */
  readonly facilitators: readonly string[]
  /** Participants whose events are ignored from now on (their earlier content stays). */
  readonly hidden: readonly string[]
  /** Participants removed by the facilitator: hidden too, and their client leaves the board. */
  readonly removed: readonly string[]
  /** Names set by the facilitator, by participant key. */
  readonly names: Readonly<Record<string, string>>
  /** Names chosen by the participants themselves, by key (a facilitator-set name wins). */
  readonly selfNames: Readonly<Record<string, string>>
  /** Keys whose session declared an agent (`participant.kind`); absent or empty: nobody did (change agents-first-class). Invited agents (`agents`) are agents too. */
  readonly agentKeys?: readonly string[]
  readonly board: BoardState
  /** Set by a genesis that names a kind. A board ledger has neither field: it folds as before. */
  readonly kind?: RoomKind
  /** The state of a poker room (kind `poker`); the `board` of such a ledger stays empty. */
  readonly poker?: PokerState
  /** The estimation of a board (change board-estimation-phase): absent until a facilitator starts the phase, and on every other board it stays so. */
  readonly estimation?: EstimationState
  /** Agent invitations by the agent's key (change retro-mcp-and-agent-sessions). Absent until the first one. */
  readonly agents?: Readonly<Record<string, AgentGrant>>
  /** Set by a genesis that names a cap on participants (change board-creation-v2). */
  readonly maxParticipants?: number
  /** The signature profile the genesis declared, raised by `crypto.floor` events and never lowered. Absent: none declared. */
  readonly floor?: SignatureFloor
  readonly applied: number
  /** Clocks of each author's recent accepted events (rate limit window). */
  readonly recent: Readonly<Record<string, readonly number[]>>
}

export type IgnoreReason =
  | 'no-genesis'
  | 'bad-genesis'
  | 'duplicate-genesis'
  | 'not-facilitator'
  | 'rate-limited'
  | 'hidden'
  | 'closed'
  | 'agent-revoked'
  | 'agent-expired'
  | 'agent-scope'
  | 'agent-quota'
  | ErrorCode

export type FoldResult =
  | { readonly ok: true; readonly ledger: Ledger }
  | { readonly ok: false; readonly ledger: Ledger; readonly reason: IgnoreReason }

/**
 * Commands that steer the session rather than contribute content: settings (incl. vote
 * reveal and agent policy), board set-up and reset, and the timebox (phases).
 */
export const PRIVILEGED_COMMANDS: ReadonlySet<CommandType> = new Set<CommandType>([
  'settings.update',
  'board.init',
  'template.apply',
  'board.reset',
  'board.destroy',
  'column.reset',
  'vote.reset',
  'timer.start',
  'timer.pause',
  'timer.reset',
  'vote.close',
  'vote.reopen',
  'vote.reveal',
  'note.approve',
  'note.freeze',
  'note.unfreeze',
  'note.pin',
  'note.unpin',
  'column.hide',
  'column.show',
  'action.import',
  'drafts.reveal',
  'agenda.set',
  'agenda.options',
  'agenda.clear',
  'agenda.start',
  'agenda.pause',
  'agenda.next',
  'agenda.advance',
  'agenda.prev',
  'agenda.extend',
  'agenda.end',
  'agenda.restart',
  'agenda.voteOpen',
  'agenda.policy',
  'agenda.toClose',
  'talk.assign',
  'talk.end',
  'talk.next',
  'chat.clear',
  'turn.set',
])

/**
 * The board commands a poker room folds too: room tools, not board content (change poker-in-retroboard, S4, ADR-0054). They fold with the board reducer into
 * `Ledger.board`, which a poker room keeps without columns or notes; any other board command is still ignored there.
 */
export const ROOM_TOOLS: ReadonlySet<string> = new Set([
  'chat.post',
  'chat.clear',
  'chat.edit',
  'chat.delete',
  'timer.start',
  'timer.pause',
  'timer.reset',
  'talk.assign',
  'talk.end',
  'talk.self',
  'talk.done',
  'presenter.set',
  'settings.update',
  'board.destroy',
])

/** Genesis and role changes are always privileged; commands depend on their type. */
export const isPrivileged = (body: EventBody): boolean => {
  if (body.t === 'cmd') return PRIVILEGED_COMMANDS.has(body.cmd.t)
  if (body.t === 'estimation') return isEstimationPrivileged(body.cmd.t)
  return body.t === 'poker'
    ? POKER_PRIVILEGED.has(body.cmd.t)
    : body.t !== 'participant.self' && body.t !== 'participant.kind'
}

/**
 * Commands of the sealed ballot that need the facilitator capability even on an "Everyone facilitates" board: the reveal
 * (the tally of the whole room) and the mode with its ballot key (whoever sets the key decides who can read the ballots).
 */
const holdsSealedBallot = (cmd: Command): boolean => {
  if (cmd.t === 'vote.reveal') return true
  // Stryker disable next-line ConditionalExpression: only settings.update carries these fields, the test narrows the type
  if (cmd.t !== 'settings.update') return false
  return cmd.sealedBallot !== undefined || cmd.ballotKey !== undefined
}

/** Whether a command sets the "Everyone facilitates" switch (the commands that carry `openFacilitation`). */
const setsOpenFacilitation = (cmd: Command): boolean =>
  (cmd as { openFacilitation?: boolean }).openFacilitation !== undefined

/** Role changes: only the current facilitator or the genesis key, never a co-facilitator. */
const isRoleChange = (
  body: Exclude<EventBody, { t: 'genesis' }>,
): body is RoleBody | RenameBody | AgentInviteBody | AgentRevokeBody | AgentExtendBody =>
  body.t !== 'cmd' &&
  body.t !== 'participant.self' &&
  body.t !== 'participant.kind' &&
  body.t !== 'poker' &&
  body.t !== 'estimation' &&
  // Stryker disable next-line ConditionalExpression,StringLiteral: the floor branch of the fold returns before this guard is asked, so the exclusion only narrows the type
  body.t !== 'crypto.floor'

/**
 * Who steers: on a board every facilitator and co-facilitator. In a poker room the `lead` and the people it delegated to; the creator's own key, once it handed the
 * role over, does not steer again until the facilitator link takes the role back (a handover moves the role, it does not share it).
 */
export const steers = (ledger: Ledger, key: string): boolean =>
  ledger.kind === 'poker'
    ? key === ledger.lead || (key !== ledger.facilitatorKey && ledger.facilitators.includes(key))
    : ledger.facilitators.includes(key)

/** "Everyone moderates" is on and the command is one of those it opens (a poker body from the list, or a room tool: role changes never get here). */
// Stryker disable next-line ConditionalExpression,OptionalChaining: a board command never gets here with a poker body, so the mutants of the guards change nothing
const openToAll = (ledger: Ledger, body: EventBody): boolean =>
  ledger.poker?.everyone === true && (body.t !== 'poker' || POKER_OPEN_TO_ALL.has(body.cmd.t))

export type Role = 'facilitator' | 'co-facilitator' | 'participant'

/** Role of a signing key in this ledger. Legacy (no genesis) boards have no roles: everyone steers. */
export function roleOf(ledger: Ledger, key: string): Role {
  if (ledger.facilitatorKey === null) return 'facilitator'
  if (key === ledger.lead) return 'facilitator'
  return ledger.facilitators.includes(key) ? 'co-facilitator' : 'participant'
}

/** May this key run privileged commands right now? (everyone on an "Everyone facilitates" board) */
export const canSteer = (ledger: Ledger, key: string): boolean =>
  roleOf(ledger, key) !== 'participant' || ledger.board.settings.openFacilitation

/** Phase rules are skipped for facilitators only, never because the board is open. */
export const bypassesPhaseRules = (ledger: Ledger, key: string): boolean => roleOf(ledger, key) !== 'participant'

/** Ids derived from the event id, identical on every replica. */
const idsFrom = (eventId: string) => {
  let n = 0
  return () => `${eventId.slice(-10)}${(n++).toString(36)}`
}

export function emptyLedger(roomId: string): Ledger {
  return {
    roomId,
    facilitatorKey: null,
    lead: null,
    facilitators: [],
    hidden: [],
    removed: [],
    names: {},
    selfNames: {},
    board: createBoard({ newId: idsFrom(`genesis-${roomId}`) }),
    applied: 0,
    recent: {},
  }
}

const ignore = (ledger: Ledger, reason: IgnoreReason): FoldResult => ({ ok: false, ledger, reason })
const applied = (ledger: Ledger, patch: Partial<Ledger>): FoldResult => ({
  ok: true,
  ledger: { ...ledger, ...patch, applied: ledger.applied + 1 },
})

/** The author's accepted clocks still inside the window ending at `at`. */
const windowOf = (ledger: Ledger, author: string, at: number): readonly number[] => {
  // Stryker disable next-line ArrayDeclaration: a non-numeric entry never passes the numeric comparison, so the fallback is empty either way
  const recent = ledger.recent[author] ?? []
  return recent.filter((t) => t > at - LIMITS.foldRateWindowMs)
}

export function foldEvent(ledger: Ledger, event: VerifiedEvent): FoldResult {
  const out = foldUnlimited(ledger, event)
  if (!out.ok || event.body.t === 'genesis') return out
  return {
    ok: true,
    ledger: {
      ...out.ledger,
      recent: { ...ledger.recent, [event.author]: [...windowOf(ledger, event.author, event.at), event.at] },
    },
  }
}

function foldUnlimited(ledger: Ledger, event: VerifiedEvent): FoldResult {
  const { body, author } = event
  if (body.t !== 'genesis' && windowOf(ledger, author, event.at).length >= LIMITS.foldRateMax)
    return ignore(ledger, 'rate-limited')

  if (body.t === 'genesis') {
    if (ledger.facilitatorKey !== null) return ignore(ledger, 'duplicate-genesis')
    const valid =
      body.roomId === ledger.roomId &&
      ROOM_ID_RE.test(body.roomId) &&
      isIdentityKey(body.facilitatorKey) &&
      author === body.facilitatorKey &&
      (body.maxParticipants === undefined || isParticipantCap(body.maxParticipants)) &&
      (body.sig === undefined || ((body.sig === 2 || body.sig === 3) && isHybridId(body.facilitatorKey)))
    if (!valid) return ignore(ledger, 'bad-genesis')
    return applied(ledger, {
      facilitatorKey: author,
      lead: author,
      facilitators: [author],
      ...(body.kind === 'poker' ? { kind: 'poker' as const, poker: emptyPoker() } : {}),
      ...(body.maxParticipants !== undefined ? { maxParticipants: body.maxParticipants } : {}),
      ...(body.sig !== undefined ? { floor: body.sig } : {}),
    })
  }
  if (ledger.facilitatorKey === null) return ignore(ledger, 'no-genesis')
  if (ledger.hidden.includes(author)) return ignore(ledger, 'hidden')
  // An invited agent does what its grant allows until it expires, runs out of quota or is revoked, and nothing else.
  const grant = ledger.agents?.[author]
  if (grant) {
    // Stryker disable next-line ConditionalExpression: a body that is not a command has no `cmd`, and the check refuses an absent command the same way
    const refusal = checkAgentCommand(grant, body.t === 'cmd' ? body.cmd : null, event.at)
    if (refusal) return ignore(ledger, refusal)
  }
  // A room folds the content of its own kind and nothing else: a board command in a poker room, or a poker command on a board, is ignored by every replica.
  // The exception is the short list of room tools (ROOM_TOOLS), which both kinds fold.
  if (
    (body.t === 'poker') !== (ledger.kind === 'poker') &&
    (body.t === 'poker' || (body.t === 'cmd' && !ROOM_TOOLS.has(body.cmd.t)))
  )
    return ignore(ledger, 'forbidden')
  // The estimation is folded by a board while its running phase is an estimation phase, and by nothing else: a poker room, a board in another phase and a board
  // with no agenda ignore it, identically on every replica (ADR-0046).
  if (body.t === 'estimation' && (ledger.kind === 'poker' || !estimationRunning(ledger.board.agenda)))
    return ignore(ledger, 'forbidden')
  // A destroyed board is closed for good: whatever arrives after it, from anyone, is ignored by every replica.
  if (ledger.board.settings.destroyed) return ignore(ledger, 'closed')
  if (body.t === 'crypto.floor') {
    // The lead or the root key raises the floor; it needs a hybrid root to stand on, and it never goes down or stays.
    if (author !== ledger.lead && author !== ledger.facilitatorKey) return ignore(ledger, 'not-facilitator')
    if (
      (body.level !== 2 && body.level !== 3) ||
      body.level <= (ledger.floor ?? 0) ||
      !isHybridId(ledger.facilitatorKey)
    )
      return ignore(ledger, 'invalid')
    return applied(ledger, { floor: body.level })
  }
  if (isRoleChange(body)) {
    // Agent invitations are steered by any facilitator, role changes only by the lead or the root key.
    const agentBody = body.t === 'agent.invite' || body.t === 'agent.revoke' || body.t === 'agent.extend'
    if (agentBody ? !ledger.facilitators.includes(author) : author !== ledger.lead && author !== ledger.facilitatorKey)
      return ignore(ledger, 'not-facilitator')
    if (!isIdentityKey(body.key)) return ignore(ledger, 'invalid')
    // A takeover is the facilitator link at work: signed by the capability key, never by a co-facilitator's session key.
    if (body.t === 'role.claim' && author !== ledger.facilitatorKey) return ignore(ledger, 'not-facilitator')
  } else if (body.t === 'estimation' && isEstimationPrivileged(body.cmd.t) && !ledger.facilitators.includes(author)) {
    // A reveal belongs to the device that holds the round's key, so "Everyone facilitates" does not reach the estimation: facilitators run it, everyone plays.
    return ignore(ledger, 'not-facilitator')
  } else if (
    body.t === 'cmd' &&
    (body.cmd.t === 'board.destroy' || body.cmd.t === 'note.approve' || holdsSealedBallot(body.cmd)) &&
    !ledger.facilitators.includes(author)
  ) {
    // Closing the board, the review of agent ideas and the sealed ballot are never delegated to "everyone": they need the facilitator capability even on an open board.
    return ignore(ledger, 'not-facilitator')
  } else if (
    isPrivileged(body) &&
    !steers(ledger, author) &&
    !ledger.board.settings.openFacilitation &&
    !openToAll(ledger, body)
  ) {
    return ignore(ledger, 'not-facilitator')
  } else if (body.t === 'cmd' && setsOpenFacilitation(body.cmd) && !ledger.facilitators.includes(author)) {
    // Switching between "Everyone facilitates" and "One facilitator" needs the facilitator capability, even on an open board,
    // whichever command carries the switch (settings.update, board.init).
    return ignore(ledger, 'not-facilitator')
  } else if (
    body.t === 'cmd' &&
    !bypassesPhaseRules(ledger, author) &&
    !(isPrivileged(body) && canSteer(ledger, author)) &&
    !allowedInPhase(ledger.board.agenda, body.cmd.t)
  ) {
    // Phase rules: participants only do what the current phase is about. Steering commands
    // (next phase, timers) stay open to everyone on an open board.
    return ignore(ledger, 'phase')
  }

  const without = (list: readonly string[], key: string) => list.filter((k) => k !== key)
  switch (body.t) {
    case 'role.delegate':
      if (ledger.agents?.[body.key]) return ignore(ledger, 'forbidden')
      if (ledger.facilitators.includes(body.key)) return applied(ledger, {})
      return applied(ledger, { facilitators: [...ledger.facilitators, body.key] })
    case 'role.revoke':
      // The genesis key is the root of trust, and the facilitator must hand over first.
      if (body.key === ledger.facilitatorKey || body.key === ledger.lead) return ignore(ledger, 'forbidden')
      return applied(ledger, { facilitators: without(ledger.facilitators, body.key) })
    case 'role.claim':
    case 'role.handover':
      if (ledger.hidden.includes(body.key) || ledger.agents?.[body.key]) return ignore(ledger, 'forbidden')
      // In a poker room the role moves: the moderator who handed it over, or who lost it to a takeover, is a voter again (the creator's key never steers while it is not the lead).
      // Stryker disable next-line ConditionalExpression: `lead !== null` always holds after the genesis, so forcing it true is the same room
      return applied(ledger, {
        lead: body.key,
        facilitators: (() => {
          const kept =
            ledger.kind === 'poker' && ledger.lead !== null && ledger.lead !== ledger.facilitatorKey
              ? without(ledger.facilitators, ledger.lead)
              : ledger.facilitators
          return kept.includes(body.key) ? kept : [...kept, body.key]
        })(),
      })
    case 'agent.invite': {
      // One grant per key, for good: a revoked or expired agent needs a fresh key. Facilitators are never agents.
      if (ledger.agents?.[body.key] || ledger.facilitators.includes(body.key) || !validAgentInvite(body, event.at))
        return ignore(ledger, 'invalid')
      return applied(ledger, {
        agents: {
          ...ledger.agents,
          [body.key]: { name: body.name.trim(), scopes: body.scopes, maxIdeas: body.maxIdeas, exp: body.exp, used: 0 },
        },
      })
    }
    case 'agent.revoke': {
      const target = ledger.agents?.[body.key]
      if (!target) return ignore(ledger, 'not-found')
      return applied(ledger, { agents: { ...ledger.agents, [body.key]: { ...target, revoked: true as const } } })
    }
    case 'agent.extend': {
      // A running or expired session gets a new end; a stopped (revoked) one stays stopped.
      const target = ledger.agents?.[body.key]
      if (!target) return ignore(ledger, 'not-found')
      if (target.revoked) return ignore(ledger, 'agent-revoked')
      if (!Number.isFinite(body.exp) || body.exp <= event.at) return ignore(ledger, 'invalid')
      return applied(ledger, { agents: { ...ledger.agents, [body.key]: { ...target, exp: body.exp } } })
    }
    case 'participant.hide':
      if (ledger.facilitators.includes(body.key)) return ignore(ledger, 'forbidden')
      return applied(ledger, {
        hidden: ledger.hidden.includes(body.key) ? ledger.hidden : [...ledger.hidden, body.key],
      })
    case 'participant.unhide':
      // A removed participant stays out: only a fresh link brings them back.
      if (ledger.removed.includes(body.key)) return ignore(ledger, 'forbidden')
      return applied(ledger, { hidden: without(ledger.hidden, body.key) })
    case 'participant.remove':
      if (ledger.facilitators.includes(body.key)) return ignore(ledger, 'forbidden')
      return applied(ledger, {
        hidden: ledger.hidden.includes(body.key) ? ledger.hidden : [...ledger.hidden, body.key],
        removed: ledger.removed.includes(body.key) ? ledger.removed : [...ledger.removed, body.key],
      })
    case 'participant.rename': {
      // Facilitators keep their own names: nobody renames the person who can steer the board.
      if (ledger.facilitators.includes(body.key)) return ignore(ledger, 'forbidden')
      const name = body.name.trim().slice(0, LIMITS.displayName)
      const { [body.key]: _old, ...rest } = ledger.names
      return applied(ledger, { names: name ? { ...rest, [body.key]: name } : rest })
    }
    case 'participant.self': {
      const name = body.name.trim().slice(0, LIMITS.displayName)
      const { [author]: _old, ...rest } = ledger.selfNames
      return applied(ledger, { selfNames: name ? { ...rest, [author]: name } : rest })
    }
    case 'poker': {
      // A poker body reaches here only in a poker room (the kind check above), whose genesis set the state.
      const out = reducePoker(ledger.poker!, body.cmd, { key: author, moderator: steers(ledger, author), at: event.at })
      return out.ok ? applied(ledger, { poker: out.state }) : ignore(ledger, 'invalid')
    }
    case 'estimation': {
      const exists = (id: string) => id in ledger.board.notes
      const out = reduceEstimation(
        ledger.estimation ?? emptyEstimation(),
        body.cmd,
        { key: author, facilitator: ledger.facilitators.includes(author), at: event.at },
        exists,
      )
      return out.ok ? applied(ledger, { estimation: out.state }) : ignore(ledger, 'invalid')
    }
    case 'participant.kind': {
      const keys = (ledger.agentKeys ?? []).filter((k) => k !== author)
      return applied(ledger, { agentKeys: body.kind === 'agent' ? [...keys, author] : keys })
    }
    case 'cmd': {
      const out = reduce(
        ledger.board,
        body.cmd,
        {
          cid: author,
          name: body.name,
          showName: body.showName,
          ...(roleOf(ledger, author) !== 'participant' ? { moderator: true } : {}),
          ...(isAgentKey(ledger, author) ? { agent: true as const } : {}),
          ...(ledger.agents?.[author] ? { invited: true as const } : {}),
        },
        { now: event.at, newId: idsFrom(event.id) },
      )
      if (!out.ok) return ignore(ledger, out.error)
      // The quota counts the ideas the board really took.
      const added = Object.keys(out.state.notes).filter((id) => !(id in ledger.board.notes)).length
      const mine = ledger.agents?.[author]
      return applied(ledger, {
        board: out.state,
        // A deleted note leaves the queue.
        ...(ledger.estimation ? { estimation: pruneEstimation(ledger.estimation, (id) => id in out.state.notes) } : {}),
        ...(mine && added ? { agents: { ...ledger.agents, [author]: { ...mine, used: mine.used + added } } } : {}),
      })
    }
  }
}

/** Whether this key acts as an agent: an invited agent, or a session that declared one (change agents-first-class). */
export const isAgentKey = (ledger: Ledger, key: string): boolean =>
  !!ledger.agents?.[key] || (ledger.agentKeys?.includes(key) ?? false)

/** Folds events already in total order. Ignored events leave no trace, identically on every peer. */
export function foldAll(ledger: Ledger, events: Iterable<VerifiedEvent>): Ledger {
  let current = ledger
  for (const e of events) current = foldEvent(current, e).ledger
  return current
}
