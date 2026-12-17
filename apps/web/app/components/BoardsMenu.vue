<script setup lang="ts">
/** The board switcher: next to the title in advanced mode, a labelled row of the More menu in simple mode. */
import { type CloneKind, cloneSpec } from '@retroboard/application'
import { CLONE_KEY } from '~/utils/clone'
import { newTarget } from '~/utils/new-target'
import { boardHash, inviteFromHash } from '~/utils/invite'

defineProps<{ row?: boolean }>()
const { t } = useT()
const router = useRouter()
const route = useRoute()
const board = useBoardStore()
const recents = useRecentsStore()
// A board opened by link is listed in the library only when its owner says so (change user-drive-storage).
const library = useLibraryStore()
const { push } = useToasts()
const otherBoards = computed(() => recents.items.some((r) => r.id !== board.roomId))
const inLibrary = computed(() => !!board.roomId && !!library.get(board.roomId))

function clone(kind: CloneKind) {
  if (!board.snapshot) return
  try {
    sessionStorage.setItem(CLONE_KEY, JSON.stringify(cloneSpec(board.snapshot, kind, t('clone.copy'))))
  } catch {
    /* the form simply opens empty */
  }
  void router.push({ path: '/new', query: { clone: kind } })
}
async function saveToLibrary() {
  const invite = inviteFromHash(route.hash)
  if (!invite || !board.roomId || !board.settings) return
  await recents.save(board.roomId, board.settings.title, board.settings.themeId, boardHash(invite, 'facilitator'))
  push(t('library.saved.toast'), 'ok')
}
</script>

<template>
  <Dropdown :align="row ? 'end' : 'start'" width="260px">
    <template #trigger="{ toggle, open }">
      <button
        v-if="row"
        class="icon-btn"
        type="button"
        aria-haspopup="true"
        :aria-expanded="open"
        data-testid="btn-boards"
        @click="toggle"
      >
        <Icon name="lucide:chevrons-up-down" class="ico" /><span>{{ t('toolbar.boards') }}</span>
      </button>
      <button
        v-else
        class="mini-btn boards-btn"
        type="button"
        aria-haspopup="true"
        :aria-expanded="open"
        :aria-label="t('toolbar.boards')"
        :title="t('toolbar.boards')"
        data-testid="btn-boards"
        @click="toggle"
      >
        <Icon name="lucide:chevrons-up-down" />
      </button>
    </template>
    <template #default="{ close }">
      <span class="boards-head muted">{{ t('toolbar.boards') }}</span>
      <RecentBoards :exclude="board.roomId ?? undefined" :limit="8" testid="boards-menu" @open="close()" />
      <p v-if="!otherBoards" class="boards-none muted">{{ t('toolbar.boards.none') }}</p>
      <NuxtLink :to="newTarget()" class="boards-new" data-testid="boards-new" @click="close()"
        ><Icon name="lucide:plus" /> {{ t('toolbar.boards.new') }}</NuxtLink
      >
      <p v-if="inLibrary" class="boards-none muted" data-testid="boards-saved">
        <Icon name="lucide:bookmark-check" aria-hidden="true" /> {{ t('library.saved') }}
      </p>
      <button
        v-else
        class="boards-new"
        type="button"
        data-testid="boards-save"
        @click="
          saveToLibrary()
          close()
        "
      >
        <Icon name="lucide:bookmark-plus" /> {{ t('library.save') }}
      </button>
      <NuxtLink to="/boards" class="boards-new" data-testid="boards-all" @click="close()"
        ><Icon name="lucide:library" /> {{ t('library.all') }}</NuxtLink
      >
      <!-- Clone (change feedback-wave-7): the structure of this board, or only its open actions, in a new empty board. -->
      <button
        class="boards-new"
        type="button"
        data-testid="boards-clone"
        @click="
          clone('board')
          close()
        "
      >
        <Icon name="lucide:copy" /> {{ t('clone.board') }}
      </button>
      <button
        class="boards-new"
        type="button"
        data-testid="boards-clone-actions"
        :disabled="!board.openActions"
        @click="
          clone('actions')
          close()
        "
      >
        <Icon name="lucide:list-checks" /> {{ t('clone.actions') }}
      </button>
    </template>
  </Dropdown>
</template>

<style scoped>
.boards-head {
  display: block;
  padding: 0.3rem 0.5rem;
  font-size: var(--fs-xs);
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
/* Links and buttons of the menu look the same: the button reset was missing (change hotfix-ux-wave8). */
.boards-new {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  width: 100%;
  margin: 0;
  padding: 0.5rem 0.6rem;
  border: 0;
  border-radius: var(--r-sm);
  background: none;
  color: var(--accent);
  font: inherit;
  font-weight: 600;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.boards-none + .boards-new,
:deep(.recent) + .boards-new,
.boards-new:first-of-type {
  margin-top: 0.3rem;
  border-top-left-radius: 0;
  border-top-right-radius: 0;
  border-top: 1px solid var(--border);
}
.boards-new:hover:not(:disabled) {
  background: var(--accent-soft);
}
.boards-new:disabled {
  color: var(--muted);
  cursor: not-allowed;
}
.boards-new:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.boards-none {
  margin: 0;
  padding: 0.3rem 0.5rem 0.5rem;
  font-size: var(--fs-sm);
}
</style>
