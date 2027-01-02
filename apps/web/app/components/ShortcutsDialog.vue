<script setup lang="ts">
import { POKER_BOARD_SHORTCUTS, POKER_SHORTCUTS, SHORTCUTS, type ShortcutGroup } from '@retroboard/application'
/** In a poker room the table lists its own steps and the board rows a room keeps; nothing the table has no use for. */
const props = defineProps<{ poker?: boolean }>()
const { t } = useT()
const ui = useUiStore()
const board = useRoomBoard()
const settings = useSettingsStore()
const open = computed({
  get: () => ui.dialog === 'help',
  set: (v) => {
    if (!v && ui.dialog === 'help') ui.close()
  },
})
const mac = import.meta.client && /Mac|iPhone|iPad/i.test(navigator.platform)
const mod = mac ? 'Cmd' : 'Ctrl'
const GROUPS: ShortcutGroup[] = ['navigate', 'write', 'board', 'facilitate']
const groups = computed<ShortcutGroup[]>(() => (props.poker ? ['board'] : GROUPS))
const rows = (g: ShortcutGroup) =>
  SHORTCUTS.filter(
    (s) =>
      s.group === g &&
      (!s.facilitator || board.access.canSteer) &&
      (!props.poker || (POKER_BOARD_SHORTCUTS as readonly string[]).includes(s.id)),
  )
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('kbd.title')" width="900px" columns>
    <p v-if="!settings.s.shortcuts" class="muted" data-testid="kbd-off">{{ t('kbd.off') }}</p>
    <section v-if="poker" class="grp" data-testid="kbd-poker">
      <h3>{{ t('kbd.group.poker') }}</h3>
      <dl>
        <template v-for="s in POKER_SHORTCUTS" :key="s.id">
          <dt>
            <kbd>{{ s.display }}</kbd>
          </dt>
          <dd>{{ t(s.label as never) }}</dd>
        </template>
      </dl>
    </section>
    <section v-for="g in groups" :key="g" class="grp">
      <h3>{{ t(`kbd.group.${g}`) }}</h3>
      <dl>
        <template v-for="s in rows(g)" :key="s.id">
          <dt>
            <kbd>{{ s.display }}</kbd>
          </dt>
          <dd>{{ t(s.label as never) }}</dd>
        </template>
        <template v-if="g === 'write'">
          <dt>
            <kbd>{{ mod }}+Enter</kbd>
          </dt>
          <dd>{{ t('kbd.publishNow') }}</dd>
        </template>
      </dl>
    </section>
    <section class="grp">
      <h3>{{ t('guide.open') }}</h3>
      <GuideLink button />
    </section>
    <section class="grp">
      <h3>{{ t('feedback.title') }}</h3>
      <FeedbackLinks compact />
    </section>
  </BaseDialog>
</template>

<style scoped>
.grp {
  margin-top: 0.9rem;
}
h3 {
  margin: 0 0 0.4rem;
  font-size: var(--fs-xs);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--muted);
}
dl {
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: 0.35rem 0.9rem;
  margin: 0;
  align-items: baseline;
}
dt {
  justify-self: end;
}
dd {
  margin: 0;
}
kbd {
  font-family: var(--f-mono);
  font-size: var(--fs-sm);
  padding: 0.1rem 0.45rem;
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  border-radius: var(--r-xs);
  background: var(--surface2);
}
</style>
