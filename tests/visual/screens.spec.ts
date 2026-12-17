import { expect, type Locator, type Page, test } from '@playwright/test'
import { addDraft, column, createBoard, noteByText, publishAll, publishNote, settle, sixtyNotes } from '../e2e/helpers'
import { baseline, LOCALES, type Screen, VARIANTS } from './screens'

/**
 * Visual regression (change visual-regression): see screens.ts for what is photographed. Everything that moves between two
 * runs is pinned: the clock, the random generator (ids decide the tilt and the colour of a note), the avatar colour.
 * Only invented names and notes appear.
 */
const NOW = new Date('2026-03-02T09:30:00Z')
const NOTES = {
  fr: [
    'Les démos de fin de sprint ont donné du rythme',
    'Le déploiement du vendredi s’est bien passé',
    'Trop de réunions le mercredi',
    'Les tickets manquent de contexte',
    'Programmer du pair programming',
  ],
  en: [
    'The sprint demos gave us momentum',
    'Friday’s deployment went smoothly',
    'Too many meetings on Wednesday',
    'Tickets lack context',
    'Schedule pair programming',
  ],
}

/** A seeded generator in place of the browser's, before any script of the page runs. */
const seedRandom = (page: Page, seed: number) =>
  page.addInitScript((start) => {
    let state = start
    const next = () => {
      state = (state + 0x6d2b79f5) | 0
      let t = Math.imul(state ^ (state >>> 15), 1 | state)
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
    Math.random = next
    crypto.getRandomValues = <T extends ArrayBufferView | null>(array: T): T => {
      if (array)
        new Uint8Array(array.buffer, array.byteOffset, array.byteLength).forEach((_, i, bytes) => {
          bytes[i] = Math.floor(next() * 256)
        })
      return array
    }
    crypto.randomUUID = () => {
      const hex = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
      return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20)}`
    }
  }, seed)

for (const locale of LOCALES) {
  for (const [v, variant] of VARIANTS.entries()) {
    test.describe(`${locale} ${variant}`, () => {
      // The pseudo-locale is the French interface lengthened, asked for in the address.
      const text = NOTES[locale === 'en' ? 'en' : 'fr']
      const query = locale === 'pseudo' ? '?lang=pseudo' : ''
      const seed = 1 + LOCALES.indexOf(locale) * 100 + v * 10

      test.use({
        locale: locale === 'en' ? 'en-US' : 'fr-FR',
        colorScheme: variant,
        storageState: async ({ baseURL }, use) => {
          await use({
            cookies: [],
            origins: [
              {
                origin: new URL(baseURL!).origin,
                localStorage: [
                  {
                    name: 'retroboard:settings',
                    value: JSON.stringify({ uiMode: 'advanced', variant, locale: 'auto', avatarHue: 210 }),
                  },
                ],
              },
            ],
          })
        },
      })

      const pin = async (page: Page, offset: number) => {
        await page.clock.setFixedTime(NOW)
        await seedRandom(page, seed + offset)
      }

      /** Waits for the fonts and the motion, then compares; soft, so one changed screen does not hide the others. */
      async function shot(page: Page, screen: Screen, target?: Locator) {
        await page.evaluate(() => document.fonts.ready)
        await settle(page)
        // Toasts come and go by themselves, and the unread count of the activity depends on when its events arrive.
        const options = { mask: [page.getByTestId('toast'), page.getByTestId('btn-activity')] }
        const name = baseline(screen, locale, variant)
        await (target
          ? expect.soft(target).toHaveScreenshot(name, options)
          : expect.soft(page).toHaveScreenshot(name, options))
      }

      /** A board of mine, reloaded in the language under test. */
      async function board(page: Page) {
        await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title: 'Sprint 24' })
        const url = new URL(page.url())
        url.search = query
        await page.goto(url.href)
        await expect(page.getByTestId('board')).toBeVisible()
      }

      test('the entry screens', async ({ page, browser, storageState, colorScheme }) => {
        await pin(page, 1)
        await page.goto(locale === 'en' ? '/en/' : `/${query}`)
        await page.waitForLoadState('networkidle')
        await shot(page, 'landing')
        await page.goto(`/new${query}`)
        await expect(page.getByTestId('setup-form')).toBeVisible()
        await shot(page, 'new-board')

        await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title: 'Sprint 24', keepShare: true })
        const link = new URL(await page.getByTestId('share-url').inputValue())
        link.search = query
        const guest = await browser.newContext({
          storageState,
          colorScheme,
          locale: locale === 'en' ? 'en-US' : 'fr-FR',
          viewport: { width: 1280, height: 800 },
          reducedMotion: 'reduce',
          timezoneId: 'Europe/Paris',
        })
        const other = await guest.newPage()
        await pin(other, 2)
        await other.goto(link.href)
        await expect(other.getByTestId('name-input')).toBeVisible()
        await shot(other, 'join')
        await guest.close()
      })

      test('the board and its panels', async ({ page }) => {
        await pin(page, 3)
        await board(page)
        for (const [col, note] of text.slice(0, 3).entries()) await publishNote(page, col, note)
        await page.mouse.move(0, 0)
        await shot(page, 'board')

        await column(page, 0).locator('textarea').fill(text[2]!)
        await shot(page, 'composer', column(page, 0).locator('[data-testid^="writing-zone-"]'))
        await column(page, 0).locator('textarea').fill('')

        await addDraft(page, 1, text[0]!)
        await addDraft(page, 1, text[1]!)
        await page.mouse.move(0, 0)
        await shot(page, 'draft-tray', column(page, 1).getByTestId('drafts-tray'))
        await shot(page, 'toolbar-count', page.locator('header.toolbar'))

        // The motion states as reduced motion leaves them: a grouped stack and a note under the pointer, both at rest.
        await publishNote(page, 0, text[3]!)
        await noteByText(page, text[3]!).dragTo(noteByText(page, text[0]!))
        await expect(column(page, 0).locator('[data-testid^="gmenu-menu-"]')).toBeVisible()
        await publishNote(page, 0, text[4]!)
        await noteByText(page, text[4]!).hover()
        await shot(page, 'reduced-motion', column(page, 0))

        for (const [button, screen] of [
          ['btn-export', 'export-panel'],
          ['btn-share', 'share-panel'],
          ['btn-options', 'options-panel'],
        ] as const) {
          await page.getByTestId(button).click()
          await expect(page.getByRole('dialog')).toBeVisible()
          await shot(page, screen)
          await page.keyboard.press('Escape')
          await expect(page.getByRole('dialog')).toHaveCount(0)
        }
      })

      test('sixty notes in masonry', async ({ page }) => {
        await pin(page, 4)
        await board(page)
        await publishAll(page, 0, sixtyNotes)
        await page.mouse.move(0, 0)
        await shot(page, 'masonry')
      })
    })
  }
}
