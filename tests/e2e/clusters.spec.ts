import { expect, test } from '@playwright/test'
import { column, createBoard, join, noteByText, phoneLayout, publishNote, scrollNotes, settle } from './helpers'

async function shareLink(page: import('@playwright/test').Page) {
  if (!(await page.getByTestId('share-url').isVisible())) await page.getByTestId('btn-share').click()
  const url = await page.getByTestId('share-url').inputValue()
  await page.keyboard.press('Escape')
  return url
}

const clusters = (page: import('@playwright/test').Page) => page.locator('.cluster')

test.describe('clusters as merged ideas', () => {
  test('title suggestions from the notes, rename by picking one', async ({ page }) => {
    await createBoard(page, { template: 'start-stop-continue' })
    await publishNote(page, 0, 'Tests lents en CI')
    await publishNote(page, 0, 'Les tests sont trop lents')
    await noteByText(page, 'Les tests sont trop lents').dragTo(noteByText(page, 'Tests lents en CI'))
    await clusters(page).first().locator('.stack').click()
    const sugg = page.getByTestId('cluster-suggestion')
    await expect(sugg.first()).toHaveText('Tests lents')
    await sugg.first().click()
    await expect(page.getByTestId('group-title')).toHaveValue('Tests lents')
  })

  test('hover peek: resting the mouse on a cluster lists its notes, leaving or Escape hides them', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'touch devices open the cluster with a tap, they never peek')
    await createBoard(page, { template: 'start-stop-continue' })
    await publishNote(page, 0, 'Peek one')
    await publishNote(page, 0, 'Peek two')
    await noteByText(page, 'Peek two').dragTo(noteByText(page, 'Peek one'))
    await settle(page)
    const stack = clusters(page).first().locator('.stack')
    const peek = page.locator('[data-testid^="peek-"]')
    await page.mouse.move(0, 0)
    await expect(peek).toHaveCount(0)
    await stack.hover()
    await expect(peek).toBeVisible()
    await expect(peek).toContainText('Peek one')
    await expect(peek).toContainText('Peek two')
    await page.mouse.move(0, 0)
    await expect(peek).toHaveCount(0)
    await stack.hover()
    await expect(peek).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(peek).toHaveCount(0)
    // A click opens the cluster and no peek stays behind.
    await stack.click()
    await expect(page.getByTestId('group-panel')).toBeVisible()
    await expect(peek).toHaveCount(0)
  })

  async function twoNoteCluster(page: import('@playwright/test').Page) {
    await createBoard(page, { template: 'start-stop-continue' })
    await publishNote(page, 0, 'Motion one')
    await publishNote(page, 0, 'Motion two')
    await noteByText(page, 'Motion two').dragTo(noteByText(page, 'Motion one'))
    await settle(page)
  }

  test('spring open and close: the panel animates in under 400 ms and closes back into the stack', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName === 'webkit', 'WebKit runs with reduced motion here, so there is no spring to time')
    await twoNoteCluster(page)
    // WebKit has no `longtask` entries: the 50 ms check only runs where the browser reports them.
    const hasLongTasks = await page.evaluate(() => {
      const w = window as unknown as { longTasks: number[] }
      w.longTasks = []
      if (!PerformanceObserver.supportedEntryTypes?.includes('longtask')) return false
      new PerformanceObserver((l) => l.getEntries().forEach((e) => w.longTasks.push(e.duration))).observe({
        entryTypes: ['longtask'],
      })
      return true
    })
    await clusters(page).first().locator('.stack').click()
    const panel = page.getByTestId('group-panel')
    await expect(panel).toBeVisible()
    const total = await panel.evaluate((el) =>
      el.getAnimations().reduce((n, a) => Math.max(n, Number(a.effect?.getComputedTiming().endTime ?? 0)), 0),
    )
    expect(total).toBeGreaterThan(0)
    expect(total).toBeLessThan(400)
    await page.waitForTimeout(500)
    if (hasLongTasks)
      expect(
        await page.evaluate(() => (window as unknown as { longTasks: number[] }).longTasks.filter((d) => d >= 50)),
      ).toEqual([])
    await page.getByTestId('group-close').click()
    await expect(panel).toHaveCount(0)
    // A second Escape or click during the close never throws or reopens anything.
    await clusters(page).first().locator('.stack').click()
    await expect(panel).toBeVisible()
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
    await expect(panel).toHaveCount(0)
  })

  test('reduced motion: the cluster opens and closes without any animation', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await twoNoteCluster(page)
    await clusters(page).first().locator('.stack').click()
    const panel = page.getByTestId('group-panel')
    await expect(panel).toBeVisible()
    expect(await panel.evaluate((el) => el.getAnimations().length)).toBe(0)
    await page.getByTestId('group-close').click()
    await expect(panel).toHaveCount(0)
  })

  test('expand all shows notes inline for me; collapse brings stacks back', async ({ page }) => {
    await page.addInitScript(() => {
      try {
        localStorage.setItem('retroboard:settings', JSON.stringify({ collapseButtons: true }))
      } catch {
        /* ignore */
      }
    })
    await createBoard(page, { template: 'start-stop-continue' })
    for (const t of ['A1', 'A2']) await publishNote(page, 0, t)
    await noteByText(page, 'A2').dragTo(noteByText(page, 'A1'))
    await settle(page)
    const btn = column(page, 0).locator('[data-testid^="expand-"]')
    await btn.click()
    await expect(column(page, 0).locator('[data-testid^="cluster-inline-"] article.note')).toHaveCount(2)
    await btn.click()
    await expect(column(page, 0).locator('[data-testid^="cluster-inline-"]')).toHaveCount(0)
  })

  test('merge two clusters from the menu (touch-friendly); the target keeps its title', async ({ page }) => {
    await createBoard(page, { template: 'start-stop-continue' })
    for (const t of ['B1', 'B2', 'C1', 'C2']) await publishNote(page, 0, t)
    await scrollNotes(page, 0, 'top') // a drop target must be in view: the list is scrolled down after a publication
    await noteByText(page, 'B2').dragTo(noteByText(page, 'B1'))
    await settle(page)
    await scrollNotes(page, 0, 'end')
    await settle(page)
    await scrollNotes(page, 0, 'end') // the list re-flows while the new cluster settles
    await noteByText(page, 'C2').dragTo(noteByText(page, 'C1'))
    await settle(page)
    await expect(clusters(page)).toHaveCount(2)
    // Name the target, then merge the other one into it.
    await clusters(page).nth(1).locator('.stack').click()
    await page.getByTestId('group-title').fill('Target')
    await page.getByTestId('group-title').press('Enter')
    await page.getByTestId('group-close').click()
    await clusters(page).nth(0).locator('.stack').click()
    await page.getByTestId('cluster-merge').click()
    await page.locator('[data-testid^="merge-into-"]').first().click()
    await expect(clusters(page)).toHaveCount(1)
    await expect(clusters(page).first()).toContainText('Target')
    await expect(clusters(page).first()).toContainText('4')
  })
  test('a cluster dragged to another column moves with its notes for everyone (#239)', async ({
    page,
    browser,
    isMobile,
  }) => {
    test.skip(
      phoneLayout({ isMobile, viewport: page.viewportSize() }),
      'touch and the phone layout (one column at a time) move a cluster from its menu (drag-alternatives.spec)',
    )
    await createBoard(page, { template: 'start-stop-continue' })
    const bob = await join(browser, await shareLink(page), 'Bob')
    await publishNote(page, 0, 'Drag one')
    await publishNote(page, 0, 'Drag two')
    await noteByText(page, 'Drag two').dragTo(noteByText(page, 'Drag one'))
    await settle(page)
    await expect(column(page, 0).locator('.cluster')).toHaveCount(1)
    await expect(async () => {
      await column(page, 0).locator('.cluster .stack').dragTo(column(page, 1))
      await expect(column(page, 1).locator('.cluster')).toHaveCount(1, { timeout: 1500 })
    }).toPass({ timeout: 10_000 })
    await expect(column(page, 0).locator('.cluster')).toHaveCount(0)
    await expect(column(bob.page, 1).locator('.cluster')).toHaveCount(1)
    await expect(column(bob.page, 0).locator('.cluster')).toHaveCount(0)
    await bob.ctx.close()
  })
})

test('recolour a whole cluster from its panel: every note changes colour for everyone', async ({
  page,
  browser,
  isMobile,
}) => {
  test.skip(isMobile, 'drag and drop grouping is covered on desktop')
  await createBoard(page, { template: 'start-stop-continue', name: 'Alice' })
  const url = await shareLink(page)
  const bob = await join(browser, url, 'Bob')
  for (const t of ['R1', 'R2']) await publishNote(page, 0, t)
  await noteByText(page, 'R2').dragTo(noteByText(page, 'R1'))
  await settle(page)
  await clusters(page).first().locator('.stack').click()
  await page.getByTestId('cluster-recolor').click()
  await page.getByTestId('cluster-color-5').click()
  const colours = (p: typeof page) => p.locator('[data-testid="group-panel"] article.note')
  await expect(colours(page)).toHaveCount(2)
  for (const i of [0, 1]) await expect(colours(page).nth(i)).toHaveAttribute('style', /--note-5\)/)
  // Bob opens the same cluster and sees both notes in the new colour.
  await bob.page.locator('.cluster .stack').first().click()
  await expect(colours(bob.page)).toHaveCount(2)
  for (const i of [0, 1]) await expect(colours(bob.page).nth(i)).toHaveAttribute('style', /--note-5\)/)
  await bob.ctx.close()
})
