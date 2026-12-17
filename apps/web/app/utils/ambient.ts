import type { AmbientKind } from '@retroboard/themes'

/**
 * Ambient effect kit (change themes-pop-culture): one table row per effect, a pure particle step and a frame
 * budget. A new theme adds a row here and an `AmbientKind` in packages/themes; AmbientLayer.vue draws it.
 */
export interface AmbientSpec {
  sprites: readonly string[]
  count: number
  /** Glyph size in px: base plus a random spread. */
  size: readonly [number, number]
  alpha: number
  /** Horizontal speed: base plus random spread; vertical likewise (negative base lets a sprite rise). */
  vx: readonly [number, number]
  vy: readonly [number, number]
  /** Sine drift added to x and y, in px per frame. */
  swayX: number
  swayY: number
  rotates: boolean
  twinkle: boolean
  /** Drawn in the theme accent instead of the glyph colours (code rain, starfield). */
  tinted: boolean
  mono: boolean
  /** Re-enters from the left edge (bats, ships) instead of the top. */
  entersLeft: boolean
  /** Starts below the screen and rises (sparks, embers) instead of falling from the top. */
  rises: boolean
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  s: number
  r: number
  vr: number
  ch: string
}

const base = {
  swayX: 0,
  swayY: 0,
  rotates: true,
  twinkle: false,
  tinted: false,
  mono: false,
  entersLeft: false,
  rises: false,
  alpha: 0.5,
} as const

export const AMBIENT: Record<Exclude<AmbientKind, 'none'>, AmbientSpec> = {
  bats: {
    ...base,
    sprites: ['\u{1F987}', '\u{1F47B}', '\u{1F577}\u{FE0F}'],
    count: 14,
    size: [20, 14],
    vx: [0.5, 1.2],
    vy: [-0.2, 0.4],
    swayY: 0.8,
    entersLeft: true,
  },
  snow: {
    ...base,
    sprites: ['\u{2744}\u{FE0F}', '\u{2745}', '\u{2746}'],
    count: 46,
    size: [12, 12],
    vx: [-0.3, 0.6],
    vy: [0.35, 0.9],
    swayX: 0.4,
  },
  matrix: {
    ...base,
    sprites: ['0', '1', '\u{30A2}', '\u{30B7}', '{', '}', '<', '>'],
    count: 36,
    size: [14, 12],
    vx: [-0.3, 0.6],
    vy: [0.35, 1.6],
    rotates: false,
    tinted: true,
    mono: true,
    alpha: 0.28,
  },
  petals: {
    ...base,
    sprites: ['\u{1F338}', '\u{1F33A}'],
    count: 26,
    size: [12, 12],
    vx: [-0.3, 0.6],
    vy: [0.35, 0.9],
    swayX: 0.4,
  },
  // Galactic: a slow starfield that twinkles, tinted with the theme accent.
  stars: {
    ...base,
    sprites: ['\u{2726}', '\u{2727}', '\u{22C6}', '\u{00B7}'],
    count: 48,
    size: [8, 14],
    vx: [-0.05, 0.1],
    vy: [0.05, 0.25],
    rotates: false,
    twinkle: true,
    tinted: true,
    alpha: 0.7,
  },
  // Buccaneer: anchors, compasses and coins drifting down like flotsam.
  drift: {
    ...base,
    sprites: ['\u{2693}', '\u{1F9ED}', '\u{1FA99}'],
    count: 16,
    size: [16, 12],
    vx: [-0.2, 0.4],
    vy: [0.2, 0.5],
    swayX: 0.5,
    swayY: 0.2,
    alpha: 0.4,
  },
  // Spellbook: sparks rising and twinkling like magic dust.
  sparks: {
    ...base,
    sprites: ['\u{2726}', '\u{2727}', '\u{2728}', '\u{22C6}'],
    count: 30,
    size: [10, 12],
    vx: [-0.15, 0.3],
    vy: [-0.7, -0.3],
    swayX: 0.35,
    rotates: false,
    twinkle: true,
    tinted: true,
    alpha: 0.65,
    rises: true,
  },
  // Night Race: speed lines racing in from the left.
  streaks: {
    ...base,
    sprites: ['\u{2501}', '\u{2500}', '\u{2015}'],
    count: 22,
    size: [18, 18],
    vx: [4, 5],
    vy: [-0.05, 0.1],
    rotates: false,
    tinted: true,
    alpha: 0.3,
    entersLeft: true,
  },
  // Pocket Critters: leaves tumbling down.
  leaves: {
    ...base,
    sprites: ['\u{1F343}', '\u{1F33F}', '\u{1F340}'],
    count: 22,
    size: [14, 10],
    vx: [-0.2, 0.5],
    vy: [0.3, 0.7],
    swayX: 0.5,
    swayY: 0.1,
    alpha: 0.45,
  },
  // Studio Lamp: slow motes of dust floating in the lamp light.
  dust: {
    ...base,
    sprites: ['\u{00B7}', '\u{2022}', '\u{2219}'],
    count: 40,
    size: [10, 14],
    vx: [-0.08, 0.16],
    vy: [-0.08, 0.2],
    swayX: 0.2,
    swayY: 0.15,
    rotates: false,
    twinkle: true,
    tinted: true,
    alpha: 0.5,
  },
  // Kingdoms: torch embers drifting up.
  embers: {
    ...base,
    sprites: ['\u{2022}', '\u{00B7}', '\u{2726}'],
    count: 28,
    size: [8, 10],
    vx: [-0.2, 0.4],
    vy: [-0.6, -0.25],
    swayX: 0.4,
    rotates: false,
    twinkle: true,
    tinted: true,
    alpha: 0.6,
    rises: true,
  },
  // Neon City: fast thin rain.
  rain: {
    ...base,
    sprites: ['\u{2502}', '\u{00A6}', '\u{2575}'],
    count: 44,
    size: [12, 10],
    vx: [-0.1, 0.2],
    vy: [3, 3],
    rotates: false,
    tinted: true,
    mono: true,
    alpha: 0.3,
  },
}

/** A new particle; `initial` scatters it over the screen, otherwise it enters from the top. `rand` is injected so tests are deterministic. */
export function makeParticle(spec: AmbientSpec, w: number, h: number, initial: boolean, rand: () => number): Particle {
  return {
    x: rand() * w,
    y: initial ? rand() * h : spec.rises ? h + 30 : -30,
    vx: spec.vx[0] + rand() * spec.vx[1],
    vy: spec.vy[0] + rand() * spec.vy[1],
    s: spec.size[0] + rand() * spec.size[1],
    r: rand() * 6,
    vr: (rand() - 0.5) * 0.02,
    ch: spec.sprites[Math.floor(rand() * spec.sprites.length)]!,
  }
}

/** One animation step at time `t` (ms). */
export function stepParticle(spec: AmbientSpec, p: Particle, t: number): void {
  p.x += p.vx + (spec.swayX ? Math.sin(t / 900 + p.r) * spec.swayX : 0)
  p.y += p.vy + (spec.swayY ? Math.sin(t / 500 + p.r) * spec.swayY : 0)
  p.r += p.vr
}

export const FRAME_BUDGET_MS = 2
const WINDOW = 30

export interface FrameBudget {
  /** Starts again for an effect of `count` particles. */
  reset: (count: number) => void
  /** Records the milliseconds one frame took to draw. */
  record: (ms: number) => void
  /** How many particles to draw now. */
  visible: () => number
}

/**
 * Keeps an effect under FRAME_BUDGET_MS per frame: after each window of frames whose average is over budget, a
 * quarter of the particles are dropped (never below a quarter of the start). The visual stays alive on slow devices.
 */
export function createFrameBudget(limit = FRAME_BUDGET_MS): FrameBudget {
  let total = 0,
    shown = 0,
    spent = 0,
    frames = 0
  return {
    reset(count) {
      total = count
      shown = count
      spent = 0
      frames = 0
    },
    record(ms) {
      spent += ms
      frames++
      if (frames < WINDOW) return
      if (spent / frames > limit) shown = Math.max(Math.ceil(total / 4), Math.floor(shown * 0.75))
      spent = 0
      frames = 0
    },
    visible: () => shown,
  }
}
