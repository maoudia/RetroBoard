import { expect, test } from '@playwright/test'
import { axe } from './helpers'

/** Rooms in the one library, and one "New" (change poker-in-retroboard, S5, tasks 3.1 and 3.2). */
const wcag = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
const CANARY = 'Zebra-canary-story-title'

test('a created room is listed with its kind, filtered, reopened, archived and forgotten; no story title is stored in the clear', async ({
  page,
}) => {
  await page.goto('/poker')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('poker-name').fill('Ann')
  await page.getByTestId('poker-name-join').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('poker-stories-open').click()
  await page.getByTestId('poker-story-title').fill(CANARY)
  await page.getByTestId('poker-story-add').click()
  await expect(page.getByTestId('poker-story')).toHaveCount(1)
  await page.keyboard.press('Escape')

  // The tab is closed: the library of another tab finds the room.
  const library = await page.context().newPage()
  await page.close()
  await library.goto('/boards')
  await expect(library.getByTestId('library')).toBeVisible()
  const row = library.locator('[data-testid^="library-row-"]')
  await expect(row).toHaveCount(1)
  await expect(row.locator('[data-testid^="library-kind-"]')).toBeVisible()
  await library.getByTestId('library-kind-retro').click()
  await expect(row).toHaveCount(0)
  await library.getByTestId('library-kind-poker').click()
  await expect(row).toHaveCount(1)
  expect((await axe(library).withTags(wcag).analyze()).violations).toEqual([])

  // Nothing readable of the room's content in the clear storage of this browser.
  const dump = await library.evaluate(async () => {
    const out: string[] = [JSON.stringify(Object.entries(localStorage)), JSON.stringify(Object.entries(sessionStorage))]
    for (const { name } of await indexedDB.databases()) {
      if (!name) continue
      const db = await new Promise<IDBDatabase>((ok, ko) => {
        const r = indexedDB.open(name)
        r.onsuccess = () => ok(r.result)
        r.onerror = () => ko(r.error)
      })
      for (const store of Array.from(db.objectStoreNames)) {
        const all = await new Promise<unknown[]>((ok, ko) => {
          const r = db.transaction(store).objectStore(store).getAll()
          r.onsuccess = () => ok(r.result)
          r.onerror = () => ko(r.error)
        })
        out.push(
          JSON.stringify(all, (_k, v) =>
            v instanceof ArrayBuffer || ArrayBuffer.isView(v)
              ? Array.from(new Uint8Array(v as ArrayBuffer)).join(',')
              : v,
          ),
        )
      }
      db.close()
    }
    return out.join('\n')
  })
  expect(dump).not.toContain(CANARY)

  await row.getByRole('link', { name: /^(Open|Ouvrir)/ }).click()
  await expect(library).toHaveURL(/\/poker\/room#/)
  await expect(library.getByTestId('poker-name').or(library.getByTestId('poker-status'))).toBeVisible()

  await library.goto('/boards')
  await library.locator('[data-testid^="library-archive-"]').click()
  await expect(row).toHaveCount(0)
  await library.getByTestId('library-archived').click()
  await expect(row).toHaveCount(1)
  await library.locator('[data-testid^="library-forget-"]').click()
  await library
    .getByRole('button', { name: /^(Forget|Oublier)/ })
    .last()
    .click()
  await expect(row).toHaveCount(0)
})

test('there is one New, which follows the landing choice, and no separate Scrum Poker entry in the menus', async ({
  page,
}) => {
  await page.goto('/boards')
  await expect(page.getByTestId('library-new')).toHaveAttribute('href', '/new')
  await expect(page.getByTestId('library-poker')).toHaveCount(0)
  await page.goto('/')
  await page.getByTestId('kind-poker').click()
  await page.goto('/boards')
  await expect(page.getByTestId('library-new')).toHaveAttribute('href', '/new?kind=poker')
  await page.getByTestId('library-new').click()
  await expect(page.getByTestId('poker-start')).toBeVisible()
  // The creation page lets the person switch kind.
  await page.getByTestId('new-kind-retro').click()
  await expect(page.getByTestId('new-title')).toBeVisible()
  await expect(page.getByTestId('new-kind-retro')).toHaveAttribute('aria-pressed', 'true')
})
