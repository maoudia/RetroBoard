import { describe, expect, it } from 'vitest'
import {
  AGENT_MAX_IDEAS_LIMIT,
  LIMITS,
  type AgentInviteBody,
  type Command,
  emptyLedger,
  type EventBody,
  foldAll,
  foldEvent,
  type Ledger,
  type VerifiedEvent,
} from '../src'

const roomId = 'Ab3dEfGhIjKlMnOpQrStUv'
const key = (c: string) => c.repeat(42) + 'A'
const FAC = key('f')
const CO = key('c')
const AGENT = key('g')
const ALICE = key('a')
const OTHER = key('h')

let seq = 0
const T0 = 1_000_000
const ev = (author: string, body: EventBody, at = T0 + ++seq): VerifiedEvent => ({
  id: `01J${String(seq).padStart(23, '0')}`,
  at,
  author,
  body,
})
const cmd = (author: string, c: Command, at?: number) =>
  ev(author, { t: 'cmd', cmd: c, name: null, showName: false }, at)
const invite = (over: Partial<AgentInviteBody> = {}): EventBody => ({
  t: 'agent.invite',
  key: AGENT,
  name: 'CI bot',
  scopes: ['idea', 'feedback'],
  maxIdeas: 2,
  exp: T0 + 60_000,
  ...over,
})
let BASE_REF: Ledger | undefined
const base = (): Ledger => (BASE_REF ??= makeBase())
const makeBase = (): Ledger => {
  const l = foldAll(emptyLedger(roomId), [ev(FAC, { t: 'genesis', roomId, facilitatorKey: FAC })])
  return foldAll(l, [cmd(FAC, { t: 'board.init', templateId: 'start-stop-continue', themeId: 'classic' })])
}
const withAgent = (over: Partial<AgentInviteBody> = {}): Ledger => foldAll(base(), [ev(FAC, invite(over))])
const col = () => base().board.columns[0]!.id
const add = (author: string, text: string, at?: number) => cmd(author, { t: 'note.add', columnId: col(), text }, at)
const noteCount = (l: Ledger) => Object.keys(l.board.notes).length

describe('agent invitation', () => {
  it('records the grant of an invited agent', () => {
    expect(withAgent().agents?.[AGENT]).toEqual({
      name: 'CI bot',
      scopes: ['idea', 'feedback'],
      maxIdeas: 2,
      exp: T0 + 60_000,
      used: 0,
    })
  })
  it('trims the name and keeps a board without agents free of the field', () => {
    expect(withAgent({ name: '  Bot  ' }).agents?.[AGENT]?.name).toBe('Bot')
    expect(base()).not.toHaveProperty('agents')
  })
  it('is accepted from a co-facilitator', () => {
    const l = foldAll(base(), [ev(FAC, { t: 'role.delegate', key: CO }), ev(CO, invite())])
    expect(l.agents?.[AGENT]).toBeDefined()
  })
  it.each([['a participant', ALICE]])('is ignored from %s', (_, who) => {
    expect(foldEvent(base(), ev(who, invite()))).toMatchObject({ ok: false, reason: 'not-facilitator' })
  })
  it('is ignored from a participant even on an open board', () => {
    const open = foldAll(base(), [cmd(FAC, { t: 'settings.update', openFacilitation: true })])
    expect(foldEvent(open, ev(ALICE, invite()))).toMatchObject({ ok: false, reason: 'not-facilitator' })
  })
  it.each([
    ['a bad key', { key: 'short' }],
    ['an empty name', { name: '   ' }],
    ['a name that is too long', { name: 'x'.repeat(25) }],
    ['no scope', { scopes: [] }],
    ['a repeated scope', { scopes: ['idea', 'idea'] as AgentInviteBody['scopes'] }],
    ['an unknown scope', { scopes: ['admin'] as unknown as AgentInviteBody['scopes'] }],
    ['a negative quota', { maxIdeas: -1 }],
    ['a fractional quota', { maxIdeas: 1.5 }],
    ['a quota above the limit', { maxIdeas: AGENT_MAX_IDEAS_LIMIT + 1 }],
    ['an expiry in the past', { exp: T0 }],
    ['an expiry that is not a number', { exp: Number.NaN }],
    ['a facilitator key', { key: CO }],
  ] as [string, Partial<AgentInviteBody>][])('rejects an invitation with %s', (_, over) => {
    const l = foldAll(base(), [ev(FAC, { t: 'role.delegate', key: CO })])
    expect(foldEvent(l, ev(FAC, invite(over)))).toMatchObject({ ok: false, reason: 'invalid' })
  })
  it('accepts the largest quota, a zero quota and every scope', () => {
    expect(withAgent({ maxIdeas: AGENT_MAX_IDEAS_LIMIT }).agents?.[AGENT]).toBeDefined()
    expect(
      withAgent({ maxIdeas: 0, scopes: ['read', 'idea', 'feedback', 'vote', 'action'] }).agents?.[AGENT],
    ).toBeDefined()
  })
  it('accepts a name of the longest length and rejects a list holding one unknown scope', () => {
    expect(withAgent({ name: 'x'.repeat(24) }).agents?.[AGENT]).toBeDefined()
    expect(
      foldEvent(base(), ev(FAC, invite({ scopes: ['idea', 'admin'] as unknown as AgentInviteBody['scopes'] }))),
    ).toMatchObject({ ok: false, reason: 'invalid' })
  })
  it('needs an expiry after the event, not at it', () => {
    const at = T0 + 500
    expect(foldEvent(base(), ev(FAC, invite({ exp: at }), at))).toMatchObject({ ok: false, reason: 'invalid' })
    expect(foldEvent(base(), ev(FAC, invite({ exp: at + 1 }), at)).ok).toBe(true)
  })
  it('gives one grant per key, for good', () => {
    const l = withAgent()
    expect(foldEvent(l, ev(FAC, invite({ name: 'Other', maxIdeas: 50 })))).toMatchObject({
      ok: false,
      reason: 'invalid',
    })
    const revoked = foldAll(l, [ev(FAC, { t: 'agent.revoke', key: AGENT })])
    expect(foldEvent(revoked, ev(FAC, invite()))).toMatchObject({ ok: false, reason: 'invalid' })
  })
  it('never makes an agent a facilitator', () => {
    const l = withAgent()
    for (const t of ['role.delegate', 'role.handover', 'role.claim'] as const) {
      expect(foldEvent(l, ev(FAC, { t, key: AGENT }))).toMatchObject({ ok: false, reason: 'forbidden' })
    }
  })
  it('lets an agent do nothing about invitations or roles', () => {
    const l = withAgent({ scopes: ['read'] })
    expect(foldEvent(l, ev(AGENT, invite({ key: OTHER })))).toMatchObject({ ok: false, reason: 'agent-scope' })
    expect(foldEvent(l, ev(AGENT, { t: 'participant.self', name: 'Me' }))).toMatchObject({
      ok: false,
      reason: 'agent-scope',
    })
  })
})

describe('agent scope, quota and expiry', () => {
  it('rate limits an invited agent like any author (agent-sessions 1.1)', () => {
    let l = withAgent({ scopes: ['idea'], maxIdeas: 100 })
    for (let i = 0; i < LIMITS.foldRateMax; i++) l = foldEvent(l, add(AGENT, `i${i}`, T0 + 1_000 + i)).ledger
    expect(foldEvent(l, add(AGENT, 'one too many', T0 + 2_000))).toMatchObject({ ok: false, reason: 'rate-limited' })
  })
  it('adds an idea within the grant and counts it', () => {
    const l = foldAll(withAgent(), [add(AGENT, 'flaky tests')])
    expect(noteCount(l)).toBe(1)
    expect(l.agents?.[AGENT]?.used).toBe(1)
  })
  it('ignores the idea over the quota', () => {
    const l = foldAll(withAgent(), [add(AGENT, 'one'), add(AGENT, 'two')])
    const out = foldEvent(l, add(AGENT, 'three'))
    expect(out).toMatchObject({ ok: false, reason: 'agent-quota' })
    expect(noteCount(out.ledger)).toBe(2)
  })
  it('refuses a batch that would pass the quota as a whole', () => {
    const items = [
      { columnId: col(), text: 'a' },
      { columnId: col(), text: 'b' },
      { columnId: col(), text: 'c' },
    ]
    expect(foldEvent(withAgent(), cmd(AGENT, { t: 'note.addMany', items }))).toMatchObject({
      ok: false,
      reason: 'agent-quota',
    })
    const ok = foldAll(withAgent(), [cmd(AGENT, { t: 'note.addMany', items: items.slice(0, 2) })])
    expect(ok.agents?.[AGENT]?.used).toBe(2)
  })
  it('does not count an idea the board refused, nor give back a deleted one', () => {
    const refused = foldEvent(withAgent(), cmd(AGENT, { t: 'note.add', columnId: 'nope', text: 'x' }))
    expect(refused.ok).toBe(false)
    expect(refused.ledger.agents?.[AGENT]?.used).toBe(0)
    const l = foldAll(withAgent(), [add(AGENT, 'one')])
    const id = Object.keys(l.board.notes)[0]!
    const after = foldAll(l, [cmd(AGENT, { t: 'note.delete', id })])
    expect(noteCount(after)).toBe(0)
    expect(after.agents?.[AGENT]?.used).toBe(1)
  })
  it('keeps counting the other participants without a quota', () => {
    const l = foldAll(withAgent({ maxIdeas: 0 }), [add(ALICE, 'a'), add(ALICE, 'b'), add(ALICE, 'c')])
    expect(noteCount(l)).toBe(3)
  })
  it('lets an idea through at the last place of the quota', () => {
    const l = foldAll(withAgent({ maxIdeas: 1 }), [add(AGENT, 'one')])
    expect(l.agents?.[AGENT]?.used).toBe(1)
  })
  it('ignores events from the expiry on, accepts them just before', () => {
    expect(foldEvent(withAgent(), add(AGENT, 'in time', T0 + 60_000 - 1)).ok).toBe(true)
    expect(foldEvent(withAgent(), add(AGENT, 'late', T0 + 60_000))).toMatchObject({
      ok: false,
      reason: 'agent-expired',
    })
    expect(foldEvent(withAgent(), add(AGENT, 'later', T0 + 90_000))).toMatchObject({
      ok: false,
      reason: 'agent-expired',
    })
  })
  it.each([
    ['vote', { t: 'vote.toggle', id: 'x' }],
    ['action', { t: 'action.add', text: 'fix', owner: 'me' }],
    ['a privileged command', { t: 'vote.reset' }],
    ['a chat line', { t: 'chat.post', text: 'hi' }],
  ] as [string, Command][])('ignores %s outside the scopes', (_, c) => {
    expect(foldEvent(withAgent(), cmd(AGENT, c))).toMatchObject({ ok: false, reason: 'agent-scope' })
  })
  it('keeps privileged commands from an agent even on an open board', () => {
    const open = foldAll(withAgent({ scopes: ['idea', 'vote', 'action'] }), [
      cmd(FAC, { t: 'settings.update', openFacilitation: true }),
    ])
    expect(foldEvent(open, cmd(AGENT, { t: 'vote.reset' }))).toMatchObject({ ok: false, reason: 'agent-scope' })
  })
  it('lets an agent with only the read scope change nothing', () => {
    expect(foldEvent(withAgent({ scopes: ['read'] }), add(AGENT, 'x'))).toMatchObject({
      ok: false,
      reason: 'agent-scope',
    })
  })
  it.each([['idea'], ['feedback']] as const)('lets the %s scope add ideas', (scope) => {
    expect(foldEvent(withAgent({ scopes: [scope] }), add(AGENT, 'x')).ok).toBe(true)
  })
  it('accepts a vote and an action within their scopes', () => {
    const l = foldAll(withAgent({ scopes: ['idea', 'vote', 'action'], maxIdeas: 5 }), [add(AGENT, 'x')])
    const id = Object.keys(l.board.notes)[0]!
    expect(foldEvent(l, cmd(AGENT, { t: 'action.add', text: 'fix the flaky tests', owner: 'team' })).ok).toBe(true)
    const voted = foldEvent(l, cmd(AGENT, { t: 'vote.toggle', id }))
    expect(voted.ok ? 'ok' : voted.reason).not.toBe('agent-scope')
  })
})

describe('the scope each command needs', () => {
  const id = 'n1'
  const cases: [Command, readonly string[]][] = [
    [{ t: 'note.add', columnId: 'c', text: 'x' }, ['idea', 'feedback']],
    [{ t: 'note.addMany', items: [{ columnId: 'c', text: 'x' }] }, ['idea', 'feedback']],
    [{ t: 'note.edit', id, text: 'x' }, ['idea', 'feedback']],
    [{ t: 'note.delete', id }, ['idea', 'feedback']],
    [{ t: 'vote.toggle', id }, ['vote']],
    [{ t: 'vote.add', kind: 'note', id }, ['vote']],
    [{ t: 'vote.remove', kind: 'note', id }, ['vote']],
    [{ t: 'vote.up', kind: 'note', id }, ['vote']],
    [{ t: 'vote.down', kind: 'note', id }, ['vote']],
    [{ t: 'vote.clear', kind: 'note', id }, ['vote']],
    [{ t: 'action.add', text: 'x', owner: 'o' }, ['action']],
    [{ t: 'action.update', id, text: 'x' }, ['action']],
  ]
  const reason = (scopes: AgentInviteBody['scopes'], c: Command): string => {
    const out = foldEvent(withAgent({ scopes, maxIdeas: 5 }), cmd(AGENT, c))
    return out.ok ? 'ok' : out.reason
  }
  it.each(cases)('%j is allowed by exactly its scopes', (c, allowed) => {
    for (const scope of ['read', 'idea', 'feedback', 'vote', 'action'] as const) {
      if (allowed.includes(scope)) expect(reason([scope], c)).not.toBe('agent-scope')
      else expect(reason([scope], c)).toBe('agent-scope')
    }
  })
})

describe('agent revocation', () => {
  it('ignores the later events of a revoked agent, keeps the earlier ones', () => {
    const l = foldAll(withAgent(), [add(AGENT, 'before'), ev(FAC, { t: 'agent.revoke', key: AGENT })])
    expect(l.agents?.[AGENT]?.revoked).toBe(true)
    const out = foldEvent(l, add(AGENT, 'after'))
    expect(out).toMatchObject({ ok: false, reason: 'agent-revoked' })
    expect(noteCount(out.ledger)).toBe(1)
  })
  it('is a no-op to revoke twice and ignored for an unknown key or from a participant', () => {
    const l = foldAll(withAgent(), [ev(FAC, { t: 'agent.revoke', key: AGENT })])
    expect(foldEvent(l, ev(FAC, { t: 'agent.revoke', key: AGENT })).ok).toBe(true)
    expect(foldEvent(base(), ev(FAC, { t: 'agent.revoke', key: AGENT }))).toMatchObject({
      ok: false,
      reason: 'not-found',
    })
    expect(foldEvent(withAgent(), ev(ALICE, { t: 'agent.revoke', key: AGENT }))).toMatchObject({
      ok: false,
      reason: 'not-facilitator',
    })
    expect(foldEvent(withAgent(), ev(FAC, { t: 'agent.revoke', key: 'short' }))).toMatchObject({
      ok: false,
      reason: 'invalid',
    })
  })
  it('is signed by a co-facilitator too', () => {
    const l = foldAll(withAgent(), [
      ev(FAC, { t: 'role.delegate', key: CO }),
      ev(CO, { t: 'agent.revoke', key: AGENT }),
    ])
    expect(l.agents?.[AGENT]?.revoked).toBe(true)
  })
  it('reaches the same state on every replica', () => {
    const events = [
      ev(FAC, invite()),
      add(AGENT, 'a'),
      add(AGENT, 'b'),
      add(AGENT, 'c'),
      ev(FAC, { t: 'agent.revoke', key: AGENT }),
    ]
    expect(foldAll(base(), events)).toEqual(foldAll(base(), events))
    expect(foldAll(base(), events).agents?.[AGENT]).toMatchObject({ used: 2, revoked: true })
  })
})
