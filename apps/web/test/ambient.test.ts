import { describe, expect, it } from 'vitest'
import { AMBIENT, createFrameBudget, FRAME_BUDGET_MS, makeParticle, stepParticle } from '../app/utils/ambient'

const seq = (...v: number[]) => {
  let i = 0
  return () => v[i++ % v.length]!
}

describe('ambient kit', () => {
  it('has a row for every effect with sprites, a bounded count and a visible alpha', () => {
    for (const [kind, spec] of Object.entries(AMBIENT)) {
      expect(spec.sprites.length, kind).toBeGreaterThan(0)
      expect(spec.count, kind).toBeGreaterThan(0)
      expect(spec.count, kind).toBeLessThanOrEqual(60)
      expect(spec.alpha, kind).toBeGreaterThan(0)
      expect(spec.alpha, kind).toBeLessThanOrEqual(1)
    }
  })

  it('places an initial particle on the screen and a new one above it', () => {
    const spec = AMBIENT.stars
    const first = makeParticle(spec, 1000, 500, true, seq(0.5))
    expect(first.x).toBe(500)
    expect(first.y).toBe(250)
    expect(makeParticle(spec, 1000, 500, false, seq(0.5)).y).toBe(-30)
  })

  it('starts a rising particle under the screen and a left-entering one above it', () => {
    for (const kind of ['sparks', 'embers'] as const) {
      expect(AMBIENT[kind].rises, kind).toBe(true)
      expect(AMBIENT[kind].vy[0] + AMBIENT[kind].vy[1], kind).toBeLessThan(0)
      expect(makeParticle(AMBIENT[kind], 1000, 500, false, seq(0.5)).y, kind).toBe(530)
      expect(makeParticle(AMBIENT[kind], 1000, 500, true, seq(0.5)).y, kind).toBe(250)
    }
    for (const kind of ['stars', 'drift', 'rain', 'leaves', 'dust', 'streaks'] as const) {
      expect(AMBIENT[kind].rises, kind).toBe(false)
      expect(makeParticle(AMBIENT[kind], 1000, 500, false, seq(0.5)).y, kind).toBe(-30)
    }
  })

  it('gives each genre effect its own motion: rain falls fast, streaks run sideways, the rest drifts slowly', () => {
    expect(AMBIENT.rain.vy[0]).toBeGreaterThanOrEqual(3)
    expect(AMBIENT.streaks.entersLeft).toBe(true)
    expect(AMBIENT.streaks.vx[0]).toBeGreaterThan(AMBIENT.streaks.vy[0] + 1)
    for (const kind of ['sparks', 'leaves', 'dust', 'embers'] as const)
      expect(Math.abs(AMBIENT[kind].vy[0]), kind).toBeLessThan(1)
  })

  it('draws the speed, size and glyph from the spec', () => {
    const spec = AMBIENT.drift
    const p = makeParticle(spec, 100, 100, true, seq(0, 0, 0, 0, 0, 0, 0, 0.99))
    expect(p.vx).toBe(spec.vx[0])
    expect(p.vy).toBe(spec.vy[0])
    expect(p.s).toBe(spec.size[0])
    expect(p.ch).toBe(spec.sprites[spec.sprites.length - 1])
  })

  it('moves a particle by its speed, with a sway only where the spec asks for one', () => {
    const still = { x: 0, y: 0, vx: 1, vy: 2, s: 10, r: 0, vr: 0.01, ch: 'x' }
    stepParticle({ ...AMBIENT.matrix, swayX: 0, swayY: 0 }, still, 1234)
    expect(still).toMatchObject({ x: 1, y: 2, r: 0.01 })
    const swaying = { ...still, x: 0, y: 0, r: 0 }
    stepParticle({ ...AMBIENT.matrix, swayX: 0.4, swayY: 0.8 }, swaying, (900 * Math.PI) / 2)
    expect(swaying.x).toBeCloseTo(1.4, 5)
    expect(swaying.y).not.toBe(2)
  })

  it('keeps every particle while the frames stay within the budget', () => {
    const b = createFrameBudget()
    b.reset(40)
    for (let i = 0; i < 90; i++) b.record(FRAME_BUDGET_MS - 0.5)
    expect(b.visible()).toBe(40)
  })

  it('drops a quarter of the particles after a slow window, never below a quarter of the start', () => {
    const b = createFrameBudget()
    b.reset(40)
    for (let i = 0; i < 29; i++) b.record(5)
    expect(b.visible()).toBe(40)
    b.record(5)
    expect(b.visible()).toBe(30)
    for (let i = 0; i < 30 * 10; i++) b.record(5)
    expect(b.visible()).toBe(10)
  })

  it('judges each window on its own and starts again on reset', () => {
    const b = createFrameBudget(2)
    b.reset(20)
    for (let i = 0; i < 30; i++) b.record(3)
    expect(b.visible()).toBe(15)
    for (let i = 0; i < 30; i++) b.record(1)
    expect(b.visible()).toBe(15)
    b.reset(20)
    expect(b.visible()).toBe(20)
  })
})
