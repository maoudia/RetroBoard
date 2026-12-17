<script setup lang="ts">
/** A short status or count. Say the state in words; the tone only reinforces it. */
withDefaults(defineProps<{ tone?: 'neutral' | 'accent' | 'success' | 'danger' }>(), { tone: 'neutral' })
</script>

<template>
  <span class="ui-badge" :class="`ui-badge-${tone}`"><slot /></span>
</template>

<style scoped>
.ui-badge {
  display: inline-flex;
  align-items: center;
  padding: 0 var(--sp-2);
  min-block-size: 1.25rem;
  border-radius: 999px;
  border: 1px solid var(--ctl-border);
  background: var(--surface2);
  color: var(--ctl-ink);
  font-size: var(--fs-xs);
  font-weight: 600;
}
.ui-badge-accent {
  background: var(--ctl-on);
  border-color: var(--ctl-on);
  color: var(--ctl-on-ink);
}
.ui-badge-success {
  color: var(--success);
  border-color: color-mix(in oklab, var(--success) 50%, var(--border));
}
.ui-badge-danger {
  color: var(--danger);
  border-color: color-mix(in oklab, var(--danger) 50%, var(--border));
}
</style>
