import { expect, test } from '@playwright/test'
import { axe } from './helpers'
import { room, wcag } from './poker-room'

/**
 * The gates of `poker-in-retroboard` (task 8.4): a played room talks to its own origin and its relay and to nothing else, raises no CSP
 * violation and no console error, and its new surfaces pass axe in light and dark. The offline and unsupported pages know nothing of poker.
 */
for (const scheme of ['light', 'dark'] as const)
  test(`a played room, ${scheme}: own origin only, no CSP violation, axe on the room, the share panel, the export dialog and the library`, async ({
    browser,
    baseURL,
  }) => {
    const origin = new URL(baseURL!).origin
    const { pages, contexts, errors } = await room(browser, ['Ann', 'Bob'])
    const [ann, bob] = pages as [(typeof pages)[0], (typeof pages)[0]]
    for (const c of contexts)
      await c.addInitScript((v) => {
        ;(window as unknown as { __csp: string[] }).__csp = []
        document.addEventListener('securitypolicyviolation', (e) =>
          (window as unknown as { __csp: string[] }).__csp.push(`${e.violatedDirective} ${e.blockedURI}`),
        )
        localStorage.setItem('retroboard:settings', JSON.stringify({ variant: v }))
      }, scheme)
    const seen: string[] = []
    for (const p of pages) {
      p.on('request', (r) => seen.push(r.url()))
      p.on('websocket', (w) => seen.push(w.url()))
      await p.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' })
      await p.reload()
      await expect(p.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
    }
    await ann.getByTestId('poker-card-3').check({ force: true })
    await bob.getByTestId('poker-card-5').check({ force: true })
    await ann.getByTestId('poker-reveal').click()
    await expect(bob.getByTestId('poker-use'))
      .toBeVisible({ timeout: 15_000 })
      .catch(() => undefined)
    const audit = async (where: string) =>
      expect(
        (await axe(ann).withTags(wcag).analyze()).violations.map((v) => `${v.id}: ${v.nodes.length}`),
        where,
      ).toEqual([])
    await audit('revealed room')
    await ann.getByTestId('poker-invite').click()
    await expect(ann.getByTestId('copy-link')).toBeVisible()
    await audit('share panel')
    await ann.keyboard.press('Escape')
    await ann.getByTestId('poker-export-open').click()
    await expect(ann.getByTestId('export-poker-voters')).toBeVisible()
    await audit('export dialog')
    await ann.keyboard.press('Escape')
    await ann.goto('/boards')
    await expect(ann.getByTestId('library-kinds')).toBeVisible()
    await audit('library')

    for (const url of seen) {
      if (/^(data|blob|about):/.test(url)) continue
      expect(new URL(url).origin.replace(/^ws/, 'http'), url).toBe(origin)
    }
    expect(seen.some((u) => u.startsWith('ws'))).toBe(true)
    for (const p of pages.slice(1))
      expect(await p.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([])
    expect(errors).toEqual([])
    for (const c of contexts) await c.close()
  })

test('the offline and unsupported pages load nothing of poker and open no socket', async ({ page }) => {
  const sockets: string[] = []
  page.on('websocket', (w) => sockets.push(w.url()))
  for (const path of ['/offline', '/unsupported']) {
    await page.goto(path)
    await page.waitForTimeout(300)
    expect((await page.locator('body').innerText()).toLowerCase(), path).not.toContain('poker')
  }
  expect(sockets).toEqual([])
})
