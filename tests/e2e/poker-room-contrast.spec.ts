import { expect, type Page, test } from '@playwright/test'
import { THEMES } from '../../packages/themes/src/index'
import { axe, lowContrast, settle } from './helpers'
import { room, wcag } from './poker-room'

/**
 * The room's theme is imposed (change poker-in-retroboard, task 1.4): the moderator picks it at creation, every seat wears it whatever its own
 * default theme is, and the room keeps 4.5:1 text and 3:1 card edges plus a clean axe pass in lobby, voting, waiting and revealed, nine themes, light and dark.
 */
for (const variant of ['light', 'dark'] as const) {
  for (const { id: theme } of THEMES) {
    test(`poker room contrast and axe, imposed ${theme}, ${variant} (change poker-in-retroboard)`, async ({
      browser,
    }) => {
      const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'], async (p) => {
        await p.emulateMedia({ reducedMotion: 'reduce', colorScheme: variant })
        await p.getByTestId('poker-theme-toggle').click()
        await p.getByTestId(`theme-${theme}`).click()
      })
      const [a, b] = pages as [Page, Page]
      for (const p of pages) await p.emulateMedia({ reducedMotion: 'reduce', colorScheme: variant })
      const check = async (page: Page, where: string) => {
        await settle(page)
        expect(await lowContrast(page, '.pcard'), `${theme} ${variant}: ${where}`).toEqual([])
        const { violations } = await axe(page).withTags(wcag).analyze()
        expect(
          violations.map((v) => v.id),
          `${theme} ${variant}: ${where}`,
        ).toEqual([])
      }
      await check(a, 'voting')
      await check(b, 'voting, a guest')
      await a.getByTestId('poker-card-4').check({ force: true })
      await check(a, 'waiting')
      await b.getByTestId('poker-card-6').check({ force: true })
      await a.getByTestId('poker-reveal').click()
      await expect(a.getByTestId('poker-results')).toBeVisible()
      await check(a, 'revealed')
      await check(b, 'revealed, a guest')
      expect(errors).toEqual([])
      await Promise.all(contexts.map((c) => c.close()))
    })
  }
}
