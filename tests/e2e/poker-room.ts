import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test'

/** Shared set-up of the poker specs that need a room of several people on one real relay (change scrum-poker). */
export const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
/** The participant link of a room, from the moderator's address: the room page never prints it. */
export const participantLink = (page: Page) =>
  page.url().replace(/(#q=[A-Za-z0-9_-]{65})[A-Za-z0-9_-]+((?:&[a-z]=[A-Za-z0-9_-]+)*)$/, '$1$2')

/** A tool of the room's bar. Under 1024 px (a phone or a tablet) the tools sit behind the More button, which this opens first. */
export async function barTool(page: Page, testId: string) {
  const more = page.getByTestId('poker-more')
  if ((await more.isVisible()) && !(await page.getByTestId('poker-more-panel').isVisible())) await more.click()
  return page.getByTestId(testId)
}

/** The first person creates the room (the Fibonacci deck, or `start` to prepare the start page first); the others join by the link. */
export async function room(
  browser: Browser,
  names: readonly string[],
  start?: (page: Page) => Promise<void>,
  /** Device settings every seat starts with (the UI mode, the variant). */ settings?: Record<string, unknown>,
) {
  const contexts: BrowserContext[] = await Promise.all(names.map(() => browser.newContext(test.info().project.use)))
  if (settings)
    for (const c of contexts)
      await c.addInitScript((s) => localStorage.setItem('retroboard:settings', JSON.stringify(s)), settings)
  const pages = await Promise.all(contexts.map((c) => c.newPage()))
  const errors: string[] = []
  for (const p of pages) {
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
  }
  const [first] = pages as [Page, ...Page[]]
  await first.goto('/new?kind=poker')
  await start?.(first)
  await first.getByTestId('poker-start-action').click()
  await first.getByTestId('name-input').fill(names[0]!)
  await first.getByTestId('name-save').click()
  await expect(first.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  for (const [i, page] of pages.entries()) {
    if (i === 0) continue
    await page.goto(participantLink(first))
    await page.getByTestId('name-input').fill(names[i]!)
    await page.getByTestId('name-save').click()
    await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  }
  return { pages, contexts, errors }
}

/** Makes a deck from a list on the start page: the builder's "Import a list", then "Use this deck" (the typed list of the start page is gone). */
export async function buildDeck(page: Page, list: string) {
  await page.getByTestId('poker-deck-make').click()
  await page.getByTestId('poker-builder-menu').click()
  await page.getByTestId('poker-builder-import').click()
  await page.getByTestId('poker-deck-import-text').fill(list)
  await page.getByTestId('poker-deck-import-replace').click()
  await page.getByTestId('poker-builder-use').click()
  await expect(page.getByTestId('poker-builder-strip')).toHaveCount(0)
}
