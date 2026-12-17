import { expect, test } from '@playwright/test'
import { axe, createBoard, enterName, narrow, setMode, settle, goStep } from './helpers'

// Change simple-advanced-mode: the product starts simple, the whole suite otherwise runs advanced.
test.use({ storageState: { cookies: [], origins: [] } })

test('creation: simple shows title and format only, advanced shows every option, choice is remembered', async ({
  page,
}) => {
  await page.goto('/new')
  await expect(page.getByTestId('mode-advanced')).toBeVisible()
  await expect(page.getByTestId('mode-simple')).toHaveCount(0)
  await goStep(page, 'team')
  await expect(page.getByTestId('setup-title')).toBeVisible()
  await goStep(page, 'format')
  await expect(page.getByTestId('tab-all')).toBeVisible()
  // Themes are a differentiator: the picker stays in simple mode (change mode-parity).
  await expect(page.getByTestId('theme-studio')).toBeVisible()
  await goStep(page, 'access')
  await expect(page.getByTestId('setup-facilitation')).toHaveCount(0)
  await expect(page.getByTestId('setup-passcode')).toBeVisible()
  await expect(page.getByTestId('passcode-generator')).toHaveCount(0)
  await settle(page)
  // On a phone the create button is stuck to the bottom of the screen and covers what is at the fold; at the end of the page it rests in the flow, which is where the audit looks.
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
  expect(
    (await axe(page).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()).violations,
  ).toEqual([])
  await page.evaluate(() => window.scrollTo(0, 0))

  await setMode(page, 'advanced')
  await goStep(page, 'format')
  await expect(page.getByTestId('theme-studio')).toBeVisible()
  await goStep(page, 'access')
  await expect(page.getByTestId('setup-facilitation')).toBeVisible()
  await expect(page.getByTestId('passcode-generator')).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('mode-simple')).toBeVisible()
})

test('simple creation uses the defaults and sharing keeps link, copy and QR', async ({ page }) => {
  await page.goto('/new')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Sprint simple')
  await goStep(page, 'format')
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-halloween').click()
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('share-url')).toBeVisible()
  await expect(page.getByTestId('copy-link')).toBeVisible()
  await expect(page.getByTestId('share-qr-toggle')).toBeVisible()
  await expect(page.getByTestId('copy-chat')).toHaveCount(0)
  await setMode(page, 'advanced')
  await expect(page.getByTestId('copy-chat')).toBeVisible()
  await expect(page.getByTestId('share-e2e')).toBeVisible()
})

test('the create button sits in the right half of the form (change creation-polish)', async ({ page }) => {
  await page.goto('/new')
  const form = await page.getByTestId('setup-form').boundingBox()
  await goStep(page, 'review')
  const btn = await page.getByTestId('setup-submit').boundingBox()
  // On a phone the primary action is a full width button in the thumb zone (responsive-layout).
  if (narrow({ viewport: page.viewportSize() })) expect(btn!.width).toBeGreaterThanOrEqual(form!.width - 2)
  else expect(btn!.x + btn!.width / 2).toBeGreaterThan(form!.x + form!.width / 2)
})

test('board options: simple hides the expert settings, advanced shows them (change options-simple-mode)', async ({
  page,
}) => {
  await page.goto('/new')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Options')
  await goStep(page, 'format')
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-halloween').click()
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await enterName(page, 'Alice')
  await page.keyboard.press('Escape')
  await page.getByTestId('btn-options').click()
  await expect(page.getByTestId('opt-votes')).toBeVisible()
  await expect(page.getByTestId('opt-secret')).toBeVisible()
  await expect(page.getByTestId('opt-per-item')).toHaveCount(0)
  await expect(page.getByTestId('opt-arrivals')).toHaveCount(0)
  await setMode(page, 'advanced')
  await expect(page.getByTestId('opt-per-item')).toBeVisible()
  await expect(page.getByTestId('opt-arrivals')).toBeVisible()
})

test('landing: pasting a board link joins it, a wrong text says so (change join-by-link)', async ({
  page,
  browser,
}) => {
  await page.goto('/new')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Join me')
  await goStep(page, 'format')
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-halloween').click()
  // The simple password is automatic and read-only: clearing it is an advanced choice (change simple-mode-ux-pass).
  await setMode(page, 'advanced')
  await goStep(page, 'access')
  await page.getByTestId('setup-passcode').fill('')
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await page.getByTestId('confirm').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('share-url')).toBeVisible()
  const link = await page.getByTestId('share-url').inputValue()

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  const bob = await ctx.newPage()
  await bob.goto('/')
  await bob.getByTestId('join-input').fill('hello')
  await bob.getByTestId('join-go').click()
  await expect(bob.getByTestId('join-error')).toBeVisible()
  await bob.getByTestId('join-input').fill(link)
  await bob.getByTestId('join-go').click()
  await enterName(bob, 'Bob')
  await expect(bob.getByTestId('board')).toBeVisible()
  await ctx.close()
})

test('profile: simple hides the expert settings, advanced shows them (change profile-simple-mode)', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByTestId('btn-profile').click()
  // Simple: seven rows (name, avatar, language, light or dark, sound, retention summary, mode), nothing else.
  await expect(page.getByTestId('retention-summary')).toBeVisible()
  await expect(page.getByTestId('retention-current')).toHaveText('Pour toujours')
  await expect(page.getByTestId('retention-30')).toHaveCount(0)
  for (const id of [
    'density-compact',
    'motion-reduced',
    'set-share-cursor',
    'set-present-groups',
    'set-link-columns',
    'set-collapse-buttons',
    'set-chat-status',
    'chat-button-setting',
    'set-ambient',
    'wipe-local',
    'sync-card',
    'team-section',
    'settings-export',
    'recents',
  ])
    await expect(page.getByTestId(id)).toHaveCount(0)
  await expect(page.getByTestId('profile-name')).toBeVisible()
  await expect(page.getByTestId('set-sound')).toBeVisible()
  await expect(page.getByTestId('variant-dark')).toBeVisible()
  await expect(page.getByTestId('pref-lang-en')).toBeVisible()
  // "Change" opens the choices in place and a choice sticks.
  await page.getByTestId('retention-change').click()
  await expect(page.getByTestId('retention-summary')).toHaveCount(0)
  await page.getByTestId('retention-30').click()
  await expect(page.getByTestId('retention-30')).toHaveAttribute('aria-pressed', 'true')
  await setMode(page, 'advanced')
  await expect(page.getByTestId('density-compact')).toBeVisible()
  await expect(page.getByTestId('motion-reduced')).toBeVisible()
  for (const id of [
    'set-present-groups',
    'set-chat-status',
    'wipe-local',
    'sync-card',
    'settings-export',
    'retention-30',
  ])
    await expect(page.getByTestId(id)).toBeVisible()
  // The three advanced groups are named, and a value set in advanced survives a trip back to simple (hidden is not reset).
  await expect(page.getByTestId('profile-look')).toBeVisible()
  await expect(page.getByTestId('profile-notifications')).toBeVisible()
  await expect(page.getByTestId('profile-privacy')).toBeVisible()
  await page.getByTestId('density-compact').click()
  await setMode(page, 'simple')
  await expect(page.getByTestId('density-compact')).toHaveCount(0)
  await expect(page.getByTestId('retention-30')).toHaveAttribute('aria-pressed', 'true')
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('retroboard:settings') ?? '{}'))
  expect(stored.retentionDays).toBe(30)
})

test('advanced creation: votes per person and sealed ballot start the board (change creation-voting)', async ({
  page,
}) => {
  await page.goto('/new')
  await setMode(page, 'advanced')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('Votes')
  await goStep(page, 'format')
  await page.getByTestId('tab-all').click()
  await page.getByTestId('template-halloween').click()
  await goStep(page, 'voting')
  await page.getByTestId('setup-vote-limit').fill('5')
  await page.getByTestId('setup-secret').check()
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('share-url')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByTestId('btn-options').click()
  await expect(page.getByTestId('opt-votes')).toHaveText('5')
  await expect(page.getByTestId('opt-secret')).toBeChecked()
})

test('the set-up page of a new board has the mode switch and every voting column in advanced (change mode-parity)', async ({
  page,
}) => {
  // A facilitator link without the creator hand-off: nobody holds the board, so starting one opens the set-up page.
  const id = 'AbCdEfGhIjKlMnOpQrStUv',
    key = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCde',
    fac = 'ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210-_ZyXwV'
  await page.goto(`/board#r=${id}&k=${key}&f=${fac}`)
  await page.getByTestId('name-input').fill('Alice')
  await page.getByTestId('name-save').click()
  await page.getByTestId('waiting-start').click()
  await page.getByTestId('confirm').click()
  await expect(page.getByTestId('setup-form')).toBeVisible()
  await expect(page.getByTestId('mode-advanced')).toBeVisible()
  await expect(page.getByTestId('setup-theme')).toBeVisible()
  await page.getByTestId('mode-advanced').first().dispatchEvent('click') // the sticky dialog header covers it once scrolled into view
  await expect(page.getByTestId('setup-votable')).toHaveAttribute('open', '')
  await expect(page.getByTestId('setup-votable').getByRole('switch')).not.toHaveCount(0)
})

test('advanced options list every column with its voting switch', async ({ page }) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await page.getByTestId('btn-options').click()
  const list = page.getByTestId('opt-votable-columns')
  await expect(list.getByRole('switch')).toHaveCount(3)
  const first = list.getByRole('switch').first()
  await first.uncheck()
  await expect(first).not.toBeChecked()
  await first.check()
})

test('voting can be turned off at creation: no voting bar, no vote buttons, and the options bring it back (change toast-notifications-v2)', async ({
  page,
}) => {
  await page.goto('/new')
  await setMode(page, 'advanced')
  await goStep(page, 'team')
  await page.getByTestId('setup-title').fill('No votes')
  await goStep(page, 'voting')
  await page.getByTestId('setup-voting-enabled').uncheck()
  await goStep(page, 'review')
  await page.getByTestId('setup-submit').click()
  await enterName(page, 'Alice')
  await expect(page.getByTestId('share-url')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('board')).toBeVisible()
  await expect(page.getByTestId('votebar')).toHaveCount(0)
  await page.getByTestId('btn-options').click()
  await expect(page.getByTestId('opt-voting-enabled')).not.toBeChecked()
  await page.getByTestId('opt-voting-enabled').check()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('votebar')).toBeVisible()
})
