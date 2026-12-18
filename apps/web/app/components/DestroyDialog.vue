<script setup lang="ts">
/** Destroying a board is irreversible (no server copy exists): the title must be typed to confirm. */
import { pt } from '~/poker/strings'
const { t } = useT()
const ui = useUiStore()
const board = useRoomBoard()
const room = computed(() => roomTools.value !== null)
/** A poker room asks for its own words and for the name it shows (it has no board title). */
const props = defineProps<{ phrase?: string }>()
const open = computed({
  get: () => ui.dialog === 'destroy',
  set: (v) => {
    if (!v && ui.dialog === 'destroy') ui.close()
  },
})
const title = computed(() => (room.value ? (props.phrase ?? '') : (board.settings?.title ?? '')).trim())
const words = (k: 'title' | 'msg' | 'type' | 'confirm', p?: Record<string, string>) =>
  room.value ? pt(`poker.close.${k}`, p) : t(`destroy.${k}` as never, p as never)
const typed = ref('')
watch(open, (v) => {
  if (v) typed.value = ''
})
const matches = computed(() => title.value !== '' && typed.value.trim().toLowerCase() === title.value.toLowerCase())

function destroy() {
  if (!matches.value) return
  board.commands.destroyBoard()
  ui.close()
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="words('title')" width="460px">
    <form id="destroy-form" class="form" @submit.prevent="destroy">
      <p class="muted">{{ words('msg') }}</p>
      <label class="lbl"
        >{{ words('type', { title }) }}
        <input v-model="typed" class="field" autocomplete="off" autofocus data-testid="destroy-title" />
      </label>
    </form>
    <template #footer>
      <button class="btn btn-ghost" type="button" @click="ui.close()">
        <Icon name="lucide:x" /> {{ t('common.cancel') }}
      </button>
      <button
        class="btn btn-danger"
        type="submit"
        form="destroy-form"
        :disabled="!matches"
        data-testid="destroy-confirm"
      >
        <Icon name="lucide:trash" /> {{ words('confirm') }}
      </button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.form {
  display: grid;
  gap: 0.9rem;
}
</style>
