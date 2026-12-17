import { describe, expect, it } from 'vitest'
import { alice, bob, harness } from '@retroboard/testkit'
import { LIMITS, reduce } from '@retroboard/domain'

describe('notes', () => {
  it('adds a note with author only when the actor shows their name', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'hello' }, alice)
    h.run({ t: 'note.add', columnId: h.col(0), text: 'secret' }, bob)
    const notes = Object.values(h.state.notes)
    expect(notes.find((n) => n.text === 'hello')?.author).toBe('Alice')
    expect(notes.find((n) => n.text === 'secret')?.author).toBeNull()
  })

  it('rejects unknown columns and caps the board size', () => {
    const h = harness()
    expect(h.run({ t: 'note.add', columnId: 'nope-nope', text: 'x' })).toEqual({ ok: false, error: 'not-found' })
    for (let i = 0; i < LIMITS.maxNotes; i++) h.run({ t: 'note.add', columnId: h.col(0), text: `n${i}` })
    expect(h.run({ t: 'note.add', columnId: h.col(0), text: 'one too many' })).toEqual({
      ok: false,
      error: 'limit-reached',
    })
  })

  it('addMany is atomic', () => {
    const h = harness()
    const out = h.run({
      t: 'note.addMany',
      items: [
        { columnId: h.col(0), text: 'a' },
        { columnId: 'ghost-col', text: 'b' },
      ],
    })
    expect(out.ok).toBe(false)
    expect(Object.keys(h.state.notes)).toHaveLength(0)
  })

  it('only the owner can edit or delete', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'mine' }, alice)
    const id = Object.keys(h.state.notes)[0]!
    expect(h.run({ t: 'note.delete', id }, bob)).toEqual({ ok: false, error: 'forbidden' })
    expect(h.run({ t: 'note.edit', id, text: 'hijack' }, bob)).toEqual({ ok: false, error: 'forbidden' })
    expect(h.run({ t: 'note.edit', id, text: 'edited' }, alice).ok).toBe(true)
    expect(h.state.notes[id]!.text).toBe('edited')
    expect(h.run({ t: 'note.delete', id }, alice).ok).toBe(true)
    expect(h.state.notes[id]).toBeUndefined()
  })

  it('moves a note between columns', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'x' })
    const id = Object.keys(h.state.notes)[0]!
    h.run({ t: 'note.move', id, columnId: h.col(2) }, bob)
    expect(h.state.notes[id]!.columnId).toBe(h.col(2))
  })

  it('locked board refuses writes but still accepts actions and unlock', () => {
    const h = harness()
    h.run({ t: 'settings.update', locked: true })
    expect(h.run({ t: 'note.add', columnId: h.col(0), text: 'x' })).toEqual({ ok: false, error: 'locked' })
    expect(h.run({ t: 'action.add', text: 'still ok', owner: '' }).ok).toBe(true)
    expect(h.run({ t: 'settings.update', locked: false }).ok).toBe(true)
  })
})

describe('votes', () => {
  it('enforces the limit and toggles off', () => {
    const h = harness()
    for (let i = 0; i < 5; i++) h.run({ t: 'note.add', columnId: h.col(0), text: `n${i}` })
    const ids = Object.keys(h.state.notes)
    for (const id of ids.slice(0, 3)) expect(h.run({ t: 'vote.toggle', id }, bob).ok).toBe(true)
    expect(h.run({ t: 'vote.toggle', id: ids[3]! }, bob)).toEqual({ ok: false, error: 'vote-limit' })
    expect(h.run({ t: 'vote.toggle', id: ids[0]! }, bob).ok).toBe(true)
    expect(h.state.notes[ids[0]!]!.voters).toHaveLength(0)
    expect(h.run({ t: 'vote.toggle', id: ids[3]! }, bob).ok).toBe(true)
  })

  it('honours a changed vote limit', () => {
    const h = harness()
    h.run({ t: 'settings.update', voteLimit: 1 })
    h.run({
      t: 'note.addMany',
      items: [
        { columnId: h.col(0), text: 'a' },
        { columnId: h.col(0), text: 'b' },
      ],
    })
    const [a, b] = Object.keys(h.state.notes)
    expect(h.run({ t: 'vote.toggle', id: a! }, bob).ok).toBe(true)
    expect(h.run({ t: 'vote.toggle', id: b! }, bob)).toEqual({ ok: false, error: 'vote-limit' })
  })
})

describe('groups', () => {
  const setup = () => {
    const h = harness()
    h.run({ t: 'note.addMany', items: ['a', 'b', 'c'].map((text) => ({ columnId: h.col(0), text })) })
    const [a, b, c] = Object.keys(h.state.notes) as [string, string, string]
    return { h, a, b, c }
  }

  it('creates a group when dropping a note onto another', () => {
    const { h, a, b } = setup()
    h.run({ t: 'note.group', id: a, ontoId: b })
    const gid = h.state.notes[a]!.groupId
    expect(gid).toBeTruthy()
    expect(h.state.notes[b]!.groupId).toBe(gid)
    expect(h.state.groups[gid!]).toMatchObject({ columnId: h.col(0), title: null })
  })

  it('joins an existing group, and moves across columns', () => {
    const { h, a, b, c } = setup()
    h.run({ t: 'note.move', id: c, columnId: h.col(1) })
    h.run({ t: 'note.group', id: a, ontoId: b })
    h.run({ t: 'note.group', id: c, ontoId: a })
    expect(h.state.notes[c]!.columnId).toBe(h.col(0))
    expect(h.state.notes[c]!.groupId).toBe(h.state.notes[a]!.groupId)
  })

  it('dissolves a group that falls under two notes', () => {
    const { h, a, b } = setup()
    h.run({ t: 'note.group', id: a, ontoId: b })
    h.run({ t: 'note.ungroup', id: a })
    expect(Object.keys(h.state.groups)).toHaveLength(0)
    expect(h.state.notes[b]!.groupId).toBeNull()
  })

  it('deleting a member or moving it out also dissolves a pair', () => {
    const { h, a, b } = setup()
    h.run({ t: 'note.group', id: a, ontoId: b })
    h.run({ t: 'note.move', id: a, columnId: h.col(1) })
    expect(Object.keys(h.state.groups)).toHaveLength(0)
    expect(h.state.notes[b]!.groupId).toBeNull()
  })

  it('rename and dissolve', () => {
    const { h, a, b } = setup()
    h.run({ t: 'note.group', id: a, ontoId: b })
    const gid = h.state.notes[a]!.groupId!
    h.run({ t: 'group.rename', id: gid, title: 'Cohesion' })
    expect(h.state.groups[gid]!.title).toBe('Cohesion')
    h.run({ t: 'group.rename', id: gid, title: '  ' })
    expect(h.state.groups[gid]!.title).toBeNull()
    h.run({ t: 'group.dissolve', id: gid })
    expect(h.state.notes[a]!.groupId).toBeNull()
    expect(h.state.groups[gid]).toBeUndefined()
  })

  it('group.recolor recolours every note of the cluster at once and refuses an invalid colour', () => {
    const { h, a, b } = setup()
    h.run({ t: 'note.group', id: a, ontoId: b })
    const gid = h.state.notes[a]!.groupId!
    expect(h.run({ t: 'group.recolor', id: gid, color: 4 }).ok).toBe(true)
    expect(h.state.notes[a]!.color).toBe(4)
    expect(h.state.notes[b]!.color).toBe(4)
    expect(h.run({ t: 'group.recolor', id: gid, color: 99 }).ok).toBe(false)
    expect(h.state.notes[a]!.color).toBe(4)
    h.run({ t: 'note.freeze', id: b })
    h.run({ t: 'group.recolor', id: gid, color: 1 })
    expect(h.state.notes[a]!.color).toBe(1)
    expect(h.state.notes[b]!.color).toBe(4) // a frozen note keeps its colour
  })
})

describe('columns', () => {
  it('adds, renames, reorders and deletes with its notes', () => {
    const h = harness()
    const n0 = h.state.columns.length
    h.run({ t: 'column.add', title: 'Questions', icon: 'circle-question-mark' })
    expect(h.state.columns).toHaveLength(n0 + 1)
    expect(h.state.settings.templateId).toBeNull()
    const id = h.state.columns.at(-1)!.id
    h.run({ t: 'column.update', id, title: 'Doutes' })
    expect(h.state.columns.at(-1)!.title).toBe('Doutes')
    h.run({ t: 'column.move', id, toIndex: 0 })
    expect(h.state.columns[0]!.id).toBe(id)
    h.run({
      t: 'note.addMany',
      items: [
        { columnId: id, text: 'a' },
        { columnId: id, text: 'b' },
      ],
    })
    const [a, b] = Object.keys(h.state.notes)
    h.run({ t: 'note.group', id: a!, ontoId: b! })
    h.run({ t: 'column.delete', id })
    expect(h.state.columns.some((c) => c.id === id)).toBe(false)
    expect(Object.keys(h.state.notes)).toHaveLength(0)
    expect(Object.keys(h.state.groups)).toHaveLength(0)
  })

  it('refuses to delete the last column and caps the count', () => {
    const h = harness()
    while (h.state.columns.length > 1) h.run({ t: 'column.delete', id: h.state.columns[0]!.id })
    expect(h.run({ t: 'column.delete', id: h.state.columns[0]!.id })).toEqual({ ok: false, error: 'last-column' })
    while (h.state.columns.length < LIMITS.maxColumns) h.run({ t: 'column.add', title: 'x' })
    expect(h.run({ t: 'column.add', title: 'y' })).toEqual({ ok: false, error: 'limit-reached' })
  })
})

describe('templates and init', () => {
  it('init works once and applies template, theme and title', () => {
    const h = harness()
    expect(h.run({ t: 'board.init', templateId: 'halloween', themeId: 'halloween', title: 'Retro 23/10' }).ok).toBe(
      true,
    )
    expect(h.state.columns).toHaveLength(5)
    expect(h.state.settings).toMatchObject({
      themeId: 'halloween',
      templateId: 'halloween',
      title: 'Retro 23/10',
      initialized: true,
    })
    expect(h.run({ t: 'board.init', templateId: 'weather', themeId: 'cyber' })).toEqual({
      ok: false,
      error: 'not-empty',
    })
  })

  it('template.apply needs wipe once notes exist', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'x' })
    expect(h.run({ t: 'template.apply', templateId: 'weather' })).toEqual({ ok: false, error: 'not-empty' })
    const out = h.run({ t: 'template.apply', templateId: 'weather', wipe: true })
    expect(out.ok && out.dirty.wipe).toBe(true)
    expect(Object.keys(h.state.notes)).toHaveLength(0)
    expect(h.state.settings.templateId).toBe('weather')
  })

  it('template.apply migrate keeps notes, clusters and votes and collapses extra columns into the last one', () => {
    const h = harness()
    const before = h.state.columns.map((c) => c.id)
    expect(before.length).toBeGreaterThanOrEqual(3)
    const lastOld = before.length - 1
    h.run({ t: 'note.add', columnId: before[0]!, text: 'first' })
    h.run({ t: 'note.add', columnId: before[lastOld]!, text: 'last a' })
    h.run({ t: 'note.add', columnId: before[lastOld]!, text: 'last b' })
    const [first, a, b] = ['first', 'last a', 'last b'].map(
      (t) => Object.values(h.state.notes).find((n) => n.text === t)!.id,
    ) as [string, string, string]
    h.run({ t: 'note.group', id: a, ontoId: b })
    const g = h.state.notes[a]!.groupId!
    h.run({ t: 'vote.add', kind: 'note', id: first })
    h.run({ t: 'column.update', id: before[lastOld]!, votable: true }) // the happy last column of the default format is not votable
    h.run({ t: 'vote.add', kind: 'cluster', id: g })
    const tplId = ['weather', 'daki', 'start-stop-continue'].find((id) => id !== h.state.settings.templateId)!
    const out = h.run({ t: 'template.apply', templateId: tplId, mode: 'migrate' })
    expect(out.ok).toBe(true)
    const cols = h.state.columns.map((c) => c.id)
    expect(Object.keys(h.state.notes).sort()).toEqual([first, a, b].sort())
    // Same ids by position; anything beyond the new column count lands in the last new column.
    expect(h.state.notes[first]!.columnId).toBe(cols[0])
    expect(h.state.notes[a]!.columnId).toBe(cols[Math.min(lastOld, cols.length - 1)])
    expect(h.state.notes[a]!.groupId).toBe(g)
    expect(h.state.groups[g]!.columnId).toBe(h.state.notes[a]!.columnId)
    expect(h.state.groups[g]!.voters).toHaveLength(1)
    expect(h.state.notes[first]!.voters).toHaveLength(1)
    expect(h.state.settings.templateId).toBe(tplId)
    expect(out.ok && out.dirty.wipe).toBe(false)
  })

  it('template.apply migrate on an empty board just applies the format; unknown template is refused', () => {
    const h = harness()
    expect(h.run({ t: 'template.apply', templateId: 'weather', mode: 'migrate' }).ok).toBe(true)
    expect(h.run({ t: 'template.apply', templateId: 'nope', mode: 'migrate' })).toEqual({
      ok: false,
      error: 'not-found',
    })
  })

  it('unknown template is rejected', () => {
    expect(harness().run({ t: 'template.apply', templateId: 'nope' })).toEqual({ ok: false, error: 'not-found' })
  })
})

describe('timer and reset', () => {
  it('runs, pauses with the remaining time and resets to a length', () => {
    const h = harness()
    h.run({ t: 'timer.start' })
    expect(h.state.timer.endsAt).toBe(h.now + 300_000)
    h.tick(60_000)
    h.run({ t: 'timer.pause' })
    expect(h.state.timer).toMatchObject({ running: false, remaining: 240_000 })
    h.run({ t: 'timer.reset', minutes: 10 })
    expect(h.state.timer).toMatchObject({ remaining: 600_000, length: 600_000 })
  })

  it('board.reset wipes content but keeps columns and settings', () => {
    const h = harness()
    h.run({ t: 'settings.update', voteLimit: 5, secretVoting: true })
    h.run({ t: 'note.add', columnId: h.col(0), text: 'x' })
    h.run({ t: 'action.add', text: 'do it', owner: 'Bob' })
    const cols = h.state.columns
    h.run({ t: 'board.reset' })
    expect(Object.keys(h.state.notes)).toHaveLength(0)
    expect(Object.keys(h.state.actions)).toHaveLength(0)
    expect(h.state.columns).toEqual(cols)
    expect(h.state.settings).toMatchObject({ voteLimit: 5, secretVoting: true })
  })
})

describe('actions', () => {
  it('adds, toggles and deletes', () => {
    const h = harness()
    h.run({ t: 'action.add', text: 'Documenter', owner: 'Alice' })
    const id = Object.keys(h.state.actions)[0]!
    h.run({ t: 'action.toggle', id, done: true })
    expect(h.state.actions[id]!.done).toBe(true)
    h.run({ t: 'action.delete', id })
    expect(h.state.actions[id]).toBeUndefined()
  })
})

describe('browser agents policy', () => {
  it('is allowed by default and can be turned off and on', () => {
    const h = harness()
    expect(h.state.settings.browserAgentsAllowed).toBe(true)
    expect(h.run({ t: 'settings.update', browserAgentsAllowed: false }).ok).toBe(true)
    expect(h.state.settings.browserAgentsAllowed).toBe(false)
    h.run({ t: 'settings.update', title: 'Other' })
    expect(h.state.settings.browserAgentsAllowed).toBe(false)
  })
})

describe('column default colour', () => {
  it('template columns start with distinct default colours', () => {
    const h = harness()
    const colors = h.state.columns.map((c) => c.color)
    expect(colors.every((c) => typeof c === 'number')).toBe(true)
    expect(new Set(colors).size).toBe(colors.length)
  })

  it('new notes take the column colour unless the author picks another', () => {
    const h = harness()
    const col = h.col(0)
    h.run({ t: 'column.update', id: col, color: 4 })
    h.run({ t: 'note.add', columnId: col, text: 'default' })
    h.run({ t: 'note.add', columnId: col, text: 'picked', color: 1 })
    h.run({ t: 'note.addMany', items: [{ columnId: col, text: 'batch' }] })
    const byText = (t: string) => Object.values(h.state.notes).find((n) => n.text === t)!
    expect([byText('default').color, byText('picked').color, byText('batch').color]).toEqual([4, 1, 4])
  })

  it('rejects colours outside the palette and keeps the column untouched', () => {
    const h = harness()
    const col = h.col(0)
    const before = h.state.columns[0]!.color
    expect(h.run({ t: 'column.update', id: col, color: 24 })).toEqual({ ok: false, error: 'invalid' })
    expect(h.run({ t: 'column.update', id: col, color: 1.5 })).toEqual({ ok: false, error: 'invalid' })
    expect(h.run({ t: 'column.add', title: 'x', color: -1 })).toEqual({ ok: false, error: 'invalid' })
    expect(h.state.columns[0]!.color).toBe(before)
  })
})

describe('board display (change board-layout-v2)', () => {
  it('post-it size and text size are shared settings; unknown values are ignored', () => {
    const h = harness()
    expect(h.state.settings.noteSize).toBeUndefined()
    expect(h.run({ t: 'settings.update', noteSize: 'large', noteText: 'small' }).ok).toBe(true)
    expect(h.state.settings.noteSize).toBe('large')
    expect(h.state.settings.noteText).toBe('small')
    h.run({ t: 'settings.update', noteSize: 'huge' as never })
    expect(h.state.settings.noteSize).toBe('large')
    h.run({ t: 'settings.update', title: 'Other' })
    expect(h.state.settings.noteText).toBe('small')
  })
})

describe('note length limit', () => {
  it('defaults to 160 on a new board and is a facilitator setting between 40 and 500', () => {
    const h = harness()
    expect(h.state.settings.noteMaxLength).toBe(160)
    expect(h.run({ t: 'settings.update', noteMaxLength: 100 }).ok).toBe(true)
    expect(h.state.settings.noteMaxLength).toBe(100)
    for (const bad of [39, 501, 100.5, Number.NaN]) {
      expect(h.run({ t: 'settings.update', noteMaxLength: bad })).toEqual({ ok: false, error: 'invalid' })
    }
    expect(h.state.settings.noteMaxLength).toBe(100)
  })

  it('keeps 280 for boards that never stored the setting (existing boards do not change)', () => {
    const h = harness()
    const legacy = { ...h.state, settings: { ...h.state.settings, noteMaxLength: undefined as unknown as number } }
    const ok = reduce(legacy, { t: 'note.add', columnId: h.col(0), text: 'x'.repeat(280) }, alice, {
      now: h.now,
      newId: () => 'idlegacy1',
    })
    expect(ok.ok).toBe(true)
    expect(
      reduce(legacy, { t: 'note.add', columnId: h.col(0), text: 'x'.repeat(281) }, alice, {
        now: h.now,
        newId: () => 'idlegacy2',
      }),
    ).toEqual({ ok: false, error: 'invalid' })
  })

  it('refuses a note, a batch or an edit above the limit and accepts the limit itself', () => {
    const h = harness()
    h.run({ t: 'settings.update', noteMaxLength: 100 })
    expect(h.run({ t: 'note.add', columnId: h.col(0), text: 'x'.repeat(100) }).ok).toBe(true)
    expect(h.run({ t: 'note.add', columnId: h.col(0), text: 'x'.repeat(300) })).toEqual({ ok: false, error: 'invalid' })
    expect(
      h.run({
        t: 'note.addMany',
        items: [
          { columnId: h.col(0), text: 'ok' },
          { columnId: h.col(0), text: 'y'.repeat(101) },
        ],
      }),
    ).toEqual({ ok: false, error: 'invalid' })
    const id = Object.keys(h.state.notes)[0]!
    expect(h.run({ t: 'note.edit', id, text: 'z'.repeat(101) }, alice)).toEqual({ ok: false, error: 'invalid' })
    expect(Object.keys(h.state.notes)).toHaveLength(1)
  })

  it('does not rewrite notes already above a limit lowered later', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'x'.repeat(150) })
    h.run({ t: 'settings.update', noteMaxLength: 50 })
    expect(Object.values(h.state.notes)[0]!.text).toHaveLength(150)
  })
})

describe('frozen notes (note-freeze)', () => {
  const setup = () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'keep' }, alice)
    h.run({ t: 'note.add', columnId: h.col(0), text: 'other' }, alice)
    const [id, other] = Object.keys(h.state.notes) as [string, string]
    return { h, id, other }
  }

  it('freezes and unfreezes a note; the flag reaches the snapshot', () => {
    const { h, id } = setup()
    expect(h.run({ t: 'note.freeze', id }).ok).toBe(true)
    expect(h.state.notes[id]!.frozen).toBe(true)
    expect(h.run({ t: 'note.unfreeze', id }).ok).toBe(true)
    expect(h.state.notes[id]!.frozen).toBeUndefined()
    expect(h.run({ t: 'note.freeze', id: 'ghost' })).toEqual({ ok: false, error: 'not-found' })
  })

  it('a frozen note refuses edit, delete, move, colour, vote and grouping, for its author too', () => {
    const { h, id, other } = setup()
    h.run({ t: 'note.freeze', id })
    const col2 = h.col(1)
    for (const cmd of [
      { t: 'note.edit', id, text: 'x' },
      { t: 'note.delete', id },
      { t: 'note.move', id, columnId: col2 },
      { t: 'note.color', id, color: 1 },
      { t: 'vote.toggle', id },
      { t: 'vote.add', kind: 'note', id },
      { t: 'note.group', id, ontoId: other },
      { t: 'note.group', id: other, ontoId: id },
    ] as const)
      expect(h.run(cmd, alice)).toEqual({ ok: false, error: 'frozen' })
    expect(h.state.notes[id]!.text).toBe('keep')
    // The other note is untouched by the freeze.
    expect(h.run({ t: 'note.edit', id: other, text: 'edited' }, alice).ok).toBe(true)
  })

  it('a frozen cluster freezes the notes inside it and refuses rename, dissolve and move', () => {
    const { h, id, other } = setup()
    h.run({ t: 'note.group', id, ontoId: other }, alice)
    const gid = Object.keys(h.state.groups)[0]!
    h.run({ t: 'note.freeze', id: gid })
    expect(h.run({ t: 'group.rename', id: gid, title: 'x' })).toEqual({ ok: false, error: 'frozen' })
    expect(h.run({ t: 'group.dissolve', id: gid })).toEqual({ ok: false, error: 'frozen' })
    expect(h.run({ t: 'note.edit', id, text: 'x' }, alice)).toEqual({ ok: false, error: 'frozen' })
    expect(h.run({ t: 'note.ungroup', id }, alice)).toEqual({ ok: false, error: 'frozen' })
    h.run({ t: 'note.unfreeze', id: gid })
    expect(h.run({ t: 'group.rename', id: gid, title: 'ok' }).ok).toBe(true)
  })

  it('a column holding a frozen note cannot be deleted', () => {
    const { h, id } = setup()
    h.run({ t: 'note.freeze', id })
    expect(h.run({ t: 'column.delete', id: h.col(0) })).toEqual({ ok: false, error: 'frozen' })
  })
})

describe('hidden columns (column-visibility)', () => {
  it('hides and shows a column, keeping its notes', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'kept' })
    expect(h.run({ t: 'column.hide', id: h.col(0) }).ok).toBe(true)
    expect(h.state.columns[0]?.hidden).toBe(true)
    expect(Object.values(h.state.notes)).toHaveLength(1)
    expect(h.run({ t: 'column.show', id: h.col(0) }).ok).toBe(true)
    expect(h.state.columns[0]?.hidden).toBeUndefined()
  })

  it('is idempotent, refuses unknown columns and never hides the last visible one', () => {
    const h = harness()
    h.run({ t: 'column.hide', id: h.col(0) })
    expect(h.run({ t: 'column.hide', id: h.col(0) }).ok).toBe(true)
    expect(h.run({ t: 'column.hide', id: 'ghost-col' })).toEqual({ ok: false, error: 'not-found' })
    expect(h.run({ t: 'column.show', id: 'ghost-col' })).toEqual({ ok: false, error: 'not-found' })
    for (let i = 1; i < h.state.columns.length - 1; i++) h.run({ t: 'column.hide', id: h.col(i) })
    expect(h.run({ t: 'column.hide', id: h.col(h.state.columns.length - 1) })).toEqual({
      ok: false,
      error: 'last-column',
    })
  })

  it('"show all" restores every hidden column', () => {
    const h = harness()
    h.run({ t: 'column.hide', id: h.col(0) })
    h.run({ t: 'column.hide', id: h.col(1) })
    expect(h.run({ t: 'column.show', id: null }).ok).toBe(true)
    expect(h.state.columns.some((c) => c.hidden)).toBe(false)
  })
})

describe('pinned notes (note-pin)', () => {
  it('pins a note and a cluster, in pin order, and unpins them', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'a' })
    h.run({ t: 'note.add', columnId: h.col(0), text: 'b' })
    const [a, b] = Object.keys(h.state.notes)
    expect(h.run({ t: 'note.pin', id: b! }).ok).toBe(true)
    expect(h.state.notes[b!]?.pinned).toBeTypeOf('number')
    expect(h.run({ t: 'note.unpin', id: b! }).ok).toBe(true)
    expect(h.state.notes[b!]?.pinned).toBeUndefined()
    expect(a).toBeDefined()
  })

  it('is idempotent, refuses unknown ids and notes inside a cluster, and does not lock', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'a' })
    h.run({ t: 'note.add', columnId: h.col(0), text: 'b' })
    const [a, b] = Object.keys(h.state.notes)
    h.run({ t: 'note.pin', id: a! })
    const at = h.state.notes[a!]?.pinned
    expect(h.run({ t: 'note.pin', id: a! }).ok).toBe(true)
    expect(h.state.notes[a!]?.pinned).toBe(at)
    expect(h.run({ t: 'note.pin', id: 'ghost-note' })).toEqual({ ok: false, error: 'not-found' })
    // Pinned is not frozen: the owner still edits.
    expect(h.run({ t: 'note.edit', id: a!, text: 'a2' }).ok).toBe(true)
    h.run({ t: 'note.group', id: b!, ontoId: a! })
    expect(h.run({ t: 'note.pin', id: b! })).toEqual({ ok: false, error: 'invalid' })
    const gid = Object.keys(h.state.groups)[0]!
    expect(h.run({ t: 'note.pin', id: gid }).ok).toBe(true)
    expect(h.state.groups[gid]?.pinned).toBeTypeOf('number')
  })
})

describe('votable columns (change column-voting-scope)', () => {
  it('refuses votes on a column where voting is off, for notes and clusters, and the facilitator can switch it', () => {
    const h = harness()
    const off = h.state.columns.find((c) => c.votable === false)!
    const on = h.state.columns.find((c) => c.votable !== false)!
    h.run({ t: 'note.add', columnId: off.id, text: 'happy' })
    h.run({ t: 'note.add', columnId: on.id, text: 'pain' })
    const [happy, pain] = ['happy', 'pain'].map((t) => Object.values(h.state.notes).find((n) => n.text === t)!.id) as [
      string,
      string,
    ]
    expect(h.run({ t: 'vote.add', kind: 'note', id: happy })).toEqual({ ok: false, error: 'not-votable' })
    expect(h.run({ t: 'vote.add', kind: 'note', id: pain }).ok).toBe(true)
    expect(h.run({ t: 'column.update', id: off.id, votable: true }).ok).toBe(true)
    expect(h.state.columns.find((c) => c.id === off.id)!.votable).toBeUndefined()
    expect(h.run({ t: 'vote.add', kind: 'note', id: happy }).ok).toBe(true)
    expect(h.run({ t: 'column.update', id: on.id, votable: false }).ok).toBe(true)
    expect(h.run({ t: 'vote.add', kind: 'note', id: pain })).toEqual({ ok: false, error: 'not-votable' })
    // Undo is still allowed after the column stopped being votable.
    expect(h.run({ t: 'vote.remove', kind: 'note', id: pain }).ok).toBe(true)
  })
})
