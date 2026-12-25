<script setup lang="ts">
/**
 * A short status or count. Say the state in words; the tone only reinforces it. `soft` is the tinted pill (a role, an owner, a date),
 * `count` the number laid over the corner of an icon button (the parent places it when it is not in a toolbar button).
 */
withDefaults(defineProps<{ tone?: 'neutral' | 'soft' | 'accent' | 'success' | 'danger' | 'count' }>(), {
  tone: 'neutral',
})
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
  border-radius: var(--r-pill);
  border: 1px solid var(--ctl-border);
  background: var(--surface2);
  color: var(--ctl-ink);
  font-size: var(--fs-xs);
  font-weight: var(--fw-semi);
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
/* The pill text leans towards --text: accent on accent-soft fell under 4.5:1 on the phone sheets. */
.ui-badge-soft {
  gap: 0.4rem;
  padding: 0.25rem 0.65rem;
  border: 0;
  background: var(--accent-soft);
  color: color-mix(in oklab, var(--accent) 80%, var(--text));
  font-weight: var(--fw-bold);
}
.ui-badge-count {
  position: absolute;
  top: 2px;
  right: 8px;
  min-inline-size: 18px;
  min-block-size: 0;
  block-size: 18px;
  padding: 0 5px;
  border: 0;
  display: grid;
  place-items: center;
  background: var(--accent2);
  color: var(--accent-ink);
  font-weight: var(--fw-bold);
}
</style>
