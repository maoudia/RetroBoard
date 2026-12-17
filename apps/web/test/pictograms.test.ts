import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// The product pictograms (change brand-identity) sit on the Lucide grid: 24 px, 2 px stroke, round caps and joins.
const dir = new URL('../app/assets/icons/rb/', import.meta.url)
const files = readdirSync(dir).filter((f) => f.endsWith('.svg'))

describe('the rb pictograms', () => {
  it('are the twelve of the charter', () => {
    expect(files.map((f) => f.replace('.svg', '')).sort()).toEqual([
      'agenda-ring',
      'agent',
      'carried-over-action',
      'encrypted-board',
      'export',
      'group',
      'join-qr',
      'key-link',
      'presenter-mode',
      'self-host',
      'theme',
      'vote-ticket',
    ])
  })

  it.each(files)('%s is 24 x 24 with a 2 px round stroke in currentColor', (f) => {
    const svg = readFileSync(new URL(f, dir), 'utf8')
    expect(svg).toContain('viewBox="0 0 24 24"')
    expect(svg).toContain('width="24"')
    expect(svg).toContain('height="24"')
    expect(svg).toContain('stroke="currentColor"')
    expect(svg).toContain('stroke-width="2"')
    expect(svg).toContain('stroke-linecap="round"')
    expect(svg).toContain('stroke-linejoin="round"')
    expect(svg).not.toMatch(/<(script|style|image)|href=|fill="#/)
  })
})
