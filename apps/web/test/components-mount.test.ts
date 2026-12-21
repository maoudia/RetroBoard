// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import BetaTag from '../app/components/BetaTag.vue'

// Nuxt auto-imports are not present under vitest: stub the ones a component calls.
vi.stubGlobal('useT', () => ({ t: (key: string) => key }))

it('mounts a single-file component under happy-dom', () => {
  expect(mount(BetaTag).text()).toBe('poker.entry.beta')
})
