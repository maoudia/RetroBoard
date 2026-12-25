<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
const { t } = useT()
withDefaults(
  defineProps<{
    open: boolean
    title: string
    message: string
    confirmLabel?: string
    danger?: boolean
    confirmIcon?: string
  }>(),
  {
    confirmLabel: undefined,
    danger: false,
    confirmIcon: undefined,
  },
)
const emit = defineEmits<{ 'update:open': [value: boolean]; confirm: [] }>()
</script>

<template>
  <BaseDialog :open="open" :title="title" width="440px" @update:open="emit('update:open', $event)">
    <p class="muted">{{ message }}</p>
    <template #footer>
      <Button variant="ghost" @click="emit('update:open', false)">
        <Icon name="lucide:x" /> {{ t('common.cancel') }}
      </Button>
      <Button
        :danger="danger"
        :variant="danger ? 'secondary' : 'primary'"
        data-testid="confirm"
        @click="(emit('confirm'), emit('update:open', false))"
      >
        <Icon :name="confirmIcon ?? (danger ? 'lucide:trash' : 'lucide:check')" />
        {{ confirmLabel ?? t('common.confirm') }}
      </Button>
    </template>
  </BaseDialog>
</template>
