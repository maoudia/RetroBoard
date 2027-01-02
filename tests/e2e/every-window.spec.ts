import { expect, test } from '@playwright/test'
import { axe, createBoard, settle } from './helpers'

/** Windows that use the screen (change every-window) and the knobs of the home page (change home-look). */
test('options and profile read in columns on a laptop, and a window fills a phone with no sideways scroll', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await createBoard(page, {
    template: 'start-stop-continue',
    name: 'Ann',
    title: 'A retrospective with a rather long name',
  })
  const open = page.locator('dialog[open]')
  const body = open.locator('.dlg-body')
  for (const id of ['btn-options', 'btn-profile']) {
    await page.getByTestId(id).click()
    await settle(page)
    expect((await open.boundingBox())!.width).toBeGreaterThan(1000)
    const lefts = await body
      .locator('.grp')
      .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)))
    expect(new Set(lefts).size).toBeGreaterThan(1)
    expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
    await page.keyboard.press('Escape')
  }
  await page.setViewportSize({ width: 390, height: 740 })
  await page.getByTestId('btn-profile').click()
  await settle(page)
  expect((await open.boundingBox())!.width).toBeGreaterThan(370)
  expect(await body.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0)
})

test('the knobs change the pages of the brand, by hand and by keyboard, stay after a reload and never reach a board', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/')
  const html = page.locator('html')
  // The bar holds on one line with its names whole.
  const heights = await page
    .locator('.nav-in .links a')
    .evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height))
  expect(Math.max(...heights)).toBeLessThan(40)
  expect(await page.locator('.nav-in .name').evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
  await page.getByTestId('btn-look').click()
  const panel = page.getByTestId('look-panel')
  await expect(panel).toBeVisible()
  // A flag for each language, its name for everybody.
  await expect(page.getByTestId('lang-fr').locator('svg')).toHaveCount(1)
  await expect(page.getByTestId('lang-en')).toHaveAccessibleName('EN')
  await expect(page.getByTestId('look-lang-en')).toHaveText('English')
  const ring = page.getByTestId('look-hue').locator('.ui-dial-ring')
  const b = (await ring.boundingBox())!
  const [cx, cy, r] = [b.x + b.width / 2, b.y + b.height / 2, b.width / 2 - 4]
  await page.mouse.move(cx, cy - r)
  await page.mouse.down()
  for (let a = -80; a <= 30; a += 10)
    await page.mouse.move(cx + r * Math.cos((a * Math.PI) / 180), cy + r * Math.sin((a * Math.PI) / 180))
  await page.mouse.up()
  const hue = () => html.evaluate((el) => Number(el.style.getPropertyValue('--look-hue')))
  expect(await hue()).toBeGreaterThan(90)
  const hour = page.getByTestId('look-hour').locator('input')
  await hour.focus()
  await page.keyboard.press('End')
  await expect(html).toHaveAttribute('data-variant', 'dark')
  expect((await axe(page).include('[data-testid="look-panel"]').analyze()).violations).toEqual([])
  await page.getByTestId('look-matte').click()
  await expect(html).toHaveAttribute('data-material', 'matte')
  const turned = await hue()
  await page.reload()
  await expect.poll(hue).toBe(turned)
  await expect(html).toHaveAttribute('data-material', 'matte')
  await createBoard(page, { template: 'start-stop-continue', name: 'Ann' })
  await expect(html).not.toHaveAttribute('data-look')
  await expect(html).not.toHaveAttribute('data-material')
  await page.goto('/')
  await page.getByTestId('btn-look').click()
  await page.getByTestId('look-reset').click()
  await expect(html).not.toHaveAttribute('data-look')
  await expect(html).toHaveAttribute('data-material', 'matte')
})

test('the name of the board is readable next to the tools on a small laptop, every tool on show', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('retroboard:settings', JSON.stringify({ uiMode: 'advanced' })))
  await createBoard(page, { title: 'Sprint 42 payments team' })
  for (const width of [1280, 1366, 1440, 1920]) {
    await page.setViewportSize({ width, height: 800 })
    await expect
      .poll(async () => (await page.getByTestId('board-title').boundingBox())?.width ?? 0, { message: `${width}px` })
      .toBeGreaterThan(70)
  }
})

test('a button pressed while the page is still loading acts once, when the page is ready', async ({ page }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/_nuxt/*.js', async (route) => {
    await held
    await route.continue()
  })
  await page.goto('/', { waitUntil: 'commit' })
  await page.getByTestId('btn-profile').click()
  await expect(page.getByTestId('profile-name')).toHaveCount(0)
  release()
  await expect(page.getByTestId('profile-name')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('profile-name')).toBeHidden()
  // A toggle pressed once is open, not opened and closed.
  await page.getByTestId('btn-look').click()
  await expect(page.getByTestId('look-panel')).toBeVisible()
})

test('the home page is matte before any script, and a stored material wins', async ({ browser, page }) => {
  const bare = await browser.newContext({ javaScriptEnabled: false })
  const still = await bare.newPage()
  await still.goto('/')
  await expect(still.locator('.pane').first()).toHaveCSS('border-top-width', '2px')
  await bare.close()
  await page.addInitScript(() => localStorage.setItem('retroboard:look', JSON.stringify({ material: 'glass' })))
  // The app's own scripts are held back: the choice is on the page from the HTML alone.
  await page.route('**/_nuxt/*.js', (route) => route.abort())
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-material', 'glass')
  await expect(page.locator('.pane').first()).toHaveCSS('border-top-width', '0px')
})

test('on a phone the mark of the bar is never under the languages', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'en-US' })
  const page = await context.newPage()
  await page.goto('/')
  const mark = (await page.locator('.nav-in .brand svg').first().boundingBox())!
  const languages = (await page.locator('.nav-in .loc').boundingBox())!
  expect(mark.x + mark.width).toBeLessThanOrEqual(languages.x)
  await context.close()
})

for (const material of ['glass', 'soft', 'matte'])
  for (const variant of ['light', 'dark'])
    test(`the home page in the ${material} material has no accessibility violation (${variant})`, async ({ page }) => {
      await page.addInitScript(
        ([m, v]) => {
          localStorage.setItem('retroboard:look', JSON.stringify({ material: m, hour: v === 'dark' ? 22 : 12 }))
          localStorage.setItem('retroboard:settings', JSON.stringify({ variant: v }))
        },
        [material, variant],
      )
      await page.goto('/')
      await expect(page.locator('html')).toHaveAttribute('data-material', material)
      await expect(page.locator('html')).toHaveAttribute('data-variant', variant)
      await settle(page)
      expect((await axe(page).analyze()).violations.map((v) => `${v.id} ${v.nodes[0]!.target}`)).toEqual([])
    })
