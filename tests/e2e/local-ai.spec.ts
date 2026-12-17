import { expect, type Page, test } from '@playwright/test'
import { createBoard } from './helpers'

/** A fake Ollama on localhost: answers the OpenAI-compatible API from the test, so no model is needed. */
async function fakeProvider(page: Page, answer: string) {
  const seen: string[] = []
  await page.route('http://localhost:11434/**', async (route) => {
    const req = route.request()
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    seen.push(`${req.method()} ${new URL(req.url()).pathname}`)
    const body = req.url().endsWith('/models')
      ? { data: [{ id: 'fake' }] }
      : { choices: [{ message: { content: answer } }] }
    return route.fulfill({
      status: 200,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  })
  return seen
}
const useProvider = (page: Page) =>
  page.addInitScript(() =>
    localStorage.setItem('retroboard:settings', JSON.stringify({ aiProvider: 'local', aiUrl: '' })),
  )

test.describe('local AI helpers', () => {
  test('without a provider no AI control exists and nothing is requested', async ({ page }) => {
    const calls: string[] = []
    page.on('request', (r) => {
      if (r.url().includes(':11434')) calls.push(r.url())
    })
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await page.getByTestId('btn-actions').click()
    await expect(page.getByTestId('action-text')).toBeVisible()
    await expect(page.getByTestId('smart')).toHaveCount(0)
    expect(calls).toEqual([])
  })

  test('SMART: "fix tests" gets a suggestion that changes nothing until used', async ({ page }) => {
    const seen = await fakeProvider(
      page,
      '{"text":"Fix the 5 flaky tests of the checkout suite","owner":"Tech lead","result":"0 flaky failures over 10 CI runs","due":"2099-01-15"}',
    )
    await useProvider(page)
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await page.getByTestId('btn-actions').click()
    await page.getByTestId('action-text').fill('fix tests')
    await page.getByTestId('smart-ask').click()
    await expect(page.getByTestId('smart-result')).toContainText('Fix the 5 flaky tests of the checkout suite')
    await expect(page.getByTestId('smart-result')).toContainText('0 flaky failures over 10 CI runs')
    await expect(page.getByTestId('action-text')).toHaveValue('fix tests')
    await expect(page.getByTestId('actions').locator('li')).toHaveCount(0)
    await page.getByTestId('smart-use').click()
    await expect(page.getByTestId('action-text')).toHaveValue('Fix the 5 flaky tests of the checkout suite')
    await expect(page.getByTestId('action-due')).toHaveValue('2099-01-15')
    expect(seen).toContain('POST /v1/chat/completions')
  })

  test('an unusable answer shows a quiet message, not an error', async ({ page }) => {
    await fakeProvider(page, 'I cannot do that')
    await useProvider(page)
    await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
    await page.getByTestId('btn-actions').click()
    await page.getByTestId('action-text').fill('fix tests')
    await page.getByTestId('smart-ask').click()
    await expect(page.getByTestId('smart-failed')).toBeVisible()
    await expect(page.getByTestId('smart-result')).toHaveCount(0)
  })
})
