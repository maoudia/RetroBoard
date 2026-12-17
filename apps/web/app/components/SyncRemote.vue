<script setup lang="ts">
import type { RemoteConnection } from '~/adapters/sync/remote/protocol'
import { signInReturnTo } from '~/utils/sync-status'

/**
 * Other places for the encrypted vault (change user-drive-storage, groups 4 to 9): a private GitHub repository, a WebDAV folder,
 * an S3 bucket, a store of the generic HTTP profile, and, where the deployment registered an app, Dropbox and Google Drive.
 * What is typed here is sealed on this device and sent only to that place.
 */
const { t } = useT()
const vault = useVaultStore()
const route = useRoute()

type Form = 'github' | 'webdav' | 's3' | 'http'
const open = ref(false)
const form = ref<Form | null>(null)
const values = reactive({
  repository: '',
  token: '',
  url: '',
  username: '',
  password: '',
  endpoint: '',
  region: '',
  bucket: '',
  accessKeyId: '',
  secretAccessKey: '',
  header: 'Authorization',
})
onMounted(() => {
  void vault.loadProviders()
})

const FORMS: readonly { id: Form; icon: string }[] = [
  { id: 'webdav', icon: 'lucide:folder-sync' },
  { id: 'github', icon: 'lucide:git-branch' },
  { id: 's3', icon: 'lucide:database' },
  { id: 'http', icon: 'lucide:server' },
]
const FIELDS: Record<Form, readonly { key: keyof typeof values; secret?: boolean; url?: boolean }[]> = {
  github: [{ key: 'repository' }, { key: 'token', secret: true }],
  webdav: [{ key: 'url', url: true }, { key: 'username' }, { key: 'password', secret: true }],
  s3: [
    { key: 'endpoint', url: true },
    { key: 'region' },
    { key: 'bucket' },
    { key: 'accessKeyId' },
    { key: 'secretAccessKey', secret: true },
  ],
  http: [{ key: 'url', url: true }, { key: 'header' }, { key: 'token', secret: true }],
}
const complete = computed(() => !!form.value && FIELDS[form.value].every((f) => values[f.key].trim() !== ''))

function connection(kind: Form): RemoteConnection {
  const v = (k: keyof typeof values) => values[k].trim()
  if (kind === 'github')
    return {
      kind,
      settings: {
        repository: v('repository'),
        token: v('token'),
        ...(vault.remote.githubApi ? { api: vault.remote.githubApi } : {}),
      },
    }
  if (kind === 'webdav')
    return { kind, settings: { url: v('url'), username: v('username'), password: values.password } }
  if (kind === 's3')
    return {
      kind,
      settings: {
        endpoint: v('endpoint'),
        region: v('region'),
        bucket: v('bucket'),
        accessKeyId: v('accessKeyId'),
        secretAccessKey: v('secretAccessKey'),
      },
    }
  return { kind, settings: { url: v('url'), header: v('header'), token: v('token') } }
}
async function connect() {
  if (!form.value || !complete.value || vault.busy) return
  if (await vault.connectRemote(connection(form.value))) values.token = values.password = values.secretAccessKey = ''
}
function pick(next: Form) {
  form.value = form.value === next ? null : next
  vault.error = null
}
</script>

<template>
  <div class="remote" data-testid="sync-remote">
    <button class="more" type="button" :aria-expanded="open" data-testid="sync-remote-toggle" @click="open = !open">
      <Icon :name="open ? 'lucide:chevron-up' : 'lucide:chevron-down'" /> {{ t('sync.remote.more') }}
    </button>
    <template v-if="open">
      <p class="muted small">{{ t('sync.remote.lead') }}</p>
      <div class="row">
        <button
          v-if="vault.remote.dropbox"
          class="btn btn-sm"
          type="button"
          :disabled="vault.busy"
          data-testid="sync-remote-dropbox"
          @click="vault.signInRemote(vault.remote.dropbox, signInReturnTo(route.path))"
        >
          <Icon name="lucide:log-in" /> {{ t('sync.remote.dropbox') }}
        </button>
        <button
          v-if="vault.remote.gdrive"
          class="btn btn-sm"
          type="button"
          :disabled="vault.busy"
          data-testid="sync-remote-gdrive"
          @click="vault.signInRemote(vault.remote.gdrive, signInReturnTo(route.path))"
        >
          <Icon name="lucide:log-in" /> {{ t('sync.remote.gdrive') }}
        </button>
        <button
          v-for="f in FORMS"
          :key="f.id"
          class="btn btn-sm"
          type="button"
          :aria-pressed="form === f.id"
          :data-testid="`sync-remote-${f.id}`"
          @click="pick(f.id)"
        >
          <Icon :name="f.icon" /> {{ t(`sync.remote.${f.id}` as never) }}
        </button>
      </div>
      <form v-if="form" class="fields" :data-testid="`sync-form-${form}`" @submit.prevent="connect">
        <p class="muted small">{{ t(`sync.remote.${form}.hint` as never) }}</p>
        <label v-for="f in FIELDS[form]" :key="`${form}-${f.key}`" class="lbl"
          >{{ t(`sync.field.${f.key}` as never) }}
          <input
            v-model="values[f.key]"
            class="field"
            :type="f.secret ? 'password' : f.url ? 'url' : 'text'"
            autocomplete="off"
            autocapitalize="none"
            :spellcheck="false"
            :data-testid="`sync-field-${f.key}`"
          />
        </label>
        <div>
          <button
            class="btn btn-primary"
            type="submit"
            :disabled="!complete || vault.busy"
            data-testid="sync-remote-connect"
          >
            <Icon name="lucide:plug" /> {{ t('sync.remote.connect') }}
          </button>
        </div>
      </form>
    </template>
  </div>
</template>

<style scoped>
.remote {
  display: grid;
  gap: var(--sp-2);
}
.more {
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: var(--sp-1);
  padding: var(--sp-1) 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2);
}
.fields {
  display: grid;
  gap: var(--sp-2);
}
.small {
  font-size: var(--fs-sm);
  margin: 0;
}
</style>
