import { expect, type Page, test } from '@playwright/test'
import { createBoard, overflowing, publishNote } from './helpers'

/**
 * The mobile visual guard (change mobile-visual-polish, task 1.1): at 360x640, 390x844 and 412x915, the start pages, a board and a poker room have no
 * sideways page scroll, no control outside the viewport (a scroller owns its content), no box shadow cut by an `overflow: hidden|clip` parent, no text
 * under 11 px and no label on two lines in a button. Each defect is reported with the selector of the element.
 */
const PHONES = [
  { width: 360, height: 640 },
  { width: 390, height: 844 },
  { width: 412, height: 915 },
] as const

/** What `overflowing` does not look for: a shadow cut by a clipping parent, tiny text. */
async function visualDefects(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = []
    const name = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.getAttribute('data-testid') ? `[data-testid=${el.getAttribute('data-testid')}]` : typeof el.className === 'string' && el.className ? `.${el.className.trim().split(/\s+/)[0]}` : ''}`
    const visible = (el: Element) => {
      const cs = getComputedStyle(el)
      const r = el.getBoundingClientRect()
      return (
        cs.display !== 'none' &&
        cs.visibility !== 'hidden' &&
        r.width > 1 &&
        r.height > 1 &&
        !el.closest('[inert], [hidden], .sr-only, .ambient, svg, dialog:not([open])')
      )
    }
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      if (!visible(el)) continue
      const cs = getComputedStyle(el)
      // Text under 11 px (a leaf with its own text).
      if (el.children.length === 0 && el.textContent?.trim() && parseFloat(cs.fontSize) < 11)
        out.push(`${name(el)} text is ${cs.fontSize}`)
      // A shadow cut by a clipping parent: the shadow reaches further than the parent's box on a side where the element is not already clipped itself.
      if (cs.boxShadow !== 'none' && !el.closest('[data-shadow-clipped]')) {
        const nums =
          cs.boxShadow
            .replace(/rgba?\([^)]*\)/g, '')
            .match(/-?\d+(\.\d+)?px/g)
            ?.map(parseFloat) ?? []
        const [dx = 0, dy = 0, blur = 0, spread = 0] = nums
        const reach = blur + Math.max(0, spread)
        const r = el.getBoundingClientRect()
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          const pc = getComputedStyle(p)
          if (!/hidden|clip/.test(pc.overflowX + pc.overflowY)) continue
          const b = p.getBoundingClientRect()
          const vw = document.documentElement.clientWidth
          const vh = innerHeight
          const clipX = /hidden|clip/.test(pc.overflowX)
          const clipY = /hidden|clip/.test(pc.overflowY)
          // A side of the parent that is an edge of the screen hides the shadow anyway; a scroller on an axis is not a clip.
          const cut =
            (clipX && b.left > 0.5 && r.left - reach + Math.min(0, dx) < b.left - 0.5) ||
            (clipX && b.right < vw - 0.5 && r.right + reach + Math.max(0, dx) > b.right + 0.5) ||
            (clipY && b.top > 0.5 && r.top - reach + Math.min(0, dy) < b.top - 0.5) ||
            (clipY && b.bottom < vh - 0.5 && r.bottom + reach + Math.max(0, dy) > b.bottom + 0.5)
          // Only a shadow of an element that touches the parent's edge is cut visibly (an element well inside has room for its shadow).
          if (cut) out.push(`${name(el)} shadow is cut by ${name(p)}`)
          break
        }
      }
    }
    return out
  })
}

const defects = async (page: Page) => {
  // A flight or a fade in progress has its own transient shadow: measure the page at rest.
  await page.waitForFunction(() =>
    document.getAnimations().every(
      (a) =>
        a.effect?.getTiming().iterations === Infinity ||
        a.playState !== 'running' ||
        // Firefox suspends the transition of an element that is not drawn (a folded section) until it is.
        !((a.effect as KeyframeEffect).target as Element | null)?.checkVisibility(),
    ),
  )
  return [...(await overflowing(page)), ...(await visualDefects(page))]
}

for (const viewport of PHONES) {
  test.describe(`mobile visual guard at ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport, isMobile: true, hasTouch: true, locale: 'en-US' })

    test('the landing, the creation page and the poker start page', async ({ page }) => {
      for (const path of ['/', '/new', '/new?kind=poker']) {
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        expect(await defects(page), `${path} at ${viewport.width}`).toEqual([])
      }
    })

    test('a board with a note', async ({ page }) => {
      await createBoard(page, { template: 'start-stop-continue', name: 'Alice', title: 'Sprint review' })
      await publishNote(page, 0, 'A note long enough to wrap on a small phone screen, with a few more words')
      expect(await defects(page), `board at ${viewport.width}`).toEqual([])
    })

    test('a poker room', async ({ page }) => {
      await page.goto('/new?kind=poker')
      await page.getByTestId('poker-start-action').click()
      const asked = page.getByTestId('name-input')
      await asked.or(page.locator('[data-testid="poker-status"][data-status="live"]')).first().waitFor()
      if (await asked.isVisible()) {
        await asked.fill('Ann')
        await page.getByTestId('name-save').click()
      }
      await expect(page.getByTestId('poker-status')).toHaveAttribute('data-status', 'live')
      expect(await defects(page), `poker room at ${viewport.width}`).toEqual([])
    })
  })
}
