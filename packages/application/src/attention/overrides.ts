import { type AttentionCategory, ATTENTION_CATEGORIES } from './categories'

/** What one board changes over the person's global choices (change attention-and-notifications): mute it, or flip single categories. */
export interface BoardAttention {
  muted?: boolean
  cats?: Partial<Record<AttentionCategory, boolean>>
}
export type BoardAttentionMap = Record<string, BoardAttention>

/** The category switches of one board: the global ones, then the board's own; a muted board raises nothing. */
export function applyBoardOverride(
  global: Readonly<Record<AttentionCategory, boolean>>,
  o: BoardAttention | undefined,
): Record<AttentionCategory, boolean> {
  const out = { ...global }
  if (o?.muted) {
    for (const c of ATTENTION_CATEGORIES) out[c.id] = false
    return out
  }
  for (const c of ATTENTION_CATEGORIES) if (typeof o?.cats?.[c.id] === 'boolean') out[c.id] = o.cats[c.id]!
  return out
}

const isEmpty = (o: BoardAttention) => !o.muted && !Object.keys(o.cats ?? {}).length

/** One board's entry after a change; an entry that no longer changes anything is removed, so the map never grows for nothing. */
export function withBoardOverride(
  map: Readonly<BoardAttentionMap>,
  boardId: string,
  change: { muted?: boolean; cat?: { id: AttentionCategory; on: boolean | null } },
): BoardAttentionMap {
  const cur = map[boardId] ?? {}
  const next: BoardAttention = { ...(cur.muted ? { muted: true } : {}), ...(cur.cats ? { cats: { ...cur.cats } } : {}) }
  if (change.muted !== undefined) {
    if (change.muted) next.muted = true
    else delete next.muted
  }
  if (change.cat) {
    const { [change.cat.id]: _dropped, ...kept } = next.cats ?? {}
    const cats = change.cat.on === null ? kept : { ...kept, [change.cat.id]: change.cat.on }
    next.cats = cats
  }
  const { [boardId]: _old, ...rest } = map
  const entry: BoardAttention = {
    ...(next.muted ? { muted: true } : {}),
    ...(Object.keys(next.cats ?? {}).length ? { cats: next.cats } : {}),
  }
  return isEmpty(entry) ? rest : { ...rest, [boardId]: entry }
}

/** A stored map from an older or edited file: only well-formed entries survive. */
export function cleanBoardAttention(raw: unknown): BoardAttentionMap {
  const out: BoardAttentionMap = {}
  // Stryker disable next-line ConditionalExpression: a string or a number has no entries that pass the entry check below, so the type test only saves work
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return out
  for (const [id, v] of Object.entries(raw)) {
    const entry = (typeof v === 'object' && v !== null ? v : {}) as { muted?: unknown; cats?: unknown }
    const stored = (typeof entry.cats === 'object' && entry.cats !== null ? entry.cats : {}) as Record<string, unknown>
    const cats: Partial<Record<AttentionCategory, boolean>> = {}
    for (const c of ATTENTION_CATEGORIES) if (typeof stored[c.id] === 'boolean') cats[c.id] = stored[c.id] as boolean
    const o: BoardAttention = {
      ...(entry.muted === true ? { muted: true } : {}),
      ...(Object.keys(cats).length ? { cats } : {}),
    }
    if (!isEmpty(o)) out[id] = o
  }
  return out
}

/** Keep the boards changed last: the map is local and stays small. */
export function trimBoardAttention(map: Readonly<BoardAttentionMap>, keep: number): BoardAttentionMap {
  const ids = Object.keys(map)
  return Object.fromEntries(ids.slice(Math.max(0, ids.length - keep)).map((id) => [id, map[id]!]))
}
