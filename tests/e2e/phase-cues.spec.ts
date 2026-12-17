import { expect, type Page, test } from '@playwright/test'
import { axe, closeCompose, composeField, createBoard, join, noteByText, publishNote } from './helpers'

const shareLink = async (page: Page) => {
  if (!(await page.getByTestId('share-url').isVisible())) await page.getByTestId('btn-share').click()
  const link = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  return link
}
const panel = async (page: Page, testid: string) => {
  await page.getByTestId('agenda-ring').click()
  await expect(page.getByTestId('agenda-panel')).toBeVisible()
  await page.getByTestId(testid).click()
  await page.keyboard.press('Escape')
}

test('phases that do not allow writing grey the composer with the reason; facilitators keep it open', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  const bob = await join(browser, await shareLink(page), 'Bob')
  const colId = (await bob.page
    .locator('section[data-testid^="column-"]')
    .first()
    .getAttribute('data-testid'))!.replace('column-', '')
  const area = (p: Page) => p.getByTestId(`draft-${colId}`)
  const hint = (p: Page) => p.getByTestId(`gated-${colId}`)

  // No running agenda: nothing is closed.
  await expect(area(bob.page)).toBeEnabled()
  await expect(hint(bob.page)).toHaveCount(0)

  // Check-in phase: closed for Bob with the reason, open for the facilitator with a hint.
  await panel(page, 'agenda-start')
  await expect(area(bob.page)).toBeDisabled()
  await expect(hint(bob.page)).toContainText(/Inclusion/)
  await expect(hint(bob.page)).toContainText(/Écriture|Write/)
  await expect(area(bob.page)).toHaveAttribute('aria-describedby', `gated-${colId}`)
  const mine = await composeField(page, 0) // the facilitator's own field: in the sheet on a phone
  await expect(mine).toBeEnabled()
  await expect(hint(page)).toContainText(/facilitator|animateur/)
  await closeCompose(page)

  // Write phase: open for everyone, no cue.
  await panel(page, 'agenda-next')
  await panel(page, 'agenda-next')
  await expect(area(bob.page)).toBeEnabled()
  await expect(hint(bob.page)).toHaveCount(0)

  // Vote phase (two steps after Write: Group, Vote): closed again.
  await panel(page, 'agenda-next')
  await panel(page, 'agenda-next')
  await expect(area(bob.page)).toBeDisabled()
  await expect(hint(bob.page)).toContainText(/Vote/)
  await bob.ctx.close()
})

test('votes and actions get the same closed cue; a phase change says what opened and closed', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await publishNote(page, 0, 'Cue me')
  const bob = await join(browser, await shareLink(page), 'Bob')
  await expect(noteByText(bob.page, 'Cue me')).toBeVisible()

  // Write phase (start, then two steps): votes and actions are closed for Bob.
  await panel(page, 'agenda-start')
  await panel(page, 'agenda-next')
  await panel(page, 'agenda-next')
  const note = noteByText(bob.page, 'Cue me')
  await expect(note.locator('[data-testid^="gated-vote-"]')).toBeDisabled()
  await expect(note.locator('[data-testid^="gated-vote-"]')).toHaveAttribute('aria-label', /Write|Écriture/)
  await bob.page.getByTestId('btn-actions').click()
  await expect(bob.page.getByTestId('gated-actions')).toBeVisible()
  await expect(bob.page.getByTestId('action-add')).toBeDisabled()
  await bob.page.keyboard.press('Escape')

  // Group phase: the polite live region says what opened (nothing closes: drafts still land).
  await panel(page, 'agenda-next')
  await expect(bob.page.getByTestId('live-polite')).toContainText(/Ouvert|Opened/)
  // Vote phase: voting opens, grouping closes.
  await panel(page, 'agenda-next')
  await expect(bob.page.getByTestId('live-polite')).toContainText(/Ouvert : le vote|Opened: voting/)
  await expect(bob.page.getByTestId('live-polite')).toContainText(/Fermé|Closed/)
  await bob.ctx.close()
})

test('the lock on a post-it: a facilitator opens and closes voting with an icon-only button, a participant sees none', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await publishNote(page, 0, 'Lock me')
  const bob = await join(browser, await shareLink(page), 'Bob')
  await expect(noteByText(bob.page, 'Lock me')).toBeVisible()
  await panel(page, 'agenda-start')
  await panel(page, 'agenda-next')
  await panel(page, 'agenda-next') // Group: voting is closed by the phase

  const mine = noteByText(page, 'Lock me')
  const theirs = noteByText(bob.page, 'Lock me')
  const open = mine.locator('[data-testid^="open-voting-"]')
  await expect(open).toHaveAccessibleName(/Open voting now|Ouvrir le vote maintenant/)
  await expect(open).toHaveText('')
  expect(
    (
      await axe(page)
        .include('article.note')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([])
  await expect(theirs.locator('[data-testid^="gated-vote-"]')).toBeDisabled()
  await expect(theirs.locator('[data-testid^="open-voting-"], [data-testid^="close-voting-"]')).toHaveCount(0)

  await open.click()
  await expect(theirs.locator('[data-testid^="vote-"]').first()).toBeEnabled()
  const close = mine.locator('[data-testid^="close-voting-"]')
  await expect(close).toHaveAccessibleName(/Close voting|Clore le vote/)
  expect(
    (
      await axe(page)
        .include('article.note')
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze()
    ).violations,
  ).toEqual([])
  await expect(theirs.locator('[data-testid^="close-voting-"]')).toHaveCount(0)

  await close.click()
  await expect(theirs.locator('[data-testid^="gated-vote-"]')).toBeDisabled()
  await expect(open).toBeVisible()
  await bob.ctx.close()
})

test('a simple board applies the recommended presets: through every phase, each one opens only what it is about', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', oneFacilitator: true })
  await publishNote(page, 0, 'Preset me')
  const bob = await join(browser, await shareLink(page), 'Bob')
  const colId = (await bob.page
    .locator('section[data-testid^="column-"]')
    .first()
    .getAttribute('data-testid'))!.replace('column-', '')
  const theirs = noteByText(bob.page, 'Preset me')
  await expect(theirs).toBeVisible()
  await panel(page, 'agenda-start')
  // checkin, review, write, group, vote, rank, actions, close: writing opens in Write only (and drafts still land in Group), voting in Vote only.
  const writing = ['no', 'no', 'yes', 'yes', 'no', 'no', 'no', 'no']
  const voting = [false, false, false, false, true, false, false, false]
  for (let i = 0; i < 8; i++) {
    if (i > 0) await panel(page, 'agenda-next')
    if (writing[i] === 'yes' && i === 2) await expect(bob.page.getByTestId(`draft-${colId}`)).toBeEnabled()
    else if (writing[i] === 'no') await expect(bob.page.getByTestId(`draft-${colId}`)).toBeDisabled()
    if (voting[i]) await expect(theirs.locator('[data-testid^="vote-"]').first()).toBeEnabled()
    else await expect(theirs.locator('[data-testid^="gated-vote-"]')).toBeDisabled()
  }
  await bob.ctx.close()
})
