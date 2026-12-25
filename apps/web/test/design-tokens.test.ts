import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/** Design system guard (docs/design-system.md): type and small radii come from the shared scales. */
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.(vue|css)$/.test(n) ? [p] : []
  })
}
const root = join(__dirname, '..', 'app')
const all = files(root).map((f) => ({ f, s: readFileSync(f, 'utf8') }))

const decl = (prop: string) =>
  all.flatMap(({ f, s }) =>
    [...s.matchAll(new RegExp(`${prop}: *([^;}]+)(?=[;}])`, 'g'))].map((m) => ({
      f: f.replace(`${root}/`, ''),
      v: m[1]!.trim(),
    })),
  )

/** Hex colours that existed when the guard was added (fixed palettes, print, QR code, avatars). Lower a number when you remove one; never raise it. */
const BASELINE: Record<string, number> = {
  'assets/css/base.css': 17,
  'components/AgendaRing.vue': 1,
  'components/AppToolbar.vue': 2,
  'components/ChatPanel.vue': 2,
  'components/Dropdown.vue': 2,
  'components/GroupCard.vue': 2,
  'components/JoinScanner.vue': 1,
  'components/PrivateSection.vue': 1,
  'components/ProfileButton.vue': 1,
  'components/QrCode.vue': 2,
  'pages/check.vue': 1,
}

describe('design tokens', () => {
  it('font sizes use the type scale (fixed --fs-* or fluid --fluid-*), a fluid clamp, a floor on the scale (max(var(--fs-sm), 1em)) or inherit', () => {
    const bad = decl('font-size').filter(
      ({ v }) =>
        !/^(var\(--(fs|fluid)-(xs|sm|md|lg|xl|2xl|3xl)\)|inherit|clamp\(.*\)|calc\(.*\)|max\(var\(--fs-(xs|sm|md|lg|xl|2xl|3xl)\), *[\d.]+em\)|[\d.]+em|[\d.]+%|larger|smaller)$/.test(
          v,
        ),
    )
    expect(bad, 'use var(--fs-*) from base.css').toEqual([])
  })

  it('radii use the radius tokens (pills, circles and hairline bars stay literal)', () => {
    const one = /^(0|50%|999px|[1-4]px|var\(--[\w-]+(, *[^)]+)?\)|calc\(.+\)|[\d.]+%|inherit)$/
    const parts = (v: string) => v.replace(/var\([^)]*\)|calc\([^)]*\)/g, (m) => m.replace(/ /g, '')).split(/ +/)
    const bad = decl('border-radius').filter(({ v }) => !v.startsWith('calc(') && !parts(v).every((x) => one.test(x)))
    expect(
      bad.map((b) => `${b.f}: ${b.v}`),
      'use var(--r-xs|--r-sm|--r-control|--r-card)',
    ).toEqual([])
  })

  it('every labelled button has an icon at the left of its label (numeric and status chips are exempt)', () => {
    const exempt =
      /^(\+\d+|\{\{ n \}\}|\{\{ t\(`actions\.status\.\$\{s\}`\) \}\}|\{\{ t\('agenda\.preset', \{ n \}\) \}\}|\{\{ emoji \}\})$/
    const bad = all
      .filter(({ f }) => f.endsWith('.vue') && !f.includes('/dev/'))
      .flatMap(({ f, s }) =>
        [...s.matchAll(/<(button|NuxtLink|a|Button)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/\1>/g)]
          .filter(
            (m) => (m[1] === 'Button' || /class="[^"]*(?<![\w-])btn(?![\w-])/.test(m[2]!)) && !/<Icon|<svg/.test(m[3]!),
          )
          .map((m) => ({ f: f.replace(`${root}/`, ''), txt: m[3]!.replace(/\s+/g, ' ').trim() }))
          .filter(({ txt }) => txt && !exempt.test(txt)),
      )
    expect(
      bad.map((b) => `${b.f}: ${b.txt}`),
      'put <Icon name="lucide:..." /> before the label (docs/design-system.md)',
    ).toEqual([])
  })

  it('hard-coded colours only shrink: no component gets a new hex colour (docs/design-system.md, section 2)', () => {
    // Hex inside a style block, except a fallback written as var(--token, #hex).
    const hex = (src: string) =>
      [
        ...(src.match(/<style[\s\S]*?<\/style>/g)?.join('\n') ?? (src.includes('</') ? '' : src))
          .replace(/var\(--[\w-]+,\s*#[0-9a-fA-F]{3,8}\)/g, '')
          .matchAll(/#[0-9a-fA-F]{3,8}\b/g),
      ].length
    const now = Object.fromEntries(
      all.map(({ f, s }) => [f.replace(`${root}/`, ''), hex(s)] as const).filter(([, n]) => n > 0),
    )
    const over = Object.entries(now)
      .filter(([f, n]) => n > (BASELINE[f] ?? 0))
      .map(([f, n]) => `${f}: ${n} (allowed ${BASELINE[f] ?? 0})`)
    expect(over, 'use a theme token (var(--text), var(--accent-ink), ...) instead of a hex colour').toEqual([])
  })

  it('the shared scales exist in base.css', () => {
    const base = readFileSync(join(root, 'assets/css/base.css'), 'utf8')
    for (const t of [
      '--fs-xs',
      '--fs-sm',
      '--fs-md',
      '--fs-lg',
      '--fs-xl',
      '--fs-2xl',
      '--fs-3xl',
      '--r-xs',
      '--r-sm',
      '--sp-1',
      '--dur-base',
    ])
      expect(base).toContain(`${t}:`)
  })
})

describe('one button shape (change ui-coherence-pass)', () => {
  it('rules for .btn, .mini-btn and .icon-btn use the pill radius', () => {
    const pill = /^(var\(--r-pill\)|999px|50%|inherit|0)$/
    const bad = all.flatMap(({ f, s }) =>
      [...s.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
        .filter(
          ([, sel, body]) =>
            /(^|[\s,>+~])\.(btn|mini-btn|icon-btn)(?![\w-])/.test(
              sel!
                .trim()
                .split(',')
                .map((x) =>
                  x
                    .trim()
                    .split(/[\s>+~]+/)
                    .pop()!,
                )
                .join(' '),
            ) && /(^|;|\s)border-radius:/.test(body!),
        )
        .map(([, sel, body]) => ({
          f: f.replace(`${root}/`, ''),
          sel: sel!.trim(),
          v: /border-radius: *([^;}]+)/.exec(body!)![1]!.trim(),
        }))
        .filter(({ v }) => !pill.test(v)),
    )
    expect(
      bad.map((b) => `${b.f}: ${b.sel} { border-radius: ${b.v} }`),
      'buttons use var(--r-pill)',
    ).toEqual([])
  })
})

describe('a labelled button is not an icon-only button (change history-panel-phone-layout)', () => {
  /** The visible text of every `.mini-btn` (a fixed 30 px square for an icon) in a template; the icon and its markup do not count. */
  const labelled = (src: string) =>
    [...src.matchAll(/<(button|NuxtLink|a)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>([\s\S]*?)<\/\1>/g)]
      .filter((m) => /class="[^"]*\bmini-btn\b/.test(m[2]!))
      .map((m) =>
        [...m[3]!.matchAll(/(?:^|>)([^<>]+)/g)]
          .map((t) => t[1]!)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim(),
      )
      .filter(Boolean)

  it('flags a .mini-btn that shows text (seeded violation)', () => {
    expect(labelled('<button class="mini-btn" type="button"><Icon name="lucide:x" /> Restore</button>')).toEqual([
      'Restore',
    ])
    expect(labelled('<button class="mini-btn" type="button">{{ t(\'x\') }}</button>')).toEqual(["{{ t('x') }}"])
    expect(
      labelled('<button class="mini-btn" type="button" :aria-label="t(\'x\')"><Icon name="lucide:x" /></button>'),
    ).toEqual([])
  })

  it('no component uses .mini-btn with a visible label', () => {
    const bad = all
      .filter(({ f }) => f.endsWith('.vue'))
      .flatMap(({ f, s }) => labelled(s).map((txt) => `${f.replace(`${root}/`, '')}: ${txt}`))
    expect(bad, 'use .btn .btn-sm for a labelled button; .mini-btn is icon-only').toEqual([])
  })
})

/**
 * Adoption guards (change ui-component-adoption): the drift away from the shared components and tokens only shrinks. Per-file counts live in
 * ui-baselines.json; lower a number when you remove a use, never raise it. `UI_BASELINE_WRITE=1 pnpm vitest run design-tokens` rewrites the file
 * (review the diff: a number may only go down).
 */
describe('adoption of the shared components and tokens only grows', () => {
  const rel = (f: string) => f.replace(`${root}/`, '')
  const style = (s: string) => (s.includes('</') ? (s.match(/<style[\s\S]*?<\/style>/g) ?? []).join('\n') : s)
  // The markup of a component is what sits between its first <template> and its last </template>.
  const template = (s: string) =>
    s.slice(Math.max(s.indexOf('<template>'), 0), Math.max(s.lastIndexOf('</template>'), 0))
  const PIXELS = new Set([600, 1024, 1600, 2400])
  const MEASURES: Record<string, (f: string, s: string) => number> = {
    // Raw controls outside packages/ui: a hand-written <button>, <select> or checkbox (use Button, IconButton, Select, Toggle, CheckPill).
    rawControls: (f, s) =>
      f.endsWith('.vue') ? (template(s).match(/<button\b|<select\b|type="checkbox"/g) ?? []).length : 0,
    // A numeric z-index (0 and var(--z-*) are fine): the layers are --z-* tokens in base.css.
    zIndex: (f, s) =>
      f === 'assets/css/base.css'
        ? 0
        : (style(s).match(/z-index: *(?!0\b|var\(--z-|calc\(var\(--z-)[^;}\s]+/g) ?? []).length,
    // A media width other than 600, 1024, 1600 and 2400 px (docs/design-system.md, screens).
    breakpoints: (_f, s) =>
      [...style(s).matchAll(/@media([^{]*)\{/g)]
        .flatMap((m) => [...m[1]!.matchAll(/(?:min|max)-width: *(\d+)px/g)])
        .filter((m) => !PIXELS.has(Number(m[1]))).length,
    // The hand-written twin of a shared component: a `.btn` button (Button), a `.pick-seg` row (Segmented), a `<select>` (Select), a `.pill` or `.badge` span (Badge).
    handMade: (f, s) =>
      f.endsWith('.vue')
        ? (
            template(s).match(
              /<button\b[^>]*\bclass="[^"]*(?<![\w-])btn(?![\w-])|\bclass="[^"]*(?<![\w-])pick-seg(?![\w-])|<select\b|<span\b[^>]*\bclass="[^"]*(?<![\w-])(pill|badge)(?![\w-])/g,
            ) ?? []
          ).length
        : 0,
    // A literal that has a token: the pill radius, the two font weights, the three transition durations (--r-pill, --fw-*, --dur-*).
    tokenLiterals: (_f, s) =>
      (
        style(s).match(
          /border-radius: *999px\b|font-weight: *(600|700)\b|transition:[^;}]*(?<![\w.-])0\.(15|25|4)s\b/g,
        ) ?? []
      ).length,
    // Custom CSS: the lines of every style block and of the global stylesheets (the shared look lives in packages/ui and does not count).
    styleLines: (_f, s) =>
      style(s)
        .split('\n')
        .filter((l) => l.trim() && !/^<\/?style/.test(l.trim())).length,
    // A scoped rule that restyles a shared button or badge class: change the primitive instead.
    localOverrides: (f, s) =>
      f === 'assets/css/base.css'
        ? 0
        : [...style(s).matchAll(/([^{}@]+)\{/g)].filter((m) =>
            /\.(btn|icon-btn|mini-btn|chip|badge)(?![\w-])/.test(m[1]!),
          ).length,
  }
  const measure = (name: string) =>
    Object.fromEntries(
      all
        .map(({ f, s }) => [rel(f), MEASURES[name]!(rel(f), s)] as const)
        .filter(([, n]) => n > 0)
        .sort(([a], [b]) => a.localeCompare(b)),
    )
  /** Imports of a primitive of packages/ui in the app: this one only grows. */
  const adopted = () => {
    const names = new Set(
      all.flatMap(({ s }) => [...s.matchAll(/from '@retroboard\/ui\/(\w+)\.vue'/g)].map((m) => m[1]!)),
    )
    return Object.fromEntries(
      [...names]
        .sort()
        .map((n) => [
          n,
          all.filter(({ f, s }) => !f.includes('/dev/') && s.includes(`@retroboard/ui/${n}.vue'`)).length,
        ]),
    )
  }
  const baselinePath = join(__dirname, 'ui-baselines.json')
  const now = { ...Object.fromEntries(Object.keys(MEASURES).map((k) => [k, measure(k)])), adopted: adopted() }
  if (process.env.UI_BASELINE_WRITE) writeFileSync(baselinePath, `${JSON.stringify(now, null, 2)}\n`)
  const base = JSON.parse(readFileSync(baselinePath, 'utf8')) as typeof now

  const why: Record<string, string> = {
    rawControls: 'use Button, IconButton, Select, Toggle or CheckPill from @retroboard/ui instead of a raw control',
    zIndex: 'use a --z-* layer token (base.css) instead of a number',
    breakpoints: 'use 600, 1024, 1600 or 2400 px (docs/design-system.md, screens)',
    handMade: 'use Button, Segmented, Select, Badge or Chip from @retroboard/ui instead of the hand-written twin',
    tokenLiterals:
      'use var(--r-pill), var(--fw-semi), var(--fw-bold) and var(--dur-fast|base|slow) instead of the literal',
    styleLines: 'custom CSS only shrinks: reuse a shared component or class instead of a new rule',
    localOverrides:
      'do not restyle .btn, .icon-btn, .mini-btn, .chip or .badge in a component: change the shared class or primitive',
  }
  for (const k of Object.keys(MEASURES)) {
    it(`${k}: no file goes above its baseline (${why[k]})`, () => {
      const cur = now[k as keyof typeof now] as Record<string, number>
      const prev = base[k as keyof typeof now] as Record<string, number>
      expect(
        Object.entries(cur)
          .filter(([f, n]) => n > (prev[f] ?? 0))
          .map(([f, n]) => `${f}: ${n} (allowed ${prev[f] ?? 0})`),
        why[k],
      ).toEqual([])
    })
  }

  it('the primitives of packages/ui are imported at least as often as at the baseline', () => {
    expect(
      Object.entries(base.adopted)
        .filter(([n, c]) => (now.adopted[n] ?? 0) < c)
        .map(([n, c]) => `${n}: ${now.adopted[n] ?? 0} files (was ${c})`),
      'a primitive lost an importer: the migration only goes forward',
    ).toEqual([])
  })

  it('no icon button is hand-written: .mini-btn and .ico-btn are gone from the components', () => {
    expect(all.filter(({ s }) => /\.?\b(mini-btn|ico-btn)\b/.test(s)).map(({ f }) => rel(f))).toEqual([])
  })
})
