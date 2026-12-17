import { buildSnapshot } from '@retroboard/domain'
import { alice, bob, harness } from '@retroboard/testkit'
import { describe, expect, it } from 'vitest'
import { announcePublished, createPublishBatcher, PUBLISH_WINDOW_MS, publishedBetween } from '../src'

const snap = (h: ReturnType<typeof harness>) => buildSnapshot(h.state, { cid: alice.cid }, [], h.now)

describe('publishedBetween (change publish-announcements)', () => {
  it('announces nothing on the baseline: a late joiner or a replay sees no past publish', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'secret idea' })
    expect(publishedBetween(null, snap(h))).toEqual([])
  })

  it('counts the ideas that appeared, per author and column, and never carries the text', () => {
    const h = harness()
    const before = snap(h)
    for (const text of ['a', 'b', 'c', 'd']) h.run({ t: 'note.add', columnId: h.col(0), text })
    h.run({ t: 'note.add', columnId: h.col(1), text: 'e' })
    h.run({ t: 'note.add', columnId: h.col(0), text: 'f' }, bob)
    const out = publishedBetween(before, snap(h))
    expect(out).toEqual([
      { author: 'Alice', columnId: h.col(0), count: 4 },
      { author: 'Alice', columnId: h.col(1), count: 1 },
      { author: null, columnId: h.col(0), count: 1 },
    ])
    expect(JSON.stringify(out)).not.toMatch(/"text"|secret/)
  })

  it('ignores ideas that were already there', () => {
    const h = harness()
    h.run({ t: 'note.add', columnId: h.col(0), text: 'old' })
    const before = snap(h)
    expect(publishedBetween(before, snap(h))).toEqual([])
  })
})

describe('announcePublished', () => {
  it('one line per author and column up to three authors', () => {
    expect(
      announcePublished([
        { author: 'A', columnId: 'c1', count: 2 },
        { author: 'A', columnId: 'c1', count: 2 },
        { author: 'B', columnId: 'c1', count: 1 },
        { author: 'C', columnId: 'c2', count: 3 },
      ]),
    ).toEqual([
      { kind: 'single', author: 'A', columnId: 'c1', count: 4 },
      { kind: 'single', author: 'B', columnId: 'c1', count: 1 },
      { kind: 'single', author: 'C', columnId: 'c2', count: 3 },
    ])
  })
  it('a summary beyond three authors, counting every idea', () => {
    const items = ['A', 'B', 'C', 'D'].map((author, i) => ({ author, columnId: 'c1', count: i + 1 }))
    expect(announcePublished(items)).toEqual([{ kind: 'summary', people: 4, count: 10 }])
  })
  it('anonymous authors are one author', () => {
    expect(
      announcePublished([
        { author: null, columnId: 'c1', count: 1 },
        { author: null, columnId: 'c1', count: 2 },
      ]),
    ).toEqual([{ kind: 'single', author: null, columnId: 'c1', count: 3 }])
  })
  it('the same author in two columns is two lines, two authors in one column are two lines', () => {
    expect(
      announcePublished([
        { author: 'A', columnId: 'c1', count: 1 },
        { author: 'A', columnId: 'c2', count: 2 },
        { author: 'B', columnId: 'c1', count: 3 },
      ]),
    ).toEqual([
      { kind: 'single', author: 'A', columnId: 'c1', count: 1 },
      { kind: 'single', author: 'A', columnId: 'c2', count: 2 },
      { kind: 'single', author: 'B', columnId: 'c1', count: 3 },
    ])
  })
  it('nothing for nothing', () => {
    expect(announcePublished([])).toEqual([])
  })
})

describe('createPublishBatcher (fake clock)', () => {
  it('stays silent inside the window and gives one line when it runs out', () => {
    const b = createPublishBatcher()
    expect(b.dueAt()).toBeNull()
    expect(b.add([{ author: 'Alex', columnId: 'w', count: 2 }], 1000)).toEqual([])
    expect(b.add([{ author: 'Alex', columnId: 'w', count: 2 }], 3999)).toEqual([])
    expect(b.dueAt()).toBe(1000 + PUBLISH_WINDOW_MS)
    expect(b.flush(3999)).toEqual([])
    expect(b.flush(4000)).toEqual([{ kind: 'single', author: 'Alex', columnId: 'w', count: 4 }])
    expect(b.dueAt()).toBeNull()
    expect(b.flush(9000)).toEqual([])
  })

  it('a publish after the window closes the old one first and opens a new one', () => {
    const b = createPublishBatcher()
    b.add([{ author: 'Alex', columnId: 'w', count: 1 }], 0)
    expect(b.add([{ author: 'Alex', columnId: 'w', count: 1 }], 3000)).toEqual([
      { kind: 'single', author: 'Alex', columnId: 'w', count: 1 },
    ])
    expect(b.dueAt()).toBe(6000)
  })

  it('the end of the Write phase: twelve people give one summary, not twelve lines', () => {
    const b = createPublishBatcher()
    for (let i = 0; i < 12; i++) b.add([{ author: `P${i}`, columnId: 'w', count: 2 }], 5000 + i * 40)
    expect(b.flush(7999)).toEqual([])
    expect(b.flush(5000 + PUBLISH_WINDOW_MS)).toEqual([{ kind: 'summary', people: 12, count: 24 }])
  })

  it('each window carries only its own publishes', () => {
    const b = createPublishBatcher()
    b.add([{ author: 'A', columnId: 'w', count: 1 }], 0)
    expect(b.flush(3000)).toEqual([{ kind: 'single', author: 'A', columnId: 'w', count: 1 }])
    b.add([{ author: 'B', columnId: 'w', count: 2 }], 5000)
    expect(b.flush(8000)).toEqual([{ kind: 'single', author: 'B', columnId: 'w', count: 2 }])
  })

  it('a reset forgets what was pending', () => {
    const b = createPublishBatcher()
    b.add([{ author: 'A', columnId: 'w', count: 1 }], 0)
    b.reset()
    b.add([{ author: 'B', columnId: 'w', count: 2 }], 100)
    expect(b.dueAt()).toBe(3100)
    expect(b.flush(3100)).toEqual([{ kind: 'single', author: 'B', columnId: 'w', count: 2 }])
  })

  it('a first publish late in the clock does not close a window that is not open', () => {
    const b = createPublishBatcher()
    expect(b.add([{ author: 'A', columnId: 'w', count: 1 }], 9_000_000)).toEqual([])
    expect(b.flush(9_000_000)).toEqual([])
    expect(b.dueAt()).toBe(9_003_000)
  })

  it('ignores an empty batch and can be reset', () => {
    const b = createPublishBatcher()
    expect(b.add([], 0)).toEqual([])
    expect(b.dueAt()).toBeNull()
    b.add([{ author: 'A', columnId: 'w', count: 1 }], 0)
    b.reset()
    expect(b.dueAt()).toBeNull()
    expect(b.flush(10_000)).toEqual([])
  })

  it('a replayed log (no previous snapshot) yields nothing', () => {
    const h = harness()
    for (const t of ['a', 'b']) h.run({ t: 'note.add', columnId: h.col(0), text: t })
    const b = createPublishBatcher()
    b.add(publishedBetween(null, snap(h)), 0)
    expect(b.flush(10_000)).toEqual([])
  })
})
