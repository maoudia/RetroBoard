<script setup lang="ts">
/** The one on/off control (owner, 2026-11-01): a rounded switch with its label. The thumb and the state come from tokens. */
import { SwitchRoot, SwitchThumb } from 'reka-ui'
defineProps<{ label: string; hint?: string; disabled?: boolean }>()
const model = defineModel<boolean>({ default: false })
</script>

<template>
  <label class="ui-tgl" :class="{ off: disabled }">
    <span class="ui-tgl-text"><strong>{{ label }}</strong><small v-if="hint">{{ hint }}</small></span>
    <SwitchRoot v-model="model" class="ui-sw" :disabled="disabled"><SwitchThumb class="ui-sw-thumb" /></SwitchRoot>
  </label>
</template>

<style scoped>
.ui-tgl { display: flex; align-items: center; justify-content: space-between; gap: var(--sp-4); cursor: pointer; }
.ui-tgl.off { opacity: .5; cursor: not-allowed; }
.ui-tgl-text { display: grid; gap: 1px; min-width: 0; font-size: var(--fs-md); }
.ui-tgl-text small { font-size: var(--fs-sm); color: var(--muted); }
.ui-sw { position: relative; flex: none; inline-size: var(--switch-w); block-size: var(--switch-h); padding: 0; border: 1px solid var(--ctl-border); border-radius: 999px; background: var(--surface2); cursor: inherit; transition: background-color var(--dur-fast), border-color var(--dur-fast); }
.ui-sw[data-state="checked"] { background: var(--ctl-on); border-color: var(--ctl-on); }
.ui-sw:focus-visible { outline: 2px solid var(--ctl-focus); outline-offset: 2px; }
.ui-sw-thumb { display: block; inline-size: calc(var(--switch-h) - 8px); block-size: calc(var(--switch-h) - 8px); margin-inline-start: 3px; border-radius: 50%; background: var(--text); transition: transform var(--dur-fast); }
.ui-sw[data-state="checked"] .ui-sw-thumb { transform: translateX(calc(var(--switch-w) - var(--switch-h))); background: var(--ctl-on-ink); }
</style>
