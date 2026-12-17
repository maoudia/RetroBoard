import { expect, type Page, test } from '@playwright/test'
import { createBoard } from './helpers'

/** The playful companion (changes local-ai-companion and funny-local-companion): off by default, fixed lines without a model, a fake local model otherwise. */
const settings = (page: Page, s: Record<string, string>) =>
  page.addInitScript((v) => localStorage.setItem('retroboard:settings', JSON.stringify(v)), s)
async function startAgenda(page: Page) {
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
        { kind: 'write', minutes: 5 },
        { kind: 'vote', minutes: 5 },
      ],
      { rules: false, autoPublish: false },
    )
    board.commands.startAgenda()
  })
}
async function fakeModel(page: Page, line: string) {
  const calls: string[] = []
  await page.route('http://localhost:11434/**', async (route) => {
    const req = route.request()
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    calls.push(req.postData() ?? '')
    const body = req.url().endsWith('/models')
      ? { data: [{ id: 'fake' }] }
      : { choices: [{ message: { content: line } }] }
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  })
  return calls
}

test.describe('companion', () => {
  test('off by default: no companion between phases', async ({ page }) => {
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await startAgenda(page)
    await expect(page.getByTestId('agenda-phase')).toHaveText('Écriture')
    await page.waitForTimeout(1500)
    await expect(page.getByTestId('companion')).toHaveCount(0)
  })

  test('on without a model: a fixed line in the language of the page, and no network call', async ({ page }) => {
    const requests: string[] = []
    page.on('request', (r) => {
      if (r.url().includes(':11434')) requests.push(r.url())
    })
    await settings(page, { companion: 'pirate' })
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await startAgenda(page)
    await expect(page.getByTestId('companion')).toBeVisible()
    await expect(page.getByTestId('companion')).toHaveAttribute('data-persona', 'pirate')
    await expect(page.getByTestId('companion')).toHaveAttribute('data-source', 'fixed')
    await expect(page.getByTestId('companion-line')).toHaveText('Plumes dehors ! Notez chaque idée, même les petites.')
    expect(requests).toEqual([])
    await page.getByTestId('companion-close').click()
    await expect(page.getByTestId('companion')).toHaveCount(0)
  })

  test('with a local model: its line, only the phase name goes out, and the facilitator can share it with the room', async ({
    page,
  }) => {
    const calls = await fakeModel(page, '"Respirez, la vote arrive."')
    await settings(page, { companion: 'auto', aiProvider: 'local', aiUrl: '' })
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await startAgenda(page)
    await expect(page.getByTestId('companion-line')).toHaveText('Respirez, la vote arrive.')
    await expect(page.getByTestId('companion')).toHaveAttribute('data-source', 'model')
    const sent = calls.find((c) => c.includes('messages')) ?? ''
    expect(sent).toContain('Écriture')
    expect(sent).not.toContain('Alice')
    await page.getByTestId('companion-share').click()
    await expect(page.getByTestId('companion')).toHaveCount(0)
    await page.getByTestId('btn-chat').click()
    await expect(page.getByTestId('chat-log')).toContainText('Respirez, la vote arrive.')
  })

  test('a model that fails leaves the fixed line', async ({ page }) => {
    await page.route('http://localhost:11434/**', (route) => route.abort())
    await settings(page, { companion: 'zen', aiProvider: 'local', aiUrl: '' })
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await startAgenda(page)
    await expect(page.getByTestId('companion')).toHaveAttribute('data-source', 'fixed')
    await expect(page.getByTestId('companion-line')).toHaveText("Videz l'esprit sur le papier, une idée à la fois.")
  })
})
