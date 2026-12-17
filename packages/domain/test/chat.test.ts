import { describe, expect, it } from 'vitest'
import { alice, bob, harness } from '@retroboard/testkit'
import {
  allowedInPhase,
  buildSnapshot,
  CHAT_MAX_MESSAGES,
  CHAT_TEXT_MAX,
  isPrivileged,
  newAgenda,
  reduce,
} from '@retroboard/domain'

describe('board chat (change board-chat)', () => {
  it('posts a trimmed line with the author name, or none for an anonymous author', () => {
    const h = harness()
    expect(h.run({ t: 'chat.post', text: '  hello team  ' }, alice).ok).toBe(true)
    h.tick(5)
    h.run({ t: 'chat.post', text: 'psst' }, bob)
    expect(h.state.chat).toMatchObject([
      { cid: alice.cid, name: 'Alice', text: 'hello team' },
      { cid: bob.cid, name: null, text: 'psst' },
    ])
    expect(h.state.chat![1]!.at).toBeGreaterThanOrEqual(h.state.chat![0]!.at)
    expect(new Set(h.state.chat!.map((m) => m.id)).size).toBe(2)
  })

  it('refuses an empty or too long message, also when it skips the protocol', () => {
    const h = harness()
    expect(h.run({ t: 'chat.post', text: '   ' })).toEqual({ ok: false, error: 'invalid' })
    expect(h.run({ t: 'chat.post', text: 'x'.repeat(CHAT_TEXT_MAX + 1) })).toEqual({ ok: false, error: 'invalid' })
    expect(h.run({ t: 'chat.post', text: 'x'.repeat(CHAT_TEXT_MAX) }).ok).toBe(true)
    const direct = (text: string) =>
      reduce(h.state, { t: 'chat.post', text }, alice, { now: h.now, newId: () => 'idchat001' })
    expect(direct('   ')).toEqual({ ok: false, error: 'invalid' })
    expect(direct('x'.repeat(CHAT_TEXT_MAX + 1))).toEqual({ ok: false, error: 'invalid' })
    expect(h.state.chat).toHaveLength(1)
  })

  it('keeps the last 200 messages, oldest dropped first', () => {
    const h = harness()
    for (let i = 0; i < CHAT_MAX_MESSAGES + 5; i++) h.run({ t: 'chat.post', text: `m${i}` })
    expect(h.state.chat).toHaveLength(CHAT_MAX_MESSAGES)
    expect(h.state.chat![0]!.text).toBe('m5')
    expect(h.state.chat!.at(-1)!.text).toBe(`m${CHAT_MAX_MESSAGES + 4}`)
  })

  it('works on a locked board and in every phase of a running agenda', () => {
    const h = harness()
    h.run({ t: 'settings.update', locked: true })
    expect(h.run({ t: 'chat.post', text: 'still here' }).ok).toBe(true)
    const agenda = newAgenda([{ kind: 'write', minutes: 5 }], () => 'idphase01', { rules: true })
    expect(allowedInPhase({ ...agenda, current: 0, startedAt: 1 }, 'chat.post')).toBe(true)
  })

  it('clear empties the chat, is idempotent, and is a facilitator command', () => {
    const h = harness()
    h.run({ t: 'chat.post', text: 'one' })
    expect(isPrivileged({ t: 'cmd', cmd: { t: 'chat.clear' } } as never)).toBe(true)
    expect(isPrivileged({ t: 'cmd', cmd: { t: 'chat.post', text: 'x' } } as never)).toBe(false)
    const out = h.run({ t: 'chat.clear' })
    expect(out.ok && out.dirty.meta).toBe(true)
    expect(h.state.chat).toEqual([])
    const again = h.run({ t: 'chat.clear' })
    expect(again.ok && again.dirty.meta).toBe(false)
  })

  it("the snapshot lists the lines oldest first and marks the viewer's own", () => {
    const h = harness()
    h.run({ t: 'chat.post', text: 'from alice' }, alice)
    h.run({ t: 'chat.post', text: 'from bob' }, bob)
    const mine = buildSnapshot(h.state, { cid: alice.cid }, [], h.now)
    expect(mine.chat?.map((m) => [m.text, m.mine, m.name])).toEqual([
      ['from alice', true, 'Alice'],
      ['from bob', false, null],
    ])
    const theirs = buildSnapshot(h.state, { cid: bob.cid }, [], h.now)
    expect(theirs.chat?.map((m) => m.mine)).toEqual([false, true])
    expect(buildSnapshot(harness().state, { cid: alice.cid }, [], 0).chat).toEqual([])
  })
  describe('edit and delete (change chat-message-controls)', () => {
    const mod = { cid: 'cid-mod', name: 'Mod', showName: true, moderator: true }
    const posted = () => {
      const h = harness()
      h.run({ t: 'chat.post', text: 'minuts' }, alice)
      h.tick(5)
      h.run({ t: 'chat.post', text: 'from bob' }, bob)
      return { h, a: h.state.chat![0]!.id, b: h.state.chat![1]!.id }
    }

    it('the author edits and the message carries the edited mark; same text is a no-op', () => {
      const { h, a } = posted()
      const out = h.run({ t: 'chat.edit', id: a, text: '  minutes ' }, alice)
      expect(out.ok && out.dirty.meta).toBe(true)
      expect(h.state.chat![0]).toMatchObject({ text: 'minutes', edited: true, cid: alice.cid })
      const same = h.run({ t: 'chat.edit', id: a, text: 'minutes' }, alice)
      expect(same.ok && same.dirty.meta).toBe(false)
      const fresh = posted()
      const noop = fresh.h.run({ t: 'chat.edit', id: fresh.a, text: 'minuts' }, alice)
      expect(noop.ok && noop.dirty.meta).toBe(false)
      expect(fresh.h.state.chat![0]!.edited).toBeUndefined()
    })

    it('nobody else edits, not even a facilitator; invalid text and unknown ids are refused', () => {
      const { h, a } = posted()
      expect(h.run({ t: 'chat.edit', id: a, text: 'x' }, mod)).toEqual({ ok: false, error: 'forbidden' })
      expect(h.run({ t: 'chat.edit', id: a, text: '   ' }, alice)).toEqual({ ok: false, error: 'invalid' })
      expect(h.run({ t: 'chat.edit', id: a, text: 'x'.repeat(CHAT_TEXT_MAX + 1) }, alice)).toEqual({
        ok: false,
        error: 'invalid',
      })
      expect(h.run({ t: 'chat.edit', id: a, text: 'x'.repeat(CHAT_TEXT_MAX) }, alice).ok).toBe(true)
      expect(h.run({ t: 'chat.edit', id: 'nope', text: 'x' }, alice)).toEqual({ ok: false, error: 'not-found' })
      expect(h.state.chat![0]!.text).toBe('x'.repeat(CHAT_TEXT_MAX))
    })

    it('the author deletes: the tombstone keeps id, time and the reason, never the text or the author', () => {
      const { h, a } = posted()
      const at = h.state.chat![0]!.at
      const out = h.run({ t: 'chat.delete', id: a }, alice)
      expect(out.ok && out.dirty.meta).toBe(true)
      expect(h.state.chat![0]).toStrictEqual({ id: a, at, removed: 'author' })
      expect(JSON.stringify(h.state.chat)).not.toContain('minuts')
      expect(JSON.stringify(h.state.chat)).not.toContain(alice.cid)
    })

    it('a facilitator removes anyone, a participant only their own', () => {
      const { h, a, b } = posted()
      expect(h.run({ t: 'chat.delete', id: a }, bob)).toEqual({ ok: false, error: 'forbidden' })
      expect(h.run({ t: 'chat.delete', id: 'nope' }, mod)).toEqual({ ok: false, error: 'not-found' })
      expect(h.run({ t: 'chat.delete', id: a }, mod).ok).toBe(true)
      expect(h.state.chat![0]).toMatchObject({ id: a, removed: 'moderator' })
      expect(h.state.chat![1]).toMatchObject({ id: b, text: 'from bob' })
      expect(h.run({ t: 'chat.delete', id: b }, bob).ok).toBe(true)
      expect(h.state.chat![1]).toMatchObject({ removed: 'author' })
    })

    it('an edit or a second delete after a delete changes nothing', () => {
      const { h, a } = posted()
      h.run({ t: 'chat.delete', id: a }, alice)
      const before = h.state.chat
      const edit = h.run({ t: 'chat.edit', id: a, text: 'back' }, alice)
      const again = h.run({ t: 'chat.delete', id: a }, mod)
      expect(edit).toMatchObject({ ok: true, dirty: { meta: false } })
      expect(again).toMatchObject({ ok: true, dirty: { meta: false } })
      expect(h.state.chat).toStrictEqual(before)
    })

    it('the handlers check the text themselves when they skip the protocol', () => {
      const { h, a } = posted()
      const direct = (text: string) =>
        reduce(h.state, { t: 'chat.edit', id: a, text }, alice, { now: h.now, newId: () => 'idx' })
      expect(direct('   ')).toEqual({ ok: false, error: 'invalid' })
      expect(direct('x'.repeat(CHAT_TEXT_MAX + 1))).toEqual({ ok: false, error: 'invalid' })
      const trimmed = direct('  minutes  ')
      expect(trimmed.ok && trimmed.state.chat![0]!.text).toBe('minutes')
      const unknown = (state: typeof h.state, id: string) =>
        reduce(state, { t: 'chat.edit', id, text: 'x' }, alice, { now: h.now, newId: () => 'idx' })
      expect(unknown(h.state, undefined as never)).toEqual({ ok: false, error: 'not-found' })
      const empty = { ...h.state, chat: undefined }
      expect(unknown(empty, undefined as never)).toEqual({ ok: false, error: 'not-found' })
      expect(
        reduce(empty, { t: 'chat.delete', id: undefined as never }, alice, { now: h.now, newId: () => 'idx' }),
      ).toEqual({ ok: false, error: 'not-found' })
    })

    it('tombstones count toward the cap and leave with the clear', () => {
      const { h, a } = posted()
      h.run({ t: 'chat.delete', id: a }, alice)
      for (let i = 0; i < CHAT_MAX_MESSAGES; i++) h.run({ t: 'chat.post', text: `m${i}` })
      expect(h.state.chat).toHaveLength(CHAT_MAX_MESSAGES)
      expect(h.state.chat!.some((m) => m.removed)).toBe(false)
      const p = posted()
      p.h.run({ t: 'chat.delete', id: p.a }, alice)
      p.h.run({ t: 'chat.clear' })
      expect(p.h.state.chat).toEqual([])
      expect(p.h.run({ t: 'chat.edit', id: p.a, text: 'x' }, alice)).toEqual({ ok: false, error: 'not-found' })
    })

    it('the snapshot shows the mark and the tombstone, with no text and no name', () => {
      const { h, a, b } = posted()
      h.run({ t: 'chat.edit', id: a, text: 'minutes' }, alice)
      h.run({ t: 'chat.delete', id: b }, mod)
      const view = buildSnapshot(h.state, { cid: alice.cid }, [], h.now).chat!
      expect(view[0]).toStrictEqual({
        id: a,
        name: 'Alice',
        mine: true,
        at: view[0]!.at,
        text: 'minutes',
        edited: true,
      })
      expect(view[1]).toStrictEqual({ id: b, name: null, mine: false, at: view[1]!.at, text: '', removed: 'moderator' })
    })

    it('the chat commands carry no privilege except the clear', () => {
      expect(isPrivileged({ t: 'cmd', cmd: { t: 'chat.edit', id: 'x', text: 'y' } } as never)).toBe(false)
      expect(isPrivileged({ t: 'cmd', cmd: { t: 'chat.delete', id: 'x' } } as never)).toBe(false)
    })
  })
})
