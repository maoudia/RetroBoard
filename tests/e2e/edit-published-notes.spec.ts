import { expect, test } from '@playwright/test'
import { columnId, createBoard, join, noteByText, publishNote } from './helpers'

test('the facilitator edits a participant note; everyone sees the new text marked edited (change edit-published-notes)', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await page.getByTestId('btn-share').click()
  const url = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  const bob = await join(browser, url, 'Bob')
  await publishNote(bob.page, 0, 'Typo hree')
  const note = noteByText(page, 'Typo hree')
  await expect(note).toBeVisible()
  const id = (await note.getAttribute('data-testid'))!.replace('note-', '')
  await note.hover()
  await page.getByTestId(`note-menu-${id}`).click()
  await page.getByTestId(`edit-${id}`).click()
  // The idea opens in the writing zone of its column; Enter saves (change note-edit-and-unpublish).
  const editor = page.getByTestId(`draft-${await columnId(page, 0)}`)
  await expect(editor).toHaveValue('Typo hree')
  await editor.fill('Typo here')
  // The save button works on every device class: on a touch screen Enter adds a line instead of saving.
  await page.getByTestId(`edit-save-${await columnId(page, 0)}`).click()
  await expect(noteByText(bob.page, 'Typo here')).toBeVisible()
  await expect(bob.page.getByTestId(`edited-${id}`)).toBeVisible()
  // Bob may not delete or edit Alice's notes.
  await publishNote(page, 0, 'From Alice')
  const a = noteByText(bob.page, 'From Alice')
  const aid = (await a.getAttribute('data-testid'))!.replace('note-', '')
  // WebKit lays a second note out with a 2 px stray fragment in the first column: the centre of its bounding box lies in the gap between the columns and hits the grid, so hover the text, which sits in one column.
  await a.locator('.text').hover()
  await bob.page.getByTestId(`note-menu-${aid}`).click()
  await expect(bob.page.getByTestId(`edit-${aid}`)).toHaveCount(0)
  await expect(bob.page.getByTestId(`unpublish-${aid}`)).toHaveCount(0)
  await bob.ctx.close()
})
