/**
 * The Jira import of a poker room (change jira-estimation-import, ADR-0043), the part between the parsers and the room: what the preview shows,
 * which rows are new and which update a story the list already holds, what the cap of the list leaves out, and the stories as the room's events
 * carry them. Pure: the dialog and the client call it, and nothing here reads a file, a clipboard or a network.
 */
import { proposeDeck } from '@retroboard/application'
import { type ImportedStory, type ImportResult, parseJiraSite } from '@retroboard/exporters'
import { isCard, MAX_STORIES, STORY_KEY_RE, type StoryInput, STORY_TITLE_MAX } from '@retroboard/domain'

/** The rows the preview lists before "n more": the preview stays short, the import takes every row. */
export const PREVIEW_ROWS = 50

export type PlanState = 'new' | 'update' | 'over'
export interface PlanRow {
  readonly story: ImportedStory
  readonly state: PlanState
}
export interface ImportPlan {
  readonly rows: readonly PlanRow[]
  readonly added: number
  readonly updated: number
  /** New stories the list has no room for: left out, and said so in the preview. */
  readonly over: number
}

/** The stories of an import in order, each key once (the last row of a key wins its place), classified against the keys the list already holds. */
export function planImport(
  stories: readonly ImportedStory[],
  held: readonly { readonly key: string | null }[],
  max = MAX_STORIES,
): ImportPlan {
  const byKey = new Map<string, ImportedStory>()
  const order: ImportedStory[] = []
  for (const story of stories) {
    if (story.key === null) {
      order.push(story)
      continue
    }
    if (!byKey.has(story.key)) order.push(story)
    byKey.set(story.key, story)
  }
  const keys = new Set(held.map((x) => x.key).filter((k): k is string => k !== null))
  let room = Math.max(0, max - held.length)
  const rows: PlanRow[] = []
  let added = 0
  let updated = 0
  let over = 0
  for (const first of order) {
    const story = first.key === null ? first : byKey.get(first.key)!
    if (story.key !== null && keys.has(story.key)) {
      rows.push({ story, state: 'update' })
      updated++
    } else if (room > 0) {
      room--
      rows.push({ story, state: 'new' })
      added++
    } else {
      rows.push({ story, state: 'over' })
      over++
    }
  }
  return { rows, added, updated, over }
}

/** What a story is called in the room: its title, or its key for an issue pasted by key alone. */
const titleOf = (story: ImportedStory): string =>
  [...(story.title || story.key || '')].slice(0, STORY_TITLE_MAX).join('').trim()

/** The events' stories of a plan: the rows the room takes, each with the ids the caller makes. A value the room would refuse (a key, an estimate) is dropped from its story, never the story. */
export function planStories(plan: ImportPlan, id: () => string): StoryInput[] {
  const out: StoryInput[] = []
  for (const { story, state } of plan.rows) {
    const title = titleOf(story)
    if (state === 'over' || !title) continue
    out.push({
      id: id(),
      title,
      ...(story.key !== null && STORY_KEY_RE.test(story.key) ? { key: story.key } : {}),
      ...(story.type ? { type: story.type } : {}),
      ...(story.estimate !== null && isCard(story.estimate) ? { prior: story.estimate } : {}),
    })
  }
  return out
}

/** The deck the estimates of an import fit, when it is not the one the room has; null when there is nothing to propose or the room already has it. */
export function deckToPropose(result: ImportResult, deck: readonly string[]) {
  const proposal = proposeDeck(result.stories.map((s) => s.estimate))
  return proposal && (proposal.cards.length !== deck.length || proposal.cards.some((c, i) => c !== deck[i]))
    ? proposal
    : null
}

/** The Jira site a pasted link names (`https://acme.atlassian.net/browse/PAY-1` gives `https://acme.atlassian.net`), when every link of the import agrees on one. */
export function siteOf(stories: readonly ImportedStory[]): string | null {
  const sites = new Set(
    stories.map((s) => (s.link === null ? null : parseJiraSite(s.link))).filter((x): x is string => x !== null),
  )
  return sites.size === 1 ? [...sites][0]! : null
}
