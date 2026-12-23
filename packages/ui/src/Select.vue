<script setup lang="ts">
/**
 * A choice among several options, closed or open always explicit: the current value and a chevron on the trigger, the list below
 * with the current option ticked. Built on the dropdown menu with radio items, not on Reka's Select, whose viewport injects a
   style element (not allowed by the strict CSP) (ADR-0047). Keyboard: Enter, Space or the arrows open; arrows move; Enter picks; Escape closes.
 */
import {
  DropdownMenuContent,
  DropdownMenuPortal,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuRoot,
  DropdownMenuTrigger,
  DropdownMenuItemIndicator,
} from 'reka-ui'
import { computed } from 'vue'
const props = defineProps<{ label: string; options: readonly { value: string; label: string }[]; disabled?: boolean }>()
const model = defineModel<string>({ required: true })
const current = computed(() => props.options.find((o) => o.value === model.value)?.label ?? '')
</script>

<template>
  <DropdownMenuRoot :modal="false">
    <DropdownMenuTrigger class="ui-sel" :aria-label="`${label}: ${current}`" :disabled="disabled">
      <span class="ui-sel-value">{{ current }}</span>
      <svg class="ui-chev" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false">
        <path
          d="m6 9 6 6 6-6"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent class="ui-panel" :side-offset="4" align="start">
        <DropdownMenuRadioGroup v-model="model">
          <DropdownMenuRadioItem v-for="o in options" :key="o.value" :value="o.value" class="ui-row">
            <span class="ui-tick"><DropdownMenuItemIndicator>&#10003;</DropdownMenuItemIndicator></span
            >{{ o.label }}
          </DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style scoped>
.ui-sel {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-2);
  min-inline-size: 8rem;
  min-block-size: var(--ctl-h);
  padding: 0 var(--ctl-pad-x);
  border: 1px solid var(--ctl-border);
  border-radius: var(--r-control);
  background: var(--ctl-bg);
  color: var(--ctl-ink);
  font: inherit;
  font-size: var(--fs-md);
  cursor: pointer;
}
.ui-sel:hover:not(:disabled) {
  background: var(--ctl-hover);
}
.ui-sel:focus-visible {
  outline: 2px solid var(--ctl-focus);
  outline-offset: 2px;
}
.ui-sel:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}
.ui-sel[data-state='open'] .ui-chev {
  transform: rotate(180deg);
}
.ui-chev {
  flex: none;
  transition: transform var(--dur-fast);
}
.ui-panel {
  min-inline-size: var(--reka-dropdown-menu-trigger-width);
  padding: var(--sp-1);
  border: 1px solid var(--ctl-border);
  border-radius: var(--r-control);
  background: var(--surface);
  color: var(--ctl-ink);
  box-shadow: var(--shadow-2);
  z-index: var(--z-popover, 60);
}
.ui-row {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--ctl-h-sm);
  padding: 0 var(--sp-2);
  border-radius: var(--r-sm);
  font-size: var(--fs-md);
  cursor: pointer;
  outline: none;
}
.ui-row[data-highlighted] {
  background: var(--ctl-hover);
}
.ui-row[data-state='checked'] {
  font-weight: 600;
}
.ui-tick {
  inline-size: 1em;
  text-align: center;
  color: var(--ctl-on);
}
</style>
