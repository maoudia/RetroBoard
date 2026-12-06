import { describe, expect, it } from 'vitest'
import { alice, bob, harness } from '@retroboard/testkit'
import { isPrivileged, MIN } from '../src'

function board(talkMode: 'ring' | 'off' = 'ring') {
  const h = harness()
  h.run({ t: 'settings.update', talkMode, talkBudgetSec: 120 })
  return h
}

describe('talk time raise-hand queue', () => {
  it('is refused when talk time is off', () => {
    const h = board('off')
    expect(h.run({ t: 'talk.raise' }, bob)).toEqual({ ok: false, error: 'invalid' })
    expect(h.run({ t: 'talk.next' })).toEqual({ ok: false, error: 'invalid' })
    expect(h.state.talk.queue).toEqual([])
  })

  it('orders hands by time and passing the mic gives the first one the floor', () => {
    const h = board()
    h.run({ t: 'talk.raise' }, bob)
    h.tick(MIN)
    h.run({ t: 'talk.raise' }, alice)
    expect(h.state.talk.queue.map((q) => q.speaker)).toEqual([bob.cid, alice.cid])
    expect(h.state.talk.queue[1]!.at - h.state.talk.queue[0]!.at).toBe(MIN)
    h.run({ t: 'talk.next' })
    expect(h.state.talk.active?.speaker).toBe(bob.cid)
    expect(h.state.talk.queue.map((q) => q.speaker)).toEqual([alice.cid])
  })

  it('raising twice keeps one place; the speaker cannot queue behind themselves', () => {
    const h = board()
    h.run({ t: 'talk.raise' }, bob)
    h.tick(MIN)
    h.run({ t: 'talk.raise' }, bob)
    expect(h.state.talk.queue).toHaveLength(1)
    h.run({ t: 'talk.next' })
    expect(h.run({ t: 'talk.raise' }, bob).ok).toBe(true)
    expect(h.state.talk.queue).toEqual([])
  })

  it('lowering removes only your own hand and is a no-op when none is raised', () => {
    const h = board()
    h.run({ t: 'talk.raise' }, bob)
    h.run({ t: 'talk.raise' }, alice)
    expect(h.run({ t: 'talk.lower' }, bob).ok).toBe(true)
    expect(h.state.talk.queue.map((q) => q.speaker)).toEqual([alice.cid])
    expect(h.run({ t: 'talk.lower' }, bob).ok).toBe(true)
    expect(h.state.talk.queue).toHaveLength(1)
  })

  it('assigning someone directly removes their hand; the label stays anonymous when the name is hidden', () => {
    const h = board()
    h.run({ t: 'talk.raise' }, bob)
    expect(h.state.talk.queue[0]!.label).toBeNull()
    h.run({ t: 'talk.assign', speaker: bob.cid, label: null })
    expect(h.state.talk.queue).toEqual([])
  })

  it('passing the mic with nobody waiting changes nothing; only the facilitator may do it', () => {
    const h = board()
    h.run({ t: 'talk.assign', speaker: alice.cid, label: null })
    expect(h.run({ t: 'talk.next' }).ok).toBe(true)
    expect(h.state.talk.active?.speaker).toBe(alice.cid)
    h.run({ t: 'talk.raise' }, bob)
    expect(isPrivileged({ t: 'cmd', cmd: { t: 'talk.next' } } as never)).toBe(true)
    expect(isPrivileged({ t: 'cmd', cmd: { t: 'talk.raise' } } as never)).toBe(false)
    expect(isPrivileged({ t: 'cmd', cmd: { t: 'talk.lower' } } as never)).toBe(false)
  })

  it('reports exactly what changed: the board meta on a change, nothing on a no-op', () => {
    const CLEAN = { meta: false, notes: [], groups: [], actions: [], wipe: false }
    const h = board()
    expect(h.run({ t: 'talk.raise' }, bob)).toMatchObject({ ok: true, dirty: { ...CLEAN, meta: true } })
    expect(h.run({ t: 'talk.raise' }, bob)).toMatchObject({ ok: true, dirty: CLEAN })
    expect(h.run({ t: 'talk.lower' }, alice)).toMatchObject({ ok: true, dirty: CLEAN })
    expect(h.run({ t: 'talk.lower' }, bob)).toMatchObject({ ok: true, dirty: { ...CLEAN, meta: true } })
    expect(h.run({ t: 'talk.next' })).toMatchObject({ ok: true, dirty: CLEAN })
    h.run({ t: 'talk.raise' }, bob)
    expect(h.run({ t: 'talk.next' })).toMatchObject({ ok: true, dirty: { ...CLEAN, meta: true } })
    h.run({ t: 'talk.end' })
    expect(h.state.talk.queue).toEqual([])
  })

  it('stores the shown name and the arrival time of a hand', () => {
    const h = board()
    h.run({ t: 'talk.raise' }, { ...bob, showName: true })
    expect(h.state.talk.queue).toEqual([{ speaker: bob.cid, label: bob.name, at: h.now }])
  })

  it('does not queue the current speaker', () => {
    const h = board()
    h.run({ t: 'talk.assign', speaker: bob.cid, label: null })
    h.run({ t: 'talk.raise' }, bob)
    expect(h.state.talk.queue).toEqual([])
  })
})
