<script setup lang="ts">
// The story list of a poker room (change scrum-poker, task 4.1): everyone reads it, the moderator adds a story or pastes a list (one per line, tracker
// keys recognised), picks the story to estimate, edits, removes and reorders. A story shows its estimate once the moderator kept one.
import { MAX_STORIES, STORY_KEY_RE } from '@retroboard/domain'
import { issueLink, toJiraCsv, toJiraTable } from '@retroboard/exporters'
import type { StoryView } from '~/poker/client'
import { pt } from '~/poker/strings'
import { fileName } from '~/utils/file-kind'

const props = defineProps<{
  open: boolean
  stories: readonly StoryView[]
  moderator: boolean
  site?: string | null
  field?: string | null
}>()
const emit = defineEmits<{
  'update:open': [value: boolean]
  add: [title: string]
  paste: [text: string]
  select: [id: string]
  edit: [id: string, title: string, key: string | null]
  remove: [id: string]
  move: [id: string, to: number]
  importJira: []
  fromRetro: []
  toRetro: []
}>()

const title = ref('')
const pasted = ref('')
const editing = ref<string | null>(null)
const draft = reactive({ title: '', key: '' })
const full = computed(() => props.stories.length >= MAX_STORIES)
const keyOk = computed(() => draft.key.trim() === '' || STORY_KEY_RE.test(draft.key.trim()))

function add() {
  if (!title.value.trim()) return
  emit('add', title.value)
  title.value = ''
}
function paste() {
  if (!pasted.value.trim()) return
  emit('paste', pasted.value)
  pasted.value = ''
}
function startEdit(story: StoryView) {
  editing.value = story.id
  draft.title = story.title
  draft.key = story.key ?? ''
}
function save() {
  if (!editing.value || !draft.title.trim() || !keyOk.value) return
  emit('edit', editing.value, draft.title, draft.key.trim() || null)
  editing.value = null
}
/** The issue's page on the room's Jira site, only for a valid key and a site the room holds. */
const link = (s: StoryView) => (s.key && props.site ? issueLink(props.site, s.key) : null)
const label = (s: StoryView) => (s.key ? `${s.key} ${s.title}` : s.title)

// Copy for Jira (change jira-estimation-import, 3.1): the decided stories that carry an issue key, under the field name the room mapped.
const decided = computed(() =>
  props.stories.flatMap((s) =>
    s.key && s.estimate !== null ? [{ key: s.key, title: s.title, estimate: s.estimate }] : [],
  ),
)
const fieldName = computed(() => props.field || 'Story Points')
const jiraClip = () => ({ ...toJiraTable(decided.value, fieldName.value), done: pt('poker.jira.copied') })
const jiraFile = () => ({
  name: fileName('poker-estimates', 'csv', new Date()),
  content: toJiraCsv(decided.value, fieldName.value),
  mime: 'text/csv',
})
</script>

<template>
  <BaseDialog
    data-testid="poker-stories-sheet"
    :open="open"
    :title="pt('poker.stories.title')"
    width="480px"
    @update:open="emit('update:open', $event)"
  >
    <ol v-if="stories.length" class="list" data-testid="poker-stories">
      <li
        v-for="(story, i) in stories"
        :key="story.id"
        :class="{ now: story.current }"
        data-testid="poker-story"
        :data-current="story.current"
        :data-id="story.id"
      >
        <form v-if="editing === story.id" class="edit" @submit.prevent="save">
          <label
            >{{ pt('poker.stories.titleLabel')
            }}<input
              v-model="draft.title"
              class="field"
              type="text"
              maxlength="120"
              data-testid="poker-story-edit-title"
          /></label>
          <label
            >{{ pt('poker.stories.keyLabel')
            }}<input
              v-model="draft.key"
              class="field"
              type="text"
              maxlength="30"
              :aria-invalid="!keyOk"
              data-testid="poker-story-edit-key"
          /></label>
          <div class="row">
            <button
              type="submit"
              class="btn btn-primary"
              :disabled="!draft.title.trim() || !keyOk"
              data-testid="poker-story-save"
            >
              <Icon name="lucide:check" /> {{ pt('poker.stories.save') }}
            </button>
            <button type="button" class="btn" @click="editing = null">
              <Icon name="lucide:x" /> {{ pt('poker.stories.cancel') }}
            </button>
          </div>
        </form>
        <template v-else>
          <a
            v-if="link(story)"
            class="key"
            :href="link(story)!"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="pt('poker.stories.link', { key: story.key! })"
            data-testid="poker-story-link"
            >{{ story.key }}</a
          >
          <component
            :is="moderator ? 'button' : 'div'"
            class="row-pick"
            :type="moderator ? 'button' : undefined"
            :aria-label="moderator ? pt('poker.stories.select', { title: label(story) }) : undefined"
            :aria-current="story.current ? 'true' : undefined"
            data-testid="poker-story-select"
            @click="moderator && emit('select', story.id)"
          >
            <span v-if="story.key && !link(story)" class="key">{{ story.key }}</span>
            <span class="name">{{ story.title }}</span>
            <span v-if="story.type" class="muted" data-testid="poker-story-type">{{ story.type }}</span>
            <span v-if="story.prior !== null" class="muted" data-testid="poker-story-prior">{{
              pt('poker.stories.prior', { card: story.prior })
            }}</span>
            <span v-if="story.current" class="tag" data-testid="poker-story-now"
              ><Icon name="lucide:play" /> {{ pt('poker.stories.current') }}</span
            >
            <span v-if="story.estimate !== null" class="tag" data-testid="poker-story-estimate"
              ><Icon name="lucide:check" /> {{ pt('poker.stories.estimate', { card: story.estimate }) }}</span
            >
            <span v-if="story.rounds > 1" class="muted">{{ pt('poker.stories.rounds', { n: story.rounds }) }}</span>
          </component>
          <div v-if="moderator" class="tools">
            <button
              type="button"
              class="icon-btn"
              :disabled="i === 0"
              :aria-label="pt('poker.stories.up', { title: label(story) })"
              data-testid="poker-story-up"
              @click="emit('move', story.id, i - 1)"
            >
              <Icon name="lucide:arrow-up" />
            </button>
            <button
              type="button"
              class="icon-btn"
              :disabled="i === stories.length - 1"
              :aria-label="pt('poker.stories.down', { title: label(story) })"
              data-testid="poker-story-down"
              @click="emit('move', story.id, i + 1)"
            >
              <Icon name="lucide:arrow-down" />
            </button>
            <button
              type="button"
              class="icon-btn"
              :aria-label="pt('poker.stories.edit', { title: label(story) })"
              data-testid="poker-story-edit"
              @click="startEdit(story)"
            >
              <Icon name="lucide:pencil" />
            </button>
            <button
              type="button"
              class="icon-btn"
              :aria-label="pt('poker.stories.remove', { title: label(story) })"
              data-testid="poker-story-remove"
              @click="emit('remove', story.id)"
            >
              <Icon name="lucide:trash-2" />
            </button>
          </div>
        </template>
      </li>
    </ol>
    <p v-else class="hint" data-testid="poker-stories-empty">{{ pt('poker.stories.empty') }}</p>

    <section v-if="decided.length" class="jira" data-testid="poker-jira-copy" :aria-label="pt('poker.jira.title')">
      <p class="hint">{{ pt('poker.jira.hint', { field: fieldName }) }}</p>
      <div class="row wrap">
        <ExportAction kind="copy" :label="pt('poker.jira.copy')" :build="jiraClip" data-testid="poker-jira-table" />
        <ExportAction kind="csv" direct :label="pt('poker.jira.csv')" :build="jiraFile" data-testid="poker-jira-csv" />
      </div>
    </section>

    <template v-if="moderator">
      <p v-if="full" class="hint" data-testid="poker-stories-full">
        {{ pt('poker.stories.full', { max: MAX_STORIES }) }}
      </p>
      <template v-else>
        <form class="add" @submit.prevent="add">
          <label for="poker-story-title">{{ pt('poker.stories.add.label') }}</label>
          <div class="row">
            <input
              id="poker-story-title"
              v-model="title"
              class="field"
              type="text"
              maxlength="120"
              data-testid="poker-story-title"
            />
            <button type="submit" class="btn btn-primary" :disabled="!title.trim()" data-testid="poker-story-add">
              <Icon name="lucide:plus" /> {{ pt('poker.stories.add') }}
            </button>
          </div>
        </form>
        <button type="button" class="btn" data-testid="poker-import-open" @click="emit('importJira')">
          <Icon name="lucide:download" /> {{ pt('poker.stories.import') }}
        </button>
        <button type="button" class="btn" data-testid="poker-retro-open" @click="emit('fromRetro')">
          <Icon name="lucide:history" /> {{ pt('poker.retro.open') }}
        </button>
        <button
          v-if="stories.some((x) => x.estimate !== null)"
          type="button"
          class="btn"
          data-testid="poker-back-menu"
          @click="emit('toRetro')"
        >
          <Icon name="lucide:send" /> {{ pt('poker.back.title') }}
        </button>
        <form class="add" @submit.prevent="paste">
          <label for="poker-story-paste">{{ pt('poker.stories.paste.label') }}</label>
          <textarea id="poker-story-paste" v-model="pasted" class="field" rows="4" data-testid="poker-story-paste" />
          <p class="hint">{{ pt('poker.stories.paste.hint') }}</p>
          <button type="submit" class="btn" :disabled="!pasted.trim()" data-testid="poker-story-paste-add">
            <Icon name="lucide:list-plus" /> {{ pt('poker.stories.paste') }}
          </button>
        </form>
      </template>
    </template>
    <p v-else class="hint">{{ pt('poker.stories.readonly') }}</p>
  </BaseDialog>
</template>

<style scoped>
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: var(--sp-1);
}
.list li {
  display: flex;
  align-items: center;
  gap: var(--sp-1);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  padding: var(--sp-1) var(--sp-2);
}
.list li.now {
  border-color: var(--accent);
}
.key {
  font-weight: 700;
  font-size: var(--fs-sm);
}
a.key {
  min-block-size: var(--tap);
  display: inline-flex;
  align-items: center;
  color: var(--text);
  text-decoration: underline;
}
.name {
  overflow-wrap: anywhere;
}
.tag {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  font-size: var(--fs-sm);
  color: var(--muted);
}
.muted {
  font-size: var(--fs-sm);
  color: var(--muted);
}
.tools {
  display: flex;
  flex: none;
}
.edit {
  display: grid;
  gap: var(--sp-1);
  inline-size: 100%;
}
.edit label,
.add label {
  display: grid;
  gap: var(--sp-1);
  font-size: var(--fs-sm);
  font-weight: 600;
}
.add {
  display: grid;
  gap: var(--sp-1);
}
.row {
  display: flex;
  gap: var(--sp-2);
}
.row.wrap {
  flex-wrap: wrap;
}
.jira {
  display: grid;
  gap: var(--sp-1);
}
.row .field {
  flex: 1 1 auto;
  min-inline-size: 0;
}
.hint {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
</style>
