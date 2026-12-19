import { describe, expect, it } from 'vitest'
import { createSealedStorage } from '../app/adapters/sealed-storage'
import { leaveEstimates, takeEstimates } from '../app/poker/to-retro'

/** The hand-off of a room's estimates to a board (change poker-in-retroboard, 7.3): sealed at rest, applied once, nothing readable in storage. */
const memory = () => {
  const m = new Map<string, string>()
  return {
    m,
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}
const sealer = {
  seal: async (t: string) => `sealed:${btoa(t.split('').reverse().join(''))}`,
  open: async (s: string) => (s.startsWith('sealed:') ? atob(s.slice(7)).split('').reverse().join('') : null),
}

describe('the hand-off of estimates to a board', () => {
  it('seals the pairs, nudges the board once, and gives them back once', async () => {
    const store = memory()
    const sealed = createSealedStorage(sealer, store)
    const nudged: string[] = []
    await leaveEstimates(sealed, 'board-1', [{ title: 'CANARY-title', card: '5' }], (id) => nudged.push(id))
    expect(nudged).toEqual(['board-1'])
    expect(JSON.stringify([...store.m])).not.toContain('CANARY-title')
    expect(await takeEstimates(sealed, 'board-1')).toEqual([{ title: 'CANARY-title', card: '5' }])
    expect(await takeEstimates(sealed, 'board-1')).toEqual([])
  })

  it('keeps one board apart from another and drops what is not a pair', async () => {
    const store = memory()
    const sealed = createSealedStorage(sealer, store)
    await sealed.write('retroboard:estimates-back:b', [{ title: 'ok', card: '3' }, { title: 1 }, null, 'x'])
    expect(await takeEstimates(sealed, 'a')).toEqual([])
    expect(await takeEstimates(sealed, 'b')).toEqual([{ title: 'ok', card: '3' }])
  })

  it('reads nothing back when the sealed value is not an array', async () => {
    const sealed = createSealedStorage(sealer, memory())
    await sealed.write('retroboard:estimates-back:c', { title: 'x', card: '1' })
    expect(await takeEstimates(sealed, 'c')).toEqual([])
  })
})
