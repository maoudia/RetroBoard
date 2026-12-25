<script setup lang="ts">
import Select from '@retroboard/ui/Select.vue'
import Segmented from '@retroboard/ui/Segmented.vue'
import { segOptions } from '~/utils/segments'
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
  perBoard.setCategory(boardId.value!, id, c === 'global' ? null : c === 'on')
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
      <Segmented
        :label="t('attention.dnd')"
        :model-value="!dndOn ? 'off' : settings.s.attnDndUntil === DND_FOREVER ? 'forever' : null"
        :options="
          segOptions(
            DND_CHOICES,
            (v) => t(`attention.dnd.${v}` as never),
            (v) => `attn-dnd-${v}`,
          )
        "
        @update:model-value="setDnd($event)"
      />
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
      <Segmented
        :label="t('attention.privacy')"
        :model-value="settings.s.attnPrivacy"
        :options="
          segOptions(
            PRIVACY,
            (v) => t(`attention.privacy.${v}` as never),
            (v) => `attn-privacy-${v}`,
          )
        "
        @update:model-value="set({ attnPrivacy: $event })"
      />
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
          <Select
            :id="`attn-board-${c.id}`"
            :model-value="choiceOf(c.id)"
            :options="CHOICES.map((ch) => ({ value: ch, label: t(`attention.board.${ch}` as never) }))"
            :disabled="!!mine?.muted"
            :data-testid="`attn-board-${c.id}`"
            @update:model-value="pickChoice(c.id, $event)"
          />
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
  font-weight: var(--fw-semi);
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
