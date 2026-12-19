import * as vue from 'vue'
import { createPinia, defineStore, setActivePinia, storeToRefs } from 'pinia'
import { vi } from 'vitest'

/**
 * What Nuxt auto-imports, for the unit tests of the stores and composables: Vue's API, Pinia, and every `use*` export of
 * `app/stores`, `app/composables` and `app/utils` (and `cursorsEnabled`, `roomTools`). Call it once (top of a test file, before the dynamic import of the module under test);
 * `fresh()` gives each test a new Pinia.
 */
const modules = import.meta.glob<Record<string, unknown>>([
  '../app/stores/*.ts',
  '../app/composables/*.ts',
  '../app/utils/*.ts',
])

export async function nuxtEnv(): Promise<{ fresh: () => void }> {
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  vi.stubGlobal('defineStore', defineStore)
  vi.stubGlobal('storeToRefs', storeToRefs)
  for (const load of Object.values(modules)) {
    for (const [k, v] of Object.entries(await load()))
      if (/^(use[A-Z]|cursorsEnabled$|roomTools$)/.test(k)) vi.stubGlobal(k, v)
  }
  const fresh = () => setActivePinia(createPinia())
  fresh()
  return { fresh }
}

/** An untyped stand-in for a store or a snapshot the module under test only reads. */
export type Loose = ReturnType<typeof JSON.parse>
