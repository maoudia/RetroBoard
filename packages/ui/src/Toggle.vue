<script setup lang="ts">
/**
 * The one on/off control (owner, 2026-11-01): a rounded switch with its label, an optional hint and an optional leading icon (slot).
 * Attributes (data-testid, id, aria-*) land on the switch itself, so tests and assistive technologies talk to it.
 * A native button with `role="switch"`, not Reka's Switch: the platform gives Space, Enter and the label click, and Reka's cost 5 kB gzip of the bundle budget.
 * `plain`: in a settings list the row layout is the list's (no padding, no hover). `rowClass` and `rowTestid` address the row.
 */
import { ref, watch } from 'vue'
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  modelValue?: boolean
  label: string
  hint?: string
  disabled?: boolean
  plain?: boolean
  rowClass?: string
  rowTestid?: string
}>()
const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
// The switch flips at once, like a native checkbox, even when the owner of the value (a synced setting) confirms a moment later; it follows the prop again as soon as that changes.
const on = ref(props.modelValue ?? false)
watch(
  () => props.modelValue,
  (v) => {
    on.value = v ?? false
  },
)
function flip(v: boolean) {
  on.value = v
  emit('update:modelValue', v)
}
</script>

<template>
  <label class="ui-tgl" :class="[rowClass, { off: disabled, plain }]" :data-testid="rowTestid">
    <span v-if="$slots.icon" class="ui-tgl-ico" aria-hidden="true"><slot name="icon" /></span>
    <span class="ui-tgl-text"
      ><strong>{{ label }}</strong
      ><small v-if="hint">{{ hint }}</small></span
    >
    <button
      v-bind="$attrs"
      type="button"
      role="switch"
      class="ui-sw"
      :aria-checked="on"
      :data-state="on ? 'checked' : 'unchecked'"
      :disabled="disabled"
      @click="flip(!on)"
    >
      <span class="ui-sw-thumb" />
    </button>
  </label>
</template>

<style scoped>
.ui-tgl {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  min-block-size: 36px;
  padding: var(--sp-1) var(--sp-3);
  border-radius: var(--r-pill);
  cursor: pointer;
  transition: background-color var(--dur-fast);
}
.ui-tgl:hover {
  background: var(--ctl-hover);
}
.ui-tgl.plain {
  min-block-size: 0;
  padding: 0;
  gap: var(--sp-4);
  justify-content: space-between;
  border-radius: 0;
}
.ui-tgl.plain:hover {
  background: none;
}
.ui-tgl.plain .ui-tgl-text {
  font-size: inherit;
}
.ui-tgl:focus-within {
  outline: 2px solid var(--ctl-focus);
  outline-offset: -2px;
}
.ui-tgl.off {
  opacity: 0.5;
  cursor: default;
}
.ui-tgl-ico {
  flex: none;
  font-size: var(--fs-lg);
  display: inline-flex;
}
.ui-tgl-text {
  display: grid;
  gap: 1px;
  min-width: 0;
  flex: 1;
  font-size: var(--fs-md);
}
.ui-tgl-text small {
  font-size: var(--fs-sm);
  color: var(--muted);
}
.ui-sw {
  position: relative;
  flex: none;
  display: inline-flex;
  align-items: center;
  inline-size: var(--switch-w);
  block-size: var(--switch-h);
  padding: 0;
  border: 1px solid transparent;
  border-radius: var(--r-pill);
  background: var(--control, var(--muted));
  box-shadow: var(--hollow-in, none);
  cursor: inherit;
  transition:
    background-color var(--dur-fast),
    border-color var(--dur-fast);
}
.ui-sw[data-state='checked'] {
  background: var(--ctl-on);
  border-color: var(--ctl-on);
}
.ui-sw:focus-visible {
  outline: 2px solid var(--ctl-focus);
  outline-offset: 2px;
}
.ui-sw-thumb {
  display: block;
  inline-size: calc(var(--switch-h) - 8px);
  block-size: calc(var(--switch-h) - 8px);
  margin-inline-start: 3px;
  border-radius: 50%;
  background: var(--surface);
  box-shadow: 0 1px 3px rgb(0 0 0 / 0.4);
  transition: transform var(--dur-fast);
}
.ui-sw[data-state='checked'] .ui-sw-thumb {
  transform: translateX(calc(var(--switch-w) - var(--switch-h)));
  background: var(--ctl-on-ink);
}
</style>
