<script setup lang="ts">
// The passcode prompt of a protected poker room (change scrum-poker, task 2.2). The passcode stays in this browser: it only unlocks the key.
import { pt } from '~/poker/strings'

defineProps<{ open: boolean; wrong: boolean }>()
const emit = defineEmits<{ submit: [passcode: string] }>()
const value = ref('')
function submit() { if (value.value) emit('submit', value.value) }
</script>

<template>
  <BaseDialog :open="open" :title="pt('poker.passcode.title')" width="400px" :closable="false">
    <form id="poker-lock-form" class="form" @submit.prevent="submit">
      <p class="hint">{{ pt('poker.passcode.intro') }}</p>
      <input v-model="value" class="field" type="password" autocomplete="off" autofocus required :aria-label="pt('poker.passcode.label')" :aria-invalid="wrong" aria-describedby="poker-lock-error" data-testid="poker-passcode-input">
      <p v-if="wrong" id="poker-lock-error" class="error" role="alert" data-testid="poker-passcode-wrong">{{ pt('poker.passcode.wrong') }}</p>
    </form>
    <template #footer>
      <button class="btn btn-primary" type="submit" form="poker-lock-form" data-testid="poker-passcode-submit">{{ pt('poker.passcode.submit') }} <Icon name="lucide:lock-open" /></button>
    </template>
  </BaseDialog>
</template>

<style scoped>
.form { display: grid; gap: var(--sp-2); }
.hint { margin: 0; font-size: var(--fs-sm); color: var(--muted); }
.error { margin: 0; color: var(--danger); font-weight: 600; }
</style>
