/** The attention categories (change attention-and-notifications): one table drives the centre, the defaults and the tests. */
export type AttentionCategory =
  'phase' | 'timer' | 'turn' | 'voting' | 'action' | 'mention' | 'callback' | 'idea' | 'chat' | 'presence' | 'presenter'

export type AttentionImportance = 'important' | 'quiet'
/** Panel a click on a system notification opens. */
export type AttentionTarget = 'board' | 'chat' | 'actions' | 'talk'

export interface CategoryInfo {
  id: AttentionCategory
  importance: AttentionImportance
  /** On for a person who never opened the centre. */
  default: boolean
  /** i18n key of the label in the centre; the notification title is `<labelKey>.title`. */
  labelKey: string
  target: AttentionTarget
}

const important = (id: AttentionCategory, target: AttentionTarget): CategoryInfo => ({
  id,
  importance: 'important',
  default: true,
  labelKey: `attention.cat.${id}`,
  target,
})
const quiet = (id: AttentionCategory, target: AttentionTarget): CategoryInfo => ({
  id,
  importance: 'quiet',
  default: false,
  labelKey: `attention.cat.${id}`,
  target,
})

export const ATTENTION_CATEGORIES: readonly CategoryInfo[] = [
  important('phase', 'board'),
  important('timer', 'board'),
  important('turn', 'talk'),
  important('voting', 'board'),
  important('action', 'actions'),
  important('mention', 'chat'),
  important('callback', 'board'),
  quiet('idea', 'board'),
  quiet('chat', 'chat'),
  quiet('presence', 'board'),
  quiet('presenter', 'board'),
]

export const categoryInfo = (id: AttentionCategory): CategoryInfo => ATTENTION_CATEGORIES.find((c) => c.id === id)!

/** The defaults of a person who never opened the centre. */
export const defaultAttentionEnabled = (): Record<AttentionCategory, boolean> =>
  Object.fromEntries(ATTENTION_CATEGORIES.map((c) => [c.id, c.default])) as Record<AttentionCategory, boolean>

/** The person's own switches over the defaults of the table; an unknown category in a stored file is ignored. */
export const resolveAttentionEnabled = (
  overrides: Readonly<Record<string, unknown>> | null | undefined,
): Record<AttentionCategory, boolean> => {
  const out = defaultAttentionEnabled()
  for (const c of ATTENTION_CATEGORIES)
    if (typeof overrides?.[c.id] === 'boolean') out[c.id] = overrides[c.id] as boolean
  return out
}

/** Do not disturb: 0 is off, -1 until the person turns it off, otherwise the time it ends. */
export const DND_FOREVER = -1
export const dndActive = (until: number, now: number): boolean => until === DND_FOREVER || until > now
/** The end time of "for N minutes" from now. */
export const dndUntil = (minutes: number, now: number): number => now + minutes * 60_000

/** The old single "system notification" switch becomes the centre: whoever had it on keeps the timer and the phase categories on, with the permission already given. */
export const migrateSystemNotify = (stored: Readonly<Record<string, unknown>>): Record<string, unknown> => {
  if (stored.systemNotify !== true || stored.attnCats !== undefined) return { ...stored }
  return { ...stored, attnCats: { timer: true, phase: true } }
}
