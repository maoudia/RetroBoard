<script setup lang="ts">
import {
  MAX_ICS_CHARS,
  parseIcs,
  parsePastedInvitation,
  type CalendarError,
  type Confidence,
  type MeetingInfo,
  type PastedField,
} from '@retroboard/application'
import { LIMITS, MIN } from '@retroboard/domain'
const { t, locale } = useT()

/** A calendar invitation read on this device (change calendar-agenda-import): an .ics file or pasted text, every field confirmed before use. */
const emit = defineEmits<{ apply: [meeting: MeetingInfo] }>()

const paste = ref('')
const error = ref<CalendarError | 'unreadable' | null>(null)
const found = ref<{ meeting: MeetingInfo; confidence: Partial<Record<PastedField, Confidence>> } | null>(null)
const title = ref('')
const minutes = ref<number | ''>('')
const over = ref(false)

function show(result: ReturnType<typeof parseIcs>, confidence: Partial<Record<PastedField, Confidence>> = {}) {
  if (!result.ok) {
    error.value = result.error
    found.value = null
    return
  }
  error.value = null
  found.value = { meeting: result.meeting, confidence }
  title.value = result.meeting.title ?? ''
  minutes.value = result.meeting.durationMs ? Math.round(result.meeting.durationMs / MIN) : ''
}

function readText(text: string) {
  if (/^\s*BEGIN:VCALENDAR/i.test(text)) return show(parseIcs(text))
  const r = parsePastedInvitation(text)
  show(r, r.ok ? r.confidence : {})
}

async function readFile(file: File | undefined) {
  if (!file) return
  // A multi-byte file is at most four bytes per character: refuse the huge ones before reading them.
  if (file.size > MAX_ICS_CHARS * 4) {
    error.value = 'too-large'
    found.value = null
    return
  }
  try {
    readText(await file.text())
  } catch {
    error.value = 'unreadable'
    found.value = null
  }
}
const onPick = (e: Event) => {
  const input = e.target as HTMLInputElement
  void readFile(input.files?.[0])
  input.value = ''
}
const onDrop = (e: DragEvent) => {
  over.value = false
  void readFile(e.dataTransfer?.files?.[0])
}

const unsure = (field: PastedField) =>
  found.value?.confidence[field] === 'medium' || found.value?.confidence[field] === 'low'
const startText = computed(() => {
  const at = found.value?.meeting.start
  return at == null
    ? t('calendar.f.unknown')
    : new Intl.DateTimeFormat(locale.value, { dateStyle: 'full', timeStyle: 'short' }).format(at)
})
const repeatText = computed(() => {
  const r = found.value?.meeting.recurrence
  if (!r) return null
  return r.freq === 'WEEKLY' ? t('calendar.every', { n: r.interval }) : t('calendar.repeats')
})
const people = computed(() => found.value?.meeting.attendees ?? 0)

function apply() {
  const f = found.value
  if (!f) return
  const m = Number(minutes.value)
  emit('apply', {
    ...f.meeting,
    title: title.value.trim().slice(0, LIMITS.boardTitle) || null,
    durationMs: m > 0 ? m * MIN : null,
  })
}
</script>

<template>
  <details class="cal" data-testid="calendar-import">
    <summary class="lbl"><Icon name="lucide:calendar-plus" /> {{ t('calendar.title') }}</summary>
    <p class="muted small">{{ t('calendar.hint') }}</p>
    <label
      class="drop"
      :class="{ over }"
      data-testid="calendar-drop"
      @dragover.prevent="over = true"
      @dragleave="over = false"
      @drop.prevent="onDrop"
    >
      <Icon name="lucide:file-up" />
      <span>{{ t('calendar.drop') }}</span>
      <input
        class="file"
        type="file"
        accept=".ics,text/calendar"
        :aria-label="t('calendar.file')"
        data-testid="calendar-file"
        @change="onPick"
      />
    </label>
    <label class="lbl"
      >{{ t('calendar.paste') }}
      <textarea v-model="paste" class="field" rows="4" :maxlength="MAX_ICS_CHARS" data-testid="calendar-paste" />
    </label>
    <button
      class="btn btn-sm"
      type="button"
      :disabled="!paste.trim()"
      data-testid="calendar-read"
      @click="readText(paste)"
    >
      <Icon name="lucide:scan-text" /> {{ t('calendar.read') }}
    </button>
    <p v-if="error" class="err" role="alert" data-testid="calendar-error">
      {{ t(`calendar.error.${error}` as never) }}
    </p>
    <section v-if="found" class="found" data-testid="calendar-proposal">
      <p class="muted small">{{ t('calendar.found') }}</p>
      <label class="lbl"
        >{{ t('calendar.f.title') }} <small v-if="unsure('title')" class="check">{{ t('calendar.check') }}</small>
        <input v-model="title" class="field" :maxlength="LIMITS.boardTitle" data-testid="calendar-f-title" />
      </label>
      <label class="lbl"
        >{{ t('calendar.f.minutes') }} <small v-if="unsure('duration')" class="check">{{ t('calendar.check') }}</small>
        <input
          v-model.number="minutes"
          class="field num"
          type="number"
          min="1"
          inputmode="numeric"
          data-testid="calendar-f-minutes"
        />
      </label>
      <p class="row" data-testid="calendar-f-start">
        <strong>{{ t('calendar.f.start') }}</strong> {{ startText }}
        <small v-if="unsure('start')" class="check">{{ t('calendar.check') }}</small>
      </p>
      <p v-if="people" class="row" data-testid="calendar-f-people">
        <strong>{{ t('calendar.f.people') }}</strong> {{ t('calendar.people', { n: people }) }}
      </p>
      <p v-if="repeatText" class="row" data-testid="calendar-f-repeat">
        <strong>{{ t('calendar.f.repeat') }}</strong> {{ repeatText }}
        <small v-if="unsure('recurrence')" class="check">{{ t('calendar.check') }}</small>
      </p>
      <button class="btn btn-primary btn-sm" type="button" data-testid="calendar-apply" @click="apply">
        <Icon name="lucide:check" /> {{ t('calendar.use') }}
      </button>
    </section>
  </details>
</template>

<style scoped>
.cal {
  display: grid;
  gap: var(--sp-2);
  min-width: 0;
  padding: 0.9rem 1rem;
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface);
}
.cal > :not(summary) {
  margin: var(--sp-2) 0 0;
}
summary {
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: var(--sp-2);
}
.small {
  font-size: var(--fs-sm);
}
.drop {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-2);
  min-height: 4.5rem;
  padding: var(--sp-3);
  border: 2px dashed var(--border);
  border-radius: var(--r-sm);
  color: var(--muted);
  cursor: pointer;
}
.drop.over {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--text);
}
/* The real input covers the zone: a click opens the picker, a drop lands on it, keyboard and screen readers keep a native control. */
.file {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
}
.lbl {
  display: grid;
  gap: var(--sp-1);
}
.found {
  display: grid;
  gap: var(--sp-2);
  padding-top: var(--sp-2);
  border-top: 1px solid var(--border);
}
.row {
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
  align-items: baseline;
}
.num {
  width: 6rem;
}
.check {
  padding: 0 var(--sp-2);
  border: 1px solid var(--border);
  border-radius: 999px;
  font-size: var(--fs-xs);
  color: var(--muted);
}
.err {
  margin: 0;
  color: var(--danger);
  font-weight: 600;
}
</style>
