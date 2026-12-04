import type { ActivityEvent } from '@retroboard/application'

type Tr = (key: never, params?: Record<string, string | number>) => string

/**
 * The one line of a published batch, for the toast and the activity feed (change publish-announcements):
 * "Alex published 4 ideas to Wish List", or "6 people published 23 ideas". Never the text of an idea; no name reads "Someone".
 */
export function publishLabel(e: Pick<ActivityEvent, 'name' | 'column' | 'count' | 'people'>, t: Tr): string {
  const n = e.count ?? 0
  if (e.people !== undefined) return t('activity.publishedMany' as never, { people: e.people, n })
  return t('activity.published' as never, { name: e.name ?? t('notice.someone' as never), n, column: e.column ?? '' })
}
