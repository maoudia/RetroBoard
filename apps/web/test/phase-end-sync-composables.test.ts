import { nextTick, reactive } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Loose, nuxtEnv } from './nuxt-env'
import { setAttentionSink } from '../app/utils/attention-bus'

let fresh: () => void
const board = reactive({}) as Record<string, Loose>
const announced: string[] = []
beforeAll(async () => {
  ;({ fresh } = await nuxtEnv())
})
beforeEach(() => {
  fresh()
  for (const k of Object.keys(board)) Reflect.deleteProperty(board, k)
  Object.assign(board, { snapshot: null, skew: 0, access: { canSteer: true } })
  announced.length = 0
  useToasts().toasts.value = []
  vi.stubGlobal('useBoardStore', () => board)
  vi.stubGlobal('useLiveAnnouncer', () => ({
    collect: () => {},
    polite: () => {},
    assertive: (t: string) => announced.push(t),
  }))
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('navigator', { languages: ['en'] })
  vi.stubGlobal('onMounted', (fn: () => void) => fn())
  vi.stubGlobal('onBeforeUnmount', () => {})
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-06-01T10:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  setAttentionSink(null)
})

const agendaAt = (current: number, startedAt = Date.now(), plannedMs = 600_000) => ({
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

describe('usePhaseEnd', () => {
  it('warns, ends, nudges the overtime and offers the wrap-up, from transitions only', async () => {
    const raised: unknown[] = []
    setAttentionSink((e) => raised.push(...e))
    const { usePhaseEnd } = await import('../app/composables/usePhaseEnd')
    const settings = useSettingsStore()
    settings.s.sound = false
    const p = usePhaseEnd()
    vi.advanceTimersByTime(500) // no board yet
    const start = Date.now()
    board.snapshot = { agenda: agendaAt(0, start), timer: null }
    vi.advanceTimersByTime(500)
    expect(p.ended.value).toBeNull()
    vi.advanceTimersByTime(9 * 60_000 + 1000 - 500) // just inside the last minute
    expect(useToasts().toasts.value.some((t) => t.tone === 'warn')).toBe(true)
    vi.advanceTimersByTime(60_000)
    expect(p.ended.value).toMatchObject({ source: 'agenda', phase: 'write', next: 'discuss' })
    expect(announced).toHaveLength(1)
    vi.advanceTimersByTime(121_000) // two minutes over
    expect(useToasts().toasts.value.some((t) => t.tone === 'warn')).toBe(true)
    p.dismiss()
    expect(p.ended.value).toBeNull()
    board.snapshot = { agenda: agendaAt(2, start), timer: null } // the retro closes
    vi.advanceTimersByTime(500)
    expect(p.wrapUp.value).toBe(true)
    p.dismissWrapUp()
    expect(p.wrapUp.value).toBe(false)
    expect(raised.length).toBeGreaterThan(0)
  })

  it('plays the chime and drops an obsolete popup when time is added', async () => {
    const { usePhaseEnd } = await import('../app/composables/usePhaseEnd')
    useSettingsStore().patch({ sound: true, phaseWarning: false })
    vi.stubGlobal('window', {})
    const p = usePhaseEnd()
    const start = Date.now()
    board.snapshot = { agenda: agendaAt(1, start, 1000), timer: null } // a phase shorter than the warning
    vi.advanceTimersByTime(500)
    vi.advanceTimersByTime(1500)
    expect(p.ended.value).toMatchObject({ phase: 'discuss', next: null })
    board.snapshot = { agenda: agendaAt(1, Date.now(), 1_000_000), timer: null }
    vi.advanceTimersByTime(500)
    expect(p.ended.value).toBeNull()
    expect(useToasts().toasts.value).toEqual([])
  })

  it('does the same for the shared countdown, without a phase', async () => {
    const { usePhaseEnd } = await import('../app/composables/usePhaseEnd')
    const p = usePhaseEnd()
    const timer = (endsAt: number) => ({ running: true, endsAt, remaining: 0, length: 300_000 })
    board.snapshot = { agenda: null, timer: timer(Date.now() + 301_000) }
    vi.advanceTimersByTime(500)
    vi.advanceTimersByTime(242_000) // just inside the last minute
    expect(useToasts().toasts.value.some((t) => t.tone === 'warn')).toBe(true)
    vi.advanceTimersByTime(60_000)
    expect(p.ended.value).toMatchObject({ source: 'countdown', phase: null })
    board.access = { canSteer: false }
  })
})
