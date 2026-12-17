/** The landing's choice (Retro or Estimation, one `localStorage` key, change poker-in-retroboard S3): the one "New" of the menus and the library follows it, and the creation page lets the person switch. */
export const LANDING_KIND_KEY = 'retroboard:landing:kind'

export function newTarget(): { path: string; query?: { kind: 'poker' } } {
  try {
    if (localStorage.getItem(LANDING_KIND_KEY) === 'poker') return { path: '/new', query: { kind: 'poker' } }
  } catch {
    /* private mode: a retro */
  }
  return { path: '/new' }
}
