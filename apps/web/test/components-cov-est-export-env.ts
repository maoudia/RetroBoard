import * as vue from 'vue'
import { vi } from 'vitest'

/** Vue's API as the globals Nuxt auto-imports, and a `t` that echoes its key and params. */
export function vueGlobals() {
  for (const [k, v] of Object.entries(vue)) vi.stubGlobal(k, v)
}
export const t = (k: string, p?: Record<string, unknown>) => (p ? `${k}${JSON.stringify(p)}` : k)
export const Icon = { props: ['name'], template: '<i :data-icon="name" />' }
export const BaseDialog = {
  props: ['open', 'title'],
  emits: ['update:open'],
  template: '<div v-if="open" class="dlg"><slot /><slot name="footer" /></div>',
}
export const ToggleSwitch = {
  props: ['modelValue'],
  emits: ['update:modelValue'],
  template: '<button type="button" class="tg" @click="$emit(\'update:modelValue\', !modelValue)" />',
}
/** Every file or clip an ExportAction stub built, in order. */
export const built: unknown[] = []
/** A click builds what the pane asks for and hands it on as `staged`. */
export const ExportAction = {
  props: ['kind', 'build', 'passphrase', 'label', 'primary'],
  emits: ['staged'],
  setup(props: { build: () => unknown }, { emit }: { emit: (e: 'staged', v: unknown) => void }) {
    return {
      async go() {
        const out = await props.build()
        built.push(out)
        emit('staged', out)
      },
    }
  },
  template: '<button type="button" class="ea" :data-kind="kind" @click="go">{{ label }}</button>',
}
