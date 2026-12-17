/**
 * The Jira import of a poker room between the parsers and the room (change jira-estimation-import): the plan the preview shows, the stories the room
 * is told, the deck the estimates propose and the site the links name; and a moderator and a voter through a relay stand-in, keys linking to the site
 * and the same issue imported twice updating its story.
 */
import { describe, expect, it, vi } from 'vitest'
import { type ImportedStory, parseJiraInput } from '@retroboard/exporters'
import { formatInvite, parseInvite } from '@retroboard/domain'
import { parseClientFrame } from '@retroboard/protocol'
import { deckToPropose, PREVIEW_ROWS, planImport, planStories, siteOf } from '../app/poker/import'
import { PokerClient, type PokerView } from '../app/poker/client'

const story = (
  key: string | null,
  title = `Title ${key ?? ''}`,
  extra: Partial<ImportedStory> = {},
): ImportedStory => ({ key, title, type: '', status: '', estimate: null, link: null, ...extra })
const ids = () => {
  let n = 0
  return () => `id${++n}`
}

describe('planImport', () => {
  it('classifies each row as new or as an update of a story the list holds by key', () => {
    const plan = planImport([story('PAY-1'), story('PAY-2'), story(null, 'No key')], [{ key: 'PAY-2' }, { key: null }])
    expect(plan.rows.map((r) => r.state)).toEqual(['new', 'update', 'new'])
    expect(plan).toMatchObject({ added: 2, updated: 1, over: 0 })
  })

  it('keeps each key once, at its first place, with the content of its last row', () => {
    const plan = planImport([story('PAY-1', 'First'), story('PAY-2'), story('PAY-1', 'Last')], [])
    expect(plan.rows.map((r) => r.story.title)).toEqual(['Last', 'Title PAY-2'])
    expect(plan.added).toBe(2)
  })

  it('does not merge stories that have no key', () => {
    expect(planImport([story(null, 'Same'), story(null, 'Same')], []).added).toBe(2)
  })

  it('leaves out the new stories the list has no room for, never an update', () => {
    const held = Array.from({ length: 3 }, (_, i) => ({ key: `PAY-${i + 1}` }))
    const plan = planImport([story('PAY-1'), story('PAY-9'), story('PAY-10'), story('PAY-11')], held, 5)
    expect(plan.rows.map((r) => r.state)).toEqual(['update', 'new', 'new', 'over'])
    expect(plan).toMatchObject({ added: 2, updated: 1, over: 1 })
    expect(planImport([story('PAY-9')], held, 3).rows[0]!.state).toBe('over')
    expect(planImport([story('PAY-9')], held, 2).rows[0]!.state).toBe('over')
    expect(planImport([story('PAY-9')], held, 4).rows[0]!.state).toBe('new')
  })

  it('counts against the 200 stories of a room by default', () => {
    const held = Array.from({ length: 199 }, (_, i) => ({ key: `PAY-${i + 1}` }))
    expect(planImport([story('NEW-1'), story('NEW-2')], held)).toMatchObject({ added: 1, over: 1 })
  })

  it('plans an empty import', () => {
    expect(planImport([], [])).toEqual({ rows: [], added: 0, updated: 0, over: 0 })
  })

  it('shows 50 rows of a preview', () => {
    expect(PREVIEW_ROWS).toBe(50)
  })
})

describe('planStories', () => {
  it('gives the rooms stories in order with their key, type and estimate, and the ids the caller makes', () => {
    const plan = planImport([story('PAY-1', 'Pay', { type: 'Bug', estimate: '5' }), story(null, 'Typed')], [])
    expect(planStories(plan, ids())).toEqual([
      { id: 'id1', title: 'Pay', key: 'PAY-1', type: 'Bug', prior: '5' },
      { id: 'id2', title: 'Typed' },
    ])
  })

  it('names a story by its key when the issue came by key alone, and cuts a long title at 120 characters', () => {
    const plan = planImport([story('PAY-1', ''), story('PAY-2', 'x'.repeat(200))], [])
    const [a, b] = planStories(plan, ids())
    expect(a!.title).toBe('PAY-1')
    expect([...b!.title]).toHaveLength(120)
  })

  it('skips the rows left out and a row with nothing to call it, and drops what the room would refuse instead of the story', () => {
    const plan = {
      rows: [
        { story: story('PAY-1'), state: 'over' as const },
        { story: story(null, ''), state: 'new' as const },
        { story: story('pay-2', 'Lower key'), state: 'new' as const },
        { story: story('PAY-3', 'Bad card', { estimate: 'a,b' }), state: 'update' as const },
      ],
      added: 2,
      updated: 1,
      over: 1,
    }
    expect(planStories(plan, ids())).toEqual([
      { id: 'id1', title: 'Lower key' },
      { id: 'id2', title: 'Bad card', key: 'PAY-3' },
    ])
  })

  it('accepts a key with an underscore and a long number, as Jira writes them', () => {
    const plan = planImport([story('MY_APP-123456789', 'Long')], [])
    expect(planStories(plan, ids())[0]).toMatchObject({ key: 'MY_APP-123456789' })
  })
})

describe('deckToPropose', () => {
  const fib = ['0', '1', '2', '3', '5', '8', '13', '21', '34', '55', '89', '?', '~split']
  const read = (csv: string) => parseJiraInput(csv)
  const csv = (...estimates: string[]) =>
    `Issue key,Summary,Story point estimate\n${estimates.map((e, i) => `PAY-${i + 1},T${i},${e}`).join('\n')}\n`

  it("proposes the deck the estimates fit, when it is not the room's", () => {
    expect(deckToPropose(read(csv('S', 'M', 'XL')), fib)).toMatchObject({ kind: 'tshirt' })
    expect(deckToPropose(read(csv('1', '2', '3')), ['S', 'M'])).toMatchObject({ kind: 'fibonacci' })
  })

  it('proposes nothing when the room already has that deck, or there are no estimates', () => {
    expect(deckToPropose(read(csv('1', '2', '3')), fib)).toBeNull()
    expect(deckToPropose(read('Issue key,Summary\nPAY-1,T\n'), fib)).toBeNull()
  })

  it('compares card by card, not only the length', () => {
    const swapped = [...fib]
    ;[swapped[0], swapped[1]] = [swapped[1]!, swapped[0]!]
    expect(deckToPropose(read(csv('1', '2')), swapped)).not.toBeNull()
  })
})

describe('siteOf', () => {
  it('reads the Jira site the links of an import agree on', () => {
    expect(
      siteOf([
        story('PAY-1', 'T', { link: 'https://acme.atlassian.net/browse/PAY-1' }),
        story('PAY-2', 'T', { link: 'https://acme.atlassian.net/browse/PAY-2' }),
      ]),
    ).toBe('https://acme.atlassian.net')
  })
  it('names none when there are no links, or two sites', () => {
    expect(siteOf([story('PAY-1')])).toBeNull()
    expect(
      siteOf([
        story('PAY-1', 'T', { link: 'https://a.example.com/x' }),
        story('PAY-2', 'T', { link: 'https://b.example.com/y' }),
      ]),
    ).toBeNull()
    expect(siteOf([])).toBeNull()
  })
})

const b64 = (n: number): string => {
  const bytes = new Uint8Array(n)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

function relay() {
  const sockets = new Set<FakeSocket>()
  const buffer: unknown[] = []
  const seen = new Set<string>()
  class FakeSocket {
    readyState = 0
    onmessage: ((m: { data: string }) => void) | null = null
    onclose: (() => void) | null = null
    constructor(readonly url: string) {
      queueMicrotask(() => {
        this.readyState = 1
        sockets.add(this)
        this.deliver({ t: 'welcome', conn: 'conn00000001', peers: ['conn00000001'] })
        this.deliver({ t: 'hist', envs: buffer, done: true })
      })
    }
    deliver(frame: unknown) {
      queueMicrotask(() => this.onmessage?.({ data: JSON.stringify(frame) }))
    }
    send(text: string) {
      const frame = text === 'ping' ? null : parseClientFrame(JSON.parse(text))
      if (frame?.t !== 'pub') return
      const fresh = frame.envs.filter((e) => !seen.has(e.id))
      fresh.forEach((e) => {
        seen.add(e.id)
        buffer.push(e)
      })
      if (fresh.length) for (const s of sockets) if (s !== this) s.deliver({ t: 'env', envs: fresh })
    }
    close() {
      this.readyState = 3
      sockets.delete(this)
      this.onclose?.()
    }
  }
  return FakeSocket as unknown as typeof WebSocket
}

describe('a moderator imports and a voter reads (through a relay stand-in)', () => {
  it('the room keeps the Jira site, the estimate column and the deck, links keys, and updates a story imported twice', async () => {
    const roomKey = b64(16)
    const roomId = b64(16)
    const mod = formatInvite({ roomId, roomKey, facilitatorSecret: b64(16) }, 'facilitator')
    const voter = formatInvite({ roomId, roomKey }, 'participant')
    const WS = relay()
    const views: PokerView[] = []
    const clients: PokerClient[] = []
    for (const [name, fragment] of [
      ['Ann', mod],
      ['Bob', voter],
    ] as const) {
      const invite = parseInvite(fragment)
      if (invite?.kind !== 'encrypted') throw new Error('bad invite')
      const index = clients.length
      const c = new PokerClient({
        ring: invite.ring,
        name,
        socketBase: 'ws://relay.test',
        WS,
        onChange: (v) => {
          views[index] = v
        },
      })
      clients.push(c)
      await c.start()
      await vi.waitFor(() => expect(views[index]?.status).toBe('live'))
    }
    const [ann, bob] = clients as [PokerClient, PokerClient]
    await vi.waitFor(() => expect(views.every((v) => v.seats.length === 2)).toBe(true))
    expect(views[1]).toMatchObject({ jiraSite: null, estimateField: null })

    const first = parseJiraInput(
      'Issue key,Summary,Issue Type,Story point estimate\nPAY-1,Pay by card,Story,5\nPAY-2,Refund,Bug,\n',
    )
    ann.setJira({
      jiraSite: 'https://acme.atlassian.net',
      estimateField: first.estimateColumn,
      deck: ['1', '2', '3', '5', '8'],
    })
    ann.importIssues(planStories(planImport(first.stories, []), () => ann.newStoryId()))
    await vi.waitFor(() => expect(views[1]!.stories).toHaveLength(2))
    expect(views[1]).toMatchObject({
      jiraSite: 'https://acme.atlassian.net',
      estimateField: 'Story point estimate',
      deck: ['1', '2', '3', '5', '8'],
    })
    expect(views[1]!.stories.map((s) => [s.key, s.title, s.type, s.prior])).toEqual([
      ['PAY-1', 'Pay by card', 'Story', '5'],
      ['PAY-2', 'Refund', 'Bug', null],
    ])
    const ids = views[1]!.stories.map((s) => s.id)

    // The same issue again: the story is updated in place, a new one is added after it.
    const again = parseJiraInput(
      'Issue key,Summary,Issue Type,Story point estimate\nPAY-1,Pay by card or cash,Story,8\nPAY-3,Login,Task,\n',
    )
    ann.importIssues(planStories(planImport(again.stories, views[0]!.stories), () => ann.newStoryId()))
    await vi.waitFor(() => expect(views[1]!.stories).toHaveLength(3))
    expect(views[1]!.stories.map((s) => [s.key, s.title, s.prior])).toEqual([
      ['PAY-1', 'Pay by card or cash', '8'],
      ['PAY-2', 'Refund', null],
      ['PAY-3', 'Login', null],
    ])
    expect(views[1]!.stories[0]!.id).toBe(ids[0])

    // A voter changes nothing.
    bob.importIssues([{ id: 'zz', title: 'Nope' }])
    bob.setJira({ jiraSite: 'https://evil.example.com' })
    await new Promise((r) => setTimeout(r, 30))
    expect(views[0]!.stories).toHaveLength(3)
    expect(views[0]!.jiraSite).toBe('https://acme.atlassian.net')

    // Clearing the site keeps the column, and a site that is no https origin is ignored.
    ann.setJira({ jiraSite: 'http://insecure.example.com' })
    ann.setJira({ jiraSite: null })
    await vi.waitFor(() => expect(views[1]!.jiraSite).toBeNull())
    expect(views[1]!.estimateField).toBe('Story point estimate')
    ann.close()
    bob.close()
  })
})
