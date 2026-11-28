import { expect, type Page, test } from '@playwright/test'
import { axe, createBoard, join, settle } from './helpers'

const shareLink = async (page: Page) => {
  await page.getByTestId('btn-share').click()
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  return link
}
const say = async (page: Page, text: string) => {
  await page.getByTestId('chat-input').fill(text)
  await page.getByTestId('chat-input').press('Enter')
}
const msgOf = (page: Page, text: string) => page.locator('[data-testid^="chat-msg-"]').filter({ hasText: text })
const openChat = async (page: Page) => { await page.getByTestId('btn-chat').click(); await expect(page.getByTestId('chat-panel')).toBeVisible() }
const idOf = async (msg: ReturnType<typeof msgOf>) => ((await msg.getAttribute('data-testid')) ?? '').replace('chat-msg-', '')

for (const size of [{ width: 1280, height: 800 }, { width: 360, height: 740 }]) {
  test(`a person edits and deletes their own line, a facilitator removes any line, a participant cannot (${size.width}px, change chat-message-controls)`, async ({ page, browser }) => {
    await page.setViewportSize(size)
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
    const link = await shareLink(page)
    const bob = await join(browser, link, 'Bob')
    const carol = await join(browser, link, 'Carol')
    await bob.page.setViewportSize(size)
    await carol.page.setViewportSize(size)
    for (const p of [page, bob.page, carol.page]) await openChat(p)

    await say(bob.page, 'Five more minuts?')
    await say(carol.page, 'Carol line')
    await expect(page.getByTestId('chat-log')).toContainText('Carol line')

    // Only the author and a facilitator get the menu; Carol has none on Bob's line.
    await expect(msgOf(carol.page, 'Five more minuts?').locator('[data-testid^="chat-more-"]')).toHaveCount(0)
    await expect(msgOf(bob.page, 'Carol line').locator('[data-testid^="chat-more-"]')).toHaveCount(0)

    // Edit in place by the keyboard: Enter on the button opens the menu, Edit, Enter saves.
    const mine = msgOf(bob.page, 'Five more minuts?')
    await mine.hover()
    await mine.locator('[data-testid^="chat-more-"]').focus()
    await bob.page.keyboard.press('Enter')
    await expect(bob.page.locator('[data-testid^="chat-menu-"]')).toBeVisible()
    await expect(bob.page.locator('[data-testid^="chat-edit-"][role="menuitem"]')).toBeFocused()
    await bob.page.keyboard.press('Enter')
    const field = bob.page.getByTestId('chat-edit-input')
    await expect(field).toBeFocused()
    await bob.page.keyboard.press('Escape')
    await expect(field).toHaveCount(0)
    await expect(bob.page.getByTestId('chat-panel')).toBeVisible()
    await expect(msgOf(bob.page, 'Five more minuts?')).toBeVisible()
    await expect(bob.page.getByTestId('chat-edited')).toHaveCount(0)

    await msgOf(bob.page, 'Five more minuts?').hover()
    await msgOf(bob.page, 'Five more minuts?').locator('[data-testid^="chat-more-"]').click()
    await bob.page.locator('[data-testid^="chat-edit-"][role="menuitem"]').click()
    await bob.page.getByTestId('chat-edit-input').fill('Five more minutes?')
    await bob.page.getByTestId('chat-edit-input').press('Enter')
    for (const p of [page, bob.page, carol.page]) {
      await expect(msgOf(p, 'Five more minutes?')).toBeVisible()
      await expect(msgOf(p, 'Five more minutes?').getByTestId('chat-edited')).toBeVisible()
    }

    // The facilitator removes Bob's line: a neutral tombstone for everyone, with no text left in the page.
    const bobsId = await idOf(msgOf(page, 'Five more minutes?'))
    await msgOf(page, 'Five more minutes?').hover()
    await page.getByTestId(`chat-more-${bobsId}`).click()
    await page.getByTestId(`chat-delete-${bobsId}`).click()
    for (const p of [page, bob.page, carol.page]) {
      await expect(p.getByTestId(`chat-msg-${bobsId}`)).toHaveAttribute('data-removed', 'moderator')
      await expect(p.getByTestId('chat-log')).not.toContainText('Five more minutes')
    }
    await expect(msgOf(carol.page, 'Carol line')).toBeVisible()

    // Carol deletes her own line.
    const carolsId = await idOf(msgOf(carol.page, 'Carol line'))
    await msgOf(carol.page, 'Carol line').hover()
    await carol.page.getByTestId(`chat-more-${carolsId}`).click()
    await carol.page.getByTestId(`chat-delete-${carolsId}`).click()
    await expect(carol.page.getByTestId(`chat-undo-${carolsId}`)).toBeVisible()
    for (const p of [page, bob.page, carol.page]) await expect(p.getByTestId(`chat-msg-${carolsId}`)).toHaveAttribute('data-removed', 'author', { timeout: 15_000 })

    // Accessibility of the open menu, light and dark.
    await say(bob.page, 'Menu check')
    await expect(msgOf(bob.page, 'Menu check')).toBeVisible()
    for (const scheme of ['light', 'dark'] as const) {
      await bob.page.emulateMedia({ colorScheme: scheme })
      await settle(bob.page)
      const m = msgOf(bob.page, 'Menu check')
      await m.hover()
      await m.locator('[data-testid^="chat-more-"]').click()
      await expect(bob.page.locator('[data-testid^="chat-menu-"]')).toBeVisible()
      const found = (await axe(bob.page).include('[data-testid="chat-panel"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)
      expect(found).toEqual([])
      await bob.page.keyboard.press('Escape')
      await expect(bob.page.locator('[data-testid^="chat-menu-"]')).toHaveCount(0)
      await expect(bob.page.getByTestId('chat-panel')).toBeVisible()
    }
    await bob.ctx.close()
    await carol.ctx.close()
  })
}

test('the clear-all confirmation says how many messages go, tombstones leave with it (change chat-message-controls)', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const bob = await join(browser, await shareLink(page), 'Bob')
  await openChat(page)
  await openChat(bob.page)
  for (const n of [1, 2, 3]) await say(page, `line ${n}`)
  await expect(bob.page.getByTestId('chat-log')).toContainText('line 3')
  const id = await idOf(msgOf(page, 'line 2'))
  await msgOf(page, 'line 2').hover()
  await page.getByTestId(`chat-more-${id}`).click()
  await page.getByTestId(`chat-delete-${id}`).click()
  await expect(page.getByTestId(`chat-msg-${id}`)).toHaveAttribute('data-removed', 'author', { timeout: 15_000 })
  await page.getByTestId('chat-clear').click()
  await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toContainText('3')
  await page.getByTestId('confirm').click()
  await expect(page.getByTestId('chat-log')).toContainText('Aucun message')
  await expect(bob.page.getByTestId('chat-log')).toContainText('Aucun message')
  await bob.ctx.close()
})

test('a long press on one of my lines opens its menu with Edit and Delete (change chat-message-controls)', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await openChat(page)
  await say(page, 'Long press me')
  const line = msgOf(page, 'Long press me')
  await line.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true })
  await expect(page.locator('[data-testid^="chat-menu-"]')).toBeVisible()
  await expect(page.locator('[data-testid^="chat-edit-"][role="menuitem"]')).toBeVisible()
  await expect(page.locator('[data-testid^="chat-delete-"]')).toBeVisible()
  // A short touch opens nothing.
  await page.keyboard.press('Escape')
  await expect(page.locator('[data-testid^="chat-menu-"]')).toHaveCount(0)
  await line.dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true })
  await line.dispatchEvent('pointerup', { pointerType: 'touch', isPrimary: true })
  await page.waitForTimeout(700)
  await expect(page.locator('[data-testid^="chat-menu-"]')).toHaveCount(0)
})

test('undo a delete for 5 seconds: nobody else sees the line removed; after the delay it is sent (change chat-message-controls)', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const bob = await join(browser, await shareLink(page), 'Bob')
  await openChat(page)
  await openChat(bob.page)
  await say(page, 'Take me back')
  await say(page, 'Let me go')
  await expect(bob.page.getByTestId('chat-log')).toContainText('Let me go')
  await page.clock.install()
  const del = async (text: string) => {
    const id = await idOf(msgOf(page, text))
    await msgOf(page, text).hover()
    await page.getByTestId(`chat-more-${id}`).click()
    await page.getByTestId(`chat-delete-${id}`).click()
    return id
  }
  const kept = await del('Take me back')
  await expect(page.getByTestId(`chat-undo-${kept}`)).toBeVisible()
  await page.clock.fastForward(3000)
  await page.getByTestId(`chat-undo-${kept}`).click()
  await expect(msgOf(page, 'Take me back')).toBeVisible()
  const gone = await del('Let me go')
  await page.clock.fastForward(4000)
  await expect(page.getByTestId(`chat-msg-${gone}`)).toHaveAttribute('data-pending', 'true')
  await expect(bob.page.getByTestId('chat-log')).toContainText('Let me go')
  await page.clock.fastForward(1500)
  await expect(bob.page.getByTestId(`chat-msg-${gone}`)).toHaveAttribute('data-removed', 'author')
  await expect(bob.page.getByTestId('chat-log')).toContainText('Take me back')
  await bob.ctx.close()
})

test('closing the tab during the 5 seconds still sends the delete (change chat-message-controls)', async ({ page, browser }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const bob = await join(browser, await shareLink(page), 'Bob')
  await openChat(page)
  await openChat(bob.page)
  await say(page, 'Bye bye')
  await expect(bob.page.getByTestId('chat-log')).toContainText('Bye bye')
  const id = await idOf(msgOf(page, 'Bye bye'))
  await page.clock.install()
  await msgOf(page, 'Bye bye').hover()
  await page.getByTestId(`chat-more-${id}`).click()
  await page.getByTestId(`chat-delete-${id}`).click()
  await expect(bob.page.getByTestId('chat-log')).toContainText('Bye bye')
  await page.close({ runBeforeUnload: true })
  await expect(bob.page.getByTestId(`chat-msg-${id}`)).toHaveAttribute('data-removed', 'author', { timeout: 10_000 })
  await bob.ctx.close()
})
