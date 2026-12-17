import { describe, expect, it } from 'vitest'
import {
  addTeam,
  decksOf,
  EMPTY_WORKSPACE,
  MAX_DECKS,
  removeDeck,
  saveDeck,
  type SavedDeck,
  setDefaultDeck,
  setDefaults,
  toWorkspaceDoc,
  mergeWorkspace,
  type Workspace,
} from '../src'

/** The poker decks a team keeps (change poker-deck-studio, S8). */
const base = (): Workspace => addTeam(addTeam(EMPTY_WORKSPACE, 'A', 'a').ws, 'B', 'b').ws
const deck = (id: string, o: Partial<SavedDeck> = {}): SavedDeck => ({
  id,
  name: `Deck ${id}`,
  look: 'cairn',
  cards: ['1', '2', '?'],
  at: 1,
  ...o,
})
const saved = (ws: Workspace, d: SavedDeck, team = 'a') => saveDeck(ws, team, d)!
const defaultOf = (ws: Workspace, id = 'a') => ws.teams.find((t) => t.id === id)!.defaults?.pokerDeck

describe('team decks', () => {
  it('are saved at the end and replaced in place, with a clipped name', () => {
    let ws = saved(saved(base(), deck('x')), deck('y'))
    ws = saved(ws, deck('x', { name: `  ${'n'.repeat(30)}  `, look: 'tee' }))
    expect(decksOf(ws, 'a').map((d) => [d.id, d.name.length, d.look])).toEqual([
      ['x', 24, 'tee'],
      ['y', 6, 'cairn'],
    ])
    expect(decksOf(ws, 'b')).toEqual([])
    expect(decksOf(ws, 'nobody')).toEqual([])
  })

  it('are twelve at most, and a known one can still be replaced', () => {
    let ws = base()
    for (let i = 0; i < MAX_DECKS; i++) ws = saved(ws, deck(`d${i}`))
    expect(saveDeck(ws, 'a', deck('one-more'))).toBeNull()
    expect(saveDeck(ws, 'a', deck('d3', { name: 'again' }))).not.toBeNull()
  })

  it('are read with care: at most twelve, a name trimmed, a team without a list has none', () => {
    const ws = base()
    const many = Array.from({ length: MAX_DECKS + 3 }, (_, i) => deck(`m${i}`))
    const forced = { ...ws, teams: ws.teams.map((t) => (t.id === 'a' ? { ...t, decks: many } : t)) }
    expect(decksOf(forced, 'a')).toHaveLength(MAX_DECKS)
    expect(
      decksOf({ ...ws, teams: ws.teams.map((t) => ({ ...t, decks: 'nope' as unknown as SavedDeck[] })) }, 'a'),
    ).toEqual([])
    expect(decksOf(saved(ws, deck('t', { name: '  ab  ' })), 'a')[0]!.name).toBe('ab')
  })

  it('refuse what is no deck', () => {
    expect(saveDeck(base(), 'nobody', deck('x'))).toBeNull()
    expect(saveDeck(base(), 'a', deck('x', { cards: ['1'] }))).toBeNull()
    expect(saveDeck(base(), 'a', deck('x', { look: 'stars' as SavedDeck['look'] }))).toBeNull()
  })

  it('read from a record with care', () => {
    const ws = base()
    const dirty = [
      null,
      deck('ok'),
      { ...deck('bad-look'), look: 'x' },
      { ...deck('bad'), cards: ['1'] },
      { ...deck('n'), name: 4 },
      { ...deck('i'), id: 7 },
    ] as unknown as SavedDeck[]
    ws.teams[0]!.decks = dirty
    expect(decksOf(ws, 'a').map((d) => d.id)).toEqual(['ok'])
    ws.teams[0]!.decks = 'nope' as unknown as SavedDeck[]
    expect(decksOf(ws, 'a')).toEqual([])
  })

  it('keep a default, cleared when its deck goes, kept when a board is created', () => {
    let ws = setDefaultDeck(saved(saved(base(), deck('x')), deck('y')), 'a', 'x')
    expect(defaultOf(ws)).toBe('x')
    expect(defaultOf(ws, 'b')).toBeUndefined()
    ws = setDefaults(ws, 'a', { title: 'Sprint 2' })
    expect(ws.teams[0]!.defaults).toEqual({ pokerDeck: 'x', title: 'Sprint 2' })
    expect(defaultOf(removeDeck(ws, 'a', 'y'))).toBe('x')
    const gone = removeDeck(ws, 'a', 'x')
    expect(defaultOf(gone)).toBeUndefined()
    expect(gone.teams[0]!.defaults).toEqual({ title: 'Sprint 2' })
    expect(decksOf(gone, 'a').map((d) => d.id)).toEqual(['y'])
    expect(removeDeck(saved(base(), deck('x')), 'a', 'x').teams[0]!.defaults).toBeUndefined()
    expect(setDefaults(base(), 'a', { title: 't' }).teams[0]!.defaults).toEqual({ title: 't' })
  })

  it('travel with the team and merge by its last write, in any order', () => {
    const one = saved(base(), deck('x'))
    const two = saved(base(), deck('y'))
    const stamp = (at: number, device: string) => ({ a: { at, device }, b: { at: 0, device } })
    const left = toWorkspaceDoc(one, stamp(1, 'x'), { at: 0, device: 'x' })
    const right = toWorkspaceDoc(two, stamp(2, 'y'), { at: 0, device: 'y' })
    expect(mergeWorkspace(left, right).teams.a!.value.decks!.map((d) => d.id)).toEqual(['y'])
    expect(mergeWorkspace(right, left)).toEqual(mergeWorkspace(left, right))
  })
})
