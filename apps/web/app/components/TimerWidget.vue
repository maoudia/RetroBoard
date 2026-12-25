<script setup lang="ts">
import IconButton from '@retroboard/ui/IconButton.vue'
import { LIMITS } from '@retroboard/domain'
import { confetti } from '~/utils/fx'
import { chime } from '~/utils/sound'
const { t } = useT()

const board = useRoomBoard()
const theme = useThemeStore()
const settings = useSettingsStore()
const now = ref(Date.now())
let tick: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  tick = setInterval(() => {
    now.value = Date.now()
  }, 250)
})
onBeforeUnmount(() => clearInterval(tick))

const timer = computed(() => board.timer)
const remaining = computed(() => {
  const t = timer.value
  if (!t) return 0
  return t.running ? Math.max(0, t.endsAt - (now.value + board.skew)) : t.remaining
})
const label = computed(() => {
  const s = Math.ceil(remaining.value / 1000)
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
})
const running = computed(() => !!timer.value?.running && remaining.value > 0)
const low = computed(() => running.value && remaining.value <= 30_000)
const ratio = computed(() => (timer.value ? Math.min(1, remaining.value / timer.value.length) : 1))

// Time is up: celebrate once per run.
const celebrated = ref(0)
const el = ref<HTMLElement | null>(null)
watch(remaining, (r) => {
  const t = timer.value
  if (t?.running && r === 0 && celebrated.value !== t.endsAt) {
    celebrated.value = t.endsAt
    if (settings.s.sound) chime()
    const rect = el.value!.getBoundingClientRect()
    confetti(rect.left + rect.width / 2, rect.top + rect.height / 2, theme.theme.noteColors, 70)
    el.value!.classList.add('shake')
    setTimeout(() => el.value?.classList.remove('shake'), 700)
  }
})

const toggle = () => (running.value ? board.commands.pauseTimer() : board.commands.startTimer())
const reset = (minutes?: (typeof LIMITS.timerMinutes)[number]) => board.commands.resetTimer(minutes)
</script>

<template>
  <div
    ref="el"
    class="timer glass float"
    role="group"
    :aria-label="t('timer.label')"
    :class="{ low, running }"
    :style="{ '--p': ratio }"
  >
    <span class="clock mono" role="timer" data-testid="clock">{{ label }}</span>
    <!-- The time left is a ring around the play button, like the agenda clock. -->
    <span class="dial">
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <circle class="trk" cx="22" cy="22" r="19" />
        <circle class="arc" cx="22" cy="22" r="19" />
      </svg>
      <IconButton
        size="sm"
        class="go"
        :label="running ? t('timer.pause') : t('timer.start')"
        data-testid="timer-toggle"
        :disabled="!board.access.canSteer"
        :title="board.access.canSteer ? undefined : t('roles.askFacilitator')"
        @click="toggle"
      >
        <Icon :name="running ? 'lucide:pause' : 'lucide:play'" />
      </IconButton>
    </span>
    <Dropdown align="start" width="150px" menu>
      <template #trigger="{ toggle: tg, open }">
        <IconButton
          size="sm"
          :label="t('timer.menu')"
          :aria-expanded="open"
          data-testid="timer-menu"
          :disabled="!board.access.canSteer"
          @click="tg"
        >
          <Icon name="lucide:rotate-ccw" />
        </IconButton>
      </template>
      <template #default="{ close }">
        <span class="lbl-sm muted">{{ t('timer.resetTo') }}</span>
        <button
          v-for="m in LIMITS.timerMinutes"
          :key="m"
          class="dd-item"
          type="button"
          role="menuitem"
          @click="(reset(m), close())"
        >
          {{ t('timer.minutes', { n: m }) }}
        </button>
      </template>
    </Dropdown>
  </div>
</template>

<style scoped>
.timer {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.2rem 0.35rem 0.2rem 0.9rem;
  border: 1px solid var(--border);
  border-radius: var(--r-pill);
  overflow: hidden;
}
.clock {
  font-size: var(--fs-2xl);
  font-weight: var(--fw-bold);
  min-width: 3.4ch;
  text-align: center;
  letter-spacing: 0.02em;
}
.go {
  background: var(--accent);
  color: var(--accent-ink);
  width: 34px;
  height: 34px;
  border-radius: 50%;
}
.go:hover {
  background: var(--accent);
  filter: brightness(1.1);
}
.running .clock {
  color: var(--accent);
}
.low .clock {
  color: var(--danger);
  animation: pulse-ring 1s infinite;
  border-radius: var(--r-sm);
}
.dial {
  position: relative;
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  flex: none;
}
.dial svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  rotate: -90deg;
  fill: none;
  stroke-width: 3;
  stroke-linecap: round;
}
.trk {
  stroke: var(--border);
}
.arc {
  stroke: var(--accent);
  stroke-dasharray: calc(var(--p) * 119.38px) 119.38px;
  transition: stroke-dasharray var(--dur-base) linear;
}
.low .arc {
  stroke: var(--danger);
}
.lbl-sm {
  font-size: var(--fs-xs);
  font-weight: var(--fw-bold);
  padding: 0.2rem 0.65rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
</style>
