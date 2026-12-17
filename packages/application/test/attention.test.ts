import type { Snapshot } from '@retroboard/domain'
import { describe, expect, it } from 'vitest'
import {
  ATTENTION_CATEGORIES,
  type AttentionCategory,
  type AttentionEvent,
  type AttentionPolicy,
  attentionBetween,
  attentionCount,
  attentionFor,
  attentionFromPresence,
  attentionFromTimer,
  attentionReduce,
  defaultAttentionEnabled,
  digestCounts,
  DND_FOREVER,
  dndActive,
  dndUntil,
  faviconLabel,
  initialAttention,
  applyBoardOverride,
  cleanBoardAttention,
  migrateSystemNotify,
  resolveAttentionEnabled,
  trimBoardAttention,
  withBoardOverride,
} from '../src'

const policy = (over: Partial<AttentionPolicy> = {}): AttentionPolicy => ({
  enabled: defaultAttentionEnabled(),
  dnd: false,
  privacy: 'private',
  ...over,
})
const ctx = (over = {}) => ({ focused: false, now: 100_000, notifiedAt: [] as number[], ...over })
const ev = (category: AttentionCategory, over: Partial<AttentionEvent> = {}): AttentionEvent => ({
  category,
  at: 1,
  ...over,
})

describe('categories', () => {
  it('has the seven important ones on and the four quiet ones off by default', () => {
    const d = defaultAttentionEnabled()
    expect(
      ATTENTION_CATEGORIES.filter((c) => c.importance === 'important')
        .map((c) => c.id)
        .sort(),
    ).toEqual(['action', 'callback', 'mention', 'phase', 'timer', 'turn', 'voting'])
    for (const c of ATTENTION_CATEGORIES) expect(d[c.id]).toBe(c.importance === 'important')
  })
})

describe('attentionFor', () => {
  it('raises every enabled category when the tab is hidden', () => {
    for (const c of ATTENTION_CATEGORIES.filter((x) => x.default)) {
      const r = attentionFor([ev(c.id)], policy(), ctx())
      expect(r.raised).toHaveLength(1)
      expect(r.notifications[0]?.tag).toBe(`retroboard-${c.id}`)
    }
  })

  it('raises nothing while the tab is focused', () => {
    expect(attentionFor([ev('phase')], policy(), ctx({ focused: true }))).toEqual({
      raised: [],
      kept: [],
      notifications: [],
    })
  })

  it('does not raise a new idea by default but keeps it for the digest, and raises it once turned on', () => {
    const r = attentionFor([ev('idea')], policy(), ctx())
    expect(r.raised).toEqual([])
    expect(r.kept).toHaveLength(1)
    expect(
      attentionFor([ev('idea')], policy({ enabled: { ...defaultAttentionEnabled(), idea: true } }), ctx()).raised,
    ).toHaveLength(1)
  })

  it('drops an important category the person turned off', () => {
    const r = attentionFor([ev('phase')], policy({ enabled: { ...defaultAttentionEnabled(), phase: false } }), ctx())
    expect(r).toEqual({ raised: [], kept: [], notifications: [] })
  })

  it('do not disturb keeps everything for the digest and shows nothing', () => {
    const r = attentionFor([ev('voting'), ev('idea')], policy({ dnd: true }), ctx())
    expect(r.raised).toEqual([])
    expect(r.notifications).toEqual([])
    expect(r.kept).toHaveLength(2)
  })

  it('groups a burst of ideas into one notification with a count', () => {
    const r = attentionFor(
      [ev('idea'), ev('idea'), ev('idea')],
      policy({ enabled: { ...defaultAttentionEnabled(), idea: true } }),
      ctx(),
    )
    expect(r.notifications).toHaveLength(1)
    expect(r.notifications[0]).toMatchObject({ category: 'idea', count: 3 })
  })

  it('rate limits: 5 s apart and 6 per minute, the favicon still counts', () => {
    expect(attentionFor([ev('phase')], policy(), ctx({ notifiedAt: [96_000] }))).toMatchObject({
      notifications: [],
      raised: [{}],
    })
    expect(attentionFor([ev('phase')], policy(), ctx({ notifiedAt: [94_000] })).notifications).toHaveLength(1)
    const six = [50_000, 60_000, 70_000, 80_000, 90_000, 94_000]
    expect(attentionFor([ev('phase')], policy(), ctx({ notifiedAt: six })).notifications).toEqual([])
    expect(attentionFor([ev('phase')], policy(), ctx({ notifiedAt: [10_000] })).notifications).toHaveLength(1)
  })

  it('default privacy never carries idea text or names; names and full add them step by step', () => {
    const e = ev('idea', { who: 'Alice', text: 'secret idea', column: 'Start' })
    const priv = attentionFor([e], policy({ enabled: { ...defaultAttentionEnabled(), idea: true } }), ctx())
      .notifications[0]!
    expect(priv.who).toBeUndefined()
    expect(priv.text).toBeUndefined()
    expect(priv.column).toBe('Start')
    const names = attentionFor(
      [e],
      policy({ privacy: 'names', enabled: { ...defaultAttentionEnabled(), idea: true } }),
      ctx(),
    ).notifications[0]!
    expect(names.who).toBe('Alice')
    expect(names.text).toBeUndefined()
    const full = attentionFor(
      [e],
      policy({ privacy: 'full', enabled: { ...defaultAttentionEnabled(), idea: true } }),
      ctx(),
    ).notifications[0]!
    expect(full).toMatchObject({ who: 'Alice', text: 'secret idea' })
  })
})

describe('attention state', () => {
  const raised = [ev('phase')]
  it('walks visible, hidden, items, digest, visible', () => {
    let s = initialAttention()
    s = attentionReduce(s, { type: 'hidden' })
    expect(s.phase).toBe('hiddenIdle')
    s = attentionReduce(s, { type: 'event', raised, kept: [] })
    expect(s.phase).toBe('hiddenWithItems')
    s = attentionReduce(s, { type: 'event', raised, kept: [] })
    expect(attentionCount(s)).toBe(2)
    s = attentionReduce(s, { type: 'visible' })
    expect(s.phase).toBe('visibleWithDigest')
    expect(digestCounts(s)).toEqual([{ category: 'phase', count: 2 }])
    s = attentionReduce(s, { type: 'dismiss' })
    expect(s).toMatchObject({ phase: 'visible', items: [], kept: [] })
  })

  it('shows no digest when nothing happened, and ignores events while visible', () => {
    let s = attentionReduce(attentionReduce(initialAttention(), { type: 'hidden' }), { type: 'visible' })
    expect(s.phase).toBe('visible')
    s = attentionReduce(s, { type: 'event', raised, kept: [] })
    expect(s.items).toEqual([])
  })

  it('a digest can hold only kept items (do not disturb)', () => {
    const s = [{ type: 'hidden' }, { type: 'event', raised: [], kept: [ev('voting')] }, { type: 'visible' }].reduce(
      (a, sig) => attentionReduce(a, sig as never),
      initialAttention(),
    )
    expect(s.phase).toBe('visibleWithDigest')
    expect(attentionCount(s)).toBe(0)
  })

  it('dismiss while hidden clears the count; dnd is a flag; the favicon caps at 9+', () => {
    let s = attentionReduce(attentionReduce(initialAttention(false), { type: 'event', raised, kept: [] }), {
      type: 'dismiss',
    })
    expect(s).toMatchObject({ phase: 'hiddenIdle', items: [] })
    s = attentionReduce(s, { type: 'dnd', on: true })
    expect(s.dnd).toBe(true)
    expect([faviconLabel(3), faviconLabel(9), faviconLabel(11)]).toEqual(['3', '9', '9+'])
  })
})

describe('attentionBetween', () => {
  const snap = (over: Record<string, unknown> = {}) =>
    ({
      settings: { votingClosed: false },
      agenda: null,
      reveal: null,
      talk: { active: null, totals: {} },
      actions: [],
      chat: [],
      notes: [],
      columns: [{ id: 'c1', title: 'Start' }],
      presenting: null,
      ...over,
    }) as unknown as Snapshot
  const me = { cid: 'me', name: 'Alice', columnIds: ['c1'] }
  const cats = (a: Snapshot, b: Snapshot) => attentionBetween(a, b, 5, me).map((e) => e.category)

  it('says nothing on the baseline or when nothing changed', () => {
    expect(attentionBetween(null, snap(), 1, me)).toEqual([])
    expect(cats(snap(), snap())).toEqual([])
  })

  it('maps a phase change, voting opening, a reveal and the end of the agenda', () => {
    const ag = (current: number) => ({
      phases: [
        { id: 'p0', kind: 'write', plannedMs: 1 },
        { id: 'p1', kind: 'vote', plannedMs: 1 },
      ],
      current,
      startedAt: 0,
      pausedAt: null,
      rules: true,
      autoPublish: false,
    })
    expect(cats(snap({ agenda: ag(0) }), snap({ agenda: ag(1) }))).toEqual(['phase'])
    expect(cats(snap({ settings: { votingClosed: true } }), snap())).toEqual(['voting'])
    expect(cats(snap(), snap({ reveal: { endsAt: 9 } }))).toEqual(['callback'])
  })

  it('maps my turn to talk but not another speaker', () => {
    const turn = (speaker: string) =>
      snap({ talk: { active: { speaker, label: null, startedAt: 1, budgetMs: 1 }, totals: {} } })
    expect(cats(snap(), turn('me'))).toEqual(['turn'])
    expect(cats(snap(), turn('bob'))).toEqual([])
    expect(cats(turn('me'), turn('me'))).toEqual([])
  })

  it('maps an action assigned to me, not to somebody else', () => {
    const act = (owner: string) => snap({ actions: [{ id: 'a1', text: 'Fix', owner }] })
    expect(cats(snap(), act('Alice'))).toEqual(['action'])
    expect(cats(snap(), act('Bob'))).toEqual([])
  })

  it('maps a chat reply mentioning me as important and any other message as quiet; my own are ignored', () => {
    const msg = (text: string, mine = false) => snap({ chat: [{ id: 'm1', name: 'Bob', mine, at: 1, text }] })
    expect(cats(snap(), msg('thanks @alice'))).toEqual(['mention'])
    expect(cats(snap(), msg('hello'))).toEqual(['chat'])
    expect(cats(snap(), msg('hello', true))).toEqual([])
  })

  it('maps a new idea in my column, not mine and not elsewhere', () => {
    const note = (over = {}) =>
      snap({ notes: [{ id: 'n1', columnId: 'c1', text: 'x', author: 'Bob', mine: false, ...over }] })
    expect(attentionBetween(snap(), note(), 5, me)[0]).toMatchObject({ category: 'idea', column: 'Start', who: 'Bob' })
    expect(cats(snap(), note({ mine: true }))).toEqual([])
    expect(cats(snap(), note({ columnId: 'c2' }))).toEqual([])
  })

  it('maps a presenter that started, presence and timer events', () => {
    expect(cats(snap(), snap({ presenting: { name: 'Bob', mine: false, at: 3 } }))).toEqual(['presenter'])
    expect(cats(snap(), snap({ presenting: { name: 'Me', mine: true, at: 3 } }))).toEqual([])
    expect(attentionFromPresence([], [{ name: 'Bob', me: false, key: 'b' }], 2)).toEqual([
      { category: 'presence', at: 2, who: 'Bob' },
    ])
    expect(attentionFromTimer(['warning', 'ended'], 3).map((e) => e.category)).toEqual(['timer', 'timer'])
  })
})

describe('mutation guards: categories and policy', () => {
  it('spells out every category: importance, default, label key and target', () => {
    expect(ATTENTION_CATEGORIES.map((c) => [c.id, c.importance, c.default, c.labelKey, c.target])).toEqual([
      ['phase', 'important', true, 'attention.cat.phase', 'board'],
      ['timer', 'important', true, 'attention.cat.timer', 'board'],
      ['turn', 'important', true, 'attention.cat.turn', 'talk'],
      ['voting', 'important', true, 'attention.cat.voting', 'board'],
      ['action', 'important', true, 'attention.cat.action', 'actions'],
      ['mention', 'important', true, 'attention.cat.mention', 'chat'],
      ['callback', 'important', true, 'attention.cat.callback', 'board'],
      ['idea', 'quiet', false, 'attention.cat.idea', 'board'],
      ['chat', 'quiet', false, 'attention.cat.chat', 'chat'],
      ['presence', 'quiet', false, 'attention.cat.presence', 'board'],
      ['presenter', 'quiet', false, 'attention.cat.presenter', 'board'],
    ])
  })

  it('builds the notification of an event without name, text or column', () => {
    expect(attentionFor([ev('phase')], policy(), ctx()).notifications).toStrictEqual([
      { tag: 'retroboard-phase', category: 'phase', titleKey: 'attention.cat.phase.title', count: 1 },
    ])
  })

  it('counts a notification as recent for 60 s, boundary excluded', () => {
    const now = 100_000
    const five = [now - 60_000, now - 50_000, now - 40_000, now - 30_000, now - 20_000, now - 10_000]
    expect(attentionFor([ev('phase')], policy(), ctx({ notifiedAt: five })).notifications).toHaveLength(1)
    expect(
      attentionFor(
        [ev('phase')],
        policy(),
        ctx({ notifiedAt: [now - 61_000, now - 61_000, now - 61_000, now - 61_000, now - 61_000, now - 61_000] }),
      ).notifications,
    ).toHaveLength(1)
  })

  it('waits 5 s after the latest notification, not the earliest', () => {
    expect(attentionFor([ev('phase')], policy(), ctx({ notifiedAt: [70_000, 99_000] })).notifications).toEqual([])
    expect(attentionFor([ev('phase')], policy(), ctx({ notifiedAt: [99_000, 70_000] })).notifications).toEqual([])
    expect(attentionFor([ev('phase')], policy(), ctx({ notifiedAt: [95_000] })).notifications).toHaveLength(1)
  })

  it('keeps to what is left of the per-minute budget, never a negative one', () => {
    const two = [ev('phase'), ev('voting')]
    const spaced = (n: number) => Array.from({ length: n }, (_, i) => 95_000 - i * 8_000)
    expect(attentionFor(two, policy(), ctx({ notifiedAt: spaced(5) })).notifications).toHaveLength(1)
    expect(attentionFor(two, policy(), ctx({ notifiedAt: spaced(6) })).notifications).toEqual([])
    expect(attentionFor(two, policy(), ctx({ notifiedAt: spaced(7) })).notifications).toEqual([])
    expect(attentionFor(two, policy(), ctx()).notifications).toHaveLength(2)
  })
})

describe('mutation guards: attentionBetween', () => {
  const snap = (over: Record<string, unknown> = {}) =>
    ({
      settings: { votingClosed: false },
      agenda: null,
      reveal: null,
      talk: { active: null, totals: {} },
      actions: [],
      chat: [],
      notes: [],
      columns: [
        { id: 'c1', title: 'Start' },
        { id: 'c2', title: 'Stop' },
      ],
      presenting: null,
      ...over,
    }) as unknown as Snapshot
  const ag = (current: number, pausedAt: number | null = null) => ({
    phases: [{ id: 'p0', kind: 'write', plannedMs: 1 }],
    current,
    startedAt: 0,
    pausedAt,
    rules: true,
    autoPublish: false,
  })
  const me = { cid: 'me', name: 'Alice', columnIds: ['c1'] }
  const run = (a: Snapshot, b: Snapshot, who: Record<string, unknown> = me) => attentionBetween(a, b, 5, who as never)

  it('maps the end of the agenda to a phase event and ignores pauses, resumes and closing the vote', () => {
    expect(run(snap({ agenda: ag(0) }), snap({ agenda: ag(1) })).map((e) => e.category)).toEqual(['phase'])
    expect(run(snap({ agenda: ag(0) }), snap({ agenda: ag(0, 3) }))).toEqual([])
    expect(run(snap({ agenda: ag(0, 3) }), snap({ agenda: ag(0) }))).toEqual([])
    expect(run(snap(), snap({ settings: { votingClosed: true } }))).toEqual([])
  })

  it('announces a phase start with the event time', () => {
    expect(run(snap({ agenda: ag(1) }), snap({ agenda: ag(0) }))).toEqual([{ category: 'phase', at: 5 }])
  })

  it('needs a session id for a turn and an identity for an action', () => {
    const turn = snap({ talk: { active: { speaker: 'me', label: null, startedAt: 1, budgetMs: 1 }, totals: {} } })
    expect(run(snap(), turn, { cid: null, name: 'Alice' })).toEqual([])
    expect(run(snap(), turn, { name: 'Alice' })).toEqual([])
    const act = snap({ actions: [{ id: 'a1', text: 'Fix', owner: 'Bob' }] })
    expect(run(snap(), act, { cid: 'me', name: null })).toEqual([])
    const mine = snap({ actions: [{ id: 'a1', text: 'Fix', owner: null }] })
    expect(run(snap(), mine, { cid: 'me', name: null })).toEqual([])
  })

  it('does not announce again an action, a message or an idea already known', () => {
    const actions = [{ id: 'a1', text: 'Fix', owner: 'Alice' }]
    expect(run(snap({ actions }), snap({ actions }))).toEqual([])
    const chat = [{ id: 'm1', name: 'Bob', mine: false, at: 1, text: 'hi' }]
    expect(run(snap({ chat }), snap({ chat }))).toEqual([])
    const notes = [{ id: 'n1', columnId: 'c1', text: 'x', author: 'Bob', mine: false }]
    expect(run(snap({ notes }), snap({ notes }))).toEqual([])
  })

  it('does not announce a presenter that was already presenting', () => {
    const presenting = { name: 'Bob', mine: false, at: 3 }
    expect(run(snap({ presenting }), snap({ presenting }))).toEqual([])
    expect(run(snap({ presenting }), snap({ presenting: { ...presenting, at: 4 } })).map((e) => e.category)).toEqual([
      'presenter',
    ])
  })

  it('reads a snapshot without chat as an empty one', () => {
    const chat = [{ id: 'm1', name: 'Bob', mine: false, at: 1, text: 'hi' }]
    const bare = (over = {}) => ({ ...snap(over), chat: undefined }) as unknown as Snapshot
    expect(run(bare(), snap({ chat })).map((e) => e.category)).toEqual(['chat'])
    expect(run(snap(), bare())).toEqual([])
    expect(run(bare(), bare())).toEqual([])
  })

  it('mentions need a name and match without regard to case', () => {
    const chat = (text: string) => snap({ chat: [{ id: 'm1', name: 'Bob', mine: false, at: 1, text }] })
    expect(run(snap(), chat('ping @ALICE'))[0]).toMatchObject({
      category: 'mention',
      who: 'Bob',
      text: 'ping @ALICE',
      at: 5,
    })
    expect(run(snap(), chat('alice without at'))[0]?.category).toBe('chat')
    expect(run(snap(), chat('hey @'), { cid: 'me', name: null })[0]?.category).toBe('chat')
    expect(run(snap(), chat('hey @'), { cid: 'me', name: '' })[0]?.category).toBe('chat')
  })

  it('titles the column of a new idea, with any column when none is given and null when it is unknown', () => {
    const note = (columnId: string) => snap({ notes: [{ id: 'n1', columnId, text: 'x', author: 'Bob', mine: false }] })
    expect(run(snap(), note('c2'), { cid: 'me', name: 'Alice' })[0]).toEqual({
      category: 'idea',
      at: 5,
      who: 'Bob',
      text: 'x',
      column: 'Stop',
    })
    expect(run(snap(), note('c2'), { ...me, columnIds: [] })[0]).toMatchObject({ column: 'Stop' })
    expect(run(snap(), note('zz'), { ...me, columnIds: [] })[0]).toMatchObject({ column: null })
    expect(run(snap(), note('c2'))).toEqual([])
  })
})

describe('mutation guards: attention state', () => {
  const raised = [ev('phase')]
  const kept = [ev('idea')]
  const st = (phase: ReturnType<typeof initialAttention>['phase'], over = {}) => ({
    phase,
    items: [],
    kept: [],
    dnd: false,
    ...over,
  })

  it('starts visible or hidden with nothing recorded and do not disturb off', () => {
    expect(initialAttention()).toEqual({ phase: 'visible', items: [], kept: [], dnd: false })
    expect(initialAttention(false)).toEqual({ phase: 'hiddenIdle', items: [], kept: [], dnd: false })
  })

  it('hides from visible and from the digest, and ignores a second hide', () => {
    expect(attentionReduce(st('visible'), { type: 'hidden' })).toEqual(st('hiddenIdle'))
    expect(attentionReduce(st('visibleWithDigest', { items: raised }), { type: 'hidden' })).toEqual(
      st('hiddenIdle', { items: raised }),
    )
    expect(attentionReduce(st('hiddenIdle'), { type: 'hidden' })).toEqual(st('hiddenIdle'))
    expect(attentionReduce(st('hiddenWithItems', { items: raised }), { type: 'hidden' })).toEqual(
      st('hiddenWithItems', { items: raised }),
    )
  })

  it('shows again only from a hidden phase', () => {
    expect(attentionReduce(st('visible'), { type: 'visible' })).toEqual(st('visible'))
    expect(attentionReduce(st('visibleWithDigest'), { type: 'visible' })).toEqual(st('visibleWithDigest'))
    expect(attentionReduce(st('visibleWithDigest', { items: raised }), { type: 'visible' })).toEqual(
      st('visibleWithDigest', { items: raised }),
    )
    expect(attentionReduce(st('hiddenWithItems', { items: raised }), { type: 'visible' })).toEqual(
      st('visibleWithDigest', { items: raised }),
    )
    expect(attentionReduce(st('hiddenIdle', { kept }), { type: 'visible' })).toEqual(st('visibleWithDigest', { kept }))
    expect(attentionReduce(st('hiddenIdle'), { type: 'visible' })).toEqual(st('visible'))
  })

  it('records events only while hidden and goes to items only for raised ones', () => {
    const ev1 = { type: 'event', raised, kept } as const
    expect(attentionReduce(st('visible'), ev1)).toEqual(st('visible'))
    expect(attentionReduce(st('visibleWithDigest'), ev1)).toEqual(st('visibleWithDigest'))
    expect(attentionReduce(st('hiddenIdle'), ev1)).toEqual(st('hiddenWithItems', { items: raised, kept }))
    expect(attentionReduce(st('hiddenIdle'), { type: 'event', raised: [], kept })).toEqual(st('hiddenIdle', { kept }))
    expect(attentionReduce(st('hiddenWithItems', { items: raised }), { type: 'event', raised: [], kept: [] })).toEqual(
      st('hiddenWithItems', { items: raised }),
    )
  })

  it('dismisses in every phase', () => {
    expect(attentionReduce(st('visibleWithDigest', { items: raised, kept }), { type: 'dismiss' })).toEqual(
      st('visible'),
    )
    expect(attentionReduce(st('hiddenWithItems', { items: raised, kept }), { type: 'dismiss' })).toEqual(
      st('hiddenIdle'),
    )
    expect(attentionReduce(st('hiddenIdle', { kept }), { type: 'dismiss' })).toEqual(st('hiddenIdle'))
    expect(attentionReduce(st('visible'), { type: 'dismiss' })).toEqual(st('visible'))
  })

  it('turns do not disturb on and off, and counts kept items in the digest too', () => {
    expect(attentionReduce(st('visible', { dnd: true }), { type: 'dnd', on: false }).dnd).toBe(false)
    expect(digestCounts(st('hiddenIdle', { items: raised, kept: [...kept, ev('phase')] }))).toEqual([
      { category: 'phase', count: 2 },
      { category: 'idea', count: 1 },
    ])
  })
})

describe('the notification centre model', () => {
  it("lays the person's switches over the defaults and ignores unknown or non-boolean entries", () => {
    const r = resolveAttentionEnabled({ idea: true, voting: false, bogus: true, chat: 'yes' })
    expect(r.idea).toBe(true)
    expect(r.voting).toBe(false)
    expect(r.chat).toBe(false)
    expect(r.phase).toBe(true)
    expect(Object.keys(r)).toHaveLength(ATTENTION_CATEGORIES.length)
    expect(resolveAttentionEnabled(null)).toEqual(defaultAttentionEnabled())
  })
  it('do not disturb is off at 0, on until its end time, and on for ever at -1', () => {
    expect(dndActive(0, 1000)).toBe(false)
    expect(dndActive(2000, 1000)).toBe(true)
    expect(dndActive(1000, 1000)).toBe(false)
    expect(dndActive(DND_FOREVER, 1000)).toBe(true)
    // The stored value is -1; a past time stamp such as 1 is not for ever.
    expect(dndActive(-1, Number.MAX_SAFE_INTEGER)).toBe(true)
    expect(dndActive(1, 1000)).toBe(false)
    expect(dndUntil(30, 1000)).toBe(1000 + 30 * 60_000)
  })
  it('keeps the timer and phase categories on for whoever had the old switch on, and touches nobody else', () => {
    expect(migrateSystemNotify({ systemNotify: true, sound: true })).toEqual({
      systemNotify: true,
      sound: true,
      attnCats: { timer: true, phase: true },
    })
    expect(migrateSystemNotify({ systemNotify: false })).toEqual({ systemNotify: false })
    expect(migrateSystemNotify({})).toEqual({})
    const chosen = { systemNotify: true, attnCats: { timer: false } }
    expect(migrateSystemNotify(chosen)).toEqual(chosen)
  })
})

describe('per-board overrides', () => {
  const global = defaultAttentionEnabled()
  it('changes one category for one board only', () => {
    const r = applyBoardOverride(global, { cats: { idea: true, voting: false } })
    expect(r.idea).toBe(true)
    expect(r.voting).toBe(false)
    expect(r.phase).toBe(true)
    expect(global.idea).toBe(false)
  })
  it('a muted board raises nothing, whatever its categories say', () => {
    const r = applyBoardOverride(global, { muted: true, cats: { idea: true } })
    expect(Object.values(r).every((v) => v === false)).toBe(true)
    expect(applyBoardOverride(global, undefined)).toEqual(global)
    expect(applyBoardOverride(global, { muted: false })).toEqual(global)
  })
  it('sets, clears and prunes entries so the map never keeps a no-op', () => {
    let m = withBoardOverride({}, 'a', { muted: true })
    expect(m).toEqual({ a: { muted: true } })
    m = withBoardOverride(m, 'a', { cat: { id: 'chat', on: true } })
    expect(m).toEqual({ a: { muted: true, cats: { chat: true } } })
    m = withBoardOverride(m, 'b', { cat: { id: 'idea', on: false } })
    m = withBoardOverride(m, 'a', { muted: false })
    expect(m).toEqual({ a: { cats: { chat: true } }, b: { cats: { idea: false } } })
    m = withBoardOverride(m, 'a', { cat: { id: 'chat', on: null } })
    expect(m).toEqual({ b: { cats: { idea: false } } })
    expect(withBoardOverride(m, 'zzz', { muted: false })).toEqual(m)
    // A muted board whose last category was put back keeps no empty category map.
    const muted = withBoardOverride(withBoardOverride({}, 'a', { muted: true }), 'a', { cat: { id: 'chat', on: true } })
    expect(withBoardOverride(muted, 'a', { cat: { id: 'chat', on: null } })).toEqual({ a: { muted: true } })
  })
  it('does not touch the input map', () => {
    const m = { a: { cats: { chat: true } } }
    withBoardOverride(m, 'a', { cat: { id: 'chat', on: null } })
    expect(m).toEqual({ a: { cats: { chat: true } } })
  })
  it('keeps only well-formed entries of a stored map', () => {
    expect(
      cleanBoardAttention({
        a: { muted: true, cats: { chat: true, bogus: true, idea: 'x' } },
        b: { muted: false },
        c: 4,
        d: null,
        e: { cats: [] },
      }),
    ).toEqual({ a: { muted: true, cats: { chat: true } } })
    expect(cleanBoardAttention(null)).toEqual({})
    expect(cleanBoardAttention([1])).toEqual({})
    expect(cleanBoardAttention('x')).toEqual({})
    expect(cleanBoardAttention([{ muted: true }])).toEqual({})
    expect(
      cleanBoardAttention({
        a: { muted: true, cats: { bogus: true } },
        b: { muted: true, cats: null },
        c: { cats: { chat: false } },
      }),
    ).toEqual({ a: { muted: true }, b: { muted: true }, c: { cats: { chat: false } } })
  })
  it('keeps the boards changed last', () => {
    const m = { a: { muted: true }, b: { muted: true }, c: { muted: true } }
    expect(Object.keys(trimBoardAttention(m, 2))).toEqual(['b', 'c'])
    expect(trimBoardAttention(m, 3)).toEqual(m)
    expect(trimBoardAttention(m, 5)).toEqual(m)
    expect(trimBoardAttention(m, 0)).toEqual({})
  })
})
