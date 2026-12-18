import { describe, expect, it } from 'vitest'
import { LIMITS } from '@retroboard/domain'
import { noteBatches, planTickets, TICKET_KEY_RE, TICKETS_COLUMN, ticketKey, ticketText } from '../src'

const t = (key: string | null, title: string, estimate?: string | null) => ({ key, title, estimate })
const note = (id: string, text: string) => ({ id, text })

describe('ticket notes', () => {
  it('reads the key a ticket starts with, and only there', () => {
    expect(ticketKey('PROJ-123 Login fails')).toBe('PROJ-123')
    expect(ticketKey('  AB_C-7')).toBe('AB_C-7')
    expect(ticketKey('See PROJ-123')).toBeNull()
    expect(ticketKey('proj-123 lower')).toBeNull()
    expect(ticketKey('PROJ-123abc')).toBeNull()
    expect(TICKET_KEY_RE.test('X-1')).toBe(false)
  })

  it('writes "KEY Title" on one line and cuts it to the note length of the board', () => {
    expect(ticketText(t('PROJ-1', 'Login  fails\nafter reset'), 280)).toBe('PROJ-1 Login fails after reset')
    expect(ticketText(t('PROJ-1', 'PROJ-1 Already starts with it'), 280)).toBe('PROJ-1 Already starts with it')
    expect(ticketText(t(null, 'No key'), 280)).toBe('No key')
    expect(ticketText(t('PROJ-1', ''), 280)).toBe('PROJ-1')
    expect(ticketText(t(null, ''), 280)).toBe('')
    const cut = ticketText(t('PROJ-1', 'x'.repeat(400)), 160)
    expect(cut).toHaveLength(160)
    expect(cut.endsWith('…')).toBe(true)
    expect(ticketText(t('PROJ-1', 'x'.repeat(900)), 10_000).length).toBe(LIMITS.noteText)
  })

  it('drops control characters of hostile input', () => {
    expect(ticketText(t('PROJ-1', 'a\u0000b\u0007c‮d'), 280)).toBe('PROJ-1 abc‮d')
    const long = 'ab'.repeat(10_000)
    expect(ticketText(t(null, long), 280)).toHaveLength(280)
  })
})

describe('the plan of an import', () => {
  it('skips a ticket with neither key nor title', () => {
    expect(planTickets([t(null, ''), t('PROJ-1', 'A')], [], 0, 280)).toMatchObject({ add: ['PROJ-1 A'] })
  })

  it('adds new tickets in the order of the list', () => {
    const plan = planTickets([t('PROJ-2', 'B'), t('PROJ-1', 'A')], [], 0, 280)
    expect(plan).toMatchObject({ add: ['PROJ-2 B', 'PROJ-1 A'], edit: [], same: 0, over: 0, cut: 0 })
  })

  it('is idempotent by key: the same list twice adds nothing, one new title edits that note only', () => {
    const list = [t('PROJ-1', 'A'), t('PROJ-2', 'B')]
    const on = [note('n1', 'PROJ-1 A'), note('n2', 'PROJ-2 B')]
    expect(planTickets(list, on, 2, 280)).toMatchObject({ add: [], edit: [], same: 2 })
    const plan = planTickets([t('PROJ-1', 'A'), t('PROJ-2', 'B changed')], on, 2, 280)
    expect(plan.add).toEqual([])
    expect(plan.edit).toEqual([{ id: 'n2', text: 'PROJ-2 B changed' }])
    expect(plan.same).toBe(1)
  })

  it('finds the note of a key wherever it is, and matches a ticket with no key by its text', () => {
    const plan = planTickets([t(null, 'Fix the build'), t(null, 'New one')], [note('n9', 'Fix the build')], 1, 280)
    expect(plan).toMatchObject({ add: ['New one'], same: 1 })
  })

  it('takes the last title of a key that is twice in the list', () => {
    const plan = planTickets([t('PROJ-1', 'old'), t('PROJ-1', 'new')], [], 0, 280)
    expect(plan.add).toEqual(['PROJ-1 new'])
  })

  it('stops at the 300 notes of a board and says how many did not fit', () => {
    const many = Array.from({ length: 50 }, (_, i) => t(`PROJ-${i + 1}`, 'x'))
    const plan = planTickets(many, [], LIMITS.maxNotes - 20, 280)
    expect(plan.add).toHaveLength(20)
    expect(plan.over).toBe(30)
    expect(planTickets(many, [], LIMITS.maxNotes, 280)).toMatchObject({ add: [], over: 50 })
    // an update still fits on a full board
    const full = planTickets([t('PROJ-1', 'new')], [note('n1', 'PROJ-1 old')], LIMITS.maxNotes, 280)
    expect(full.edit).toHaveLength(1)
  })

  it('counts the tickets cut to the note length, and keeps the estimates by key', () => {
    const plan = planTickets([t('PROJ-1', 'x'.repeat(300), '5'), t('PROJ-2', 'y', null), t(null, 'z', '3')], [], 0, 160)
    expect(plan.cut).toBe(1)
    expect(plan.estimates).toEqual({ 'PROJ-1': '5' })
  })

  it('survives 10,000 lines', () => {
    const many = Array.from({ length: 10_000 }, (_, i) => t(`PROJ-${i + 1}`, `ticket ${i}`))
    const plan = planTickets(many, [], 0, 160)
    expect(plan.add).toHaveLength(LIMITS.maxNotes)
    expect(plan.over).toBe(10_000 - LIMITS.maxNotes)
  })
})

describe('batches', () => {
  it('cuts 45 tickets into two events of at most 30', () => {
    const batches = noteBatches(Array.from({ length: 45 }, (_, i) => i))
    expect(batches.map((b) => b.length)).toEqual([30, 15])
    expect(noteBatches([])).toEqual([])
  })
})

describe('the edges of a ticket line', () => {
  it('names the column the tickets land in', () => {
    expect(TICKETS_COLUMN).toBe('Tickets')
  })

  it('trims the title, keeps a line that is exactly the cap, and cuts before a space without leaving it', () => {
    expect(ticketText(t('K-1', '  Title  '), 280)).toBe('K-1 Title')
    expect(ticketText(t(null, 'abcdefghij'), 10)).toBe('abcdefghij')
    expect(ticketText(t(null, 'abc defg'), 5)).toBe('abc…')
  })

  it('edits the first note that holds a key, not the last', () => {
    const plan = planTickets([t('KEY-1', 'New')], [note('a', 'KEY-1 first'), note('b', 'KEY-1 second')], 2, 280)
    expect(plan.edit).toEqual([{ id: 'a', text: 'KEY-1 New' }])
  })
})
