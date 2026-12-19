import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { nuxtEnv } from './nuxt-env'

let fresh: () => void
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => fresh())

const make = async () => {
  const d = (await import('../app/stores/drafts')).useDraftsStore()
  await d.load('room-1')
  return d
}

describe('drafts store', () => {
  it('keeps private notes per column and ignores empty ones', async () => {
    const d = await make()
    expect(d.add('c1', '   ')).toBeNull()
    const a = d.add('c1', ' hello ', 2)!
    const b = d.add('c2', 'other')!
    expect(a).toMatchObject({ columnId: 'c1', text: 'hello', color: 2 })
    expect(b.color).toBeGreaterThanOrEqual(0)
    expect([d.count, d.forColumn('c1').map((x) => x.id)]).toEqual([2, [a.id]])
    d.remove(a.id)
    expect(d.count).toBe(1)
    d.removeMany([b.id])
    expect(d.count).toBe(0)
  })

  it('gives back published ideas as drafts, and drops the one an undo cancels', async () => {
    const d = await make()
    d.restore([])
    expect(d.count).toBe(0)
    d.restore([{ columnId: 'c1', text: 'x', color: 1 }])
    expect(d.drafts[0]).toMatchObject({ text: 'x', color: 1 })
    d.discard('c1', 'nope')
    expect(d.count).toBe(1)
    d.discard('c1', 'x')
    expect(d.count).toBe(0)
  })

  it('prunes the drafts of columns that are gone', async () => {
    const d = await make()
    d.add('c1', 'a')
    d.add('c2', 'b')
    d.prune(['c1', 'c2'])
    expect(d.count).toBe(2)
    d.prune(['c1'])
    expect(d.drafts.map((x) => x.text)).toEqual(['a'])
  })

  it('remembers what is typed in each column composer', async () => {
    const d = await make()
    expect(d.compose('c1')).toBe('')
    d.setCompose('c1', 'typing')
    expect(d.compose('c1')).toBe('typing')
    d.setCompose('c1', '')
    expect(d.composing).toEqual({})
  })

  it('recovers unpublished ideas once per event, and not after leaving the room', async () => {
    const d = await make()
    expect(await d.recover([])).toEqual([])
    const one = { eventId: 'e1', columnId: 'c1', text: 'back', color: 0 } as never
    const got = await d.recover([one])
    expect(got).toHaveLength(1)
    expect(d.drafts.map((x) => x.text)).toEqual(['back'])
    expect(d.handled).toEqual(['e1'])
    expect(await d.recover([one])).toEqual([])
    const late = d.recover([{ eventId: 'e2', columnId: 'c1', text: 'late', color: 0 } as never])
    await d.load('room-2')
    expect(await late).toEqual([])
  })

  it('copies to another room and forgets everything on clear', async () => {
    const d = await make()
    d.copyTo('room-2') // nothing to copy: no write
    d.add('c1', 'a')
    d.setCompose('c1', 'typing')
    d.copyTo('room-2')
    d.clear()
    expect([d.count, d.composing, d.handled]).toEqual([0, {}, []])
    await d.load('')
    d.clear()
    expect(d.count).toBe(0)
  })
})
