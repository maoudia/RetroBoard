import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * No poker component draws its own button, notice, panel, chart or toolbar (change poker-in-retroboard, D14): they use the shared classes of
 * `base.css` and the shared components. A scoped rule may place a poker part, never restyle one of those.
 */
const app = join(__dirname, '..', 'app')
const folders = ['components/poker', 'pages/poker']
const SHARED =
  /^(button|\.btn[\w-]*|\.notice|\.callout|\.panel[\w-]*|\.card-panel|\.chart[\w-]*|\.toolbar|\.menu|\.dialog)(?![\w-])/

function selectors(css: string): string[] {
  const out: string[] = []
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)) {
    const head = m[1]!.trim()
    if (head.startsWith('@')) continue
    out.push(...head.split(',').map((p) => p.trim()))
  }
  return out
}

describe('the poker components use the shared parts', () => {
  const files = folders.flatMap((f) =>
    readdirSync(join(app, f))
      .filter((n) => n.endsWith('.vue'))
      .map((n) => join(app, f, n)),
  )
  it('finds the poker files', () => expect(files.length).toBeGreaterThan(20))
  it.each(files)('%s has no local rule for a button, notice, panel, chart or toolbar', (file) => {
    const css = [...readFileSync(file, 'utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
      .map((m) => m[1]!)
      .join('\n')
    const own = selectors(css).filter((sel) =>
      SHARED.test(
        sel
          .split(/[\s>+~]+/)
          .pop()!
          .replace(/:.*$/, ''),
      ),
    )
    expect(own).toEqual([])
  })
})
