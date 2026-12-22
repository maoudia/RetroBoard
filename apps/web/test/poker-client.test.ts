/**
 * The Scrum Poker room (change scrum-poker, ADR-0042): the strings, and clients through a relay stand-in with the real envelopes,
 * signatures, sealing and the shared kind-aware ledger. The rules themselves (the fold, the sealed card, the statistics) are tested in
 * `packages/domain`, `packages/crypto` and `packages/application`; this is the headless twin of the two-tab room.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  deriveContentKey,
  deriveFacilitatorSeed,
  fromBase64Url,
  randomBytes,
  seal,
  sign,
  signingKeyPair,
  toBase64Url,
  utf8,
} from '@retroboard/crypto'
import { formatInvite, parseInvite, participantRing, VOTER_CAP } from '@retroboard/domain'
import { presetCards, signEvent } from '@retroboard/application'
import { envelopeAad, PROTOCOL_VERSION } from '@retroboard/protocol'
import { ulid } from '@retroboard/sync'
import { PokerClient, type PokerView } from '../app/poker/client'
import { createSealedStorage } from '../app/adapters/sealed-storage'
import { chan, until, pubFrames, relay } from './poker-harness'
import { currentLocale, pseudoLocale } from '../app/i18n'
import { cardLabel, pokerEn, pokerFr, pt } from '../app/poker/strings'
import { pseudolocalize } from '@retroboard/i18n'

/** The sealed storage of the page over a map, with a sealer that hides the text (the device key is the adapter's business, tested there). */
const sealedIn = (slots: Map<string, string>) =>
  createSealedStorage(
    { seal: async (t) => `sealed:${btoa(t)}`, open: async (s) => (s.startsWith('sealed:') ? atob(s.slice(7)) : null) },
    {
      getItem: (k) => slots.get(k) ?? null,
      setItem: (k, v) => {
        slots.set(k, v)
      },
      removeItem: (k) => {
        slots.delete(k)
      },
    },
  )

const b64 = (n: number) => toBase64Url(randomBytes(n))
const FIB = presetCards('fibonacci')

describe('the strings', () => {
  const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()

  it('have the same keys and placeholders in French and English, and no typographic characters in English', () => {
    expect(Object.keys(pokerEn).sort()).toEqual(Object.keys(pokerFr).sort())
    for (const k of Object.keys(pokerFr) as (keyof typeof pokerFr)[])
      expect(params(pokerEn[k]), k).toEqual(params(pokerFr[k]))
    for (const v of Object.values(pokerEn)) expect(v).not.toMatch(/[‘’“”–—]/)
  })

  it('say nothing of a demo or a flag: the pages are the product, in beta', () => {
    for (const text of [...Object.values(pokerFr), ...Object.values(pokerEn)])
      expect(text).not.toMatch(/d[eé]mo|drapeau|flag/i)
  })

  it('follow the current language and fill the placeholders', () => {
    currentLocale.value = 'en'
    expect(pt('poker.progress', { voted: 2, total: 3 })).toBe('2 of 3 voted')
    currentLocale.value = 'fr'
    expect(pt('poker.progress', { voted: 2, total: 3 })).toBe('2 sur 3 ont voté')
    expect(pt('poker.progress')).toBe('{voted} sur {total} ont voté')
  })

  it('are lengthened by the pseudo-locale, placeholders kept, and the language is back when it is off (the overflow guard reaches the poker pages)', () => {
    currentLocale.value = 'en'
    pseudoLocale.value = true
    try {
      for (const k of Object.keys(pokerFr) as (keyof typeof pokerFr)[]) {
        const text = pt(k)
        expect(text.startsWith('[') && text.endsWith(']'), k).toBe(true)
        // Four letters or more grow by about 40%; a word or two of one letter only gain their brackets.
        if (pokerFr[k].length >= 12) expect(text.length, k).toBeGreaterThanOrEqual(Math.round(pokerFr[k].length * 1.3))
        expect(params(text), k).toEqual(params(pokerFr[k]))
      }
      expect(pt('poker.progress', { voted: 2, total: 3 })).toMatch(/^\[.*2.*3.*\]$/)
      expect(pt('poker.start.action')).toBe(pseudolocalize(pokerFr['poker.start.action']))
    } finally {
      pseudoLocale.value = false
    }
    expect(pt('poker.start.action')).toBe('Create the room')
  })

  it('hold no key that the interface does not use: the keys of the old layout are removed, not left behind', () => {
    const root = join(__dirname, '..', 'app')
    const walk = (dir: string): string[] =>
      readdirSync(dir).flatMap((n) => {
        const p = join(dir, n)
        return statSync(p).isDirectory() ? walk(p) : /\.(vue|ts)$/.test(n) && n !== 'strings.ts' ? [p] : []
      })
    // The code of strings.ts itself (`cardLabel`) uses keys too; its dictionaries do not count.
    const own = readFileSync(join(root, 'poker', 'strings.ts'), 'utf8')
    const source = [
      ...walk(root).map((f) => readFileSync(f, 'utf8')),
      own.slice(own.indexOf('export function pt')),
    ].join('\n')
    // A key is used when it is written whole, or when its parent is written with a runtime part (`poker.deck.${id}`, `poker.deck.error.${...}`).
    const unused = (Object.keys(pokerFr) as string[]).filter(
      (k) =>
        !source.includes(`'${k}'`) &&
        !source.includes(`\`${k}\``) &&
        !source.includes(`${k.slice(0, k.lastIndexOf('.') + 1)}\${`),
    )
    expect(unused).toEqual([])
  })

  it('name the special cards for a screen reader, and any other card by its label', () => {
    currentLocale.value = 'en'
    expect(['\u2615', '?', '~pass', '~split', '~known', '13'].map(cardLabel)).toEqual([
      'Break (retired)',
      'Need more information',
      'Pass',
      'Split it',
      'Already known',
      'Card 13',
    ])
    currentLocale.value = 'fr'
    expect(cardLabel('\u2615')).toBe('Pause (ancienne carte)')
  })
})

describe('two clients in a post-quantum room (change post-quantum-encryption)', () => {
  it('seal their cards to a hybrid round key and open them together at the reveal, with the room on a q link', async () => {
    const ring = { roomId: b64(16), roomKey: b64(32), facilitatorSecret: b64(32), pq: true as const }
    const moderatorFragment = formatInvite(ring, 'facilitator')
    expect(moderatorFragment.startsWith('q=')).toBe(true)
    const voterFragment = formatInvite(
      participantRing((parseInvite(moderatorFragment) as { ring: Parameters<typeof participantRing>[0] }).ring),
      'participant',
    )
    expect(voterFragment).not.toContain(ring.facilitatorSecret)
    const { WS, frames } = relay()
    const views: Record<string, PokerView | null> = { ann: null, bob: null }
    const make = (who: 'ann' | 'bob', fragment: string) => {
      const invite = parseInvite(fragment)
      if (invite?.kind !== 'encrypted') throw new Error('bad invite')
      expect(invite.ring.pq).toBe(true)
      return new PokerClient({
        ring: invite.ring,
        name: who === 'ann' ? 'Ann' : 'Bob',
        deck: who === 'ann' ? presetCards('fibonacci') : undefined,
        channel: chan(invite.ring, WS),
        onChange: (v) => {
          views[who] = v
        },
      })
    }
    const ann = make('ann', moderatorFragment)
    const bob = make('bob', voterFragment)
    await ann.start()
    await bob.start()
    await until(() => {
      expect(views.ann?.seats).toHaveLength(2)
      expect(views.bob?.round?.n).toBe(1)
    })
    bob.vote(FIB.indexOf('13'))
    ann.vote(FIB.indexOf('5'))
    await until(() => {
      expect(views.ann?.round?.voted).toBe(2)
      expect(views.bob?.round?.voted).toBe(2)
    })
    for (const v of Object.values(views)) expect(v!.seats.map((s) => s.card)).toEqual([null, null])
    bob.reveal()
    await new Promise((r) => setTimeout(r, 20))
    expect(views.ann?.round?.revealed).toBe(false)
    ann.reveal()
    await until(() => {
      expect(views.ann?.round?.revealed).toBe(true)
      expect(views.bob?.round?.revealed).toBe(true)
    })
    for (const v of Object.values(views))
      expect(Object.fromEntries(v!.seats.map((s) => [s.name, s.card]))).toEqual({ Ann: '5', Bob: '13' })
    // A second round has a key of its own, and every envelope that reached the relay is under the message limit.
    ann.nextRound(true)
    await until(() => {
      expect(views.bob?.round).toMatchObject({ n: 2, revealed: false })
    })
    ann.close()
    bob.close()
    for (const f of pubFrames(frames))
      for (const e of f.envs as { ct: string }[]) expect(e.ct.length).toBeLessThan(21_846)
    // Ciphertext, ids and keys are long base64url runs that may contain any word by chance: only the plain text of the frames counts.
    expect(frames.join('').replace(/[A-Za-z0-9_-]{16,}/g, '')).not.toMatch(/poker|round|vote|reveal|genesis/)
  })
})

describe('two clients through a relay', () => {
  it('throw an emoji at the table: a live frame sealed with the room key, shown to the others, never an event, and no faster than the pace', async () => {
    const roomKey = b64(16)
    const facilitatorSecret = b64(16)
    const roomId = b64(16)
    const moderatorFragment = formatInvite({ roomId, roomKey, facilitatorSecret }, 'facilitator')
    const voterFragment = formatInvite(
      participantRing((parseInvite(moderatorFragment) as { ring: Parameters<typeof participantRing>[0] }).ring),
      'participant',
    )
    const { WS, frames } = relay()
    const seatsOf: Record<string, number> = { ann: 0, bob: 0 }
    const thrown: Record<string, { name: string; emoji: string }[]> = { ann: [], bob: [] }
    const make = (who: 'ann' | 'bob', fragment: string) => {
      const invite = parseInvite(fragment)
      if (invite?.kind !== 'encrypted') throw new Error('bad invite')
      return new PokerClient({
        ring: invite.ring,
        name: who === 'ann' ? 'Ann' : 'Bob',
        deck: who === 'ann' ? presetCards('fibonacci') : undefined,
        channel: chan(invite.ring, WS),
        onChange: (v) => {
          seatsOf[who] = v.seats.length
        },
        onThrow: (t) => thrown[who]!.push(t),
      })
    }
    const ann = make('ann', moderatorFragment)
    const bob = make('bob', voterFragment)
    await ann.start()
    await bob.start()
    await until(() => {
      expect(seatsOf).toEqual({ ann: 2, bob: 2 })
    })
    const before = frames.length
    ann.throwEmoji('\u{1F389}')
    ann.throwEmoji('\u{1F44F}')
    ann.throwEmoji('nope')
    await until(() => {
      expect(thrown.bob).toEqual([{ name: 'Ann', emoji: '\u{1F389}' }])
    })
    // Mine shows at once, the second came too soon and the third is not on the list.
    expect(thrown.ann).toEqual([{ name: 'Ann', emoji: '\u{1F389}' }])
    const sent = frames.slice(before).map((f) => JSON.parse(f) as { t: string; env: Record<string, unknown> })
    expect(sent.every((f) => f.t === 'eph')).toBe(true)
    expect(Object.keys(sent[0]!.env).sort()).toEqual(['ct', 'hlc', 'id', 'room', 'v'])
    expect(frames.slice(before).join('')).not.toContain('throw')
    ann.close()
    bob.close()
  })

  it('create a room, join by the link, seal their cards and open them together at the reveal, with the statistics', async () => {
    const roomKey = b64(16)
    const facilitatorSecret = b64(16)
    const roomId = b64(16)
    const moderatorFragment = formatInvite({ roomId, roomKey, facilitatorSecret }, 'facilitator')
    const voterFragment = formatInvite(
      participantRing((parseInvite(moderatorFragment) as { ring: Parameters<typeof participantRing>[0] }).ring),
      'participant',
    )
    expect(voterFragment).not.toContain(facilitatorSecret)
    const { WS, frames } = relay()
    const views: Record<string, PokerView | null> = { ann: null, bob: null }
    const store = () => sealedIn(new Map<string, string>())
    const make = (who: 'ann' | 'bob', fragment: string) => {
      const invite = parseInvite(fragment)
      if (invite?.kind !== 'encrypted') throw new Error('bad invite')
      return new PokerClient({
        ring: invite.ring,
        name: who === 'ann' ? 'Ann' : 'Bob',
        deck: who === 'ann' ? presetCards('fibonacci') : undefined,
        channel: chan(invite.ring, WS),
        sealed: store(),
        onChange: (v) => {
          views[who] = v
        },
      })
    }
    const ann = make('ann', moderatorFragment)
    const bob = make('bob', voterFragment)
    await ann.start()
    await bob.start()
    await until(() => {
      expect(views.ann?.seats).toHaveLength(2)
      expect(views.bob?.seats).toHaveLength(2)
      expect(views.bob?.round?.n).toBe(1)
    })
    expect(views.ann).toMatchObject({ moderator: true, status: 'live' })
    expect(views.bob).toMatchObject({ moderator: false, status: 'live' })

    bob.vote(FIB.indexOf('13'))
    ann.vote(FIB.indexOf('5'))
    await until(() => {
      expect(views.ann?.round?.voted).toBe(2)
      expect(views.bob?.round?.voted).toBe(2)
    })
    expect(views.bob?.mine).toBe(FIB.indexOf('13'))
    // Nothing is readable before the reveal, and a voter cannot reveal.
    for (const v of Object.values(views)) expect(v!.seats.map((s) => s.card)).toEqual([null, null])
    bob.reveal()
    await new Promise((r) => setTimeout(r, 20))
    expect(views.ann?.round?.revealed).toBe(false)

    ann.reveal()
    await until(() => {
      expect(views.ann?.round?.revealed).toBe(true)
      expect(views.bob?.round?.revealed).toBe(true)
    })
    for (const v of Object.values(views)) {
      expect(Object.fromEntries(v!.seats.map((s) => [s.name, s.card]))).toEqual({ Ann: '5', Bob: '13' })
      expect(v!.stats).toMatchObject({ average: 9, median: 9, suggestion: '8', unanimous: false, consensus: 0.5 })
    }
    expect(views.bob?.stats).not.toBeNull()

    // A re-vote is a round of its own that says so, with its own key; the cards of the first are not carried over.
    ann.nextRound(true)
    await until(() => {
      expect(views.bob?.round).toMatchObject({ n: 2, revealed: false, revote: true, voted: 0 })
    })
    expect(views.bob?.mine).toBeNull()
    expect(views.bob?.stats).toBeNull()
    expect(views.bob?.seats.map((s) => s.card)).toEqual([null, null])
    // A participant cannot start a round; the moderator can, and it is not a re-vote.
    bob.nextRound()
    ann.nextRound()
    await until(() => {
      expect(views.bob?.round).toMatchObject({ n: 3, revote: false })
    })
    ann.close()
    bob.close()

    // The relay carried envelopes of five fields and no word of the game.
    const pubs = pubFrames(frames)
    expect(pubs.length).toBeGreaterThan(6)
    for (const frame of pubs) {
      expect(frame.t).toBe('pub')
      for (const e of frame.envs) expect(Object.keys(e).sort()).toEqual(['ct', 'hlc', 'id', 'room', 'v'])
    }
    expect(frames.join('')).not.toMatch(/poker|round|vote|reveal|genesis/)
    expect(fromBase64Url(roomId)).toHaveLength(16)
  })

  it("shows the verdict and the outliers of a revealed round, and keeps the moderator's estimate for everybody until the next round", async () => {
    const roomKey = b64(16)
    const roomId = b64(16)
    const mod = formatInvite({ roomId, roomKey, facilitatorSecret: b64(16) }, 'facilitator')
    const voter = formatInvite({ roomId, roomKey }, 'participant')
    const { WS } = relay()
    const views: PokerView[] = []
    const clients: PokerClient[] = []
    for (const [name, fragment] of [
      ['Ann', mod],
      ['Bob', voter],
      ['Cy', voter],
    ] as const) {
      const invite = parseInvite(fragment)
      if (invite?.kind !== 'encrypted') throw new Error('bad invite')
      const index = clients.length
      const c = new PokerClient({
        ring: invite.ring,
        name,
        deck: index === 0 ? FIB : undefined,
        channel: chan(invite.ring, WS),
        onChange: (v) => {
          views[index] = v
        },
      })
      clients.push(c)
      await c.start()
      await until(() => expect(views[index]?.status).toBe('live'))
    }
    const [ann, bob, cy] = clients as [PokerClient, PokerClient, PokerClient]
    await until(() => expect(views.every((v) => v.seats.length === 3 && v.round?.n === 1)).toBe(true))
    ann.vote(FIB.indexOf('5'))
    bob.vote(FIB.indexOf('5'))
    cy.vote(FIB.indexOf('13'))
    await until(() => expect(views.every((v) => v.round?.voted === 3)).toBe(true))
    expect(views[0]!.verdict).toBeNull()
    expect(views[0]!.outliers).toBeNull()
    // Nothing to decide before the reveal.
    ann.decide('5')
    await new Promise((r) => setTimeout(r, 20))
    expect(views[0]!.round?.decided).toBeNull()

    ann.reveal()
    await until(() => expect(views.every((v) => v.round?.revealed)).toBe(true))
    for (const v of views) {
      expect(v.verdict).toBe('some')
      expect(v.outliers).toEqual({ lowest: null, highest: { card: '13', voters: ['Cy'] } })
      expect(Object.fromEntries(v.seats.map((s) => [s.name, s.outlier]))).toEqual({
        Ann: null,
        Bob: null,
        Cy: 'highest',
      })
      expect(v.round?.decided).toBeNull()
    }
    expect(views[0]!.stats?.suggestion).toBe('5')

    // The chat is the board's, over the room's ledger: a line from a voter reaches everybody, marked mine only for its author.
    bob.sendCommand({ t: 'chat.post', text: 'hello' })
    await until(() =>
      expect(views.map((v) => v.tools.chat?.map((m) => [m.text, m.mine]))).toEqual([
        [['hello', false]],
        [['hello', true]],
        [['hello', false]],
      ]),
    )

    // "Please explain" (change poker-in-retroboard, task 6.2): a voter cannot give the floor; the moderator gives it to the person of the highest card,
    // which turns the talk mode on, and everybody sees whose turn it is.
    bob.explain('highest')
    await new Promise((r) => setTimeout(r, 20))
    expect(views.map((v) => v.tools.talk.active)).toEqual([null, null, null])
    ann.explain('lowest')
    await new Promise((r) => setTimeout(r, 20))
    expect(views[0]!.tools.talk.active).toBeNull()
    ann.explain('highest')
    await until(() => expect(views.map((v) => v.tools.talk.active?.label)).toEqual(['Cy', 'Cy', 'Cy']))
    expect(views[0]!.tools.settings.talkMode).toBe('ring')

    // A voter cannot decide, and neither can the moderator keep a card that is not in the deck.
    bob.decide('5')
    ann.decide('XL')
    await new Promise((r) => setTimeout(r, 20))
    expect(views.map((v) => v.round?.decided)).toEqual([null, null, null])

    ann.decide('5')
    await until(() => expect(views.map((v) => v.round?.decided)).toEqual(['5', '5', '5']))
    // Once per round.
    ann.decide('8')
    await new Promise((r) => setTimeout(r, 20))
    expect(views.map((v) => v.round?.decided)).toEqual(['5', '5', '5'])

    ann.nextRound()
    await until(() => expect(views.every((v) => v.round?.n === 2)).toBe(true))
    for (const v of views) {
      expect(v.round?.decided).toBeNull()
      expect(v.verdict).toBeNull()
      expect(v.outliers).toBeNull()
      expect(v.seats.map((s) => s.outlier)).toEqual([null, null, null])
    }
    clients.forEach((c) => c.close())
  })

  it('sends the card kept in the tab again when a reload meets a relay that forgot the room (nobody else was in it)', async () => {
    const roomKey = b64(16)
    const roomId = b64(16)
    const invite = parseInvite(formatInvite({ roomId, roomKey, facilitatorSecret: b64(16) }, 'facilitator'))
    if (invite?.kind !== 'encrypted') throw new Error('bad invite')
    const slots = new Map<string, string>()
    const store = sealedIn(slots)
    const open = async (WS: typeof WebSocket) => {
      let view: PokerView | null = null
      const c = new PokerClient({
        ring: invite.ring,
        name: 'Ann',
        deck: FIB,
        channel: chan(invite.ring, WS),
        sealed: store,
        onChange: (v) => {
          view = v
        },
      })
      await c.start()
      await until(() => expect((view as PokerView | null)?.status).toBe('live'))
      return { c, view: () => view! }
    }
    const first = await open(relay().WS)
    first.c.vote(FIB.indexOf('8'))
    await until(() => expect(first.view().round?.voted).toBe(1))
    first.c.close()
    // The seed and the card are sealed at rest: no entry holds the card, the round or a key in clear (D11).
    await until(() => expect(slots.size).toBe(1)) // the moderator's key comes from the link; a voter's seed is sealed the same way
    for (const [k, v] of slots) {
      expect(k).toMatch(/^retroboard:poker:(key|card):/)
      expect(v).toMatch(/^sealed:/)
      expect(v).not.toMatch(/round|index/)
    }
    expect([...slots.values()].some((v) => atob(v.slice(7)).includes('"index"'))).toBe(true)

    // The relay keeps nothing once the room is empty: the reload finds no history, writes the room again, and the card is still hers.
    const second = await open(relay().WS)
    await until(() => expect(second.view().round?.voted).toBe(1))
    expect(second.view().mine).toBe(FIB.indexOf('8'))
    second.c.reveal()
    await until(() => expect(second.view().seats.map((s) => s.card)).toEqual(['8']))
    second.c.close()
  })

  it('keeps a sealed copy of the room in the browser: a room the relay forgot comes back with its stories, its rounds and its summary', async () => {
    const roomKey = b64(16)
    const roomId = b64(16)
    const invite = parseInvite(formatInvite({ roomId, roomKey, facilitatorSecret: b64(16) }, 'facilitator'))
    if (invite?.kind !== 'encrypted') throw new Error('bad invite')
    const slots = new Map<string, string>()
    const store = sealedIn(slots)
    const kept = new Map<string, { id: string; data: string }>()
    const replica = {
      load: async () => [...kept.values()],
      append: async (_: string, records: readonly { id: string; data: string }[]) => {
        for (const r of records) kept.set(r.id, r)
      },
      purge: async () => [],
      delete: async () => {},
    }
    const open = async (WS: typeof WebSocket, withReplica = true) => {
      let view: PokerView | null = null
      const c = new PokerClient({
        ring: invite.ring,
        name: 'Ann',
        deck: FIB,
        channel: chan(invite.ring, WS, withReplica ? replica : undefined),
        sealed: store,
        onChange: (v) => {
          view = v
        },
      })
      await c.start()
      await until(() => expect((view as PokerView | null)?.status).toBe('live'))
      return { c, view: () => view! }
    }
    const first = await open(relay().WS)
    first.c.addStory('Pay by card')
    await until(() => expect(first.view().stories).toHaveLength(1))
    first.c.vote(FIB.indexOf('8'))
    await until(() => expect(first.view().round?.voted).toBe(1))
    first.c.reveal()
    await until(() => expect(first.view().stats).not.toBeNull())
    first.c.decide('8')
    await until(() => expect(first.view().round?.decided).toBe('8'))
    expect(first.view().played).toBe(1)
    expect(first.view().phase).toBe('finished')
    expect(first.view().summary).toMatchObject({ estimated: 1, total: 8, rounds: 1 })
    first.c.close()
    expect(kept.size).toBeGreaterThan(3)

    // The relay forgot the room: the copy of this browser brings it back, and without one the room starts again.
    const again = await open(relay().WS)
    expect(again.view().stories.map((x) => x.title)).toEqual(['Pay by card'])
    expect(again.view().summary).toMatchObject({ estimated: 1, total: 8 })
    expect(again.view().round?.decided).toBe('8')
    again.c.close()
    const bare = await open(relay().WS, false)
    expect(bare.view().stories).toEqual([])
    expect(bare.view().played).toBe(0)
    expect(bare.view().phase).toBe('paused')
    bare.c.close()
  })

  it('seats a 21st person as a watcher who cannot vote, and keeps the cards of the voters', async () => {
    const roomKey = b64(16)
    const roomId = b64(16)
    const mod = formatInvite({ roomId, roomKey, facilitatorSecret: b64(16) }, 'facilitator')
    const voter = formatInvite({ roomId, roomKey }, 'participant')
    const { WS } = relay()
    const views: PokerView[] = []
    const clients: PokerClient[] = []
    const join = async (fragment: string, name: string) => {
      const invite = parseInvite(fragment)
      if (invite?.kind !== 'encrypted') throw new Error('bad invite')
      const index = clients.length
      const c = new PokerClient({
        ring: invite.ring,
        name,
        channel: chan(invite.ring, WS),
        onChange: (v) => {
          views[index] = v
        },
      })
      clients.push(c)
      await c.start()
      await until(() => expect(views[index]?.status).toBe('live'))
    }
    await join(mod, 'M')
    for (let i = 1; i < VOTER_CAP; i++) await join(voter, `P${i}`)
    await join(voter, 'Late')
    const late = views[VOTER_CAP]!
    await until(() => expect(views[0]!.seats).toHaveLength(VOTER_CAP + 1))
    expect(views[0]!.seats.filter((s) => s.voter)).toHaveLength(VOTER_CAP)
    expect(late.voter).toBe(false)
    clients[VOTER_CAP]!.vote(1)
    clients[1]!.vote(1)
    await until(() => expect(views[0]!.round?.voted).toBe(1))
    expect(views[0]!.round?.voters).toBe(VOTER_CAP)
    clients.forEach((c) => c.close())
  }, 60_000)

  it('says the room is full when the relay refuses the connection', async () => {
    const { WS, sockets } = relay()
    let view: PokerView | null = null
    const lateRing = { roomId: b64(16), roomKey: b64(16) }
    const c = new PokerClient({
      ring: lateRing,
      name: 'Late',
      channel: chan(lateRing, WS),
      onChange: (v) => {
        view = v
      },
    })
    await c.start()
    await until(() => expect(sockets.size).toBe(1))
    ;[...sockets.values()][0]!.toClient({ t: 'err', code: 'full' })
    await until(() => expect((view as PokerView | null)?.status).toBe('full'))
    c.close()
  })

  it('tells a board link from a poker room: the genesis of a board has no kind', async () => {
    const roomKey = b64(16)
    const roomId = b64(16)
    const invite = parseInvite(formatInvite({ roomId, roomKey, facilitatorSecret: b64(16) }, 'facilitator'))
    if (invite?.kind !== 'encrypted') throw new Error('bad invite')
    const { ring } = invite
    // The genesis a board writes, by the same transport: the room page must not treat it as a poker room, nor write into it.
    const contentKey = await deriveContentKey(fromBase64Url(ring.roomKey)!, ring.roomId)
    const pair = await signingKeyPair(await deriveFacilitatorSeed(fromBase64Url(ring.facilitatorSecret!)!))
    const me = toBase64Url(pair.publicKey)
    const signer = { publicKey: me, sign: async (m: string) => toBase64Url(await sign(pair.privateKey, utf8(m))) }
    const event = await signEvent(signer, ring.roomId, {
      id: ulid(),
      at: Date.now(),
      body: { t: 'genesis', roomId: ring.roomId, facilitatorKey: me },
    })
    const head = { v: PROTOCOL_VERSION, room: ring.roomId, id: event.id, hlc: event.at } as const
    const env = {
      ...head,
      ct: toBase64Url(await seal(contentKey, utf8(JSON.stringify(event)), utf8(envelopeAad(head)))),
    }
    const { WS, frames } = relay([env])
    let view: PokerView | null = null
    const c = new PokerClient({
      ring: participantRing(ring),
      name: 'Ann',
      channel: chan(participantRing(ring), WS),
      onChange: (v) => {
        view = v
      },
    })
    await c.start()
    await until(() => expect((view as PokerView | null)?.status).toBe('board'))
    expect((view as PokerView | null)?.round).toBeNull()
    expect(pubFrames(frames)).toEqual([])
    c.close()
  })
})
