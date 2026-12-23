<script setup lang="ts">
/** An action menu behind a trigger (the slot): a list of commands, arrows to move, Enter to run, Escape to close. `select` carries the item id. */
import {
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuRoot,
  DropdownMenuTrigger,
} from 'reka-ui'
defineProps<{ label: string; items: readonly { id: string; label: string; disabled?: boolean; danger?: boolean }[] }>()
const emit = defineEmits<{ select: [id: string] }>()
</script>

<template>
  <DropdownMenuRoot :modal="false">
    <DropdownMenuTrigger as-child><slot /></DropdownMenuTrigger>
    <DropdownMenuPortal>
      <DropdownMenuContent class="ui-panel" :aria-label="label" :side-offset="4" align="end">
        <DropdownMenuItem
          v-for="i in items"
          :key="i.id"
          class="ui-row"
          :class="{ danger: i.danger }"
          :disabled="i.disabled"
          @select="emit('select', i.id)"
          >{{ i.label }}</DropdownMenuItem
        >
      </DropdownMenuContent>
    </DropdownMenuPortal>
  </DropdownMenuRoot>
</template>

<style scoped>
.ui-panel {
  min-inline-size: 10rem;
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
.ui-row[data-disabled] {
  opacity: 0.5;
  cursor: not-allowed;
}
.ui-row.danger {
  color: var(--danger);
}
</style>
