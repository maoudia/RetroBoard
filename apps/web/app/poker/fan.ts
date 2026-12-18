/** The geometry of a fan of cards (change poker-deck-studio, S6): which scale cards a hero fan and a tile show, and the angle of each. */

/** The places of `shown` cards drawn from `count` scale cards: the first, the last and the ones between at equal steps (`round(i * (N-1) / (shown-1))`). */
export function fanIndexes(count: number, shown: 3 | 5): number[] {
  if (count <= 0) return []
  const places = Array.from({ length: shown }, (_, i) => Math.round((i * (count - 1)) / (shown - 1)))
  // A deck of fewer cards than the fan shows each card once.
  return places.filter((p, i) => i === 0 || p !== places[i - 1])
}

/** The cards a fan shows, in order. */
export const fanCards = (scale: readonly string[], shown: 3 | 5): string[] =>
  fanIndexes(scale.length, shown).map((i) => scale[i]!)
