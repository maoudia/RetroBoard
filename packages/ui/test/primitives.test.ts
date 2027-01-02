import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Guards of the component layer (ADR-0047, change design-system-components). */
const here = join(__dirname, '..', 'src')
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? walk(join(dir, n)) : [join(dir, n)]))
const sources = readdirSync(here)
  .filter((n) => /\.(vue|css)$/.test(n))
  .map((n) => ({ n, s: readFileSync(join(here, n), 'utf8') }))
const styles = (s: string) => s.match(/<style[\s\S]*?<\/style>/g)?.join('\n') ?? (s.includes('</') ? '' : s)

describe('packages/ui', () => {
  it('ships the primitives and the token file', () => {
    expect(sources.map((x) => x.n).sort()).toEqual([
      'Badge.vue',
      'Button.vue',
      'Chip.vue',
      'Dial.vue',
      'IconButton.vue',
      'Menu.vue',
      'Popover.vue',
      'Segmented.vue',
      'Select.vue',
      'Toggle.vue',
      'charts.css',
      'controls.css',
      'material.css',
      'table.css',
      'tokens.css',
      'windows.css',
    ])
  })

  it('takes every colour and size from the tokens: no hex, no px font size', () => {
    for (const { n, s } of sources) {
      const css = styles(s)
      expect(css.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [], `${n}: hex colour`).toEqual([])
      const sizes = [...css.matchAll(/font-size: *([^;}]+)/g)].map((m) => m[1]!.trim())
      expect(
        sizes.filter((v) => !/^(var\(--fs-(xs|sm|md|lg|xl|2xl|3xl|display|hero)\)|inherit)$/.test(v)),
        `${n}: font size`,
      ).toEqual([])
    }
  })

  it('draws the select and the segmented choice with native elements (Reka costs 34 and 12 kB gzip of the bundle budget)', () => {
    const get = (n: string) => sources.find((x) => x.n === n)!.s
    expect(get('Select.vue')).toMatch(/<select class="field"/)
    expect(get('Select.vue')).not.toMatch(/reka-ui/)
    expect(get('controls.css')).toMatch(/select\.field \{/)
    expect(get('Segmented.vue')).not.toMatch(/reka-ui/)
    expect(get('Segmented.vue')).toMatch(/:aria-pressed=/)
  })

  it('has no inline style attribute and no runtime style injection (strict CSP)', () => {
    for (const { n, s } of sources.filter((x) => x.n.endsWith('.vue'))) {
      const template = s.slice(0, s.indexOf('<style'))
      expect(template, `${n}: style attribute`).not.toMatch(/\s:?style=/)
      expect(template, `${n}: <style> element`).not.toMatch(/<component :is="'style'"|h\('style'/)
    }
  })

  it('is the only place that imports reka-ui', () => {
    const app = join(__dirname, '..', '..', '..', 'apps', 'web', 'app')
    const offenders = walk(app).filter(
      (f) => /\.(vue|ts)$/.test(f) && /from ['"]reka-ui['"]/.test(readFileSync(f, 'utf8')),
    )
    expect(offenders).toEqual([])
  })

  it('gives every icon-only control an accessible name and every control a keyboard focus ring', () => {
    const icon = sources.find((x) => x.n === 'IconButton.vue')!.s
    expect(icon).toMatch(/label: string/)
    expect(icon).toMatch(/:aria-label="label"/)
    // A primitive without a style block (Button, Select, Segmented) takes its ring from the shared classes of controls.css and the global :focus-visible.
    for (const { n, s } of sources.filter(
      (x) => x.n.endsWith('.vue') && x.s.includes('<style') && x.n !== 'Badge.vue' && x.n !== 'Menu.vue',
    ))
      expect(s, n).toMatch(/:focus-visible/)
  })

  it('flips the switch at once like a native checkbox, then follows the owner of the value', () => {
    const toggle = sources.find((x) => x.n === 'Toggle.vue')!.s
    expect(toggle).toMatch(/const on = ref\(props\.modelValue \?\? false\)/)
    expect(toggle).toMatch(/watch\(\s*\(\) => props\.modelValue,/)
    expect(toggle).toMatch(/function flip\(v: boolean\) \{\s*on\.value = v\s*emit\('update:modelValue', v\)\s*\}/)
  })
})
