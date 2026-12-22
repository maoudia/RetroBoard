import { afterEach, describe, expect, it, vi } from 'vitest'
// @vitest-environment happy-dom
import type { KeyRing } from '@retroboard/domain'
import { openWith, revealKey, roundPub, sealTo } from '../app/estimation/keys'
import { importedEstimates, stashEstimates, takeEstimates } from '../app/estimation/ticket-estimates'

const ring = (pq: boolean) => ({ roomId: 'room-1', roomKey: 'k', pq }) as unknown as KeyRing
const secret = new Uint8Array(32).fill(7)

describe.each([false, true])('the round keys (pq %s)', (pq) => {
  it('seals a card to the published key and opens it with the revealed one', async () => {
    const r = ring(pq)
    const pub = await roundPub(r, secret, 'round-1')
    const revealed = await revealKey(r, secret, 'round-1')
    const sealed = await sealTo(r, pub, 'alice', 3)
    expect(await openWith(r)(revealed, pub, 'alice', sealed)).toBe(3)
    expect(await openWith(r)(revealed, pub, 'bob', sealed)).toBeNull()
  })
})

describe('the estimates waiting for an import', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps them by key, replaces a repeated key and forgets them once taken', () => {
    stashEstimates('r', {})
    expect(takeEstimates('r')).toEqual({})
    stashEstimates('r', { 'A-1': '3' })
    stashEstimates('r', { 'A-1': '5', 'B-2': '8' })
    expect(takeEstimates('r')).toEqual({ 'A-1': '5', 'B-2': '8' })
    expect(takeEstimates('r')).toEqual({})
  })

  it('reads nothing from a value that is not an object or not JSON', () => {
    sessionStorage.setItem('retroboard:ticket-estimates:r', '3')
    expect(takeEstimates('r')).toEqual({})
    sessionStorage.setItem('retroboard:ticket-estimates:r', 'null')
    expect(takeEstimates('r')).toEqual({})
    sessionStorage.setItem('retroboard:ticket-estimates:r', '{nope')
    expect(takeEstimates('r')).toEqual({})
  })

  it('survives a browser that keeps nothing', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    })
    expect(() => stashEstimates('r', { 'A-1': '3' })).not.toThrow()
    expect(takeEstimates('r')).toEqual({})
  })

  it('makes a command for each queued note whose Jira key has a card', () => {
    const notes = [
      { id: 'n1', text: 'A-1 one' },
      { id: 'n2', text: 'no key' },
      { id: 'n3', text: 'A-1 queued out' },
    ]
    const key = (t: string) => (t.startsWith('A-1') ? 'A-1' : null)
    expect(importedEstimates(notes, ['n1', 'n2'], { 'A-1': '5' }, key)).toEqual([{ item: 'n1', card: '5' }])
  })
})
