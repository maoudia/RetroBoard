/**
 * The look of the pages of the brand (change home-look): three knobs, kept on this device. It never touches a board, whose theme is the
 * facilitator's. The values of the sky and of the shade are those of packages/ui/src/material.css, turned by the hand.
 */
/** What the plates and the buttons are made of: glass over the sky, a shape moulded in the page, or a flat print with its outline. */
export const MATERIALS = ['glass', 'soft', 'matte'] as const
export type Material = (typeof MATERIALS)[number]
export interface Look {
  material: Material
  /** 0 to 24. It also says light or dark. */
  hour: number
  /** Degrees added to every colour. */
  hue: number
  /** How far the plates stand from the sky, 0 to 1. */
  depth: number
}
export const DEFAULT_LOOK: Look = { material: 'glass', hour: 12, hue: 0, depth: 0.5 }
export const LOOK_KEY = 'retroboard:look'

const within = (v: unknown, max: number, fallback: number) =>
  typeof v === 'number' && v >= 0 && v <= max ? v : fallback
/** A stored look, whatever was stored. */
export const parseLook = (v: unknown): Look => {
  const l = (typeof v === 'object' && v ? v : {}) as Partial<Look>
  return {
    material: MATERIALS.find((m) => m === l.material) ?? DEFAULT_LOOK.material,
    hour: within(l.hour, 24, DEFAULT_LOOK.hour),
    hue: within(l.hue, 360, DEFAULT_LOOK.hue),
    depth: within(l.depth, 1, DEFAULT_LOOK.depth),
  }
}
export const isNight = (hour: number) => hour < 7 || hour >= 19
export const clock = (hour: number) =>
  `${String(Math.floor(hour) % 24).padStart(2, '0')}:${String(Math.round((hour % 1) * 60)).padStart(2, '0')}`

const SKY = {
  light: { a: [0.83, 0.095, 240], b: [0.88, 0.08, 62], c: [0.87, 0.07, 205] },
  dark: { a: [0.36, 0.13, 268], b: [0.32, 0.09, 42], c: [0.3, 0.08, 220] },
} as const
const SHADE = { light: '68 92 138', dark: '0 0 0' } as const

/** The CSS variables of a look, none when it is the one of the brand: the page then keeps its stylesheet. */
export function lookVars(look: Look, variant: 'light' | 'dark'): Record<string, string> {
  if (Object.entries(DEFAULT_LOOK).every(([k, v]) => k === 'material' || look[k as keyof Look] === v)) return {}
  // Dawn and dusk warm the light that comes from the right.
  const glow = Math.max(0, 1 - Math.min(Math.abs(look.hour - 7), Math.abs(look.hour - 19)) / 3)
  const sky = SKY[variant]
  const colour = ([l, c, h]: readonly [number, number, number], more = 0) =>
    `oklch(${l} ${(c + more).toFixed(3)} ${(h + look.hue) % 360})`
  return {
    '--sky-a': colour(sky.a),
    '--sky-b': colour(sky.b, glow * 0.07),
    '--sky-c': colour(sky.c),
    '--shade': `rgb(${SHADE[variant]} / ${Math.min(1, look.depth * 2)})`,
    '--look-hue': String(look.hue),
  }
}
