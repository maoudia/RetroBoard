import { describe, expect, it } from 'vitest'
import { alice, bob, harness } from '@retroboard/testkit'
import {
  buildSnapshot,
  isAgentKey,
  type Command,
  emptyLedger,
  type EventBody,
  foldAll,
  foldEvent,
  isPrivileged,
  type Ledger,
  LIMITS,
  type VerifiedEvent,
} from '../src'

const roomId = 'Ab3dEfGhIjKlMnOpQrStUv'
const key = (c: string) => c.repeat(42) + 'A'
const FAC = key('f')
const ALICE = key('a')
const BOB = key('b')

let seq = 0
const ev = (author: string, body: EventBody, at = 1_000 + ++seq): VerifiedEvent => ({
  id: `01J${String(++seq).padStart(23, '0')}`,
  at,
  author,
  body,
})
const cmd = (author: string, c: Command) => ev(author, { t: 'cmd', cmd: c, name: 'Ann', showName: true })
const started = (): Ledger =>
  foldAll(emptyLedger(roomId), [
    ev(FAC, { t: 'genesis', roomId, facilitatorKey: FAC }),
    cmd(FAC, { t: 'board.init', templateId: 'start-stop-continue', themeId: 'studio' }),
    cmd(FAC, { t: 'settings.update', openFacilitation: true }),
  ])
const kind = (author: string, k: 'human' | 'agent') => ev(author, { t: 'participant.kind', kind: k })

describe('participant kind (change agents-first-class)', () => {
  it('a board starts with no agent, and the declaration is not a privileged body', () => {
    expect(started().agentKeys ?? []).toEqual([])
    expect(isPrivileged({ t: 'participant.kind', kind: 'agent' })).toBe(false)
  })

  it('anyone declares their own session an agent, once, and can declare a human again', () => {
    const l0 = started()
    const l1 = foldEvent(l0, kind(ALICE, 'agent'))
    expect(l1.ok).toBe(true)
    expect(l1.ledger.agentKeys).toEqual([ALICE])
    expect(foldEvent(l1.ledger, kind(ALICE, 'agent')).ledger.agentKeys).toEqual([ALICE])
    expect(foldAll(l1.ledger, [kind(BOB, 'agent')]).agentKeys).toEqual([ALICE, BOB])
    expect(foldAll(l1.ledger, [kind(ALICE, 'human')]).agentKeys).toEqual([])
  })

  it('a declaration counts only for its own author, and a hidden participant is ignored', () => {
    const l = foldAll(started(), [kind(ALICE, 'agent')])
    expect(l.agentKeys).toEqual([ALICE])
    expect(l.agentKeys).not.toContain(BOB)
    const hidden = foldAll(started(), [ev(FAC, { t: 'participant.hide', key: ALICE })])
    expect(foldEvent(hidden, kind(ALICE, 'agent'))).toMatchObject({ ok: false, reason: 'hidden' })
  })

  it('is refused before a genesis and counts against the rate limit like any event', () => {
    expect(foldEvent(emptyLedger(roomId), kind(ALICE, 'agent'))).toMatchObject({ ok: false, reason: 'no-genesis' })
    let l = started()
    const at = 5_000
    for (let i = 0; i < LIMITS.foldRateMax; i++)
      l = foldEvent(l, ev(ALICE, { t: 'participant.kind', kind: i % 2 ? 'human' : 'agent' }, at)).ledger
    expect(foldEvent(l, ev(ALICE, { t: 'participant.kind', kind: 'agent' }, at))).toMatchObject({
      ok: false,
      reason: 'rate-limited',
    })
  })

  it('notes and actions written after the declaration carry the agent mark, earlier ones and other authors do not', () => {
    let l = started()
    l = foldAll(l, [cmd(ALICE, { t: 'note.add', columnId: l.board.columns[0]!.id, text: 'human idea' })])
    l = foldAll(l, [
      kind(ALICE, 'agent'),
      cmd(ALICE, { t: 'note.add', columnId: l.board.columns[0]!.id, text: 'agent idea' }),
      cmd(ALICE, { t: 'action.add', text: 'agent action', owner: '' }),
      cmd(BOB, { t: 'note.add', columnId: l.board.columns[0]!.id, text: 'bob idea' }),
      cmd(BOB, { t: 'action.add', text: 'bob action', owner: '' }),
    ])
    const by = (t: string) => Object.values(l.board.notes).find((n) => n.text === t)!
    expect(by('human idea').agent).toBeUndefined()
    expect(by('agent idea').agent).toBe(true)
    expect(by('bob idea').agent).toBeUndefined()
    const actions = Object.values(l.board.actions)
    expect(actions.find((a) => a.text === 'agent action')!.agent).toBe(true)
    expect(actions.find((a) => a.text === 'bob action')!.agent).toBeUndefined()
    // Going back to human: what comes next is not marked, what was written stays marked.
    l = foldAll(l, [
      kind(ALICE, 'human'),
      cmd(ALICE, { t: 'note.add', columnId: l.board.columns[0]!.id, text: 'human again' }),
    ])
    expect(by('agent idea').agent).toBe(true)
    expect(Object.values(l.board.notes).find((n) => n.text === 'human again')!.agent).toBeUndefined()
  })
})

describe('who counts as an agent', () => {
  it('an invited agent and a declared session do, nobody else', () => {
    let l = started()
    expect(isAgentKey(l, ALICE)).toBe(false)
    l = foldAll(l, [
      kind(ALICE, 'agent'),
      ev(FAC, { t: 'agent.invite', key: BOB, name: 'Bot', scopes: ['idea'], maxIdeas: 1, exp: 9_999_999 }),
    ])
    expect(isAgentKey(l, ALICE)).toBe(true)
    expect(isAgentKey(l, BOB)).toBe(true)
    expect(isAgentKey(l, FAC)).toBe(false)
    expect(isAgentKey(foldAll(l, [kind(ALICE, 'human')]), ALICE)).toBe(false)
  })

  it('the ideas of an invited agent carry the mark', () => {
    let l = started()
    l = foldAll(l, [
      ev(FAC, { t: 'agent.invite', key: BOB, name: 'Bot', scopes: ['idea'], maxIdeas: 2, exp: 9_999_999 }),
    ])
    l = foldAll(l, [cmd(BOB, { t: 'note.add', columnId: l.board.columns[0]!.id, text: 'from the bot' })])
    expect(Object.values(l.board.notes)[0]!.agent).toBe(true)
  })
})

describe('the agent mark reaches the snapshot', () => {
  it('shows on the idea of an agent and on nobody else', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'by hand' }, alice)
    h.run({ t: 'note.add', columnId: h.col(0), text: 'by agent' }, { ...bob, agent: true })
    const s = buildSnapshot(h.state, { cid: alice.cid }, [], h.now)
    expect(s.notes.find((n) => n.text === 'by hand')).not.toHaveProperty('agent')
    expect(s.notes.find((n) => n.text === 'by agent')).toMatchObject({ agent: true })
  })
})
