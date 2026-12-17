import { expect, type Page, test } from '@playwright/test'
import { createBoard } from './helpers'

/** Facilitator bot (change local-ai-companion): overtime nudge, wrap-up checklist, report offered at the end. No model involved. */
async function startShortAgenda(page: Page) {
  await page.evaluate(() => {
    const app = (
      document.getElementById('__nuxt') as unknown as {
        __vue_app__: {
          config: {
            globalProperties: {
              $pinia: {
                _s: Map<string, { commands: { setAgenda: (p: unknown, o: unknown) => void; startAgenda: () => void } }>
              }
            }
          }
        }
      }
    ).__vue_app__
    const board = app.config.globalProperties.$pinia._s.get('board')!
    board.commands.setAgenda(
      [
        { kind: 'write', minutes: 1 },
        { kind: 'close', minutes: 5 },
      ],
      { rules: false, autoPublish: false },
    )
    board.commands.startAgenda()
  })
}

test.describe('facilitator bot', () => {
  test('nudges every two minutes over, then offers the wrap-up and the report when the retro ends', async ({
    page,
  }) => {
    await page.clock.install()
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await startShortAgenda(page)
    await expect(page.getByTestId('agenda-phase')).toHaveText('Écriture')
    await page.waitForTimeout(1200)
    await page.clock.fastForward(61_000)
    await expect(page.getByTestId('phase-end')).toBeVisible()
    await page.getByTestId('phase-end-ok').click()
    await page.waitForTimeout(1200)
    await page.clock.fastForward(2 * 60_000)
    await expect(page.locator('.toasts')).toContainText('Écriture dépasse de 2 min')

    await page.getByTestId('agenda-ring').click()
    await page.getByTestId('agenda-next').click()
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('wrap-up')).toHaveCount(0)
    await page.evaluate(() => {
      const app = (
        document.getElementById('__nuxt') as unknown as {
          __vue_app__: {
            config: { globalProperties: { $pinia: { _s: Map<string, { commands: { endAgenda: () => void } }> } } }
          }
        }
      ).__vue_app__
      app.config.globalProperties.$pinia._s.get('board')!.commands.endAgenda()
    })
    await expect(page.getByTestId('wrap-up')).toBeVisible()
    await expect(page.getByTestId('wrap-up-actions')).toHaveAttribute('data-done', 'false')
    await page.getByTestId('wrap-up-report').click()
    await expect(page.getByTestId('wrap-up')).toHaveCount(0)
    await expect(page.getByTestId('export-report')).toHaveAttribute('aria-pressed', 'true')
  })

  test('a board reloaded after the end does not show the wrap-up again', async ({ page }) => {
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await startShortAgenda(page)
    await page.waitForTimeout(1200) // the watcher takes a first sample while the agenda runs
    await page.evaluate(() => {
      const app = (
        document.getElementById('__nuxt') as unknown as {
          __vue_app__: {
            config: { globalProperties: { $pinia: { _s: Map<string, { commands: { endAgenda: () => void } }> } } }
          }
        }
      ).__vue_app__
      app.config.globalProperties.$pinia._s.get('board')!.commands.endAgenda()
    })
    await expect(page.getByTestId('wrap-up')).toBeVisible()
    await page.reload()
    await expect(page.getByTestId('board')).toBeVisible()
    await page.waitForTimeout(1500)
    await expect(page.getByTestId('wrap-up')).toHaveCount(0)
  })
})
