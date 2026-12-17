/**
 * The story list of a poker room (change scrum-poker, task 4.1): reads a pasted list, one story per line, and cuts it into the batches
 * the room accepts. Pure. A line may start with a bullet or a number ("- ", "* ", "3. ") and with a tracker key ("PAY-123: Pay by card"):
 * the key is kept apart from the title. Blank lines are skipped. A line is never dropped for being long: its title is cut.
 */
import { STORY_BATCH_BYTES, STORY_BATCH_MAX, STORY_TITLE_MAX } from '@retroboard/domain'

export interface ParsedStory {
  readonly title: string
  readonly key?: string
}

const BULLET = /^(?:[-*+•]|\d{1,3}[.)])\s/
/** (Spaces are already single here.) A key at the start of a line, then a separator (colon, dash, tab, space) or the end of the line. */
const LEADING_KEY = /^([A-Z][A-Z0-9]{1,9}-[0-9]{1,7})(?:\s*[:\-–—]\s*|\s|$)/

/** Lines that hold a story; the cap of the list is the room's, the parser only reads. */
export function parseStoryList(text: string): ParsedStory[] {
  const out: ParsedStory[] = []
  for (const raw of text.split(/\r\n|\r|\n/)) {
    // One space between words and none at the ends, so a bullet and a key are read from the first character.
    let line = raw.replace(/\s+/g, ' ').trim().replace(BULLET, '')
    const found = LEADING_KEY.exec(line)
    const key = found?.[1]
    if (key) line = line.slice(found![0].length)
    const title = [...line].slice(0, STORY_TITLE_MAX).join('').trim()
    // A line that is only a key is a story named by its key.
    if (key) out.push({ title: title || key, key })
    else if (title) out.push({ title })
  }
  return out
}

/** Cuts a list into batches of at most 50 stories and 16 KiB of JSON each (the sizes the fold accepts). `idOf` names the story at a position. */
export function storyBatches<T extends object>(stories: readonly T[]): T[][] {
  const batches: T[][] = []
  let batch: T[] = []
  let size = 1
  for (const story of stories) {
    const bytes = JSON.stringify(story).length + 1
    if (batch.length > 0 && (batch.length >= STORY_BATCH_MAX || size + bytes > STORY_BATCH_BYTES)) {
      batches.push(batch)
      batch = []
      size = 1
    }
    batch.push(story)
    size += bytes
  }
  if (batch.length > 0) batches.push(batch)
  return batches
}
