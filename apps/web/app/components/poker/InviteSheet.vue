<script setup lang="ts">
// The invite sheet of a poker room (change poker-design-v2, K5): the QR code of the participant link, a filled Copy link that copies without
// showing the address, Share where the browser has a share sheet, and one muted line. The room page never prints its link.
import { pt } from '~/poker/strings'

const props = defineProps<{ open: boolean; url: string; passcode?: string | null }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()

// Join by short code (change short-links-and-join, task 2.1): the same side room and the same safety number as a board; whoever is in the room may show a code.
const host = useJoinHostStore()
const minutesLeft = computed(() => Math.max(1, Math.ceil((host.expiresAt - Date.now()) / 60_000)))
const copied = ref(false)
const canShare = ref(false)
onMounted(() => { canShare.value = typeof navigator.share === 'function' })
watch(() => props.open, (open) => { if (open) copied.value = false })

async function copy() {
  try { await navigator.clipboard.writeText(props.url); copied.value = true } catch { copied.value = false }
}
const codeCopied = ref(false)
async function copyPasscode() {
  try { await navigator.clipboard.writeText(props.passcode ?? ''); codeCopied.value = true } catch { codeCopied.value = false }
}
async function share() {
  try { await navigator.share({ title: pt('poker.pageTitle'), url: props.url }) } catch { /* closed without sharing */ }
}
</script>

<template>
  <BaseDialog :open="open" :title="pt('poker.invite')" width="360px" @update:open="emit('update:open', $event)">
    <div class="qr"><QrCode :value="url" :label="pt('poker.invite.qrLabel')" :size="200" /></div>
    <div class="actions">
      <button type="button" class="btn btn-primary" data-testid="poker-copy" @click="copy"><Icon name="lucide:copy" /> {{ pt(copied ? 'poker.invite.copied' : 'poker.invite.copy') }}</button>
      <button v-if="passcode" type="button" class="btn" data-testid="poker-copy-passcode" @click="copyPasscode"><Icon name="lucide:key-round" /> {{ pt(codeCopied ? 'poker.passcode.copied' : 'poker.passcode.copy') }}</button>
      <button v-if="canShare" type="button" class="btn" data-testid="poker-share" @click="share"><Icon name="lucide:share-2" /> {{ pt('poker.invite.share') }}</button>
    </div>
    <p class="hint">{{ pt('poker.invite.hint') }}</p>
    <section class="code" data-testid="poker-code-block">
      <button v-if="!host.code" type="button" class="btn" data-testid="poker-code-show" @click="host.start(() => url)"><Icon name="lucide:hash" /> {{ pt('poker.code.show') }}</button>
      <template v-else>
        <p class="hint">{{ pt('poker.code.hint') }}</p>
        <strong class="value" data-testid="poker-code-value">{{ host.code }}</strong>
        <p class="hint">{{ pt('poker.code.expires', { n: minutesLeft }) }}</p>
        <p v-if="host.imitation" class="hint" role="alert" data-testid="poker-code-imitation">{{ pt('poker.code.imitation') }}</p>
        <ul v-if="host.knocks.length" class="knocks" data-testid="poker-knocks">
          <li v-for="k in host.knocks" :key="k.n" data-testid="poker-knock">
            <span>{{ pt('poker.code.knock', { name: k.name || '?' }) }} <strong data-testid="poker-knock-number">{{ k.number }}</strong></span>
            <small class="hint">{{ pt('poker.code.check') }}</small>
            <span class="row">
              <button type="button" class="btn btn-sm btn-primary" data-testid="poker-knock-admit" @click="host.admit(k)"><Icon name="lucide:user-check" /> {{ pt('poker.code.letIn') }}</button>
              <button type="button" class="btn btn-sm" data-testid="poker-knock-refuse" @click="host.refuse(k)"><Icon name="lucide:user-x" /> {{ pt('poker.code.refuse') }}</button>
            </span>
          </li>
        </ul>
        <button type="button" class="btn btn-sm" data-testid="poker-code-stop" @click="host.stop()"><Icon name="lucide:x" /> {{ pt('poker.code.stop') }}</button>
      </template>
    </section>
  </BaseDialog>
</template>

<style scoped>
.qr { display: grid; justify-items: center; }
.actions { display: grid; gap: var(--sp-2); }
.actions .btn { min-block-size: 48px; }
.code { display: grid; gap: var(--sp-2); justify-items: center; }
.value { font-size: var(--fs-2xl); letter-spacing: .12em; font-weight: 800; }
.knocks { display: grid; gap: var(--sp-2); width: 100%; margin: 0; padding: 0; list-style: none; }
.knocks li { display: grid; gap: var(--sp-1); padding: var(--sp-2); border: 1px solid var(--border); border-radius: var(--r-card); }
.row { display: flex; gap: var(--sp-2); }
.hint { margin: 0; font-size: var(--fs-sm); color: var(--muted); text-align: center; }
</style>
