<script setup lang="ts">
/** Retro or Estimation on the creation page (change poker-in-retroboard, S3): the same `.pick-seg` as the landing's choice; it changes the `kind` of the address. */
defineProps<{ kind: 'retro' | 'poker' }>()
const { t } = useT()
const router = useRouter()
const go = (kind: 'retro' | 'poker') =>
  router.replace(kind === 'poker' ? { path: '/new', query: { kind } } : { path: '/new' })
</script>

<template>
  <span class="pick-seg kind" role="group" :aria-label="t('landing.kind.label')" data-testid="new-kind">
    <button
      type="button"
      :class="{ on: kind === 'retro' }"
      :aria-pressed="kind === 'retro'"
      data-testid="new-kind-retro"
      @click="go('retro')"
    >
      {{ t('landing.kind.retro') }}
    </button>
    <button
      type="button"
      :class="{ on: kind === 'poker' }"
      :aria-pressed="kind === 'poker'"
      data-testid="new-kind-poker"
      @click="go('poker')"
    >
      {{ t('landing.kind.poker') }}
    </button>
  </span>
</template>

<style scoped>
.kind {
  width: fit-content;
  max-width: 100%;
}
</style>
