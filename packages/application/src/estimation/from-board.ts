/**
 * The things of a retro a poker room can estimate (change poker-in-retroboard, task 7.1): the open actions and the notes of each column,
 * read from a board's snapshot. Pure; the page reads the snapshot, the picker shows these groups and the room gets the chosen titles.
 */
import { STORY_TITLE_MAX, type Snapshot } from '@retroboard/domain'

export interface BoardStory {
  readonly id: string
  readonly title: string
}
export interface BoardStoryGroup {
  /** `actions`, or the id of a column. */
  readonly id: string
  readonly title: string | null
  readonly items: readonly BoardStory[]
}

const ONE_LINE = (text: string) => [...text.replace(/\s+/g, ' ').trim()].slice(0, STORY_TITLE_MAX).join('')

/** Actions that are still open first, then one group per column that holds a note; empty groups and blank texts are left out. */
export function storiesFromBoard(snap: Pick<Snapshot, 'columns' | 'notes' | 'actions'>): BoardStoryGroup[] {
  const groups: BoardStoryGroup[] = []
  const actions = snap.actions
    .filter((a) => a.status !== 'done' && a.status !== 'dropped')
    .map((a) => ({ id: a.id, title: ONE_LINE(a.text) }))
    .filter((x) => x.title !== '')
  if (actions.length) groups.push({ id: 'actions', title: null, items: actions })
  for (const column of snap.columns) {
    const items = snap.notes
      .filter((n) => n.columnId === column.id)
      .map((n) => ({ id: n.id, title: ONE_LINE(n.text) }))
      .filter((x) => x.title !== '')
    if (items.length) groups.push({ id: column.id, title: column.title, items })
  }
  return groups
}

export interface RoomEstimate {
  readonly title: string
  readonly card: string
}

/**
 * The notes of a board a room's estimates belong to (task 7.3): a story is the first line of a note cut to a story title (`storiesFromBoard`), so a
 * story finds the note whose text makes the same title. A note takes one estimate, and two stories with one title go to two notes.
 */
export function matchEstimates(
  notes: readonly { readonly id: string; readonly text: string }[],
  estimates: readonly RoomEstimate[],
): { item: string; card: string }[] {
  const free = new Map<string, string[]>()
  for (const n of notes) {
    const title = ONE_LINE(n.text)
    if (title !== '') free.set(title, [...(free.get(title) ?? []), n.id])
  }
  return estimates.flatMap((e) => {
    const item = free.get(ONE_LINE(e.title))?.shift()
    return item === undefined ? [] : [{ item, card: e.card }]
  })
}
