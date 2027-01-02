import { expect, test } from '@playwright/test'
import { axe, closeShare, createBoard, enterName, setMode, goStep } from './helpers'

test('carry-over lists the open actions of the chosen team and project only', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', title: 'Sprint 7', name: 'Alice' })
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-action-workflow').click()
  await page.keyboard.press('Escape')
  await page.getByTestId('btn-actions').click()
  await page.getByTestId('action-text').fill('Fix Alpha build')
  // Tab closes the suggestion list first: a click on Add while it is open can be swallowed.
  await page.getByTestId('owner-input').fill('Ana')
  await page.getByTestId('owner-input').press('Tab')
  await page.getByTestId('action-add').click()
  await page.getByTestId('actions-save-team').click()
  await page.keyboard.press('Escape')

  await page.goto('/new')
  // The board above was created under the default team: its action is offered for that team.
  await goStep(page, 'actions')
  await expect(page.getByTestId('carry-list')).toContainText('Fix Alpha build')
  await expect(page.getByTestId('carry-list')).toContainText('Sprint 7')
  // A new team starts clean, and so does another project.
  await goStep(page, 'team')
  await page.getByTestId('team-select').selectOption('__new')
  await goStep(page, 'actions')
  await expect(page.getByTestId('carry-none')).toBeVisible()
  await goStep(page, 'team')
  await page.getByTestId('team-select').selectOption({ index: 0 })
  await goStep(page, 'actions')
  await expect(page.getByTestId('carry-list')).toContainText('Fix Alpha build')
  await goStep(page, 'team')
  await page.getByTestId('team-project').fill('Web')
  await goStep(page, 'actions')
  await expect(page.getByTestId('carry-none')).toBeVisible()
})

test('recent boards form one lane per team once there are two teams', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', title: 'Alpha retro', name: 'Alice' })
  await page.goto('/new')
  await goStep(page, 'team')
  await page.getByTestId('team-select').selectOption('__new')
  await page.getByTestId('team-name').fill('Beta')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Beta retro')
  await goStep(page, 'access')
  await page.getByTestId('setup-passcode').fill('')
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await page.getByTestId('confirm').click()
  await expect(page.getByTestId('board')).toBeVisible()
  await page.goto('/')
  await page.goto('/new')
  await expect(page.getByTestId('new-resume')).toBeVisible()
  await expect(page.locator('[data-testid^="lane-"]')).toHaveCount(2)
})

test('a team starts its next board like its last one: format, theme, agenda and the next title', async ({ page }) => {
  await createBoard(page, { template: 'mad-sad-glad', theme: 'studio', title: 'Sprint 7', name: 'Alice' })
  await page.goto('/new')
  await goStep(page, 'team')
  await expect(page.getByTestId('setup-title')).toHaveValue('Sprint 8')
  await goStep(page, 'format')
  await page.getByTestId('tab-all').click()
  await expect(page.getByTestId('template-mad-sad-glad')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('theme-studio')).toHaveAttribute('aria-checked', 'true')
  // Another team starts clean: no carried format.
  await goStep(page, 'team')
  await page.getByTestId('team-select').selectOption('__new')
  await expect(page.getByTestId('team-name')).toBeVisible()
  await goStep(page, 'actions')
  await expect(page.getByTestId('carry-none')).toBeVisible()
})

test('the team switcher narrows the recent boards on the home page and in the profile, and passes axe', async ({
  page,
}) => {
  // The landing hero loops an animation: contrast is audited with reduced motion, as in the other audits.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await createBoard(page, { template: 'start-stop-continue', title: 'Alpha retro', name: 'Alice' })
  await page.goto('/new')
  await goStep(page, 'team')
  await page.getByTestId('team-select').selectOption('__new')
  await page.getByTestId('team-name').fill('Beta')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Beta retro')
  await goStep(page, 'access')
  await page.getByTestId('setup-passcode').fill('')
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await page.getByTestId('confirm').click()
  await expect(page.getByTestId('board')).toBeVisible()
  await page.goto('/')
  const sw = page.getByTestId('team-switcher')
  await expect(sw).toBeVisible()
  await expect(page.getByTestId('landing-recents-list')).toContainText('Alpha retro')
  await expect(page.getByTestId('landing-recents-list')).toContainText('Beta retro')
  await sw.getByRole('button', { name: /Beta|Béta/ }).click()
  await expect(page.getByTestId('landing-recents-list')).toContainText('Beta retro')
  await expect(page.getByTestId('landing-recents-list')).not.toContainText('Alpha retro')
  // From the top: the bar of the page floats over whatever passes under it.
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
  expect(
    (await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations,
  ).toEqual([])
  // The chosen team is also the team of the next board.
  await page.goto('/new')
  await setMode(page, 'advanced')
  await goStep(page, 'team')
  await expect(page.getByTestId('team-select')).not.toHaveValue('__new')
  await page.goto('/')
  await page.getByTestId('btn-profile').click()
  await expect(page.getByTestId('recents')).toContainText('Alpha retro')
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /Beta|Béta/ })
    .click()
  await expect(page.getByTestId('recents')).not.toContainText('Alpha retro')
  await page.getByRole('dialog').getByTestId('team-switch-all').click()
  await expect(page.getByTestId('recents')).toContainText('Alpha retro')
  expect(
    (await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations,
  ).toEqual([])
})

test('a team travels by encrypted link and by .retroteam file, without any board content', async ({
  browser,
  page,
}) => {
  // Alice: a Search team with a board and a saved action whose text must never leave her device.
  await page.goto('/new')
  await setMode(page, 'advanced')
  await goStep(page, 'team')
  await page.getByTestId('team-select').selectOption('__new')
  await page.getByTestId('team-name').fill('Search')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Private retro')
  await goStep(page, 'access')
  await page.getByTestId('setup-passcode').fill('')
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await page.getByTestId('confirm').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('board')).toBeVisible()
  await closeShare(page).catch(() => {})
  await page.getByTestId('btn-options').click()
  await page.getByTestId('opt-action-workflow').click()
  await page.keyboard.press('Escape')
  await page.getByTestId('btn-actions').click()
  await page.getByTestId('action-text').fill('NOTE-SECRET-42')
  await page.getByTestId('owner-input').fill('Ana')
  await page.getByTestId('owner-input').press('Tab')
  await page.getByTestId('action-add').click()
  await page.getByTestId('actions-save-team').click()
  await page.keyboard.press('Escape')

  await page.goto('/')
  await page.getByTestId('btn-profile').click()
  await page.getByTestId('team-link-make').click()
  const link = await page.getByTestId('team-link').inputValue()
  expect(link).toContain('#team=')
  for (const secret of ['Search', 'Private', 'NOTE-SECRET-42']) expect(link).not.toContain(secret)
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('team-file-export').click()])
  expect(download.suggestedFilename()).toMatch(/^search-\d{4}-\d{2}-\d{2}\.retroteam$/)
  const path = await download.path()
  const fs = await import('node:fs/promises')
  const file = await fs.readFile(path, 'utf8')
  expect(file).toContain('Search')
  for (const secret of ['NOTE-SECRET-42', 'Private', 'Ana']) expect(file).not.toContain(secret)

  // Bob opens the link: his Search team has the same id and is the team of his next board.
  const bob = await browser.newContext()
  const bp = await bob.newPage()
  await bp.goto(link)
  await bp.getByTestId('confirm').click()
  await bp.getByTestId('btn-profile').click()
  await expect(bp.getByTestId('team-names')).toContainText('Search')
  const id = (ws: string | null) => (JSON.parse(ws ?? '{}') as { teams?: { id: string }[] }).teams?.[0]?.id
  const mine = id(await page.evaluate(() => localStorage.getItem('retroboard:workspace')))
  expect(mine).toBeTruthy()
  expect(id(await bp.evaluate(() => localStorage.getItem('retroboard:workspace')))).toBe(mine)
  await bp.goto('/new')
  await setMode(bp, 'advanced')
  await goStep(bp, 'team')
  await expect(bp.getByTestId('team-select').locator('option:checked')).toContainText('Search')
  await bob.close()

  // Carol takes the file instead; a foreign file is refused.
  const carol = await browser.newContext()
  const cp = await carol.newPage()
  await cp.goto('/')
  await cp.getByTestId('btn-profile').click()
  await cp
    .getByTestId('team-file-input')
    .setInputFiles({ name: 'x.retroteam', mimeType: 'application/json', buffer: Buffer.from('{"format":"nope"}') })
  await expect(cp.getByTestId('team-names')).toHaveCount(0)
  await cp.getByTestId('team-file-input').setInputFiles(path)
  await expect(cp.getByTestId('team-names')).toContainText('Search')
  await carol.close()
})

test('the team and project row comes first on /new in advanced mode and is left out of simple mode (change simple-mode-ux-pass)', async ({
  page,
}) => {
  await page.goto('/new')
  await setMode(page, 'simple')
  const above = (a: string, b: string) =>
    page.evaluate(
      ([x, y]) => {
        const ea = document.querySelector(`[data-testid="${x}"]`),
          eb = document.querySelector(`[data-testid="${y}"]`)
        return !!ea && !!eb && !!(ea.compareDocumentPosition(eb) & Node.DOCUMENT_POSITION_FOLLOWING)
      },
      [a, b],
    )
  // Simple mode: the last team is reused silently, the row is not shown.
  await expect(page.getByTestId('team-card')).toHaveCount(0)
  await axe(page)
  await setMode(page, 'advanced')
  await expect(page.getByTestId('team-card')).toBeVisible()
  await expect(page.getByTestId('team-intro')).toBeVisible()
  expect(await above('team-card', 'setup-title')).toBe(true)
})

test('a typed title and a picked format survive a change of team', async ({ page }) => {
  await createBoard(page, { template: 'mad-sad-glad', title: 'Sprint 7', name: 'Alice' })
  await page.goto('/new')
  await goStep(page, 'team')
  await expect(page.getByTestId('setup-title')).toHaveValue('Sprint 8')
  await page.getByTestId('setup-title').fill('My own title')
  await goStep(page, 'format')
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-start-stop-continue').click()
  await goStep(page, 'team')
  await page.getByTestId('team-select').selectOption('__new')
  await page.getByTestId('team-select').selectOption({ index: 0 })
  await goStep(page, 'team')
  await expect(page.getByTestId('setup-title')).toHaveValue('My own title')
  await goStep(page, 'format')
  await expect(page.getByTestId('template-start-stop-continue')).toHaveAttribute('aria-pressed', 'true')
})

test('simple mode creates a board for a new team and a project', async ({ page }) => {
  await page.goto('/new')
  await goStep(page, 'team')
  await page.getByTestId('team-select').selectOption('__new')
  await page.getByTestId('team-name').fill('Gamma')
  await page.getByTestId('team-project').fill('Apollo')
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await expect(page).toHaveURL(/\/boards/)
  await page.goto('/new')
  await goStep(page, 'team')
  await expect(page.getByTestId('team-select').locator('option:checked')).toContainText('Gamma')
})
