import { reactive } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
let unmount: (() => void) | undefined
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, { snapshot: null, skew: 0, access: { canSteer: true } })
  useToasts().toasts.value = []
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useLiveAnnouncer', () => ({ collect: () => {}, polite: () => {}, assertive: () => {} }))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('navigator', { languages: ['en'] })
  vi.stubGlobal('onMounted', (fn: () => void) => fn())
  vi.stubGlobal('onBeforeUnmount', (fn: () => void) => (unmount = fn))
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-06-01T10:00:00Z'))
})
afterEach(() => {
  unmount?.()
  vi.useRealTimers()
})

const agenda = (current: number, startedAt: number, plannedMs: number) => ({
  current,
  startedAt,
  pausedAt: null,
  rules: false,
  autoPublish: false,
  phases: [
    { id: 'p0', kind: 'write', plannedMs },
    { id: 'p1', kind: 'discuss', plannedMs },
  ],
})
const toasts = () => useToasts().toasts.value

describe('usePhaseEnd gaps', () => {
  it('stays quiet on the last minute and on overtime when phase warnings are off', async () => {
    const { usePhaseEnd } = await import('../app/composables/usePhaseEnd')
    useSettingsStore().patch({ phaseWarning: false, sound: false })
    const p = usePhaseEnd()
    board.snapshot = { agenda: agenda(0, Date.now(), 600_000), timer: null }
    vi.advanceTimersByTime(500)
    vi.advanceTimersByTime(9 * 60_000 + 1000)
    expect(toasts()).toEqual([])
    vi.advanceTimersByTime(60_000 + 130_000)
    expect(p.ended.value).toMatchObject({ source: 'agenda', phase: 'write' })
    expect(toasts()).toEqual([])
  })

  it('stops ticking on unmount', async () => {
    const { usePhaseEnd } = await import('../app/composables/usePhaseEnd')
    usePhaseEnd()
    const clear = vi.spyOn(globalThis, 'clearInterval')
    unmount!()
    expect(clear).toHaveBeenCalled()
  })
})
