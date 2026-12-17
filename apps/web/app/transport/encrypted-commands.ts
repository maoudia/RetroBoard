/** One layer of the encrypted transport (split from encrypted.ts, no behaviour change). */
import type { AgentInviteRequest } from '@retroboard/application'
import { signingKeyPair, toBase64Url } from '@retroboard/crypto'
import {
  type AgentSession,
  formatAgentInvite,
  isAgentKey,
  type ParticipantKind,
  type RoleBody,
} from '@retroboard/domain'
import { TransportRelayin } from './encrypted-relayin'

export abstract class TransportCommands extends TransportRelayin {
  /** Declares how this session acts (an agent works through it, or no longer); a no-op when the signed log already says so. */
  sendKind(kind: ParticipantKind): boolean {
    if (this.closed || !this.known) return false
    if (this.kindOf(this.deps.session.publicKey).kind === (kind === 'agent' ? 'agent' : undefined)) return true
    this.enqueue(() => this.publishLocal({ t: 'participant.kind', kind }))
    return true
  }

  protected kindOf(key: string | undefined): { kind?: 'agent' } {
    return key && isAgentKey(this.log.ledger, key) ? { kind: 'agent' } : {}
  }

  async inviteAgent(invite: AgentInviteRequest): Promise<string | null> {
    if (this.closed || !this.known || !this.holdsFacilitatorKey()) return null
    const pair = await signingKeyPair()
    const key = toBase64Url(pair.publicKey)
    const exp = this.now() + invite.minutes * 60_000
    this.enqueue(() =>
      this.publishLocal({
        t: 'agent.invite',
        key,
        name: invite.name,
        scopes: invite.scopes,
        maxIdeas: invite.maxIdeas,
        exp,
      }),
    )
    await this.queue
    return this.log.ledger.agents?.[key] ? formatAgentInvite(this.ring, toBase64Url(pair.privateKey)) : null
  }

  changeAgent(key: string, change: { t: 'stop' } | { t: 'extend'; minutes: number }): boolean {
    if (this.closed || !this.known || !this.holdsFacilitatorKey()) return false
    this.enqueue(() =>
      this.publishLocal(
        change.t === 'stop'
          ? { t: 'agent.revoke', key }
          : { t: 'agent.extend', key, exp: this.now() + change.minutes * 60_000 },
      ),
    )
    return true
  }

  /** Invitations need the facilitator capability even on a board everyone facilitates. */
  protected holdsFacilitatorKey(): boolean {
    const keys = this.log.ledger.facilitators
    return (
      keys.includes(this.deps.session.publicKey) ||
      (!!this.deps.facilitator && keys.includes(this.deps.facilitator.publicKey))
    )
  }

  /** The agent invitations, for the facilitators. */
  protected agentSessions(): { agents?: AgentSession[] } {
    const agents = Object.entries(this.log.ledger.agents ?? {})
    return agents.length && this.holdsFacilitatorKey() ? { agents: agents.map(([key, g]) => ({ key, ...g })) } : {}
  }

  sendRole(change: RoleBody['t'], key: string): boolean {
    if (this.closed || !this.known) return false
    this.enqueue(() => this.publishLocal({ t: change, key }))
    return true
  }

  sendRename(key: string, name: string): boolean {
    if (this.closed || !this.known) return false
    this.enqueue(() => this.publishLocal({ t: 'participant.rename', key, name }))
    return true
  }
}
