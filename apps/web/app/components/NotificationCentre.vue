<script setup lang="ts">
import {
  ATTENTION_CATEGORIES,
  type AttentionPrivacy,
  dndActive,
  DND_FOREVER,
  dndUntil,
  resolveAttentionEnabled,
} from '@retroboard/application'
import { attentionSurfaces } from '~/utils/attention-surfaces'
import { askNotifyPermission, canNotify } from '~/utils/system-notify'

/** The notification centre (change attention-and-notifications): what may need you, how loudly, and what the text says. Personal and local. */
const { t } = useT()
const settings = useSettingsStore()
const set = (patch: Parameters<typeof settings.patch>[0]) => settings.patch(patch)

const board = useBoardStore()
const perBoard = useBoardAttentionStore()
const boardId = computed(() => board.roomId)
const mine = computed(() => perBoard.of(boardId.value))
/** The three choices of one category for this board: the global switch, always on, always off. */
type Choice = 'global' | 'on' | 'off'
const choiceOf = (id: (typeof ATTENTION_CATEGORIES)[number]['id']): Choice => {
  const v = mine.value?.cats?.[id]
  return v === undefined ? 'global' : v ? 'on' : 'off'
}
const pickChoice = (id: (typeof ATTENTION_CATEGORIES)[number]['id'], c: Choice) => {
  if (boardId.value) perBoard.setCategory(boardId.value, id, c === 'global' ? null : c === 'on')
}
const CHOICES: Choice[] = ['global', 'on', 'off']

const enabled = computed(() => resolveAttentionEnabled(settings.s.attnCats))
const toggleCat = (id: (typeof ATTENTION_CATEGORIES)[number]['id'], on: boolean) =>
  set({ attnCats: { ...settings.s.attnCats, [id]: on } })

/** The permission is asked here, from the switch, and nowhere else but the one-time offer. */
const denied = ref(typeof Notification !== 'undefined' && Notification.permission === 'denied')
async function toggleSystem(on: boolean) {
  if (!on) {
    set({ systemNotify: false })
    return
  }
  const ok = await askNotifyPermission()
  denied.value = !ok
  set({ systemNotify: ok })
}

const DND_CHOICES = ['off', '30', '60', '120', 'forever'] as const
type DndChoice = (typeof DND_CHOICES)[number]
const dndOn = computed(() => dndActive(settings.s.attnDndUntil, Date.now()))
function setDnd(c: DndChoice) {
  set({ attnDndUntil: c === 'off' ? 0 : c === 'forever' ? DND_FOREVER : dndUntil(Number(c), Date.now()) })
}

const PRIVACY: AttentionPrivacy[] = ['private', 'names', 'full']
const surfaces = computed(() =>
  attentionSurfaces({
    notification: canNotify(),
    badge: typeof navigator !== 'undefined' && 'setAppBadge' in navigator,
  }),
)
</script>

<template>
  <section class="grp" data-testid="notification-centre">
    <h3>{{ t('attention.centre') }}</h3>
    <p class="muted note">{{ t('attention.centre.hint') }}</p>

    <ToggleSwitch
      v-if="canNotify()"
      plain
      :label="t('attention.system')"
      :hint="denied ? t('profile.systemNotify.denied') : t('profile.systemNotify.hint')"
      :model-value="settings.s.systemNotify"
      data-testid="set-system-notify"
      @update:model-value="toggleSystem"
    />

    <ToggleSwitch
      v-for="c in ATTENTION_CATEGORIES"
      :key="c.id"
      plain
      :label="t(c.labelKey as never)"
      :hint="t(`attention.importance.${c.importance}` as never)"
      :model-value="enabled[c.id]"
      :data-testid="`attn-cat-${c.id}`"
      @update:model-value="(on: boolean) => toggleCat(c.id, on)"
    />

    <div class="line" data-testid="attn-dnd">
      <span
        ><strong>{{ t('attention.dnd') }}</strong
        ><small class="muted">{{ dndOn ? t('attention.dnd.on') : t('attention.dnd.hint') }}</small></span
      >
      <span class="pick-seg" role="group" :aria-label="t('attention.dnd')">
        <button
          v-for="c in DND_CHOICES"
          :key="c"
          type="button"
          :class="{ on: c === 'off' ? !dndOn : c === 'forever' ? settings.s.attnDndUntil === DND_FOREVER : false }"
          :aria-pressed="c === 'off' ? !dndOn : c === 'forever' && settings.s.attnDndUntil === DND_FOREVER"
          :data-testid="`attn-dnd-${c}`"
          @click="setDnd(c)"
        >
          {{ t(`attention.dnd.${c}` as never) }}
        </button>
      </span>
    </div>

    <ToggleSwitch
      plain
      :label="t('attention.sound')"
      :hint="t('attention.sound.hint')"
      :model-value="settings.s.sound"
      data-testid="attn-sound"
      @update:model-value="(on: boolean) => set({ sound: on })"
    />

    <div class="line">
      <span
        ><strong>{{ t('attention.privacy') }}</strong
        ><small class="muted" data-testid="attn-privacy-hint">{{
          t(`attention.privacy.${settings.s.attnPrivacy}.hint` as never)
        }}</small></span
      >
      <span class="pick-seg" role="group" :aria-label="t('attention.privacy')">
        <button
          v-for="p in PRIVACY"
          :key="p"
          type="button"
          :class="{ on: settings.s.attnPrivacy === p }"
          :aria-pressed="settings.s.attnPrivacy === p"
          :data-testid="`attn-privacy-${p}`"
          @click="set({ attnPrivacy: p })"
        >
          {{ t(`attention.privacy.${p}` as never) }}
        </button>
      </span>
    </div>

    <div v-if="boardId" class="board-box" data-testid="attn-board">
      <ToggleSwitch
        plain
        :label="t('attention.board.mute')"
        :hint="t('attention.board.mute.hint')"
        :model-value="!!mine?.muted"
        data-testid="attn-board-mute"
        @update:model-value="(on: boolean) => perBoard.mute(boardId!, on)"
      />
      <details>
        <summary>{{ t('attention.board.change') }}</summary>
        <div v-for="c in ATTENTION_CATEGORIES" :key="c.id" class="line">
          <label :for="`attn-board-${c.id}`">{{ t(c.labelKey as never) }}</label>
          <select
            :id="`attn-board-${c.id}`"
            :value="choiceOf(c.id)"
            :disabled="!!mine?.muted"
            :data-testid="`attn-board-${c.id}`"
            @change="pickChoice(c.id, ($event.target as HTMLSelectElement).value as Choice)"
          >
            <option v-for="ch in CHOICES" :key="ch" :value="ch">{{ t(`attention.board.${ch}` as never) }}</option>
          </select>
        </div>
      </details>
    </div>

    <div data-testid="attn-surfaces">
      <strong>{{ t('attention.surfaces') }}</strong>
      <ul class="surfaces">
        <li v-for="k in surfaces" :key="k" class="muted">{{ t(k as never) }}</li>
      </ul>
    </div>
  </section>
</template>

<style scoped>
.grp {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.8rem;
  padding-top: 0.9rem;
  border-top: 1px solid var(--border);
}
.note {
  font-size: var(--fs-sm);
  margin: 0;
}
.line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}
.line > span:first-child {
  display: grid;
  gap: 2px;
  min-width: 0;
}
.line small {
  font-size: var(--fs-sm);
}
.board-box {
  display: grid;
  gap: 0.6rem;
}
.board-box summary {
  cursor: pointer;
  font-weight: 600;
}
.board-box .line {
  margin-top: 0.4rem;
}
.surfaces {
  margin: 0.3rem 0 0;
  padding-left: 1.1rem;
  display: grid;
  gap: 0.2rem;
  font-size: var(--fs-sm);
}
@media (max-width: 600px) {
  .line {
    flex-direction: column;
    align-items: stretch;
    gap: 0.4rem;
  }
  .line > :not(:first-child) {
    align-self: flex-start;
    max-width: 100%;
    flex-wrap: wrap;
  }
}
</style>
