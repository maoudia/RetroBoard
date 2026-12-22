import type { SyncOutcome } from '@retroboard/application'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { badgeSide, dock, mirror, nextPlace, NO_INSETS, rest, stepFree } from '../app/utils/chat-dock'
import { createVaultScheduler } from '../app/utils/vault-scheduler'

const S = { w: 400, h: 800 }

describe('chat dock, remaining shapes', () => {
  it('centres a free drop when the window leaves no room', () => {
    expect(dock({ x: 5, y: 5 }, { w: 10, h: 10 }, NO_INSETS, 'free')).toEqual({ mode: 'free', x: 0.5, y: 0.5 })
  })

  it('snaps to the vertical edge a corner drop is closer to', () => {
    expect(dock({ x: 40, y: 20 }, S, NO_INSETS)).toMatchObject({ edge: 'top', at: 0 })
    expect(dock({ x: 360, y: 20 }, S, NO_INSETS)).toMatchObject({ edge: 'top', at: 1 })
    expect(dock({ x: 40, y: 780 }, S, NO_INSETS)).toMatchObject({ edge: 'bottom', at: 0 })
    expect(dock({ x: 360, y: 780 }, S, NO_INSETS)).toMatchObject({ edge: 'bottom', at: 1 })
  })

  it('stays where it is when a free place has no free slot', () => {
    const everything = [{ x: 0, y: 0, w: 400, h: 800 }]
    const p = rest({ mode: 'free', x: 0.5, y: 0.5 }, S, NO_INSETS, everything)
    expect(p).toEqual(rest({ mode: 'free', x: 0.5, y: 0.5 }, S, NO_INSETS))
  })

  it('mirrors a free place across the screen', () => {
    expect(mirror({ mode: 'free', x: 0.25, y: 0.4 })).toEqual({ mode: 'free', x: 0.75, y: 0.4 })
  })

  it('puts the badge on the inner side for every kind of place', () => {
    expect(badgeSide({ mode: 'free', x: 0.2, y: 0.2 })).toEqual({ h: 'right', v: 'bottom' })
    expect(badgeSide({ mode: 'free', x: 0.8, y: 0.8 })).toEqual({ h: 'left', v: 'top' })
    expect(badgeSide({ mode: 'snap', edge: 'left', at: 0.9 })).toEqual({ h: 'right', v: 'top' })
    expect(badgeSide({ mode: 'snap', edge: 'right', at: 0.9 })).toEqual({ h: 'left', v: 'top' })
    expect(badgeSide({ mode: 'snap', edge: 'right', at: 0.1 })).toEqual({ h: 'left', v: 'bottom' })
  })

  it('moves from a free place to the next snap place', () => {
    expect(nextPlace({ mode: 'free', x: 0, y: 0 }, 'right')).toEqual({ mode: 'snap', edge: 'top', at: 0.5 })
  })

  it('steps a free place left and up', () => {
    const p = { mode: 'free', x: 0.5, y: 0.5 } as const
    const left = stepFree(p, 'left', S, NO_INSETS)
    const up = stepFree(p, 'up', S, NO_INSETS)
    expect(left.mode === 'free' && left.x < 0.5 && left.y === 0.5).toBe(true)
    const right = stepFree(p, 'right', S, NO_INSETS)
    const down = stepFree(p, 'down', S, NO_INSETS)
    expect(right.mode === 'free' && right.x > 0.5 && right.y === 0.5).toBe(true)
    expect(down.mode === 'free' && down.y > 0.5 && down.x === 0.5).toBe(true)
    expect(up.mode === 'free' && up.y < 0.5 && up.x === 0.5).toBe(true)
  })
})

describe('vault scheduler, stopped during a pass', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  it('does not plan a timer when it was stopped while the pass ran', async () => {
    let release: (o: SyncOutcome) => void = () => {}
    const timers: unknown[] = []
    const s = createVaultScheduler({
      run: () => new Promise<SyncOutcome>((r) => (release = r)),
      lockName: 'x',
      now: () => 0,
      setTimer: (_fn, ms) => timers.push(ms),
      clearTimer: () => {},
      visible: () => true,
      boardOpen: () => false,
      onState: () => {},
    })
    s.start()
    s.stop()
    timers.length = 0
    release({ status: 'synced' })
    await vi.advanceTimersByTimeAsync(0)
    expect(timers).toEqual([])
  })
})
