/**
 * Agent access (change retro-mcp-and-agent-sessions): a facilitator invites an AI agent by its public key, with scopes,
 * a quota of ideas and an expiry. Every replica checks the agent's events against that grant in the fold, so the time
 * box, the quota and a revocation hold without a server. Pure.
 */
import type { Command, CommandType } from '../shared/commands'
import { LIMITS } from '../shared/limits'
import { formatInvite, type KeyRing, KEY_RE, parseInvite, participantRing } from './keyring'

export const AGENT_SCOPES = ['read', 'idea', 'feedback', 'vote', 'action'] as const
export type AgentScope = (typeof AGENT_SCOPES)[number]

/** Largest quota of ideas a facilitator can grant one agent. */
export const AGENT_MAX_IDEAS_LIMIT = 100

/** The body of an `agent.invite` event (signed by a facilitator). `key` is the agent's session public key. */
export interface AgentInviteBody {
  readonly t: 'agent.invite'
  readonly key: string
  readonly name: string
  readonly scopes: readonly AgentScope[]
  readonly maxIdeas: number
  /** Epoch ms: events of the agent at or after it are ignored. */
  readonly exp: number
}
export interface AgentRevokeBody {
  readonly t: 'agent.revoke'
  readonly key: string
}
/** A new end for an agent's session, signed by a facilitator (change agent-feedback-and-timeboxed-sessions). */
export interface AgentExtendBody {
  readonly t: 'agent.extend'
  readonly key: string
  readonly exp: number
}

export interface AgentGrant {
  readonly name: string
  readonly scopes: readonly AgentScope[]
  readonly maxIdeas: number
  readonly exp: number
  /** Ideas the agent already put on the board (a deleted idea does not give its place back). */
  readonly used: number
  readonly revoked?: true
}

/** The scope each command an agent may send needs (one of the list). Every other command is out of scope for an agent. */
const SCOPE_OF: Partial<Record<CommandType, readonly AgentScope[]>> = {
  'note.add': ['idea', 'feedback'],
  'note.addMany': ['idea', 'feedback'],
  'note.edit': ['idea', 'feedback'],
  'note.delete': ['idea', 'feedback'],
  'vote.toggle': ['vote'],
  'vote.add': ['vote'],
  'vote.remove': ['vote'],
  'vote.up': ['vote'],
  'vote.down': ['vote'],
  'vote.clear': ['vote'],
  'action.add': ['action'],
  'action.update': ['action'],
}

/** A valid invitation: a key, a name, at least one distinct scope, a whole quota and an expiry in the future. */
export function validAgentInvite(body: AgentInviteBody, at: number): boolean {
  const name = body.name.trim()
  return (
    KEY_RE.test(body.key) &&
    name.length > 0 &&
    name.length <= LIMITS.displayName &&
    body.scopes.length > 0 &&
    new Set(body.scopes).size === body.scopes.length &&
    body.scopes.every((s) => AGENT_SCOPES.includes(s)) &&
    Number.isInteger(body.maxIdeas) &&
    body.maxIdeas >= 0 &&
    body.maxIdeas <= AGENT_MAX_IDEAS_LIMIT &&
    Number.isFinite(body.exp) &&
    body.exp > at
  )
}

export type AgentRefusal = 'agent-revoked' | 'agent-expired' | 'agent-scope' | 'agent-quota'

/** How many ideas a command would put on the board. */
const ideasOf = (cmd: Command): number => (cmd.t === 'note.add' ? 1 : cmd.t === 'note.addMany' ? cmd.items.length : 0)

/** Whether the event of an agent holding `grant` is accepted at `at`; the reason it is not otherwise. */
export function checkAgentCommand(grant: AgentGrant, cmd: Command | null, at: number): AgentRefusal | null {
  if (grant.revoked) return 'agent-revoked'
  if (at >= grant.exp) return 'agent-expired'
  const needed = cmd ? SCOPE_OF[cmd.t] : undefined
  if (!cmd || !needed || !needed.some((s) => grant.scopes.includes(s))) return 'agent-scope'
  if (grant.used + ideasOf(cmd) > grant.maxIdeas) return 'agent-quota'
  return null
}

/**
 * The link an agent joins with: the participants' invitation followed by `&a=`, the private seed of the agent's signing key
 * (32 bytes, base64url). What it may do is not in the link but in the signed `agent.invite` of the board.
 */
export const formatAgentInvite = (ring: KeyRing, seed: string): string =>
  `${formatInvite(participantRing(ring))}&a=${seed}`

/** Reads an agent link fragment (with or without '#'). Null for anything else: links are untrusted input. */
export function parseAgentInvite(fragment: string): { readonly ring: KeyRing; readonly seed: string } | null {
  const at = fragment.lastIndexOf('&a=')
  const seed = fragment.slice(at + 3)
  // Stryker disable next-line ConditionalExpression,EqualityOperator: with no marker, or one at 0, the parts left over never parse as a link, so the null comes from the checks below either way
  if (at < 0 || !KEY_RE.test(seed)) return null
  const invite = parseInvite(fragment.slice(0, at))
  // An agent link never carries the facilitator secret: an agent that held it could steer the board.
  return invite?.kind === 'encrypted' && !invite.ring.facilitatorSecret ? { ring: invite.ring, seed } : null
}
