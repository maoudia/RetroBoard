<script setup lang="ts">
const { t } = useT()
const identity = useIdentityStore()
const settings = useSettingsStore()
const ui = useUiStore()
// The hue is a device setting: bound once mounted, so the prerendered markup carries no style attribute (CSP).
const mounted = ref(false)
onMounted(() => {
  mounted.value = true
})
const face = computed(() =>
  faceOf(identity.name, mounted.value ? settings.s.avatarHue : 210, mounted.value ? settings.s.persona : ''),
)
const { src: picture } = useGravatar()
const hue = computed(() => (mounted.value ? { style: { '--h': settings.s.avatarHue } } : {}))
</script>

<template>
  <button
    class="avatar"
    type="button"
    :aria-label="t('profile.button')"
    data-testid="btn-profile"
    v-bind="hue"
    @click="ui.open('profile')"
  >
    <img v-if="mounted && picture" class="pic" :src="picture" alt="" data-testid="avatar-picture" />
    <Icon v-else-if="face.kind === 'icon'" :name="face.icon" aria-hidden="true" />
    <span v-else>{{ face.text }}</span>
  </button>
</template>

<style scoped>
.avatar {
  --h: 210;
  display: grid;
  place-items: center;
  width: 38px;
  height: 38px;
  min-width: 38px;
  flex: none;
  aspect-ratio: 1;
  padding: 0;
  border-radius: 50%;
  border: 2px solid color-mix(in oklab, currentColor 14%, transparent);
  background: hsl(var(--h) 75% 78%);
  color: #1b1b1b;
  font-weight: 800;
  cursor: pointer;
  transition: transform 0.2s var(--ease, ease);
}
.pic {
  width: 100%;
  height: 100%;
  border-radius: 50%;
  object-fit: cover;
}
.avatar:hover {
  transform: scale(1.08);
}
</style>
