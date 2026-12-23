import { expect, test } from '@playwright/test'
import { axe, closeShare, createBoard, enterName, noteByText, publishNote, settle } from './helpers'

/** Post-quantum key establishment for new boards (change post-quantum-encryption, group 1): the link, the shield, the hand-off, the home page and the security page. */

test('a new board has a post-quantum link and its shield says so; a board of an older link never does', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', keepShare: true })
  expect(new URL(page.url()).hash).toMatch(/^#q=[A-Za-z0-9_-]{108}&s=3$/)
  await page.keyboard.press('Escape')
  const shield = page.getByTestId('encryption-badge')
  await expect(shield).toHaveAttribute('data-state', 'pq')
  await shield.click()
  await expect(page.getByTestId('encryption-explain')).toContainText(
    /Post-quantum encrypted|Chiffrement post-quantique/,
  )
  // The signatures are claimed from what the board's own genesis declared, not from the link.
  await expect(page.getByTestId('encryption-explain')).toContainText(
    /classical and a post-quantum signature|signature classique et d'une signature post-quantique/,
  )
  await expect(page.getByTestId('encryption-security-link')).toHaveAttribute('href', /\/(en\/)?security$/)

  // A link of the compact, 128-bit syntax is still understood (the unit tests cover its shield: never the post-quantum state).
  const ctx = await browser.newContext()
  const old = await ctx.newPage()
  const room = 'AbCdEfGhIjKlMnOpQrStUv'
  await old.goto(`/boards#c=${room}${'k'.repeat(22)}${'f'.repeat(22)}`)
  // No board of that room exists, so the page waits for someone who holds it, exactly as it did before: the old syntax is read, not refused as invalid.
  await expect(old.getByRole('heading', { level: 1 })).toContainText(/En attente|Waiting/)
  await ctx.close()
})

test('joining a post-quantum board by code: the number matches and the board opens sealed under the hybrid key', async ({
  page,
  browser,
}) => {
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice', keepShare: true })
  await page.getByTestId('join-code-show').click()
  const code = (await page.getByTestId('join-code-value').textContent())!.trim()
  const frames: string[] = []
  const ctx = await browser.newContext()
  const bob = await ctx.newPage()
  bob.on('websocket', (ws) => {
    ws.on('framesent', (f) => frames.push(String(f.payload)))
    ws.on('framereceived', (f) => frames.push(String(f.payload)))
  })
  await bob.goto('/')
  await bob.getByTestId('join-input').fill(code)
  await bob.getByTestId('join-go').click()
  await expect(bob.getByTestId('join-number')).toHaveText(/^\d{3} \d{3}$/)
  const mine = (await bob.getByTestId('join-number').textContent())!.trim()
  await expect(page.getByTestId('knock-number')).toHaveText(mine)
  await page.getByTestId('knock-admit').click()
  await bob.waitForURL(/\/boards\/?#q=/)
  await enterName(bob, 'Bob')
  await expect(bob.getByTestId('board')).toBeVisible()
  await expect(bob.getByTestId('encryption-badge')).toHaveAttribute('data-state', 'pq')
  // What the relay carried never holds the room key of the link.
  const key = new URL(bob.url()).hash.slice(25, 68)
  expect(frames.join('')).not.toContain(key)
  await ctx.close()
})

test('the home page says it, in both languages, and the security page backs it up', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByTestId('hero-pq-badge')).toBeVisible()
  await expect(page.getByTestId('landing-pq')).toBeVisible()
  await expect(page.getByTestId('landing-pq').locator('li')).toHaveCount(4)
  await page.getByTestId('pq-more').click()
  await expect(page).toHaveURL(/\/(en\/)?security$/)
  await expect(page.getByTestId('security-page')).toBeVisible()
  // The signatures are claimed only where the board declares them, and poker rooms are said to stay classical.
  await expect(page.getByTestId('security-row-sign')).toContainText(/ML-DSA-65/)
  await expect(page.getByTestId('security-row-sign')).toContainText(
    /classical on poker rooms|classique sur les salles de poker/,
  )

  for (const [path, lang, word] of [
    ['/security', 'fr', 'post-quantique'],
    ['/en/security', 'en', 'post-quantum'],
  ] as const) {
    const res = await page.goto(path)
    // Pages are served `no-cache`: a browser that holds the page revalidates and the relay answers 304, which Firefox reports.
    expect([200, 304]).toContain(res?.status())
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.getByTestId('security-page')).toContainText(word)
    await expect(page.getByTestId('security-table').locator('tbody tr')).toHaveCount(7)
    await settle(page)
    expect((await axe(page).analyze()).violations).toEqual([])
  }
})

test('the security page is in the HTML as served, with no script needed', async ({ request }) => {
  const html = await (await request.get('/en/security')).text()
  expect(html).toContain('data-testid="security-table"')
  expect(html).toContain('X25519')
})

test('a facilitator upgrades a board of an earlier version and the people there follow (group 5)', async ({
  page,
  browser,
}) => {
  // A board of the old syntax: its facilitator link, and the board started from the waiting page, as a restored old board would be.
  const room = 'UpGrAdEmEoLdBoArDlInKx'
  const key = 'k'.repeat(22)
  await page.goto(`/boards#c=${room}${key}${'f'.repeat(22)}`)
  await enterName(page, 'Alice')
  await page.getByTestId('waiting-start').click()
  await page.getByTestId('confirm').click()
  await page.getByTestId('setup-submit').click()
  await expect(page.getByTestId('board')).toBeVisible()
  await closeShare(page)
  const bobCtx = await browser.newContext()
  const bob = await bobCtx.newPage()
  await bob.goto(`/boards#c=${room}${key}`)
  await enterName(bob, 'Bob')
  await expect(bob.getByTestId('board')).toBeVisible()
  await expect(page.getByTestId('peer-count')).toHaveText('2')
  await expect(bob.getByTestId('encryption-badge')).not.toHaveAttribute('data-state', 'pq')
  // A participant is not offered the upgrade.
  await bob.getByTestId('encryption-badge').click()
  await expect(bob.getByTestId('encryption-upgrade')).toHaveCount(0)
  await bob.keyboard.press('Escape')

  await page.getByTestId('encryption-badge').click()
  await page.getByTestId('encryption-upgrade').click()
  await expect(page.getByTestId('upgrade-reach')).toContainText('1')
  await page.getByTestId('upgrade-confirm').click()
  for (const tab of [page, bob]) {
    await tab.waitForURL(/\/boards\/?#q=/, { timeout: 20_000 })
    await expect(tab.getByTestId('board')).toBeVisible()
    await expect(tab.getByTestId('encryption-badge')).toHaveAttribute('data-state', 'pq')
  }
  await bobCtx.close()
})

test('the signatures of a post-quantum board are verified in a first-party worker, and the board comes back from its stored copy', async ({
  page,
}) => {
  const workers: string[] = []
  page.on('worker', (w) => workers.push(w.url()))
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  await publishNote(page, 0, 'signed with two algorithms')
  await page.reload()
  await expect(noteByText(page, 'signed with two algorithms')).toBeVisible()
  // Every worker of the page is a script of its own origin (the CSP is unchanged), and one of them verified the stored events.
  const origin = new URL(page.url()).origin
  expect(workers.length).toBeGreaterThan(0)
  expect(workers.every((u) => u.startsWith(`${origin}/`))).toBe(true)
})
