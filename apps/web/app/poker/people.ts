/**
 * The names of the seats of a room (change poker-in-retroboard, 5.3): the moderator's rename wins over the name the person gave on
 * arrival (`participant.self`), which wins over the one typed with the seat; two seats that read the same are told apart by their rank.
 */
export function seatNames(
  seats: readonly { key: string; name: string }[],
  selfNames: Readonly<Record<string, string>>,
  names: Readonly<Record<string, string>>,
): Map<string, string> {
  const seen = new Map<string, number>()
  const out = new Map<string, string>()
  for (const s of seats) {
    const base = (names[s.key] ?? selfNames[s.key] ?? s.name).trim() || s.name
    const same = (seen.get(base.toLowerCase()) ?? 0) + 1
    seen.set(base.toLowerCase(), same)
    out.set(s.key, same === 1 ? base : `${base} (${same})`)
  }
  return out
}
