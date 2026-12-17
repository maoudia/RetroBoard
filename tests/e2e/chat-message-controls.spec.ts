import { expect, type Page, test } from '@playwright/test'
import { axe, createBoard, join, settle } from './helpers'

const rowOf = (page: Page, text: string) => page.locator('[data-testid^="chat-row-"]').filter({ hasText: text })
const say = async (page: Page, text: string) => {
  await page.getByTestId('chat-input').fill(text)
  await page.getByTestId('chat-send').click()
}
const openChat = async (page: Page) => {
  await page.getByTestId('btn-chat').scrollIntoViewIfNeeded()
  await page.getByTestId('btn-chat').click()
  await expect(page.getByTestId('chat-panel')).toBeVisible()
}

async function room(page: Page, browser: Parameters<typeof join>[0]) {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await page.getByTestId('btn-share').click()
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  const bob = await join(browser, link, 'Bob')
  const carol = await join(browser, link, 'Carol')
  for (const p of [page, bob.page, carol.page]) await openChat(p)
  return { bob, carol }
}

for (const width of [1280, 360]) {
  test(`edit, delete and moderate chat messages at ${width}px (change chat-message-controls)`, async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    const { bob, carol } = await room(page, browser)
    await bob.page.setViewportSize({ width, height: 800 })

    // Bob (author) writes, edits: everyone sees the new text with the mark; same text leaves no mark.
    await say(bob.page, 'Five more minuts?')
    await expect(page.getByTestId('chat-log')).toContainText('Five more minuts?')
    await rowOf(bob.page, 'Five more minuts?').locator('[data-testid^="chat-more-"]').click()
    await bob.page.locator('[data-testid$="-item"]').click()
    await bob.page.locator('[data-testid^="chat-edit-"]:is(textarea)').fill('Five more minutes?')
    await bob.page.keyboard.press('Enter')
    for (const p of [page, carol.page, bob.page]) {
      await expect(rowOf(p, 'Five more minutes?')).toBeVisible()
      await expect(rowOf(p, 'Five more minutes?').locator('[data-testid^="chat-edited-"]')).toBeVisible()
    }

    // Escape cancels the edit and keeps the drawer open; saving the same text adds no mark to a fresh line.
    await say(bob.page, 'Plain line')
    await rowOf(bob.page, 'Plain line').locator('[data-testid^="chat-more-"]').click()
    await bob.page.locator('[data-testid$="-item"]').click()
    await bob.page.keyboard.press('Escape')
    await expect(bob.page.getByTestId('chat-panel')).toBeVisible()
    await rowOf(bob.page, 'Plain line').locator('[data-testid^="chat-more-"]').click()
    await bob.page.locator('[data-testid$="-item"]').click()
    await bob.page.keyboard.press('Enter')
    await expect(rowOf(page, 'Plain line').locator('[data-testid^="chat-edited-"]')).toHaveCount(0)

    // A participant has no menu on the lines of others; the facilitator can only delete.
    await expect(rowOf(carol.page, 'Plain line').locator('[data-testid^="chat-more-"]')).toHaveCount(0)
    await rowOf(page, 'Plain line').locator('[data-testid^="chat-more-"]').click()
    await expect(page.locator('[data-testid$="-item"]')).toHaveCount(0)
    await page.locator('[data-testid^="chat-delete-"]').click()
    for (const p of [page, bob.page, carol.page])
      await expect(p.getByTestId('chat-log')).toContainText('Message supprimé par un animateur')

    // The author deletes their own line: neutral tombstone for all.
    await rowOf(bob.page, 'Five more minutes?').locator('[data-testid^="chat-more-"]').click()
    await bob.page.locator('[data-testid^="chat-delete-"]').click()
    // (the delete is held 5 s behind an Undo, change chat-message-controls task 4.1)
    for (const p of [page, bob.page, carol.page]) {
      await expect(p.getByTestId('chat-log')).not.toContainText('Five more minutes?', { timeout: 10_000 })
      await expect(p.getByTestId('chat-log')).toContainText('Message supprimé')
    }

    // Clear all: the confirmation says how many messages go, tombstones included.
    await page.getByTestId('chat-clear').click()
    await expect(page.getByRole('dialog')).toContainText('Supprimer les 2 messages')
    await page.getByTestId('confirm').click()
    for (const p of [page, bob.page, carol.page]) await expect(p.getByTestId('chat-log')).toContainText('Aucun message')

    await bob.ctx.close()
    await carol.ctx.close()
  })
}

test('undo within 5 s keeps the message, and a closed tab still sends the delete (change chat-message-controls)', async ({
  page,
  browser,
}) => {
  const { bob, carol } = await room(page, browser)
  await say(bob.page, 'Take it back')
  await expect(rowOf(page, 'Take it back')).toBeVisible()
  await bob.page.clock.install()
  const del = async () => {
    await rowOf(bob.page, 'Take it back').locator('[data-testid^="chat-more-"]').click()
    await bob.page.locator('[data-testid^="chat-delete-"]').click()
  }
  // Undo after 3 s: nobody ever saw it removed, even once the 5 s have passed.
  await del()
  await bob.page.clock.fastForward(3000)
  await bob.page.locator('[data-testid^="chat-undo-btn-"]').click()
  await bob.page.clock.fastForward(6000)
  await expect(rowOf(bob.page, 'Take it back')).toBeVisible()
  await expect(carol.page.getByTestId('chat-log')).toContainText('Take it back')
  // Not undone: sent when the delay passes.
  await del()
  await expect(carol.page.getByTestId('chat-log')).toContainText('Take it back')
  await bob.page.clock.fastForward(5500)
  await expect(carol.page.getByTestId('chat-log')).not.toContainText('Take it back')
  // Closing the page inside the delay sends it at once.
  await say(bob.page, 'Gone with the tab')
  await expect(carol.page.getByTestId('chat-log')).toContainText('Gone with the tab')
  await del2(bob.page)
  await bob.page.evaluate(() => window.dispatchEvent(new Event('pagehide')))
  await expect(carol.page.getByTestId('chat-log')).not.toContainText('Gone with the tab')
  await bob.ctx.close()
  await carol.ctx.close()
})

async function del2(p: Page) {
  await rowOf(p, 'Gone with the tab').locator('[data-testid^="chat-more-"]').click()
  await p.locator('[data-testid^="chat-delete-"]').click()
}

for (const scheme of ['light', 'dark'] as const) {
  test(`the chat menu and the inline editor pass axe in ${scheme} (change chat-message-controls)`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: scheme })
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await openChat(page)
    await say(page, 'A line to edit')
    await rowOf(page, 'A line to edit').locator('[data-testid^="chat-more-"]').click()
    await settle(page)
    const tags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
    const check = async () =>
      (await axe(page).withTags(tags).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)
    expect(await check()).toEqual([])
    await page.locator('[data-testid$="-item"]').click()
    await settle(page)
    await expect(page.locator('[data-chat-edit] textarea')).toBeFocused()
    expect(await check()).toEqual([])
    await page.keyboard.press('Escape')
    await expect(rowOf(page, 'A line to edit').locator('[data-testid^="chat-more-"]')).toBeFocused()
  })
}
