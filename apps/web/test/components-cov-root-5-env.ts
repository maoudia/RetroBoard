import * as vue from 'vue'
import { vi } from 'vitest'

/** Vue's API as Nuxt auto-imports, plus a `useT` that echoes the key and its params. */
export function stubVue(): void {
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
  vi.stubGlobal('useT', () => ({
    t: (k: string, p?: Record<string, unknown>) => (p ? `${k}|${JSON.stringify(p)}` : k),
    locale: vue.ref('fr'),
  }))
}

export const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
export const BaseDialog = {
  props: ['open', 'title', 'width'],
  emits: ['update:open'],
  template:
    '<div v-if="open" class="dlg"><h2>{{ title }}</h2><slot /><slot name="footer" /><button class="x" @click="$emit(\'update:open\', false)" /></div>',
}
