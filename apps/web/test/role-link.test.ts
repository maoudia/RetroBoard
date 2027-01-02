// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed, onMounted, ref, watch } from 'vue'
import type { SealedStorage } from '../app/adapters/sealed-storage'
import { boardHash, newKeyRing } from '../app/utils/invite'
import { fullHash, keepRoleLink } from '../app/utils/role-link'

const memory = (broken = false): SealedStorage => {
  const m = new Map<string, unknown>()
  return {
    read: async <T>(k: string, fallback: T) => (m.has(k) ? (m.get(k) as T) : fallback),
    write: async (k, v) => void (broken || m.set(k, v)),
    remove: (k) => void m.delete(k),
  }
}
const links = () => {
  const ring = newKeyRing()
  return {
    full: boardHash({ kind: 'encrypted', ring }, 'facilitator'),
    shared: boardHash({ kind: 'encrypted', ring }),
    secret: ring.facilitatorSecret!,
  }
}

describe('the key of a role leaves the address bar (changes moderator- and facilitator-key-out-of-the-address)', () => {
  it('shows the participant link, works with the full one, and finds it again after a reload of the tab', async () => {
    const store = memory()
    const { full, shared, secret } = links()
    expect(shared).not.toContain(secret)
    expect(await keepRoleLink(full, store)).toEqual({ hash: full, shown: shared })
    expect(await keepRoleLink(shared, store)).toEqual({ hash: full, shown: shared })
  })

  it('leaves another tab, another room and a link that is no room alone', async () => {
    const store = memory()
    await keepRoleLink(links().full, store)
    const other = links().shared
    expect(await keepRoleLink(other, store)).toEqual({ hash: other, shown: other })
    expect(await keepRoleLink('#nonsense', store)).toEqual({ hash: '#nonsense', shown: '#nonsense' })
  })

  it('gives the page the full link for the address it shows, and only for that one', async () => {
    const { full, shared } = links()
    await keepRoleLink(full, memory())
    expect([fullHash(shared), fullHash(full), fullHash('#other')]).toEqual([full, full, '#other'])
  })

  it('finds the role again in the library of this browser, when it is the same room', async () => {
    const { full, shared } = links()
    expect((await keepRoleLink(shared, memory(), async () => full)).hash).toBe(full)
    expect((await keepRoleLink(shared, undefined, async () => links().full)).hash).toBe(shared)
    expect((await keepRoleLink(shared, memory(), async () => undefined)).hash).toBe(shared)
  })

  it('never hides the only copy of the key: no storage, or a write that did not last, keeps the address', async () => {
    const { full } = links()
    expect(await keepRoleLink(full, undefined)).toEqual({ hash: full, shown: full })
    expect(await keepRoleLink(full, memory(true))).toEqual({ hash: full, shown: full })
  })
})

describe('BaseDialog', () => {
  it('raises nothing when its close event comes after the page took it away', async () => {
    for (const [k, v] of Object.entries({ computed, onMounted, ref, watch, useT: () => ({ t: (k: string) => k }) }))
      vi.stubGlobal(k, v)
    const { default: BaseDialog } = await import('../app/components/BaseDialog.vue')
    const errorHandler = vi.fn()
    const w = mount(BaseDialog, {
      props: { open: true, title: 'T' },
      global: { stubs: { Icon: true }, config: { errorHandler } },
      attachTo: document.body,
    })
    const dialog = w.element as HTMLDialogElement
    vi.spyOn(dialog, 'close').mockImplementation(() => dialog.removeAttribute('open'))
    await w.setProps({ open: false })
    w.unmount()
    dialog.dispatchEvent(new Event('close'))
    expect(errorHandler).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })
})
