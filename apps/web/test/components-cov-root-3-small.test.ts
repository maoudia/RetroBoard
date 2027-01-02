// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import { computed, ref } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import AppBar from '../app/components/AppBar.vue'
import AvatarBadge from '../app/components/AvatarBadge.vue'
import ChartBars from '../app/components/ChartBars.vue'
import GatedHint from '../app/components/GatedHint.vue'
import GuideLink from '../app/components/GuideLink.vue'
import LegalLinks from '../app/components/LegalLinks.vue'
import LiveMarkers from '../app/components/LiveMarkers.vue'
import LiveRegions from '../app/components/LiveRegions.vue'

const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
const NuxtLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }
const locale = ref('en')
const lead = ref<string | null>(null)
const polite = ref('p')
const assertive = ref('a')

enableAutoUnmount(afterEach)
beforeEach(() => {
  locale.value = 'en'
  lead.value = null
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('useT', () => ({ t: (k: string, p?: object) => (p ? `${k}:${JSON.stringify(p)}` : k), locale }))
  vi.stubGlobal('useLead', () => ({ isLeadConn: (c: string) => c === lead.value }))
  vi.stubGlobal('useLiveAnnouncer', () => ({ politeText: polite, assertiveText: assertive }))
})

it('AppBar renders its slots and tools label', () => {
  const w = mount(AppBar, {
    props: { toolsLabel: 'Tools' },
    slots: { title: '<b class="t">T</b>', default: '<i class="d" />' },
    global: {
      stubs: {
        BrandLogo: { template: '<s class="logo" />' },
        VariantToggle: { template: '<s class="vt" />' },
        ProfileButton: { template: '<s class="pb" />' },
      },
    },
  })
  expect(w.find('nav').attributes('aria-label')).toBe('Tools')
  expect(w.find('.t').exists() && w.find('.d').exists() && w.find('.logo').exists()).toBe(true)
  expect(w.find('.vt').exists() && w.find('.pb').exists()).toBe(true)
})

it('AvatarBadge shows image, neutral, icon, initials and the speaker ring', () => {
  const g = { global: { stubs: { Icon } } }
  const img = mount(AvatarBadge, { props: { name: 'Ann', hue: 10, src: 'data:x' }, ...g })
  expect(img.find('img.pic').attributes('src')).toBe('data:x')
  expect(img.attributes('data-face')).toBe('image')
  const neutral = mount(AvatarBadge, { props: { name: null, hue: 10, neutral: true, src: 'data:x' }, ...g })
  expect(neutral.find('[data-icon="lucide:user-round"]').exists()).toBe(true)
  expect(neutral.find('img').exists()).toBe(false)
  const text = mount(AvatarBadge, { props: { name: 'Ann', hue: 10 }, ...g })
  expect(text.text()).toContain('A')
  const persona = mount(AvatarBadge, { props: { name: 'Ann', hue: 10, persona: 'cat' }, ...g })
  expect(persona.attributes('data-face')).toBe('icon')
  expect(persona.find('i[data-icon]').exists()).toBe(true)
  const over = mount(AvatarBadge, { props: { name: 'Ann', hue: 10, ring: 2, over: true }, ...g })
  expect(over.classes()).toEqual(expect.arrayContaining(['ringed', 'over']))
  expect(over.attributes('style')).toContain('360deg')
  const low = mount(AvatarBadge, { props: { name: 'Ann', hue: 10, ring: -1 }, ...g })
  expect(low.attributes('style')).toContain('0deg')
  const half = mount(AvatarBadge, { props: { name: 'Ann', hue: 10, ring: 0.5 }, ...g })
  expect(half.attributes('style')).toContain('180deg')
})

it('ChartBars draws rows with slots, hints, highlight and minimum width', () => {
  const rows = [
    { id: 'a', label: 'A', value: '1', ratio: 0, hint: 'h', attrs: { 'data-x': 1 } },
    { id: 'b', label: 'B', value: '2', ratio: 0.001, highlight: true },
    { id: 'c', label: 'C', value: '3', ratio: 0.5 },
  ]
  const w = mount(ChartBars, { props: { rows, label: 'L' } })
  expect(w.find('ol').attributes('aria-label')).toBe('L')
  expect(w.find('[data-testid="bar-a"]').attributes('data-x')).toBe('1')
  expect(w.find('small').text()).toContain('h')
  const fills = w.findAll('.rail > i')
  expect(fills.map((f) => f.attributes('data-none') !== undefined)).toEqual([true, false, false])
  expect(fills[2]!.attributes('style')).toContain('--v: 0.5')
  expect(w.find('ol').classes()).not.toContain('up')
  expect(fills[1]!.classes()).toContain('hl')
  const s = mount(ChartBars, {
    props: { rows: [rows[2]!], label: 'L', up: true },
    slots: {
      label: '<template #label="{ row }">[{{ row.id }}]</template>',
      value: '<template #value="{ row }">v{{ row.id }}</template>',
    },
  })
  expect(s.find('ol').classes()).toContain('up')
  expect(s.text()).toContain('[c]')
  expect(s.text()).toContain('vc')
})

it('GatedHint covers closed, bypass, opens and compact', () => {
  const g = { global: { stubs: { Icon } } }
  expect(
    mount(GatedHint, {
      props: { availability: { allowed: true, closedBy: null } as never, what: 'gated.write' },
      ...g,
    }).html(),
  ).toBe('<!--v-if-->')
  const closed = mount(GatedHint, {
    props: {
      availability: { allowed: false, closedBy: 'write', opensAt: 'vote', canOverride: false } as never,
      what: 'gated.write',
      testid: 'x',
    },
    ...g,
  })
  expect(closed.text()).toContain('gated.write.closed')
  expect(closed.text()).toContain('gated.opens')
  expect(closed.find('[data-icon="lucide:lock"]').exists()).toBe(true)
  expect(closed.attributes('title')).toBeUndefined()
  const bypass = mount(GatedHint, {
    props: {
      availability: { allowed: false, closedBy: 'write', opensAt: null, canOverride: true } as never,
      what: 'gated.write',
      compact: true,
    },
    ...g,
  })
  expect(bypass.text()).toContain('gated.bypass')
  expect(bypass.find('[data-icon="lucide:shield-check"]').exists()).toBe(true)
  expect(bypass.attributes('title')).toBe('gated.bypass')
  expect(bypass.find('span').classes()).toContain('sr-only')
  const compactOpens = mount(GatedHint, {
    props: {
      availability: { allowed: false, closedBy: null, opensAt: 'vote', canOverride: false } as never,
      what: 'gated.write',
      compact: true,
    },
    ...g,
  })
  expect(compactOpens.exists()).toBe(true)
  const both = mount(GatedHint, {
    props: {
      availability: { allowed: false, closedBy: 'write', opensAt: 'vote', canOverride: false } as never,
      what: 'gated.write',
      compact: true,
    },
    ...g,
  })
  expect(both.attributes('title')).toContain(' - gated.opens')
})

it('GuideLink builds the href for home, chapter and step', () => {
  const g = { global: { stubs: { Icon } } }
  const home = mount(GuideLink, { ...g })
  expect(home.attributes('href')).toBe('/guide/en/')
  expect(home.classes()).toContain('guide-link')
  expect(home.attributes('data-testid')).toBe('guide-link-home')
  const ch = mount(GuideLink, { props: { chapter: 'c', label: 'learn', button: true }, ...g })
  expect(ch.attributes('href')).toBe('/guide/en/c.html')
  expect(ch.classes()).toContain('btn')
  expect(ch.text()).toContain('guide.learn')
  locale.value = 'fr'
  const step = mount(GuideLink, { props: { chapter: 'c', step: 's' }, ...g })
  expect(step.attributes('href')).toBe('/guide/fr/c.html#s')
  expect(step.text()).toContain('guide.open')
})

it('LegalLinks lists the legal pages and the source', () => {
  const w = mount(LegalLinks, { global: { stubs: { NuxtLink } } })
  expect(w.findAll('a').map((a) => a.attributes('href'))).toEqual([
    '/legal',
    '/privacy',
    '/terms',
    '/accessibility',
    'https://github.com/maoudia/retroboard',
  ])
})

it('LiveMarkers shows up to three dots, the lead crown and the overflow', () => {
  const g = { global: { stubs: { Icon } } }
  expect(
    mount(LiveMarkers, { props: { testid: 'm' }, ...g })
      .find('.markers')
      .exists(),
  ).toBe(false)
  expect(
    mount(LiveMarkers, { props: { testid: 'm', peers: [] }, ...g })
      .find('.markers')
      .exists(),
  ).toBe(false)
  lead.value = 'c1'
  const peers = [
    { conn: 'c1', name: 'ann', color: 1, typing: true },
    { conn: 'c2', name: '', color: 2 },
    { conn: 'c3', name: 'cy', color: 3 },
    { conn: 'c4', name: 'di', color: 4 },
    { conn: 'c5', name: 'ed', color: 5 },
  ]
  const w = mount(LiveMarkers, { props: { testid: 'm', peers: peers as never }, ...g })
  expect(w.findAll('.dot:not(.more)')).toHaveLength(3)
  expect(w.find('.more').text()).toBe('+2')
  expect(w.find('[data-testid="crown-marker-c1"]').exists()).toBe(true)
  expect(w.find('.dot').classes()).toEqual(expect.arrayContaining(['typing', 'lead', 'c-1']))
  expect(w.attributes('title')).toContain('live.typing')
  expect(w.attributes('title')).toContain('common.anonymous')
  expect(w.findAll('.dot')[0]!.text()).toBe('A')
  const few = mount(LiveMarkers, { props: { testid: 'm', peers: [peers[2]!] as never }, ...g })
  expect(few.find('.more').exists()).toBe(false)
})

it('LiveRegions mirrors the announcer texts', () => {
  const w = mount(LiveRegions)
  expect(w.find('[data-testid="live-polite"]').text()).toBe('p')
  expect(w.find('[data-testid="live-assertive"]').text()).toBe('a')
})
