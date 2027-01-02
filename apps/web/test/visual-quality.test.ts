import { globSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const root = join(__dirname, '../../..')
const read = (f: string) => readFileSync(join(root, f), 'utf8')
const vue = globSync('apps/web/app/**/*.vue', { cwd: root })

describe('visual quality (change visual-quality-100)', () => {
  it('looks for icons in scripts too, so that an icon named in a .ts file is in the bundle', () => {
    expect(read('apps/web/nuxt.config.ts')).toMatch(/scan: \{ globInclude: \['\*\*\/\*\.\{vue,ts\}'\] \}/)
  })

  it('gives every main landmark the target of the skip link', () => {
    for (const f of vue) for (const tag of read(f).match(/<main\b[^>]*>/g) ?? []) expect(tag, f).toContain('id="main"')
  })

  it('keeps the class of a brand plate for the pages of the brand', () => {
    const dialogs = vue.filter((f) => f.endsWith('Dialog.vue'))
    for (const f of dialogs) expect(read(f), f).not.toMatch(/class="([^"]* )?pane[ "]/)
  })

  it('writes backdrop-filter without its prefix: the build adds it, and drops the standard one when the prefix is written last', () => {
    for (const f of [...vue, ...globSync('{apps/web/app,packages/ui/src}/**/*.css', { cwd: root })])
      expect(read(f), f).not.toContain('-webkit-backdrop-filter')
  })

  it('never lowers the height of the sized buttons after they are set', () => {
    const controls = read('packages/ui/src/controls.css')
    const last = controls.slice(controls.indexOf('.btn-sm {'))
    expect(last).not.toMatch(/^\.btn \{/m)
  })

  it('gives every text field, number and list the look of the theme (change living-visuals)', () => {
    // The composers of notes and messages, a title edited in place and the join field of the home page draw their own.
    const own = ['PrivateSection', 'GroupPanel', 'ChatMessageRow', 'ChatPanel', 'pages/index']
    const bare: string[] = []
    for (const f of vue.filter((x) => !own.some((o) => x.includes(o)))) {
      const template = read(f).slice(read(f).indexOf('<template>'))
      for (const [tag] of template.matchAll(/<(?:input|textarea|select)\b(?:"[^"]*"|[^>"])*>/g))
        if (!/type="(checkbox|radio|file|range|color|hidden)"/.test(tag) && !/class="([^"]* )?field[ "]/.test(tag))
          bare.push(`${f}: ${tag.slice(0, 60)}`)
    }
    expect(bare).toEqual([])
  })
})
