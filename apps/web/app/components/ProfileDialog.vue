<script setup lang="ts">
import { LIMITS } from '@retroboard/domain'
import { APPEARANCES, type Appearance, COMPANION_CHOICES, seenAs } from '@retroboard/application'
import { hasChosen, showNameAfterTyping } from '~/utils/show-name'
import { THEMES } from '@retroboard/themes'
import { AVATAR_HUES } from '~/stores/settings'
import { LOCALES } from '~/i18n'
import { DEFAULT_ZOOM, type Density, type ScreenClass, stepZoom, ZOOM_STEPS } from '~/utils/layout'
import { NO_INSETS, type PlaceKey, convert, placeKey, placeOf } from '~/utils/chat-dock'
const { t } = useT()

const ui = useUiStore()
const identity = useIdentityStore()
const settings = useSettingsStore()
const recents = useRecentsStore()
/** Simple keeps seven rows (identity, avatar, language, light or dark, sound, retention, mode); advanced adds Appearance, Notifications and Privacy (change simple-mode-ux-pass, 4.1). */
const advanced = computed(() => settings.s.uiMode === 'advanced')
const board = useBoardStore()
const persistence = usePersistenceStore()
/** A room holds its own copy of the session, so the file door is the room's export (change poker-in-retroboard, 8.1). */
const inRoom = computed(() => useRoute().path.startsWith('/poker/room'))
function saveFile() {
  if (inRoom.value) ui.open('export')
  else ui.openExport('backup')
}
const { push } = useToasts()

const open = computed({
  get: () => ui.dialog === 'profile',
  set: (v) => {
    if (!v && ui.dialog === 'profile') ui.close()
  },
})
const name = ref('')
const show = ref(false)
const wipeAsk = ref(false)
const touched = ref(false)
/** Simple shows the retention as one line; "Change" opens its choices (change simple-mode-ux-pass, 4.1). */
const retentionOpen = ref(false)
const retentionLabel = computed(() =>
  settings.s.retentionDays === -1
    ? t('profile.retention.forever')
    : t('profile.retention.days', { n: settings.s.retentionDays }),
)
watch(open, (v) => {
  if (v) {
    retentionOpen.value = false
    identity.load()
    name.value = identity.name
    show.value = identity.showName
    touched.value = hasChosen(identity)
  }
})
watch(name, (n) => {
  show.value = showNameAfterTyping(n, touched.value, show.value)
})

function saveIdentity() {
  identity.set({ name: name.value, showName: show.value })
  board.updateIdentity(identity.identity)
}
/** "How others see me" (change profile-avatars-and-team-space, 3.3): the mode also decides whether my name goes out. */
function pickLook(a: Appearance) {
  identity.setLook(a)
  show.value = identity.showName
  touched.value = true
  board.updateIdentity(identity.identity)
}
/** The live preview draws what the others will draw, from the mode and the name typed so far. */
const seenByOthers = computed(() => seenAs(identity.look, name.value))
/** The colour of the avatar for others: a name-only mode shows none. */
const previewLabel = computed(
  () => seenByOthers.value.name ?? (identity.look === 'icon' ? null : t('common.anonymous')),
)
const set = (patch: Parameters<typeof settings.patch>[0]) => settings.patch(patch)
const { src: picture } = useGravatar()
function pickPersona(persona: string) {
  set({ persona })
  board.updateIdentity(identity.identity)
}
/** Chat button (change chat-floating-dock): the eight places as a 3x3 grid without its centre, and snap or free. */
const chatKey = computed(() => placeKey(settings.s.chatPlace))
const GRID: (PlaceKey | null)[] = [
  'top-left',
  'top',
  'top-right',
  'left',
  null,
  'right',
  'bottom-left',
  'bottom',
  'bottom-right',
]
function pickPlace(key: PlaceKey) {
  const snap = placeOf(key)
  set({
    chatPlace:
      settings.s.chatDock === 'free'
        ? convert(snap, 'free', { w: window.innerWidth, h: window.innerHeight }, NO_INSETS)
        : snap,
  })
}
function setDock(mode: 'snap' | 'free') {
  set({
    chatDock: mode,
    chatPlace: convert(settings.s.chatPlace, mode, { w: window.innerWidth, h: window.innerHeight }, NO_INSETS),
  })
}
// Layout is kept per screen class on this device (change device-layout-prefs).
const layout = useLayoutStore()
const density = computed(() => layout.density ?? settings.s.density)
const setDensity = (d: Density) => {
  layout.setDensity(d)
  settings.apply()
}
const setZoom = (z: number) => {
  layout.setZoom(z)
  settings.apply()
}
const resetLayout = () => {
  layout.reset()
  settings.apply()
}
const copyLayout = (from: ScreenClass) => {
  layout.copyFrom(from)
  settings.apply()
}
const { $ports } = useNuxtApp()
async function wipe() {
  try {
    await useVaultStore().forgetConnection()
  } catch {
    /* ignore */
  }
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('retroboard:'))
      .forEach((k) => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith('retroboard:'))
      .forEach((k) => sessionStorage.removeItem(k))
  } catch {
    /* ignore */
  }
  // Encrypted local copies of boards too.
  try {
    await $ports.replica?.purge(Number.MAX_SAFE_INTEGER)
  } catch {
    /* ignore */
  }
  push(t('profile.wiped'), 'ok')
  setTimeout(() => window.location.assign('/'), 600)
}
</script>

<template>
  <BaseDialog v-model:open="open" :title="t('profile.title')" width="620px">
    <p class="muted intro"><Icon name="lucide:lock" /> {{ t('profile.intro') }}</p>
    <SettingsSearch v-if="advanced" />

    <!-- Recent boards come first, then identity and settings (change profile-avatars-and-team-space, 3.1). -->
    <section v-if="advanced" class="grp" data-testid="profile-recents">
      <h3>
        {{ t('profile.recents') }} <span class="muted n">{{ t('profile.recents.where') }}</span>
      </h3>
      <p v-if="!recents.items.length" class="muted">{{ t('profile.recents.none') }}</p>
      <template v-else>
        <TeamSwitcher />
        <RecentBoards removable testid="recents" @open="ui.close()" />
      </template>
      <NuxtLink class="btn btn-sm" to="/boards" data-testid="profile-library" @click="ui.close()"
        ><Icon name="lucide:library" /> {{ t('library.all') }}</NuxtLink
      >
      <ToggleSwitch
        plain
        :label="t('profile.saveJoined')"
        :hint="t('profile.saveJoined.hint')"
        :model-value="settings.s.saveJoinedBoards"
        data-testid="set-save-joined"
        @update:model-value="(on: boolean) => set({ saveJoinedBoards: on })"
      />
    </section>

    <section class="grp">
      <h3>{{ t('profile.identity') }}</h3>
      <div class="id">
        <AvatarBadge
          class="av"
          :name="name"
          :hue="settings.s.avatarHue"
          :persona="settings.s.persona"
          :src="picture"
          data-testid="profile-avatar"
        />
        <input
          v-model="name"
          class="field"
          :maxlength="LIMITS.displayName"
          :placeholder="t('name.placeholder')"
          :aria-label="t('name.label')"
          data-testid="profile-name"
          @change="saveIdentity"
          @blur="saveIdentity"
        />
      </div>
      <div class="hues" role="radiogroup" :aria-label="t('profile.avatarColor')">
        <button
          v-for="h in AVATAR_HUES"
          :key="h"
          type="button"
          role="radio"
          :aria-checked="settings.s.avatarHue === h"
          class="hue"
          :class="{ on: settings.s.avatarHue === h }"
          :style="{ background: `hsl(${h} 75% 78%)` }"
          :aria-label="t('profile.hue', { n: h })"
          @click="set({ avatarHue: h })"
        />
      </div>
      <PersonaPicker
        :model-value="settings.s.persona"
        :hue="settings.s.avatarHue"
        :name="name"
        @update:model-value="pickPersona"
      />
      <LazyGravatarField v-if="advanced" />
      <ToggleSwitch
        v-model="show"
        plain
        :label="t('profile.showName')"
        :hint="t('profile.showName.hint')"
        data-testid="profile-show"
        @update:model-value="((touched = true), saveIdentity())"
      />
      <div class="seen" data-testid="profile-seen">
        <strong id="seen-label">{{ t('profile.seen') }}</strong>
        <small class="muted">{{ t('profile.seen.hint') }}</small>
        <div class="pick-seg touch-seg" role="radiogroup" aria-labelledby="seen-label">
          <button
            v-for="a in APPEARANCES"
            :key="a"
            type="button"
            role="radio"
            :aria-checked="identity.look === a"
            :class="{ on: identity.look === a }"
            :data-testid="`look-${a}`"
            @click="pickLook(a)"
          >
            {{ t(`profile.seen.${a}` as never) }}
          </button>
        </div>
        <div class="preview" data-testid="look-preview" role="status">
          <span class="muted">{{ t('profile.seen.preview') }}</span>
          <AvatarBadge
            v-if="seenByOthers.icon || seenByOthers.neutral"
            :name="identity.look === 'icon' ? null : name"
            :hue="settings.s.avatarHue"
            :persona="seenByOthers.icon ? settings.s.persona : undefined"
            :neutral="seenByOthers.neutral"
            data-testid="look-preview-avatar"
          />
          <strong v-if="previewLabel" class="pname" data-testid="look-preview-name">{{ previewLabel }}</strong>
        </div>
      </div>
    </section>

    <section class="grp" data-testid="profile-look">
      <h3>{{ t('profile.look') }}</h3>
      <div class="line">
        <span
          ><strong>{{ t('profile.language') }}</strong
          ><small class="muted">{{ t('profile.language.hint') }}</small></span
        >
        <span class="pick-seg">
          <button
            v-for="l in LOCALES"
            :key="l.id"
            type="button"
            :class="{ on: settings.s.locale === l.id }"
            :lang="l.id"
            :data-testid="`pref-lang-${l.id}`"
            @click="set({ locale: l.id })"
          >
            {{ l.label }}
          </button>
          <button
            type="button"
            :class="{ on: settings.s.locale === 'auto' }"
            data-testid="lang-auto"
            @click="set({ locale: 'auto' })"
          >
            {{ t('profile.language.auto') }}
          </button>
        </span>
      </div>
      <div class="line">
        <span
          ><strong>{{ t('profile.variant') }}</strong
          ><small class="muted">{{ t('profile.variant.hint') }}</small></span
        >
        <span class="pick-seg" role="group" :aria-label="t('profile.variant')">
          <button
            v-for="v in ['theme', 'light', 'dark', 'system'] as const"
            :key="v"
            type="button"
            :class="{ on: settings.s.variant === v }"
            :aria-pressed="settings.s.variant === v"
            :data-testid="`variant-${v}`"
            @click="set({ variant: v })"
          >
            {{ t(`profile.variant.${v}`) }}
          </button>
        </span>
      </div>
      <div v-if="advanced" class="line">
        <span
          ><strong>{{ t('profile.defaultTheme') }}</strong></span
        >
        <select
          class="field sel"
          :value="settings.s.defaultTheme ?? ''"
          :aria-label="t('profile.defaultTheme.aria')"
          @change="set({ defaultTheme: ($event.target as HTMLSelectElement).value || null })"
        >
          <option value="">{{ t('profile.defaultTheme.season') }}</option>
          <option v-for="th in THEMES" :key="th.id" :value="th.id">{{ th.name }}</option>
        </select>
      </div>
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.presentGroups')"
        :hint="t('profile.presentGroups.hint')"
        :model-value="settings.s.presentGroups"
        data-testid="set-present-groups"
        @update:model-value="(on: boolean) => set({ presentGroups: on })"
      />
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.linkColumns')"
        :hint="t('profile.linkColumns.hint')"
        :model-value="settings.s.linkColumns"
        data-testid="set-link-columns"
        @update:model-value="(on: boolean) => set({ linkColumns: on })"
      />
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.collapseButtons')"
        :hint="t('profile.collapseButtons.hint')"
        :model-value="settings.s.collapseButtons"
        data-testid="set-collapse-buttons"
        @update:model-value="(on: boolean) => set({ collapseButtons: on })"
      />
      <ToggleSwitch
        v-if="advanced"
        data-advanced
        plain
        :label="t('profile.ambient')"
        :hint="t('profile.ambient.hint')"
        :model-value="settings.s.ambient"
        data-testid="set-ambient"
        @update:model-value="(on: boolean) => set({ ambient: on })"
      />
      <div v-if="advanced" class="line">
        <span
          ><strong>{{ t('profile.motion') }}</strong
          ><small class="muted">{{ t('profile.motion.hint') }}</small></span
        >
        <span class="pick-seg">
          <button type="button" :class="{ on: settings.s.motion === 'auto' }" @click="set({ motion: 'auto' })">
            {{ t('profile.motion.normal') }}
          </button>
          <button
            type="button"
            :class="{ on: settings.s.motion === 'reduced' }"
            data-testid="motion-reduced"
            @click="set({ motion: 'reduced' })"
          >
            {{ t('profile.motion.reduced') }}
          </button>
        </span>
      </div>
      <div v-if="advanced" class="line">
        <span
          ><strong>{{ t('profile.density') }}</strong></span
        >
        <span class="pick-seg">
          <button type="button" :class="{ on: density === 'comfortable' }" @click="setDensity('comfortable')">
            {{ t('profile.density.comfortable') }}
          </button>
          <button
            type="button"
            :class="{ on: density === 'compact' }"
            data-testid="density-compact"
            @click="setDensity('compact')"
          >
            {{ t('profile.density.compact') }}
          </button>
          <button
            type="button"
            :class="{ on: density === 'dense' }"
            data-testid="density-dense"
            @click="setDensity('dense')"
          >
            {{ t('profile.density.dense') }}
          </button>
        </span>
      </div>
      <div v-if="advanced" class="line">
        <span
          ><strong>{{ t('profile.zoom') }}</strong></span
        >
        <span class="pick-seg">
          <button
            type="button"
            :aria-label="t('profile.zoom.out')"
            :title="t('profile.zoom.out')"
            :disabled="layout.zoom <= ZOOM_STEPS[0]!"
            data-testid="zoom-out"
            @click="setZoom(stepZoom(layout.zoom, -1))"
          >
            <Icon name="lucide:minus" />
          </button>
          <button
            type="button"
            class="mono"
            :aria-label="t('profile.zoom.reset')"
            :title="t('profile.zoom.reset')"
            data-testid="zoom-reset"
            @click="setZoom(DEFAULT_ZOOM)"
          >
            {{ layout.zoom }}%
          </button>
          <button
            type="button"
            :aria-label="t('profile.zoom.in')"
            :title="t('profile.zoom.in')"
            :disabled="layout.zoom >= ZOOM_STEPS[ZOOM_STEPS.length - 1]!"
            data-testid="zoom-in"
            @click="setZoom(stepZoom(layout.zoom, 1))"
          >
            <Icon name="lucide:plus" />
          </button>
        </span>
      </div>
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.celebrations')"
        :hint="t('profile.celebrations.hint')"
        :model-value="settings.s.celebrations"
        row-testid="set-celebrations-row"
        data-testid="set-celebrations"
        @update:model-value="(on: boolean) => set({ celebrations: on })"
      />
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.shortcuts')"
        :hint="t('profile.shortcuts.hint')"
        :model-value="settings.s.shortcuts"
        data-testid="set-shortcuts"
        @update:model-value="(on: boolean) => set({ shortcuts: on })"
      />
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.keyHints')"
        :hint="t('profile.keyHints.hint')"
        :model-value="settings.s.keyHints"
        :disabled="!settings.s.shortcuts"
        data-testid="set-key-hints"
        @update:model-value="(on: boolean) => set({ keyHints: on })"
      />
    </section>

    <section class="grp" data-testid="profile-notifications">
      <h3>{{ t('profile.notifications') }}</h3>
      <ToggleSwitch
        plain
        :label="t('profile.sound')"
        :model-value="settings.s.sound"
        data-testid="set-sound"
        @update:model-value="(on: boolean) => set({ sound: on })"
      />
      <div v-if="advanced" class="line">
        <span
          ><strong>{{ t('profile.notifyPos') }}</strong></span
        >
        <span class="pick-seg">
          <button
            v-for="p in ['left', 'center', 'right'] as const"
            :key="p"
            type="button"
            :class="{ on: settings.s.notifyPos === p }"
            :aria-pressed="settings.s.notifyPos === p"
            :data-testid="`notify-${p}`"
            @click="set({ notifyPos: p })"
          >
            {{ t(`profile.notifyPos.${p}` as never) }}
          </button>
        </span>
      </div>
      <div v-if="advanced" class="line">
        <span
          ><strong>{{ t('profile.stepperTime') }}</strong></span
        >
        <span class="pick-seg">
          <button
            v-for="m in ['elapsed', 'remaining'] as const"
            :key="m"
            type="button"
            :class="{ on: settings.s.stepperTime === m }"
            :aria-pressed="settings.s.stepperTime === m"
            :data-testid="`stepper-time-${m}`"
            @click="set({ stepperTime: m })"
          >
            {{ t(`profile.time.${m}` as never) }}
          </button>
        </span>
      </div>
      <div v-if="advanced" class="line">
        <span
          ><strong>{{ t('profile.ringTime') }}</strong></span
        >
        <span class="pick-seg">
          <button
            v-for="m in ['elapsed', 'remaining'] as const"
            :key="m"
            type="button"
            :class="{ on: settings.s.ringTime === m }"
            :aria-pressed="settings.s.ringTime === m"
            :data-testid="`ring-time-${m}`"
            @click="set({ ringTime: m })"
          >
            {{ t(`profile.time.${m}` as never) }}
          </button>
        </span>
      </div>
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.phaseWarning')"
        :model-value="settings.s.phaseWarning"
        data-testid="set-phase-warning"
        @update:model-value="(on: boolean) => set({ phaseWarning: on })"
      />
      <AiProviderSetting v-if="advanced" />
      <div v-if="advanced" class="line" data-testid="companion-setting">
        <span
          ><strong>{{ t('profile.companion') }}</strong
          ><small class="muted">{{ t('profile.companion.hint') }}</small></span
        >
        <span class="pick-seg" role="group" :aria-label="t('profile.companion')">
          <button
            v-for="c in COMPANION_CHOICES"
            :key="c"
            type="button"
            :class="{ on: settings.s.companion === c }"
            :aria-pressed="settings.s.companion === c"
            :data-testid="`companion-${c || 'off'}`"
            @click="set({ companion: c })"
          >
            {{
              c === '' || c === 'auto'
                ? t(`profile.companion.${c || 'off'}` as never)
                : t(`companion.${c}.name` as never)
            }}
          </button>
        </span>
      </div>
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.announcePublish')"
        :hint="t('profile.announcePublish.hint')"
        :model-value="settings.s.announcePublish"
        data-testid="set-announce-publish"
        @update:model-value="(on: boolean) => set({ announcePublish: on })"
      />
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.attentionBlink')"
        :hint="t('profile.attentionBlink.hint')"
        :model-value="settings.s.attentionBlink"
        data-testid="set-attention-blink"
        @update:model-value="(on: boolean) => set({ attentionBlink: on })"
      />
      <ToggleSwitch
        v-if="advanced"
        :model-value="settings.s.chatStatus"
        class="line-toggle"
        :label="t('profile.chatStatus')"
        :hint="t('profile.chatStatus.hint')"
        icon="lucide:message-circle"
        data-testid="set-chat-status"
        @update:model-value="(on: boolean) => set({ chatStatus: on })"
      />
      <div v-if="advanced" class="line" data-testid="chat-button-setting">
        <span
          ><strong>{{ t('profile.chatButton') }}</strong
          ><small class="muted">{{ t('profile.chatButton.hint') }}</small></span
        >
        <span class="pick-seg touch-seg" role="group" :aria-label="t('profile.chatButton')">
          <button
            v-for="m in ['snap', 'free'] as const"
            :key="m"
            type="button"
            :class="{ on: settings.s.chatDock === m }"
            :aria-pressed="settings.s.chatDock === m"
            :data-testid="`chat-dock-${m}`"
            @click="setDock(m)"
          >
            {{ t(`profile.chatButton.${m}` as never) }}
          </button>
        </span>
      </div>
      <div v-if="advanced" class="line chat-places" data-testid="chat-places">
        <div class="place-grid" role="radiogroup" :aria-label="t('profile.chatButton.places')">
          <template v-for="(k, i) in GRID" :key="i">
            <span v-if="!k" class="place-gap" aria-hidden="true" />
            <button
              v-else
              type="button"
              class="place"
              role="radio"
              :aria-checked="chatKey === k"
              :aria-label="t(`chat.place.${k}` as never)"
              :title="t(`chat.place.${k}` as never)"
              :data-testid="`chat-place-${k}`"
              @click="pickPlace(k)"
            >
              <span class="dotp" aria-hidden="true" />
            </button>
          </template>
        </div>
        <button class="btn btn-sm" type="button" data-testid="chat-place-reset" @click="settings.resetChatPlace()">
          <Icon name="lucide:rotate-ccw" /> {{ t('profile.chatButton.reset') }}
        </button>
      </div>
    </section>

    <LazyNotificationCentre v-if="advanced" />
    <section class="grp" data-testid="profile-privacy">
      <h3>{{ t('profile.privacy') }}</h3>
      <div v-if="!advanced && !retentionOpen" class="line" data-testid="retention-summary">
        <span
          ><strong>{{ t('profile.retention') }}</strong
          ><small class="muted">{{ t('profile.retention.hint') }}</small></span
        >
        <span class="ret"
          ><span data-testid="retention-current">{{ retentionLabel }}</span>
          <button
            type="button"
            class="btn btn-sm"
            aria-expanded="false"
            data-testid="retention-change"
            @click="retentionOpen = true"
          >
            <Icon name="lucide:pencil" /> {{ t('profile.retention.change') }}
          </button></span
        >
      </div>
      <div v-else class="line">
        <span
          ><strong>{{ t('profile.retention') }}</strong
          ><small class="muted">{{ t('profile.retention.hint') }}</small></span
        >
        <span class="pick-seg" role="group" :aria-label="t('profile.retention')">
          <button
            v-for="d in [1, 7, 30, -1] as const"
            :key="d"
            type="button"
            :class="{ on: settings.s.retentionDays === d }"
            :aria-pressed="settings.s.retentionDays === d"
            :data-testid="`retention-${d}`"
            @click="set({ retentionDays: d })"
          >
            {{ d === -1 ? t('profile.retention.forever') : t('profile.retention.days', { n: d }) }}
          </button>
        </span>
      </div>
      <div v-if="advanced && persistence.persisted !== null" class="line" data-testid="durability">
        <span>
          <strong>{{ t('profile.durability') }}</strong>
          <small class="muted" :data-testid="persistence.persisted ? 'durability-protected' : 'durability-volatile'">{{
            persistence.persisted ? t('profile.durability.protected') : t('profile.durability.volatile')
          }}</small>
        </span>
        <button
          v-if="!persistence.persisted && (inRoom || board.canUseBoardFile())"
          type="button"
          class="btn btn-sm"
          data-testid="durability-save"
          @click="saveFile"
        >
          <Icon name="lucide:file-lock" /> {{ t('profile.durability.save') }}
        </button>
      </div>
      <ToggleSwitch
        v-if="advanced && cursorsEnabled()"
        plain
        :label="t('profile.shareCursor')"
        :hint="t('profile.shareCursor.hint')"
        :model-value="settings.s.shareCursor"
        data-testid="set-share-cursor"
        @update:model-value="(on: boolean) => set({ shareCursor: on })"
      />
      <ToggleSwitch
        v-if="advanced"
        plain
        :label="t('profile.p2p')"
        :hint="t('profile.p2p.hint')"
        :model-value="settings.s.p2p"
        data-testid="set-p2p"
        @update:model-value="(on: boolean) => set({ p2p: on })"
      />
      <ToggleSwitch
        v-if="advanced && cursorsEnabled()"
        plain
        :label="t('profile.showCursors')"
        :model-value="settings.s.showCursors"
        data-testid="set-show-cursors"
        @update:model-value="(on: boolean) => set({ showCursors: on })"
      />
    </section>

    <section v-if="advanced" class="grp" data-testid="layout-section">
      <h3>{{ t('profile.layout') }}</h3>
      <p class="muted small">{{ t('profile.layout.hint', { screen: t(`screen.${layout.cls}` as never) }) }}</p>
      <div class="line">
        <button type="button" class="btn btn-sm" data-testid="layout-reset" @click="resetLayout">
          <Icon name="lucide:rotate-ccw" /> {{ t('profile.layout.reset') }}
        </button>
        <button
          v-for="c in layout.copyable"
          :key="c"
          type="button"
          class="btn btn-sm"
          :data-testid="`layout-copy-${c}`"
          @click="copyLayout(c)"
        >
          <Icon name="lucide:copy" /> {{ t('profile.layout.copy', { screen: t(`screen.${c}` as never) }) }}
        </button>
      </div>
    </section>

    <section v-if="advanced" class="grp">
      <h3>{{ t('profile.agents') }}</h3>
      <ToggleSwitch
        plain
        :label="t('profile.browserAgents')"
        :hint="t('profile.browserAgents.hint')"
        :model-value="settings.s.browserAgents"
        data-testid="set-browser-agents"
        @update:model-value="(on: boolean) => set({ browserAgents: on })"
      />
    </section>

    <section v-if="advanced" class="grp" data-testid="sync-card">
      <h3>{{ t('sync.title') }}</h3>
      <LazySyncSettings :vault-file="false" />
    </section>

    <section v-if="advanced" class="grp" data-testid="my-data">
      <h3>{{ t('myData.title') }}</h3>
      <LazyMyData />
    </section>

    <section v-if="advanced" class="grp danger-zone">
      <h3>{{ t('profile.local') }}</h3>
      <div class="line">
        <span
          ><strong>{{ t('profile.wipe') }}</strong
          ><small class="muted">{{ t('profile.wipe.hint') }}</small></span
        >
        <button class="btn btn-danger btn-sm" type="button" data-testid="wipe-local" @click="wipeAsk = true">
          <Icon name="lucide:eraser" /> {{ t('profile.wipeBtn') }}
        </button>
      </div>
    </section>

    <section class="grp" data-testid="profile-mode">
      <h3>{{ t('mode.label') }}</h3>
      <p class="muted">{{ t('mode.hint') }}</p>
      <ModeEscape surface="profile" />
    </section>
    <ConfirmDialog
      v-model:open="wipeAsk"
      danger
      :title="t('profile.wipe.title')"
      :confirm-label="t('profile.wipeBtn')"
      :message="t('profile.wipe.msg')"
      @confirm="wipe"
    />
    <LazyProfileHelp />
    <LegalLinks class="legal" />
  </BaseDialog>
</template>

<style scoped>
.touch-seg button {
  min-height: var(--tap);
}
.chat-places {
  justify-content: flex-start;
  align-items: flex-end;
  flex-wrap: wrap;
}
.place-grid {
  display: grid;
  grid-template-columns: repeat(3, 44px);
  grid-auto-rows: 44px;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface2);
}
.place {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--r-sm);
  background: transparent;
  cursor: pointer;
}
.place:hover {
  background: var(--accent-soft);
}
.place:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.dotp {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--muted);
}
.place[aria-checked='true'] .dotp {
  border-color: var(--accent);
  background: var(--accent);
}
.intro {
  display: flex;
  gap: 0.5rem;
  align-items: center;
  font-size: var(--fs-sm);
}
.intro :deep(.iconify) {
  flex: none;
}
.grp {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.8rem;
  padding-top: 0.9rem;
  border-top: 1px solid var(--border);
}
h3 {
  font-size: var(--fs-sm);
  color: var(--muted);
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-family: var(--f-body);
  font-weight: 800;
}
h3 .n {
  text-transform: none;
  letter-spacing: 0;
  font-weight: 500;
}
.id {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}
.id .av {
  --av: 44px;
  font-size: var(--fs-md);
}
.seen {
  display: grid;
  gap: 0.5rem;
}
.preview {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.5rem 0.7rem;
  border-radius: var(--r-control);
  background: var(--surface2);
}
.pname {
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.hues {
  display: flex;
  gap: 8px;
}
.hue {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  transition: transform 0.15s;
}
.hue:hover {
  transform: scale(1.15);
}
.hue.on {
  border-color: var(--text);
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
/* Narrow screens: a row with a wide control (language, light or dark) puts the control under its label instead of squeezing the text (change ux-irritants-wave-3). */
@media (max-width: 600px) {
  .line:has(> .seg, > .pick-seg) {
    flex-direction: column;
    align-items: stretch;
    gap: 0.4rem;
  }
  .line:has(> .seg, > .pick-seg) > :not(:first-child) {
    align-self: flex-start;
    max-width: 100%;
  }
}
.line small {
  font-size: var(--fs-sm);
}
.sel {
  flex: none;
  width: auto;
  min-width: 170px;
  max-width: 60%;
}
.mine {
  display: grid;
  gap: 0.4rem;
  padding: 0.7rem;
  border-radius: var(--r-control);
  background: var(--surface2);
}
.lbl-sm {
  font-size: var(--fs-xs);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
.chip {
  padding: 0.3rem 0.7rem;
  border-radius: 999px;
  border: 1.5px solid var(--border);
  background: var(--surface);
  cursor: pointer;
  font-weight: 600;
  font-size: var(--fs-sm);
}
.chip.on {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}
.recents strong {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.danger-zone h3 {
  color: var(--danger);
}
/* The Erase button never shrinks (its label and red border were cut) and keeps room for its focus ring and hover lift inside the scrolling dialog body. */
.danger-zone {
  padding-bottom: 0.5rem;
}
.ret {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  white-space: nowrap;
}
.danger-zone .btn {
  flex: none;
  white-space: nowrap;
  margin: 3px;
}
</style>
