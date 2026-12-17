import { describe, expect, it } from 'vitest'
import {
  buildSnapshot,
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
const AGENT = key('g')
const ALICE = key('a')
const OTHER = key('h')
const CO = key('c')

let seq = 0
const T0 = 1_000_000
const ev = (author: string, body: EventBody, at = T0 + ++seq): VerifiedEvent => ({
  id: `01J${String(++seq).padStart(23, '0')}`,
  at,
  author,
  body,
})
const cmd = (author: string, c: Command, at?: number) =>
  ev(author, { t: 'cmd', cmd: c, name: null, showName: false }, at)

const start = foldAll(emptyLedger(roomId), [
  ev(FAC, { t: 'genesis', roomId, facilitatorKey: FAC }),
  cmd(FAC, { t: 'board.init', templateId: 'start-stop-continue', themeId: 'classic' }),
  ev(FAC, { t: 'agent.invite', key: AGENT, name: 'CI bot', scopes: ['idea', 'vote'], maxIdeas: 9, exp: T0 + 60_000 }),
])
const col = start.board.columns[0]!.id
const add = (author: string, text: string, at?: number) => cmd(author, { t: 'note.add', columnId: col, text }, at)
const ids = (l: Ledger) => Object.keys(l.board.notes)
const withIdea = () => foldAll(start, [add(AGENT, 'flaky tests')])
const idea = (l: Ledger) => l.board.notes[ids(l)[0]!]!
const seen = (l: Ledger, cid: string, moderator = false) => buildSnapshot(l.board, { cid, moderator }, [], T0).notes
const reason = (l: Ledger, e: VerifiedEvent) => {
  const out = foldEvent(l, e)
  return out.ok ? 'ok' : out.reason
}

describe('an invited agent idea waits for a facilitator', () => {
  it('is pending, an idea of a person or of a declared agent is not', () => {
    expect(idea(withIdea()).pending).toBe(true)
    expect(idea(foldAll(start, [add(ALICE, 'x')]))).not.toHaveProperty('pending')
    const declared = foldAll(start, [ev(OTHER, { t: 'participant.kind', kind: 'agent' }), add(OTHER, 'x')])
    expect(idea(declared)).not.toHaveProperty('pending')
  })
  it('is sent to the facilitators and to its author only', () => {
    const l = withIdea()
    expect(seen(l, ALICE)).toEqual([])
    expect(seen(l, AGENT)[0]).toMatchObject({ pending: true, agent: true })
    expect(seen(l, FAC, true)[0]).toMatchObject({ pending: true })
  })
  it('is shown to everyone once approved', () => {
    const l = withIdea()
    const approved = foldAll(l, [cmd(FAC, { t: 'note.approve', id: ids(l)[0]! })])
    expect(seen(approved, ALICE)[0]).toMatchObject({ text: 'flaky tests', agent: true })
    expect(seen(approved, ALICE)[0]).not.toHaveProperty('pending')
  })
  it('is approved by a facilitator only', () => {
    const l = withIdea()
    expect(reason(l, cmd(ALICE, { t: 'note.approve', id: ids(l)[0]! }))).toBe('not-facilitator')
    expect(reason(l, cmd(AGENT, { t: 'note.approve', id: ids(l)[0]! }))).toBe('agent-scope')
    expect(reason(l, cmd(FAC, { t: 'note.approve', id: 'nope' }))).toBe('not-found')
  })
  it('is not approved by a participant on a board everyone facilitates', () => {
    const l = foldAll(withIdea(), [cmd(FAC, { t: 'settings.update', openFacilitation: true })])
    expect(reason(l, cmd(ALICE, { t: 'note.approve', id: ids(l)[0]! }))).toBe('not-facilitator')
  })
  it('goes back to pending when the agent rewrites it, not when a facilitator does', () => {
    const l = withIdea()
    const id = ids(l)[0]!
    const approved = foldAll(l, [cmd(FAC, { t: 'note.approve', id })])
    expect(foldAll(approved, [cmd(AGENT, { t: 'note.edit', id, text: 'other' })]).board.notes[id]?.pending).toBe(true)
    expect(foldAll(approved, [cmd(FAC, { t: 'note.edit', id, text: 'other' })]).board.notes[id]).not.toHaveProperty(
      'pending',
    )
  })
  it('is approved once, a second approval changes nothing', () => {
    const l = withIdea()
    const once = foldAll(l, [cmd(FAC, { t: 'note.approve', id: ids(l)[0]! })])
    expect(foldAll(once, [cmd(FAC, { t: 'note.approve', id: ids(l)[0]! })]).board).toEqual(once.board)
  })
  it('can be thrown away by a facilitator', () => {
    const l = withIdea()
    expect(ids(foldAll(l, [cmd(FAC, { t: 'note.delete', id: ids(l)[0]! })]))).toEqual([])
  })
  it('is not grouped while it waits, either way round', () => {
    const l = foldAll(withIdea(), [add(ALICE, 'x')])
    const [a, b] = ids(l) as [string, string]
    expect(reason(l, cmd(ALICE, { t: 'note.group', id: a, ontoId: b }))).toBe('forbidden')
    expect(reason(l, cmd(ALICE, { t: 'note.group', id: b, ontoId: a }))).toBe('forbidden')
  })
})

describe('votes on agent ideas', () => {
  const approved = () => {
    const l = withIdea()
    return foldAll(l, [cmd(FAC, { t: 'note.approve', id: ids(l)[0]! })])
  }
  const vote = (l: Ledger) => cmd(ALICE, { t: 'vote.add', kind: 'note', id: ids(l)[0]! })
  const allow = (l: Ledger) => foldAll(l, [cmd(FAC, { t: 'settings.update', agentVotes: true })])

  it('are refused unless the facilitator allows them', () => {
    const refused = approved()
    expect(reason(refused, vote(refused))).toBe('not-votable')
    const l = allow(refused)
    expect(l.board.settings.agentVotes).toBe(true)
    expect(reason(l, vote(l))).toBe('ok')
    expect(foldAll(l, [cmd(FAC, { t: 'settings.update', agentVotes: false })]).board.settings.agentVotes).toBe(false)
  })
  it('keep the choice when another setting changes', () => {
    const l = foldAll(allow(start), [cmd(FAC, { t: 'settings.update', title: 't' })])
    expect(l.board.settings.agentVotes).toBe(true)
    expect(start.board.settings).not.toHaveProperty('agentVotes')
  })
  it('are refused while the idea waits, even when allowed', () => {
    const l = allow(withIdea())
    expect(reason(l, vote(l))).toBe('not-votable')
  })
})

describe('extending a session', () => {
  it('finds no agent when the board never invited one', () => {
    const bare = foldAll(emptyLedger(roomId), [ev(FAC, { t: 'genesis', roomId, facilitatorKey: FAC })])
    expect(reason(bare, ev(FAC, { t: 'agent.extend', key: AGENT, exp: T0 + 90_000 }))).toBe('not-found')
  })
  const extend = (author: string, exp: number, at?: number) => ev(author, { t: 'agent.extend', key: AGENT, exp }, at)

  it('gives a running or expired session a new end', () => {
    const l = foldAll(start, [extend(FAC, T0 + 120_000, T0 + 70_000)])
    expect(l.agents?.[AGENT]).toMatchObject({ exp: T0 + 120_000, name: 'CI bot', used: 0 })
    expect(reason(l, add(AGENT, 'x', T0 + 90_000))).toBe('ok')
  })
  it('needs a facilitator, a known agent, a later end and a session that was not stopped', () => {
    expect(reason(start, extend(ALICE, T0 + 90_000))).toBe('not-facilitator')
    expect(reason(foldAll(start, [ev(FAC, { t: 'role.delegate', key: CO })]), extend(CO, T0 + 90_000))).toBe('ok')
    expect(reason(start, ev(FAC, { t: 'agent.extend', key: OTHER, exp: T0 + 90_000 }))).toBe('not-found')
    expect(reason(start, extend(FAC, T0 + 500, T0 + 500))).toBe('invalid')
    expect(reason(start, extend(FAC, Number.POSITIVE_INFINITY))).toBe('invalid')
    expect(reason(foldAll(start, [ev(FAC, { t: 'agent.revoke', key: AGENT })]), extend(FAC, T0 + 90_000))).toBe(
      'agent-revoked',
    )
  })
})
