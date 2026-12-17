import { describe, expect, it } from 'vitest'
import { alice, bob, harness } from '@retroboard/testkit'
import { buildSnapshot } from '@retroboard/domain'
import { parseCommand, ROOM_ID_RE } from '@retroboard/protocol'

describe('snapshot privacy', () => {
  const build = () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'x' }, alice)
    const id = Object.keys(h.state.notes)[0]!
    h.run({ t: 'vote.toggle', id }, bob)
    return { h, id }
  }

  it('never exposes client ids', () => {
    const { h } = build()
    const json = JSON.stringify(buildSnapshot(h.state, bob, [], h.now))
    expect(json).not.toContain(alice.cid)
    expect(json).not.toContain(bob.cid)
    expect(json).not.toContain('ownerCid')
    expect(json).not.toContain('voters')
  })

  it('personalises mine / voted / votesLeft', () => {
    const { h } = build()
    const a = buildSnapshot(h.state, alice, [], h.now)
    const b = buildSnapshot(h.state, bob, [], h.now)
    expect(a.notes[0]).toMatchObject({ mine: true, voted: false, votes: 1 })
    expect(b.notes[0]).toMatchObject({ mine: false, voted: true, votes: 1 })
    expect(a.votesLeft).toBe(3)
    expect(b.votesLeft).toBe(2)
  })

  it('hides counts while secret voting is on, but keeps your own vote', () => {
    const { h } = build()
    h.run({ t: 'settings.update', secretVoting: true })
    const b = buildSnapshot(h.state, bob, [], h.now)
    expect(b.notes[0]).toMatchObject({ votes: null, voted: true })
  })

  it('reports an expired timer as stopped', () => {
    const h = harness()
    h.run({ t: 'timer.start' })
    h.tick(301_000)
    expect(buildSnapshot(h.state, alice, [], h.now).timer).toMatchObject({ running: false, remaining: 0 })
  })
})

describe('schemas', () => {
  it('trims and accepts valid commands', () => {
    expect(parseCommand({ t: 'note.add', columnId: 'abcd1234', text: '  hi  ' })).toMatchObject({ text: 'hi' })
  })

  it('accepts the board display settings and rejects unknown values (change board-layout-v2)', () => {
    for (const size of ['small', 'normal', 'large']) {
      expect(parseCommand({ t: 'settings.update', noteSize: size, noteText: size })).toMatchObject({
        noteSize: size,
        noteText: size,
      })
    }
    expect(parseCommand({ t: 'settings.update', noteSize: 'huge' })).toBeNull()
    expect(parseCommand({ t: 'settings.update', noteText: 'XL' })).toBeNull()
    expect(parseCommand({ t: 'settings.update', noteSize: 3 })).toBeNull()
    expect(parseCommand({ t: 'settings.update', title: 'Only a title' })).toEqual({
      t: 'settings.update',
      title: 'Only a title',
    })
  })

  it('accepts the optional publish announcement and keeps older commands valid (change publish-announcements)', () => {
    expect(parseCommand({ t: 'settings.update', announcePublish: true })).toEqual({
      t: 'settings.update',
      announcePublish: true,
    })
    expect(
      parseCommand({ t: 'board.init', templateId: 'start-stop-continue', themeId: 'noel', announcePublish: false }),
    ).toMatchObject({ announcePublish: false })
    expect(parseCommand({ t: 'board.init', templateId: 'start-stop-continue', themeId: 'noel' })).not.toHaveProperty(
      'announcePublish',
    )
    expect(parseCommand({ t: 'settings.update', announcePublish: 'yes' })).toBeNull()
    expect(parseCommand({ t: 'settings.update', progressBar: false })).toEqual({
      t: 'settings.update',
      progressBar: false,
    })
    expect(parseCommand({ t: 'settings.update', title: 'x' })).not.toHaveProperty('progressBar')
    expect(parseCommand({ t: 'settings.update', progressBar: 'no' })).toBeNull()
  })

  it.each([
    [{ t: 'note.add', columnId: 'abcd1234', text: '   ' }],
    [{ t: 'note.add', columnId: 'abcd1234', text: 'a'.repeat(501) }],
    [{ t: 'note.add', columnId: '../etc', text: 'x' }],
    [{ t: 'note.add', columnId: 'abcd1234', text: 'x', color: 99 }],
    [{ t: 'column.add', title: 'x', icon: 'not-an-icon' }],
    [{ t: 'timer.reset', minutes: 7 }],
    [{ t: 'settings.update', voteLimit: 0 }],
    [{ t: 'nope' }],
    ['string'],
    [null],
  ])('rejects %j', (raw) => {
    expect(parseCommand(raw)).toBeNull()
  })

  it('validates room ids', () => {
    expect(ROOM_ID_RE.test('a'.repeat(22))).toBe(true)
    expect(ROOM_ID_RE.test('short')).toBe(false)
    expect(ROOM_ID_RE.test('a/b' + 'c'.repeat(30))).toBe(false)
  })
})

describe('chat commands (change board-chat)', () => {
  it('trims a message, accepts the maximum and rejects empty or longer text', () => {
    expect(parseCommand({ t: 'chat.post', text: '  hi  ' })).toEqual({ t: 'chat.post', text: 'hi' })
    expect(parseCommand({ t: 'chat.post', text: 'a'.repeat(280) })).toMatchObject({ t: 'chat.post' })
    expect(parseCommand({ t: 'chat.post', text: 'a'.repeat(281) })).toBeNull()
    expect(parseCommand({ t: 'chat.post', text: '   ' })).toBeNull()
    expect(parseCommand({ t: 'chat.clear' })).toEqual({ t: 'chat.clear' })
  })

  it('edit trims and bounds the text, delete needs an id (change chat-message-controls)', () => {
    expect(parseCommand({ t: 'chat.edit', id: 'm1', text: '  hi  ' })).toEqual({ t: 'chat.edit', id: 'm1', text: 'hi' })
    expect(parseCommand({ t: 'chat.edit', id: 'm1', text: 'a'.repeat(280) })).toMatchObject({ t: 'chat.edit' })
    expect(parseCommand({ t: 'chat.edit', id: 'm1', text: 'a'.repeat(281) })).toBeNull()
    expect(parseCommand({ t: 'chat.edit', id: 'm1', text: '   ' })).toBeNull()
    expect(parseCommand({ t: 'chat.edit', text: 'x' })).toBeNull()
    expect(parseCommand({ t: 'chat.delete', id: 'm1' })).toEqual({ t: 'chat.delete', id: 'm1' })
    expect(parseCommand({ t: 'chat.delete' })).toBeNull()
  })
})

describe('turn command (change ux-irritants-wave-3)', () => {
  it('takes a column id or null, nothing else', () => {
    expect(parseCommand({ t: 'turn.set', columnId: 'abcd1234' })).toEqual({ t: 'turn.set', columnId: 'abcd1234' })
    expect(parseCommand({ t: 'turn.set', columnId: null })).toEqual({ t: 'turn.set', columnId: null })
    expect(parseCommand({ t: 'turn.set' })).toBeNull()
    expect(parseCommand({ t: 'turn.set', columnId: 42 })).toBeNull()
  })
})

describe('up and down vote commands', () => {
  it('accepts the three commands for a note or a cluster, and a known style only', () => {
    for (const t of ['vote.up', 'vote.down', 'vote.clear']) {
      for (const kind of ['note', 'cluster'])
        expect(parseCommand({ t, kind, id: 'abcd1234' }), `${t} ${kind}`).toMatchObject({ t, kind })
      expect(parseCommand({ t, kind: 'other', id: 'abcd1234' }), t).toBeNull()
    }
    for (const voteStyle of ['dots', 'updown'])
      expect(parseCommand({ t: 'settings.update', voteStyle })).toMatchObject({ voteStyle })
    expect(parseCommand({ t: 'settings.update', voteStyle: 'stars' })).toBeNull()
    const init = { t: 'board.init', templateId: 'start-stop-continue', themeId: 'clean' }
    for (const voteStyle of ['dots', 'updown'])
      expect(parseCommand({ ...init, voteStyle })).toMatchObject({ voteStyle })
    expect(parseCommand({ ...init, voteStyle: 'stars' })).toBeNull()
  })
})
