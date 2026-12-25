<script setup lang="ts">
import Segmented from '@retroboard/ui/Segmented.vue'
import { segOptions } from '~/utils/segments'
/** Retro or Estimation on the creation page (change poker-in-retroboard, S3): the same `.pick-seg` as the landing's choice; it changes the `kind` of the address. */
defineProps<{ kind: 'retro' | 'poker' }>()
const { t } = useT()
const router = useRouter()
const go = (kind: 'retro' | 'poker') =>
  router.replace(kind === 'poker' ? { path: '/new', query: { kind } } : { path: '/new' })
</script>

<template>
  <Segmented
    class="kind"
    :label="t('landing.kind.label')"
    :model-value="kind"
    :options="
      segOptions(
        ['retro', 'poker'] as const,
        (k) => t(`landing.kind.${k}`),
        (k) => `new-kind-${k}`,
      )
    "
    data-testid="new-kind"
    @update:model-value="go($event)"
  />
</template>

<style scoped>
.kind {
  width: fit-content;
  max-width: 100%;
}
</style>
