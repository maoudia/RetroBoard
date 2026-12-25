<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
const { t } = useT()
const agent = useAgentStore()
const open = computed({
  get: () => agent.pending !== null,
  set: (v) => {
    if (!v) agent.answer(false)
  },
})
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('agent.confirm.title')" width="480px">
    <template v-if="agent.pending">
      <p class="lead"><Icon name="lucide:bot" /> {{ agent.pending.title }}</p>
      <ul class="items" data-testid="agent-confirm-items">
        <li v-for="(item, i) in agent.pending.items" :key="i">{{ item }}</li>
      </ul>
      <p class="muted small">{{ t('agent.confirm.hint') }}</p>
    </template>
    <template #footer>
      <Button variant="ghost" data-testid="agent-decline" @click="agent.answer(false)">
        <Icon name="lucide:x" /> {{ t('agent.confirm.decline') }}
      </Button>
      <Button variant="primary" data-testid="agent-approve" @click="agent.answer(true)">
        <Icon name="lucide:check" /> {{ t('agent.confirm.approve') }}
      </Button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.lead {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: var(--fw-semi);
}
.items {
  margin: 0.75rem 0;
  padding: 0.75rem 1rem;
  border-radius: var(--r-control, 8px);
  background: var(--surface2);
  list-style: none;
  display: grid;
  gap: 0.4rem;
}
.items li {
  overflow-wrap: anywhere;
}
.small {
  font-size: var(--fs-sm);
}
</style>
