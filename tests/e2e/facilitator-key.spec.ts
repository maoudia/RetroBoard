import { expect, test } from '@playwright/test'
import { createBoard, noteByText, publishNote } from './helpers'

/** The facilitator key leaves the address bar (change facilitator-key-out-of-the-address). */
const KEY = /#q=[A-Za-z0-9_-]{66}/

test("a copied address never makes a facilitator; a reload, the back button, another tab and the library keep the creator's role", async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await publishNote(page, 0, 'Keep this')
  await expect(page).toHaveURL(/\/boards#q=[A-Za-z0-9_-]{65}(&|$)/)
  const address = page.url()
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toMatch(KEY)

  // Alice copies her address instead of the invitation: Bob is a participant, with his own name.
  const ctx = await browser.newContext()
  const bob = await ctx.newPage()
  await bob.goto(address)
  await bob.getByTestId('name-input').fill('Bob')
  await bob.getByTestId('name-save').click()
  await expect(noteByText(bob, 'Keep this')).toBeVisible()
  await bob.getByTestId('btn-share').click()
  await expect(bob.getByTestId('share-url')).toBeVisible()
  await expect(bob.getByTestId('share-facilitator-toggle')).toHaveCount(0)
  await expect(bob.getByTestId('share-facilitator-url')).toHaveCount(0)
  await ctx.close()

  // The creator keeps the role: the facilitator link is in the share panel whichever way the board is opened in this browser.
  const facilitates = async (p = page) => {
    await expect(noteByText(p, 'Keep this')).toBeVisible()
    await p.getByTestId('btn-share').click()
    await expect(
      p.getByTestId('share-facilitator-toggle').or(p.getByTestId('share-facilitator-url')).first(),
    ).toBeVisible()
    await p.keyboard.press('Escape')
    await expect(p).toHaveURL(address)
  }
  await facilitates()
  await page.reload()
  await facilitates()
  const second = await page.context().newPage()
  await second.goto(address)
  await facilitates(second)
  await second.close()
  await page.goto('/boards')
  await page.locator('[data-testid^="library-row-"]').getByRole('link').first().click()
  await facilitates()
  await page.goBack()
  await page.goForward()
  await facilitates()
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }))).not.toMatch(
    /q=[A-Za-z0-9_-]{66}/,
  )
})
