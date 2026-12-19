<script setup lang="ts">
// "From a retro" (change poker-in-retroboard, task 7.1): the open actions and the notes of a board of the library become stories. The board is read once
// through a temporary transport (its local copy first); nothing is written to it, and the titles reach the room as a pasted list.
import { type BoardStoryGroup, storiesFromBoard } from '@retroboard/application'
import { pt } from '~/poker/strings'

defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean]; add: [titles: string[]] }>()

const library = useLibraryStore()
const { loadBoardSnapshot } = useLiveCarryOver()
const boards = computed(() => library.entries.filter((e) => !e.kind && !e.archived))
const boardId = ref('')
const loading = ref(false)
const locked = ref(false)
const { $ports } = useNuxtApp()
const groups = ref<BoardStoryGroup[]>([])
const picked = ref<Set<string>>(new Set())
/** A newer pick supersedes a read that is still waiting. */
let reading = 0

async function read(id: string) {
  boardId.value = id
  groups.value = []
  picked.value = new Set()
  const entry = boards.value.find((e) => e.boardId === id)
  if (!entry) return
  const mine = ++reading
  // A board with a passcode this device does not remember cannot be read from here: say so, instead of an empty list.
  locked.value = entry.hasPasscode && (await $ports.vault.get(entry.boardId)) === null
  if (locked.value) return
  loading.value = true
  const snap = await loadBoardSnapshot(entry.fragment, (s) => s.notes.length + s.actions.length > 0)
  if (mine !== reading) return
  loading.value = false
  groups.value = snap ? storiesFromBoard(snap) : []
  picked.value = new Set(groups.value.flatMap((g) => g.items.map((i) => i.id)))
}
const toggle = (id: string, on: boolean) => {
  const next = new Set(picked.value)
  if (on) next.add(id)
  else next.delete(id)
  picked.value = next
}
const chosen = computed(() =>
  groups.value.flatMap((g) => g.items.filter((i) => picked.value.has(i.id)).map((i) => i.title)),
)
function add() {
  emit('add', chosen.value)
  emit('update:open', false)
}
</script>

<template>
  <BaseDialog
    data-testid="poker-retro-sheet"
    :open="open"
    :title="pt('poker.retro.title')"
    width="520px"
    @update:open="emit('update:open', $event)"
  >
    <p class="muted">{{ pt('poker.retro.lead') }}</p>
    <p v-if="!boards.length" class="muted" data-testid="poker-retro-none">{{ pt('poker.retro.none') }}</p>
    <template v-else>
      <label for="poker-retro-board">{{ pt('poker.retro.pick') }}</label>
      <select
        id="poker-retro-board"
        class="field"
        :value="boardId"
        data-testid="poker-retro-board"
        @change="read(($event.target as HTMLSelectElement).value)"
      >
        <option value="" disabled>-</option>
        <option v-for="b in boards" :key="b.boardId" :value="b.boardId">{{ b.title }}</option>
      </select>
      <p v-if="loading" class="muted" role="status" data-testid="poker-retro-loading">
        {{ pt('poker.retro.loading') }}
      </p>
      <p v-else-if="locked" class="muted" data-testid="poker-retro-locked">{{ pt('poker.retro.locked') }}</p>
      <p v-else-if="boardId && !groups.length" class="muted" data-testid="poker-retro-empty">
        {{ pt('poker.retro.empty') }}
      </p>
      <fieldset v-for="g in groups" :key="g.id" class="grp" :data-testid="`poker-retro-group-${g.id}`">
        <legend>{{ g.title ?? pt('poker.retro.actions') }}</legend>
        <label v-for="i in g.items" :key="i.id" class="row">
          <input
            type="checkbox"
            :checked="picked.has(i.id)"
            data-testid="poker-retro-item"
            @change="toggle(i.id, ($event.target as HTMLInputElement).checked)"
          />
          <span>{{ i.title }}</span>
        </label>
      </fieldset>
      <button
        type="button"
        class="btn btn-primary"
        :disabled="!chosen.length"
        data-testid="poker-retro-add"
        @click="add"
      >
        <Icon name="lucide:list-plus" /> {{ pt('poker.retro.add', { n: chosen.length }) }}
      </button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.grp {
  margin: var(--sp-2) 0;
  padding: 0;
  border: 0;
  display: grid;
  gap: var(--sp-1);
}
legend {
  font-weight: 700;
  font-size: var(--fs-sm);
  padding: 0;
}
.row {
  display: flex;
  gap: var(--sp-2);
  align-items: flex-start;
}
.muted {
  color: var(--muted);
  font-size: var(--fs-sm);
}
</style>
