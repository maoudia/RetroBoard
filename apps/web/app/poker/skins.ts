/**
 * The card skin of every theme (change poker-deck-studio, S5): how the face and the back of a card look under it. A skin names shapes and patterns
 * only; the colours are the tokens of the theme, painted by `PokerCard.vue`. A theme without a skin fails `apps/web/test/poker-skins.test.ts`.
 */
export type CardEdge = 'solid' | 'double' | 'stitch'
export type CardBack = 'lattice' | 'grid' | 'hatch' | 'rules' | 'ring' | 'web' | 'snow' | 'circuit' | 'petals'

export interface CardSkin {
  /** The border of the face: one line, two, or one with dashes sewn inside. */
  readonly edge: CardEdge
  /** A factor of the card radius, or chamfered corners. */
  readonly corner: number | 'cut'
  readonly back: CardBack
  /** Percent of the accent mixed into the face, 0 to 12. */
  readonly tint: number
  /** The line cap and join of every picture. */
  readonly stroke: 'round' | 'square'
}

const skin = (
  edge: CardEdge,
  corner: CardSkin['corner'],
  back: CardBack,
  tint: number,
  stroke: CardSkin['stroke'] = 'round',
): CardSkin => ({ edge, corner, back, tint, stroke })

export const DEFAULT_SKIN = skin('solid', 1, 'lattice', 0)

export const CARD_SKINS: Readonly<Record<string, CardSkin>> = {
  studio: DEFAULT_SKIN,
  corporate: skin('solid', 0.4, 'grid', 0, 'square'),
  slate: skin('solid', 0.8, 'hatch', 4, 'square'),
  paper: skin('stitch', 1, 'rules', 6),
  minimal: skin('solid', 0.3, 'ring', 0),
  halloween: skin('double', 1, 'web', 0),
  noel: skin('double', 1, 'snow', 0),
  cyber: skin('solid', 'cut', 'circuit', 3, 'square'),
  sakura: skin('solid', 1.4, 'petals', 5),
  // The genre themes (change themes-pop-culture) share the patterns, each with an edge and a corner of its own.
  galactic: skin('double', 0.4, 'snow', 3),
  buccaneer: skin('stitch', 0.8, 'hatch', 6),
  spellbook: skin('double', 'cut', 'rules', 4, 'square'),
  nightrace: skin('solid', 'cut', 'grid', 3, 'square'),
  critters: skin('stitch', 1.4, 'petals', 5),
  studiolamp: skin('solid', 1.4, 'ring', 4),
  kingdoms: skin('double', 0.8, 'lattice', 5),
  neoncity: skin('double', 0.4, 'circuit', 3, 'square'),
}

export const skinOf = (themeId: string): CardSkin => CARD_SKINS[themeId] ?? DEFAULT_SKIN
