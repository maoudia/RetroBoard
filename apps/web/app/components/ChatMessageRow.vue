<script setup lang="ts">
import { CHAT_TEXT_MAX } from '@retroboard/domain'
const { t } = useT()

/**
 * One chat line with its small menu (change chat-message-controls): Edit and Delete for the author, Delete for a facilitator.
 * The menu button shows on hover and keyboard focus, always on touch; a long press on touch opens it. Editing happens in place.
 */
const props = defineProps<{
  id: string
  text: string
  at: number
  mine: boolean
  edited?: boolean
  hue: number
  canModerate: boolean
  time: string
}>()
const board = useBoardStore()
const menu = ref<{ show: () => void } | null>(null)
const editing = ref(false)
const draft = ref('')
const area = ref<HTMLTextAreaElement | null>(null)
const row = ref<HTMLElement | null>(null)
const canDelete = computed(() => props.mine || props.canModerate)
/** The fold drops what exceeds the rate limit: the entries rest a moment after a refusal instead of showing an error. */
const resting = ref(false)
let rest: ReturnType<typeof setTimeout> | undefined
const guard = (ok: boolean) => {
  if (ok) return
  resting.value = true
  clearTimeout(rest)
  rest = setTimeout(() => {
    resting.value = false
  }, 1500)
}
/** An author's delete waits UNDO_MS behind an Undo button, then is sent; leaving the page or closing the chat sends it at once. */
const UNDO_MS = 5000
const pending = ref(false)
let undoTimer: ReturnType<typeof setTimeout> | undefined
function flush() {
  clearTimeout(undoTimer)
  if (!pending.value) return
  pending.value = false
  guard(board.commands.deleteChatMessage(props.id).ok)
}
function undo() {
  clearTimeout(undoTimer)
  pending.value = false
}
onMounted(() => window.addEventListener('pagehide', flush))
onBeforeUnmount(() => {
  window.removeEventListener('pagehide', flush)
  flush()
  clearTimeout(rest)
  clearTimeout(press)
})

async function startEdit() {
  draft.value = props.text
  editing.value = true
  await nextTick()
  area.value?.focus()
  area.value?.setSelectionRange(draft.value.length, draft.value.length)
}
async function stopEdit() {
  editing.value = false
  await nextTick()
  row.value?.querySelector<HTMLElement>('[data-chat-more]')?.focus({ preventScroll: true })
}
function save() {
  const v = draft.value.trim()
  if (!v || v === props.text) {
    void stopEdit()
    return
  }
  const r = board.commands.editChatMessage(props.id, v)
  guard(r.ok)
  if (r.ok) void stopEdit()
}
function onEditKey(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault()
    save()
  } else if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    void stopEdit()
  }
}
function remove() {
  if (!props.mine) {
    guard(board.commands.deleteChatMessage(props.id).ok)
    return
  }
  pending.value = true
  undoTimer = setTimeout(flush, UNDO_MS)
}

/** Long press on a touch screen opens the menu. */
let press: ReturnType<typeof setTimeout> | undefined
function down(e: PointerEvent) {
  if (e.pointerType !== 'touch' || editing.value) return
  clearTimeout(press)
  press = setTimeout(() => menu.value?.show(), 500)
}
const up = () => clearTimeout(press)
</script>

<template>
  <div ref="row" class="mrow" :class="{ mine }" :data-testid="`chat-row-${id}`">
    <div v-if="editing" class="editor" data-chat-edit>
      <label class="sr-only" :for="`chat-edit-${id}`">{{ t('chat.msg.editing') }}</label>
      <textarea
        :id="`chat-edit-${id}`"
        ref="area"
        v-model="draft"
        rows="2"
        :maxlength="CHAT_TEXT_MAX"
        :data-testid="`chat-edit-${id}`"
        @keydown="onEditKey"
      />
      <span class="acts">
        <button class="btn btn-sm btn-ghost" type="button" :data-testid="`chat-edit-cancel-${id}`" @click="stopEdit">
          <Icon name="lucide:x" /> {{ t('chat.msg.cancel') }}
        </button>
        <button
          class="btn btn-sm btn-primary"
          type="button"
          :disabled="!draft.trim()"
          :data-testid="`chat-edit-save-${id}`"
          @click="save"
        >
          <Icon name="lucide:check" /> {{ t('chat.msg.save') }}
        </button>
      </span>
    </div>
    <p v-else-if="pending" class="tomb muted" role="status" :data-testid="`chat-undo-${id}`">
      {{ t('chat.msg.removed') }}
      <button class="btn btn-sm btn-ghost" type="button" :data-testid="`chat-undo-btn-${id}`" @click="undo">
        <Icon name="lucide:undo-2" /> {{ t('chat.msg.undo') }}
      </button>
    </p>
    <template v-else>
      <p
        class="bub"
        :style="{ '--author': `hsl(${hue} 75% 78%)` }"
        :data-testid="`chat-msg-${id}`"
        :title="time"
        @pointerdown="down"
        @pointerup="up"
        @pointercancel="up"
        @pointermove="up"
        @contextmenu="canDelete ? $event.preventDefault() : undefined"
      >
        {{ text
        }}<small v-if="edited" class="ed" :data-testid="`chat-edited-${id}`"> ({{ t('chat.msg.edited') }})</small>
      </p>
      <Dropdown v-if="canDelete" ref="menu" width="160px" menu class="more">
        <template #trigger="{ toggle, open }">
          <button
            class="mini-btn"
            type="button"
            data-chat-more
            :aria-label="t('chat.msg.more')"
            aria-haspopup="menu"
            :aria-expanded="open"
            :data-testid="`chat-more-${id}`"
            @click.stop="toggle"
          >
            <Icon name="lucide:ellipsis" />
          </button>
        </template>
        <template #default="{ close }">
          <button
            v-if="mine"
            class="dd-item"
            type="button"
            role="menuitem"
            :disabled="resting"
            :data-testid="`chat-edit-${id}-item`"
            @click="
              close()
              startEdit()
            "
          >
            <Icon name="lucide:pencil" /> {{ t('chat.msg.edit') }}
          </button>
          <button
            v-if="canDelete"
            class="dd-item"
            type="button"
            role="menuitem"
            :disabled="resting"
            :data-testid="`chat-delete-${id}`"
            @click="
              close()
              remove()
            "
          >
            <Icon name="lucide:trash" /> {{ t('chat.msg.delete') }}
          </button>
        </template>
      </Dropdown>
    </template>
  </div>
</template>

<style scoped>
.mrow {
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
}
.mrow.mine {
  flex-direction: row-reverse;
}
.bub {
  border-inline-start: 4px solid var(--author, var(--border));
  margin: 0;
  padding: 0.45rem 0.8rem;
  border-radius: var(--r-card) var(--r-card) var(--r-card) var(--r-xs);
  background: var(--surface2);
  border: 1px solid var(--border);
  font-size: var(--fs-md);
  line-height: 1.35;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
  width: fit-content;
  max-width: 100%;
}
.mine .bub {
  border-radius: var(--r-card) var(--r-card) var(--r-xs) var(--r-card);
  background: var(--accent);
  border-color: var(--accent);
  border-inline-start-color: var(--author, var(--accent));
  color: var(--accent-ink);
}
.tomb {
  margin: 0;
  font-size: var(--fs-sm);
}
.ed {
  opacity: 0.75;
  font-size: var(--fs-xs);
}
.more {
  opacity: 0;
  transition: opacity 0.12s;
}
.mrow:hover .more,
.mrow:focus-within .more {
  opacity: 1;
}
@media (hover: none) {
  .more {
    opacity: 1;
  }
  .more :deep(.mini-btn) {
    width: 44px;
    height: 44px;
  }
}
.editor {
  display: grid;
  gap: 0.35rem;
  width: min(100%, 22rem);
}
.editor textarea {
  min-height: 3.2rem;
  max-height: 8rem;
  resize: vertical;
  font: inherit;
  font-size: var(--fs-md);
}
.acts {
  display: flex;
  gap: 0.35rem;
  justify-content: flex-end;
}
@media (prefers-reduced-motion: reduce) {
  .more {
    transition: none;
  }
}
</style>
