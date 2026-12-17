import type { Command, Snapshot } from '@retroboard/domain'
import { buildSnapshot } from '@retroboard/domain'
import { alice, harness } from '@retroboard/testkit'
import { describe, expect, it } from 'vitest'
import { type BoardChannel, createBoardCommands } from '../src'

function setup(opts: { online?: boolean } = {}) {
  const h = harness()
  const sent: Command[] = []
  const channel: BoardChannel = {
    connect() {},
    updateIdentity() {},
    close() {},
    send(cmd) {
      if (opts.online === false) return false
      sent.push(cmd)
      h.run(cmd)
      return true
    },
  }
  const view = (): Snapshot => buildSnapshot(h.state, { cid: alice.cid }, [], h.now)
  const commands = createBoardCommands({ channel: () => channel, view })
  const col = h.state.columns[0]!.id
  return { h, sent, commands, col, view }
}

describe('board use cases', () => {
  it('publishes drafts in protocol-sized batches, keeping order', () => {
    const { commands, sent, col, view } = setup()
    const items = Array.from({ length: 65 }, (_, i) => ({ columnId: col, text: `idea ${i}` }))
    expect(commands.publish(items)).toEqual({ ok: true })
    expect(sent.map((c) => (c.t === 'note.addMany' ? c.items.length : 0))).toEqual([30, 30, 5])
    const first = sent[0]!
    expect(first.t === 'note.addMany' && first.items.map((i) => i.text).slice(0, 2)).toEqual(['idea 0', 'idea 1'])
    expect(view().notes).toHaveLength(65)
  })

  it('refuses writes on a locked board without sending', () => {
    const { commands, sent, col } = setup()
    commands.updateSettings({ locked: true })
    sent.length = 0
    expect(commands.publish([{ columnId: col, text: 'x' }])).toEqual({ ok: false, error: 'locked' })
    expect(commands.toggleVote('any')).toEqual({ ok: false, error: 'locked' })
    expect(sent).toHaveLength(0)
  })

  it('stops voting at the limit but always allows removing a vote', () => {
    const { commands, col, view } = setup()
    commands.publish([1, 2, 3, 4].map((i) => ({ columnId: col, text: `n${i}` })))
    const ids = view().notes.map((n) => n.id)
    for (const id of ids.slice(0, 3)) expect(commands.toggleVote(id).ok).toBe(true)
    expect(commands.toggleVote(ids[3]!)).toEqual({ ok: false, error: 'vote-limit' })
    expect(commands.toggleVote(ids[0]!).ok).toBe(true)
    expect(view().votesLeft).toBe(1)
  })

  it('keeps at least one column and at most the column limit', () => {
    const { commands, view } = setup()
    const cols = view().columns.map((c) => c.id)
    for (const id of cols.slice(1)) expect(commands.deleteColumn(id).ok).toBe(true)
    expect(commands.deleteColumn(cols[0]!)).toEqual({ ok: false, error: 'last-column' })
    for (let i = view().columns.length; i < 8; i++) commands.addColumn({ title: `c${i}` })
    expect(commands.addColumn({ title: 'one too many' })).toEqual({ ok: false, error: 'limit-reached' })
  })

  it('reports offline when the channel cannot send', () => {
    const { commands } = setup({ online: false })
    expect(commands.addAction('Fix CI', 'Bob')).toEqual({ ok: false, error: 'offline' })
  })

  it('ignores grouping a note onto itself', () => {
    const { commands, sent } = setup()
    expect(commands.groupNotes('a', 'a')).toEqual({ ok: true })
    expect(sent).toHaveLength(0)
  })
})

describe('vote use cases check what the participant can know', () => {
  const base = {
    settings: { locked: false, votingClosed: false, maxVotesPerItem: 1 },
    notes: [
      { id: 'n1', votable: true, myVotes: 1 },
      { id: 'inner', votable: false, myVotes: 0 },
    ],
    groups: [{ id: 'g1', votable: true, myVotes: 0 }],
    votesLeft: 2,
  }
  const make = (patch: Record<string, unknown> = {}) => {
    const sent: unknown[] = []
    const view = { ...base, ...patch, settings: { ...base.settings, ...(patch.settings as object) } }
    const commands = createBoardCommands({
      channel: () => ({ connect() {}, updateIdentity() {}, close() {}, send: (c) => (sent.push(c), true) }),
      view: () => view as never,
    })
    return { sent, commands }
  }

  it('up and down choices: checks what is known locally, sends the right command', () => {
    const { sent, commands } = make()
    expect(commands.setChoice('note', 'ghost', 'up')).toEqual({ ok: false, error: 'not-found' })
    expect(commands.setChoice('note', 'inner', 'down')).toEqual({ ok: false, error: 'not-votable' })
    expect(make({ settings: { votingClosed: true } }).commands.setChoice('note', 'n1', 'up')).toEqual({
      ok: false,
      error: 'voting-closed',
    })
    expect(make({ settings: { locked: true } }).commands.setChoice('note', 'n1', 'up')).toEqual({
      ok: false,
      error: 'locked',
    })
    expect(commands.setChoice('cluster', 'n1', 'up')).toEqual({ ok: false, error: 'not-found' })
    expect(commands.setChoice('note', 'g1', 'up')).toEqual({ ok: false, error: 'not-found' })
    expect(sent).toEqual([])
    expect(commands.setChoice('note', 'n1', 'up')).toEqual({ ok: true })
    expect(commands.setChoice('cluster', 'g1', 'down')).toEqual({ ok: true })
    // Taking a choice back is allowed even on an idea that is no longer votable.
    expect(commands.setChoice('note', 'inner', null)).toEqual({ ok: true })
    expect(sent).toEqual([
      { t: 'vote.up', kind: 'note', id: 'n1' },
      { t: 'vote.down', kind: 'cluster', id: 'g1' },
      { t: 'vote.clear', kind: 'note', id: 'inner' },
    ])
    // Without a view yet, the room decides.
    const blind: unknown[] = []
    const noView = createBoardCommands({
      channel: () => ({ connect() {}, updateIdentity() {}, close() {}, send: (c) => (blind.push(c), true) }),
      view: () => null,
    })
    expect(noView.setChoice('note', 'x', 'up')).toEqual({ ok: true })
    expect(blind).toEqual([{ t: 'vote.up', kind: 'note', id: 'x' }])
  })

  it('refuses unknown, unvotable, capped items and closed or locked boards before sending', () => {
    const { sent, commands } = make()
    expect(commands.addVote('note', 'ghost')).toEqual({ ok: false, error: 'not-found' })
    expect(commands.addVote('note', 'inner')).toEqual({ ok: false, error: 'not-votable' })
    expect(commands.addVote('note', 'n1')).toEqual({ ok: false, error: 'item-limit' })
    expect(make({ votesLeft: 0 }).commands.addVote('cluster', 'g1')).toEqual({ ok: false, error: 'vote-limit' })
    expect(make({ settings: { votingClosed: true } }).commands.addVote('cluster', 'g1')).toEqual({
      ok: false,
      error: 'voting-closed',
    })
    expect(make({ settings: { votingClosed: true } }).commands.removeVote('note', 'n1')).toEqual({
      ok: false,
      error: 'voting-closed',
    })
    expect(make({ settings: { locked: true } }).commands.removeVote('note', 'n1')).toEqual({
      ok: false,
      error: 'locked',
    })
    expect(sent).toEqual([])
    expect(commands.toggleVote('n1')).toEqual({ ok: true })
    expect(sent).toEqual([{ t: 'vote.remove', kind: 'note', id: 'n1' }])
  })
})

describe('rewind', () => {
  const plan = (commands: Command[], extra: Partial<{ skipped: number; tooMany: boolean }> = {}) => ({
    commands,
    skipped: 0,
    tooMany: false,
    ...extra,
  })
  function withPlan(p: ReturnType<typeof plan> | null | undefined) {
    const sent: Command[] = []
    const channel: BoardChannel = {
      connect() {},
      updateIdentity() {},
      close() {},
      send(cmd) {
        sent.push(cmd)
        return true
      },
      history: () => [{ id: 'e1', at: 1, key: 'k', by: null, kind: 'move', text: 'idea', columnId: 'c' }],
      ...(p === undefined ? {} : { rewindPlan: () => p }),
    }
    const state = { locked: false }
    const commands = createBoardCommands({
      channel: () => channel,
      view: () => ({ settings: state }) as unknown as Snapshot,
    })
    return { sent, commands, state }
  }

  it('lists the history of the channel, empty when it has none', () => {
    expect(withPlan(plan([])).commands.history()).toHaveLength(1)
    expect(createBoardCommands({ channel: () => null, view: () => null }).history()).toEqual([])
  })

  it('sends the plan as ordinary commands and reports what it left alone', () => {
    const { commands, sent } = withPlan(
      plan(
        [
          { t: 'note.ungroup', id: 'a' },
          { t: 'note.move', id: 'a', columnId: 'c1' },
        ],
        { skipped: 2 },
      ),
    )
    expect(commands.rewind('e1')).toEqual({ result: { ok: true }, sent: 2, skipped: 2 })
    expect(sent.map((c) => c.t)).toEqual(['note.ungroup', 'note.move'])
  })

  it('sends nothing for an unknown entry, a plan that is too long, a locked board or a channel without history', () => {
    expect(withPlan(null).commands.rewind('x')).toMatchObject({ result: { ok: false, error: 'not-found' }, sent: 0 })
    const long = withPlan(plan([{ t: 'note.ungroup', id: 'a' }], { tooMany: true }))
    expect(long.commands.rewind('e1')).toMatchObject({ result: { ok: false, error: 'limit-reached' }, sent: 0 })
    const locked = withPlan(plan([{ t: 'note.ungroup', id: 'a' }]))
    locked.state.locked = true
    expect(locked.commands.rewind('e1')).toMatchObject({ result: { ok: false, error: 'locked' }, sent: 0 })
    expect(withPlan(undefined).commands.rewind('e1')).toMatchObject({ result: { ok: false, error: 'offline' } })
    expect([...long.sent, ...locked.sent]).toEqual([])
  })

  it('forgets my own undo and redo steps, which no longer match the board, and says so', () => {
    const { h, commands, col, view } = setup()
    const depth: Array<[number, number]> = []
    const channel = {
      connect() {},
      updateIdentity() {},
      close() {},
      send: (cmd: Command) => {
        h.run(cmd)
        return true
      },
      rewindPlan: () => plan([]),
    } as BoardChannel
    const tracking = createBoardCommands({ channel: () => channel, view, onHistory: (n, r) => depth.push([n, r]) })
    tracking.publish([{ columnId: col, text: 'a' }])
    tracking.recolorNote(view().notes[0]!.id, 3)
    tracking.recolorNote(view().notes[0]!.id, 4)
    expect(tracking.undo()).not.toBeNull()
    expect(tracking.canUndo()).toBe(true)
    expect(tracking.canRedo()).toBe(true)
    depth.length = 0
    expect(tracking.rewind('e1')).toEqual({ result: { ok: true }, sent: 0, skipped: 0 })
    expect(tracking.canUndo()).toBe(false)
    expect(tracking.canRedo()).toBe(false)
    expect(depth).toEqual([[0, 0]])
    expect(commands.canUndo()).toBe(false)
  })

  it('stops at the first command the channel refuses and reports how far it got', () => {
    const sentCmds: Command[] = []
    const channel = {
      connect() {},
      updateIdentity() {},
      close() {},
      send: (cmd: Command) => {
        sentCmds.push(cmd)
        return sentCmds.length < 2
      },
      rewindPlan: () =>
        plan(
          [
            { t: 'note.ungroup', id: 'a' },
            { t: 'note.ungroup', id: 'b' },
            { t: 'note.ungroup', id: 'c' },
          ],
          { skipped: 4 },
        ),
    } as BoardChannel
    const commands = createBoardCommands({
      channel: () => channel,
      view: () => ({ settings: { locked: false } }) as unknown as Snapshot,
    })
    expect(commands.rewind('e1')).toEqual({ result: { ok: false, error: 'offline' }, sent: 1, skipped: 4 })
    expect(sentCmds).toHaveLength(2)
  })
})
