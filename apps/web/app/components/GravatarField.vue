<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
import { gravatarHash } from '~/utils/gravatar'

/** The Gravatar opt-in (change profile-avatars-and-team-space, 1.4): off until an email is given; only its hash is kept. */
const { t } = useT()
const settings = useSettingsStore()
const { missing } = useGravatar()
const email = ref('')
const invalid = ref(false)
async function use() {
  const hash = await gravatarHash(email.value)
  invalid.value = !hash
  if (!hash) return
  email.value = ''
  settings.patch({ gravatar: hash })
}
</script>

<template>
  <div class="gravatar" data-testid="gravatar">
    <strong>{{ t('profile.gravatar') }}</strong>
    <small class="muted">{{ t('profile.gravatar.hint') }}</small>
    <div v-if="!settings.s.gravatar" class="row">
      <input
        v-model="email"
        class="field"
        type="email"
        autocomplete="email"
        :aria-label="t('profile.gravatar.email')"
        :placeholder="t('profile.gravatar.email')"
        data-testid="gravatar-email"
        @keydown.enter.prevent="use"
      />
      <Button size="sm" data-testid="gravatar-on" @click="use">
        <Icon name="lucide:image" />{{ t('profile.gravatar.on') }}
      </Button>
    </div>
    <div v-else class="row">
      <span data-testid="gravatar-state">{{
        missing ? t('profile.gravatar.missing') : t('profile.gravatar.active')
      }}</span>
      <Button size="sm" data-testid="gravatar-off" @click="settings.patch({ gravatar: '' })">
        <Icon name="lucide:image-off" />{{ t('profile.gravatar.off') }}
      </Button>
    </div>
    <small v-if="invalid" class="muted" role="alert">{{ t('profile.gravatar.invalid') }}</small>
  </div>
</template>

<style scoped>
.gravatar {
  display: grid;
  gap: var(--sp-1);
}
.row {
  display: flex;
  gap: var(--sp-2);
  align-items: center;
  flex-wrap: wrap;
}
.row .field {
  flex: 1 1 14rem;
  min-width: 0;
}
</style>
