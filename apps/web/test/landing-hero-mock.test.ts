// @vitest-environment happy-dom
import { enableAutoUnmount, mount } from '@vue/test-utils'
import * as vue from 'vue'
import { afterEach, expect, it, vi } from 'vitest'
import LandingHeroMock from '../app/components/LandingHeroMock.vue'

for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
// Dots become spaces so a text has words, as a sentence does (the ciphertext keeps its spaces).
vi.stubGlobal('useT', () => ({ t: (k: string) => k.replaceAll('.', ' ') }))
vi.stubGlobal('cursorsEnabled', () => true)

enableAutoUnmount(afterEach)

const mountMock = () =>
  mount(LandingHeroMock, { global: { stubs: { Icon: true }, mocks: { cursorsEnabled: () => true } } })

it('flips the notes to ciphertext of the same length and back (the server view, change landing-redesign)', async () => {
  const w = mountMock()
  const peek = () => w.get('[data-testid="hero-board"]').attributes('data-peek')
  expect(peek()).toBe('false')
  const note = w.get('.note')
  expect(note.get('.secret').text()).toHaveLength(note.get('.plain').text().length)
  expect(note.get('.secret').text()).toContain(' ')
  expect(note.get('.secret').text()).not.toBe(note.get('.plain').text())
  await w.get('[data-testid="peek-server"]').trigger('click')
  expect(peek()).toBe('true')
  expect(w.get('[data-testid="peek-server"]').attributes('aria-pressed')).toBe('true')
  await w.get('[data-testid="peek-team"]').trigger('click')
  expect(peek()).toBe('false')
})
