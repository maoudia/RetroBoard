// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CelebrationId } from '@retroboard/themes'
import { createCelebrationQueue, playCelebration } from '../app/utils/fx'

const IDS: CelebrationId[] = [
  'color',
  'sticky',
  'paper',
  'corporate',
  'minimal',
  'slate',
  'cyber',
  'halloween',
  'noel',
  'sakura',
  'galactic',
  'buccaneer',
  'spellbook',
  'nightrace',
  'critters',
  'studiolamp',
  'kingdoms',
  'neoncity',
  'studio',
]
const look = { colors: ['#111', '#222', '#333', '#444'], label: 'Done' }
let frames: (() => void)[] = []
let ctx: Record<string, unknown>

beforeEach(() => {
  frames = []
  vi.useFakeTimers()
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn))
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  delete document.documentElement.dataset.motion
  document.body.innerHTML = ''
  ctx = {
    scale: vi.fn(),
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
  }
  HTMLCanvasElement.prototype.getContext = (() => ctx) as never
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const playOut = () => {
  for (let i = 0; i < 600 && frames.length; i++) frames.shift()!()
}
const newHost = () => {
  const h = document.createElement('div')
  document.body.appendChild(h)
  return h
}

describe('celebrations, every signature', () => {
  it.each(IDS)('%s plays and leaves nothing behind', (id) => {
    const h = newHost()
    playCelebration([h], id, look)
    const canvas = ['color', 'noel', 'sakura', 'critters'].includes(id)
    expect(canvas ? document.querySelector('canvas') : h.querySelector('[data-celebration]')).not.toBeNull()
    playOut()
    vi.advanceTimersByTime(1200)
    expect(document.querySelector('canvas')).toBeNull()
    expect(h.querySelector('[data-celebration]')).toBeNull()
  })

  it('draws the paths of a shape celebration as svg', () => {
    const h = newHost()
    playCelebration([h], 'slate', look)
    expect(h.querySelectorAll('svg.cele-svg path')).toHaveLength(2)
  })

  it('draws petals and snow with ellipses, and a pixel ratio of zero falls back to one', () => {
    vi.stubGlobal('devicePixelRatio', 0)
    window.devicePixelRatio = 0
    playCelebration([newHost()], 'sakura', look)
    playOut()
    expect(ctx.ellipse).toHaveBeenCalled()
    expect(ctx.scale).toHaveBeenCalledWith(1, 1)
  })

  it('falls back to the confetti for an unknown celebration', () => {
    playCelebration([newHost()], 'unknown' as CelebrationId, look)
    expect(document.querySelector('canvas[data-celebration="confetti"]')).not.toBeNull()
  })

  it('shows the static mark on every host under reduced motion', () => {
    document.documentElement.dataset.motion = 'reduced'
    const hosts = [newHost(), newHost()]
    playCelebration(hosts, 'color', look)
    expect(hosts.every((h) => h.querySelector('[data-celebration="static"]'))).toBe(true)
  })
})

describe('celebration queue', () => {
  it('ignores a second done from the same job', () => {
    const dones: (() => void)[] = []
    const started: number[] = []
    const q = createCelebrationQueue<number>({
      run: (j, done) => {
        started.push(j)
        dones.push(done)
      },
      combine: (js) => js.length,
    })
    q.push(1)
    q.push(2)
    dones[0]!()
    dones[0]!()
    expect(started).toEqual([1, 2])
  })
})
