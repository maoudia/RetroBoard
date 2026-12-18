import { nextTick, ref, watch } from 'vue'
import { describe, expect, it, vi } from 'vitest'

/** The save-a-file proposal of a room (change poker-in-retroboard, 8.1): once per room, when the cards turn over, only if the browser may clear it. */
vi.stubGlobal('watch', watch)
vi.mock('~/poker/strings', () => ({ pt: (k: string) => k }))

function setup(persisted: boolean | null, allowed = true) {
  const pushed: { text: string; action: { run: () => void; testid: string } }[] = []
  const seen = new Set<string>()
  vi.stubGlobal('usePersistenceStore', () => ({
    persisted,
    propose: (id: string) => (allowed && !seen.has(id) ? (seen.add(id), true) : false),
  }))
  vi.stubGlobal('useToasts', () => ({
    push: (text: string, _kind: string, _ms: number, action: { run: () => void; testid: string }) =>
      pushed.push({ text, action }),
  }))
  return pushed
}

describe('usePokerDurability', () => {
  it('proposes a file when the cards turn over, once per room', async () => {
    const pushed = setup(false)
    const { usePokerDurability } = await import('../app/composables/usePokerDurability')
    const revealed = ref<boolean | undefined>(false)
    const open = vi.fn()
    usePokerDurability(ref('room-1'), revealed, open)
    revealed.value = true
    await nextTick()
    expect(pushed).toHaveLength(1)
    expect(pushed[0]!.text).toBe('poker.durability.propose')
    expect(pushed[0]!.action.testid).toBe('durability-propose-save')
    pushed[0]!.action.run()
    expect(open).toHaveBeenCalledOnce()
    revealed.value = false
    await nextTick()
    revealed.value = true
    await nextTick()
    expect(pushed).toHaveLength(1)
  })

  it('says nothing when the browser keeps the room, or when there is no room', async () => {
    const { usePokerDurability } = await import('../app/composables/usePokerDurability')
    for (const [persisted, room] of [
      [true, 'room-2'],
      [null, 'room-3'],
      [false, ''],
    ] as const) {
      const pushed = setup(persisted)
      const revealed = ref<boolean | undefined>(false)
      usePokerDurability(ref(room), revealed, () => {})
      revealed.value = true
      await nextTick()
      expect(pushed).toHaveLength(0)
    }
  })
})
