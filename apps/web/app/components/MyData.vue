<script setup lang="ts">
import { acceptablePassword, MIN_PASSWORD_LENGTH } from '@retroboard/crypto'
import { DEFAULTS } from '~/stores/settings'
import { fileName } from '~/utils/file-kind'
import type { StagedFile } from '~/utils/file-preview'
import { openSealedFile, parseSealed, unsealText } from '~/utils/sealed-file'
import { buildSettingsFile, parseSettingsFile } from '~/utils/settings-file'

/**
 * My data (change export-consolidation, task 3.2): everything that is the person's and not a board - settings, teams, the
 * library, the sealed vault file - with one passphrase for the files that leave and the ones that come back.
 */
const { t } = useT()
const settings = useSettingsStore()
const vault = useVaultStore()
const { push } = useToasts()
const actions = useExportAction()

const passphrase = ref('')
const libraryOpen = ref(false)

const settingsInput = ref<HTMLInputElement | null>(null)
const settingsFile = (): StagedFile => ({
  name: fileName('retroboard-settings', 'json', new Date()),
  content: buildSettingsFile({ ...settings.s }, new Date()),
  mime: 'application/json',
})

/** The picked file of an input, which is emptied so the same file can be picked again. */
function picked(e: Event): File | undefined {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  return file
}
async function importSettings(e: Event) {
  const file = picked(e)
  if (!file) return
  const text = await unsealText(await file.text(), passphrase.value)
  if (text === null) {
    push(t('myData.protected.wrong'), 'warn')
    return
  }
  const parsed = parseSettingsFile(text, DEFAULTS as unknown as Record<string, unknown>)
  if (!parsed) {
    push(t('profile.settingsFile.invalid'), 'warn')
    return
  }
  settings.patch(parsed as Parameters<typeof settings.patch>[0])
  push(t('profile.settingsFile.imported', { n: Object.keys(parsed).length }), 'ok')
}

/** Any protected export, given back as the file it holds. */
const protectedInput = ref<HTMLInputElement | null>(null)
async function openProtected(e: Event) {
  const file = picked(e)
  if (!file) return
  const envelope = parseSealed(await file.text())
  if (!envelope) {
    push(t('myData.protected.invalid'), 'warn')
    return
  }
  const opened = await openSealedFile(envelope, passphrase.value)
  if (!opened) {
    push(t('myData.protected.wrong'), 'warn')
    return
  }
  actions.save(opened)
}
</script>

<template>
  <div class="mine">
    <p class="muted small">{{ t('myData.hint') }}</p>
    <div class="pass">
      <label for="my-data-pass">{{ t('exportHub.passphrase') }}</label>
      <input
        id="my-data-pass"
        v-model="passphrase"
        class="field"
        type="password"
        autocomplete="off"
        aria-describedby="my-data-pass-hint"
        data-testid="my-data-passphrase"
      />
      <p id="my-data-pass-hint" class="muted small">{{ t('myData.passphrase.hint', { n: MIN_PASSWORD_LENGTH }) }}</p>
    </div>

    <div class="block" data-testid="settings-file">
      <h4>{{ t('profile.settingsFile') }}</h4>
      <p class="muted small">{{ t('profile.settingsFile.hint') }}</p>
      <span class="acts">
        <ExportAction
          kind="json"
          small
          direct
          :label="t('profile.settingsFile.export')"
          :build="settingsFile"
          :passphrase="passphrase"
          data-testid="settings-export"
        />
        <button class="btn btn-sm" type="button" data-testid="settings-import" @click="settingsInput?.click()">
          <Icon name="lucide:upload" /> {{ t('profile.settingsFile.import') }}
        </button>
        <input
          ref="settingsInput"
          class="sr-only"
          type="file"
          accept="application/json,.json,.sealed"
          tabindex="-1"
          aria-hidden="true"
          data-testid="settings-import-file"
          @change="importSettings"
        />
      </span>
    </div>

    <div class="block" data-testid="team-section">
      <h4>{{ t('team.share.title') }}</h4>
      <LazyTeamShare :passphrase="passphrase" />
    </div>

    <div class="block" data-testid="my-data-library">
      <h4>{{ t('library.list') }}</h4>
      <span class="acts">
        <button
          class="btn btn-sm"
          type="button"
          :aria-expanded="libraryOpen"
          data-testid="my-data-library-toggle"
          @click="libraryOpen = !libraryOpen"
        >
          <Icon name="lucide:library" /> {{ t(libraryOpen ? 'myData.library.hide' : 'myData.library.show') }}
        </button>
      </span>
      <LazyLibraryList v-if="libraryOpen" />
    </div>

    <!-- The sealed vault file and its last-backup line (change sync-ux, group 4), while sync is not asking for something else. -->
    <SyncFile
      v-if="(vault.step === 'idle' || vault.step === 'ready') && !vault.choice && vault.status !== 'sign-in-again'"
      class="block"
      variant="panel"
    />

    <div class="block">
      <h4>{{ t('myData.protected') }}</h4>
      <p class="muted small">{{ t('myData.protected.hint') }}</p>
      <span class="acts">
        <button
          class="btn btn-sm"
          type="button"
          :disabled="!acceptablePassword(passphrase)"
          data-testid="my-data-protected"
          @click="protectedInput?.click()"
        >
          <Icon name="lucide:file-key" /> {{ t('myData.protected.open') }}
        </button>
        <input
          ref="protectedInput"
          class="sr-only"
          type="file"
          accept=".sealed,application/json"
          tabindex="-1"
          aria-hidden="true"
          data-testid="my-data-protected-file"
          @change="openProtected"
        />
      </span>
    </div>
  </div>
</template>

<style scoped>
.mine,
.block {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--sp-2);
}
.block {
  padding-top: var(--sp-3);
  border-top: 1px solid var(--border);
}
h4 {
  margin: 0;
  font-size: var(--fs-md);
}
.pass {
  display: grid;
  gap: var(--sp-1);
  font-size: var(--fs-sm);
  font-weight: 600;
}
.pass p {
  font-weight: 400;
}
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
</style>
