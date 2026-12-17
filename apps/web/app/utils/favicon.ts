import { faviconLabel } from '@retroboard/application'

/** What the adapter needs from the page: draw a favicon with a label, point the icon link at a href (null restores the original). */
export interface FaviconHost {
  render(label: string): Promise<string | null>
  setHref(href: string | null): void
}

/** Shows the attention count on the tab icon. Draws once per label, keeps the result, restores the original on 0. */
export function createFaviconAdapter(host: FaviconHost) {
  const cache = new Map<string, string | null>()
  let shown = ''
  let seq = 0
  async function show(count: number): Promise<void> {
    const label = count > 0 ? faviconLabel(count) : ''
    if (label === shown) return
    shown = label
    const mine = ++seq
    if (!label) {
      host.setHref(null)
      return
    }
    if (!cache.has(label)) cache.set(label, await host.render(label))
    if (mine !== seq) return
    host.setHref(cache.get(label) ?? null)
  }
  return { show, restore: () => show(0) }
}

const SIZE = 32

/** The browser host: the SVG favicon on a canvas with a dot (a digit up to 9, then 9+), set on a dedicated link. Nothing leaves the page. */
export function browserFaviconHost(doc: Document = document): FaviconHost {
  let link: HTMLLinkElement | null = null
  let base: Promise<HTMLImageElement | null> | null = null
  const loadBase = () =>
    (base ??= new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.width = SIZE
      img.height = SIZE
      img.src = '/favicon.svg'
    }))
  return {
    async render(label) {
      const img = await loadBase()
      const ctx = doc.createElement('canvas').getContext('2d')
      if (!img || !ctx) return null
      ctx.canvas.width = SIZE
      ctx.canvas.height = SIZE
      ctx.drawImage(img, 0, 0, SIZE, SIZE)
      const r = label.length > 1 ? 11 : 9
      ctx.beginPath()
      ctx.arc(SIZE - r, r, r, 0, Math.PI * 2)
      ctx.fillStyle = '#d92d20'
      ctx.fill()
      ctx.lineWidth = 2
      ctx.strokeStyle = '#ffffff'
      ctx.stroke()
      ctx.fillStyle = '#ffffff'
      ctx.font = `bold ${label.length > 1 ? 12 : 14}px sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, SIZE - r, r + 1)
      return ctx.canvas.toDataURL('image/png')
    },
    setHref(href) {
      if (!href) {
        link?.remove()
        link = null
        return
      }
      if (!link) {
        link = doc.createElement('link')
        link.rel = 'icon'
        link.type = 'image/png'
        link.dataset.attention = '1'
        doc.head.append(link)
      }
      link.href = href
      // The original links stay in the head: this one is last, so the browser takes it; removing it brings the original back.
    },
  }
}
