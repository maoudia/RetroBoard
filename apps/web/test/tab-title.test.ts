import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BLINK_MS, blinkAllowed, createBlink, titlePrefix } from '../app/utils/tab-title'

describe('title prefix', () => {
  it('shows the whole count and nothing at zero', () => {
    expect(titlePrefix(0)).toBe('')
    expect(titlePrefix(2)).toBe('(2) ')
    expect(titlePrefix(12)).toBe('(12) ')
  })
})

describe('blink rule', () => {
  const on = { enabled: true, reduced: false, hidden: true, count: 1 }
  it('blinks only when asked, hidden, with items and without reduced motion', () => {
    expect(blinkAllowed(on)).toBe(true)
    expect(blinkAllowed({ ...on, enabled: false })).toBe(false)
    expect(blinkAllowed({ ...on, reduced: true })).toBe(false)
    expect(blinkAllowed({ ...on, hidden: false })).toBe(false)
    expect(blinkAllowed({ ...on, count: 0 })).toBe(false)
  })
})

describe('blink timer', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('alternates every beat and puts the prefix back on stop', () => {
    const beats: boolean[] = []
    const b = createBlink((p) => beats.push(p))
    b.start()
    vi.advanceTimersByTime(BLINK_MS)
    vi.advanceTimersByTime(BLINK_MS)
    expect(beats).toEqual([false, true])
    vi.advanceTimersByTime(BLINK_MS)
    b.stop()
    expect(beats).toEqual([false, true, false, true])
    expect(b.running).toBe(false)
    vi.advanceTimersByTime(BLINK_MS * 3)
    expect(beats).toHaveLength(4)
  })

  it('runs one timer however often it is started, and stop is silent when idle', () => {
    const beats: boolean[] = []
    const b = createBlink((p) => beats.push(p))
    b.stop()
    expect(beats).toEqual([])
    b.start()
    b.start()
    expect(b.running).toBe(true)
    vi.advanceTimersByTime(BLINK_MS)
    expect(beats).toEqual([false])
  })
})
