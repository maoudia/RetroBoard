import { expect, test } from '@playwright/test'
import { buildDeck } from './poker-room'

/** One creation flow (change poker-in-retroboard, S3, tasks 2.2 and 2.3): `/new?kind=poker` makes the room, `/poker` starts one in one press. */
const live = async (page: import('@playwright/test').Page, name: string) => {
  await page.getByTestId('name-input').fill(name)
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
}

test('one press from /poker opens a room with the default deck, and no key of the old hand-off is left in storage', async ({
  page,
}) => {
  await page.goto('/poker')
  await page.getByTestId('poker-start-action').click()
  await live(page, 'Ann')
  await expect(page.getByTestId('poker-card-5')).toBeAttached()
  const keys = await page.evaluate(() => Object.keys(sessionStorage).concat(Object.keys(localStorage)))
  expect(keys.filter((k) => /^retroboard:poker:(deck|hue|theme)/.test(k))).toEqual([])
})

test('the creation page makes an estimation with its own deck and "Everyone moderates", and the options link leads there from /poker', async ({
  page,
}) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('retroboard:settings', JSON.stringify({ uiMode: 'advanced' }))
    } catch {
      /* ignore */
    }
  })
  await page.goto('/poker')
  await page.getByTestId('poker-options').click()
  await expect(page).toHaveURL(/\/new\?kind=poker$/)
  await buildDeck(page, '1, 2, 4, 8')
  await page.getByTestId('poker-start-everyone').click()
  await page.getByTestId('poker-start-action').click()
  await live(page, 'Ann')
  await expect(page.getByTestId('poker-card-3')).toBeAttached()
  await page.getByTestId('poker-roles').click()
  await expect(page.getByTestId('poker-everyone')).toBeChecked()
})

test('the passcode of a new estimation is in the device vault, not in the address or in the clear', async ({
  page,
}) => {
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-protect').click()
  const code = (await page.getByTestId('setup-passcode').inputValue()).trim()
  await page.getByTestId('poker-start-action').click()
  await live(page, 'Ann')
  expect(page.url()).not.toContain(code)
  expect(await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))).not.toContain(code)
})

test('a passcode emptied on purpose asks for confirmation, then the room opens without one; a wrong code is refused and the right one remembered', async ({
  page,
  browser,
}) => {
  await page.addInitScript(() => {
    try {
      localStorage.setItem('retroboard:settings', JSON.stringify({ uiMode: 'advanced' }))
    } catch {
      /* ignore */
    }
  })
  await page.goto('/new?kind=poker')
  await page.getByTestId('poker-protect').click()
  await page.getByTestId('setup-passcode').fill('')
  await page.getByTestId('poker-start-action').click()
  await expect(page.getByRole('alertdialog').or(page.getByRole('dialog'))).toBeVisible()
  await page.getByRole('button', { name: /without|sans/i }).click()
  await live(page, 'Ann')

  const owner = await browser.newContext()
  const a = await owner.newPage()
  await a.goto('/new?kind=poker')
  await a.getByTestId('poker-protect').click()
  const code = (await a.getByTestId('setup-passcode').inputValue()).trim()
  await a.getByTestId('poker-start-action').click()
  await live(a, 'Ann')
  const link = a.url().replace(/(#q=[A-Za-z0-9_-]{65})[A-Za-z0-9_-]+((?:&[a-z]=[A-Za-z0-9_-]+)*)$/, '$1$2')
  const guest = await (await browser.newContext()).newPage()
  await guest.goto(link)
  await guest.getByTestId('name-input').fill('Bob')
  await guest.getByTestId('name-save').click()
  await guest.getByTestId('passcode-input').fill('not-the-code')
  await guest.getByTestId('passcode-submit').click()
  await expect(guest.getByTestId('passcode-wrong')).toBeVisible()
  await guest.getByTestId('passcode-input').fill(code)
  await guest.getByTestId('passcode-submit').click()
  await expect(guest.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await guest.reload()
  await expect(guest.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
})

test('the join field of the landing page takes a poker link to the room, a board link to the board, and refuses a bad link (task 3.4)', async ({
  browser,
}) => {
  const owner = await browser.newContext()
  const a = await owner.newPage()
  await a.goto('/poker')
  await a.getByTestId('poker-start-action').click()
  await live(a, 'Ann')
  const link = a.url().replace(/(#q=[A-Za-z0-9_-]{65})[A-Za-z0-9_-]+((?:&[a-z]=[A-Za-z0-9_-]+)*)$/, '$1$2')

  const guest = await (await browser.newContext()).newPage()
  await guest.goto('/')
  await guest.getByTestId('join-input').fill(link)
  await guest.getByTestId('join-go').click()
  await expect(guest).toHaveURL(/\/poker\/room#/)
  await expect(guest.getByTestId('name-input')).toBeVisible()

  // The same participant link written with the board's path still reaches the room: the board page hands a poker link over.
  const other = await (await browser.newContext()).newPage()
  await other.goto('/')
  await other.getByTestId('join-input').fill(link.replace('/poker/room#', '/boards#'))
  await other.getByTestId('join-go').click()
  await expect(other).toHaveURL(/\/poker\/room#/)

  await guest.goto('/')
  await guest.getByTestId('join-input').fill('https://retroboard.example/poker/room#nonsense')
  await guest.getByTestId('join-go').click()
  await expect(guest.getByTestId('join-error')).toBeVisible()
})

test('plain cards is a local setting: the old key is carried over once, and the choice survives a reload', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1')
      localStorage.setItem('retroboard:poker:plain', '1')
    }
  })
  await page.goto('/new?kind=poker')
  const toggle = page.getByTestId('poker-plain')
  await expect(toggle).toBeChecked()
  expect(await page.evaluate(() => localStorage.getItem('retroboard:poker:plain'))).toBeNull()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('retroboard:settings') ?? '{}').plainCards)).toBe(
    true,
  )
  await toggle.click()
  await page.reload()
  await expect(page.getByTestId('poker-plain')).not.toBeChecked()
})

test('the profile opened in a room links to the poker chapter of the guide', async ({ page }) => {
  await page.goto('/poker')
  await page.getByTestId('poker-start-action').click()
  await page.getByTestId('name-input').fill('Ann')
  await page.getByTestId('name-save').click()
  await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
  await page.getByTestId('btn-profile').click()
  await expect(page.getByTestId('guide-link-poker')).toHaveAttribute('href', /\/guide\/(en|fr)\/poker\.html$/)
})
