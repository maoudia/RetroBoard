<script setup lang="ts">
/** The mark of RetroBoard at the left of every bar of the application: the way home (change poker-design-v2, the poker pages share the bar of the board). */
const { t } = useT()
</script>

<template>
  <NuxtLink to="/" class="logo" :aria-label="t('toolbar.home')" data-testid="app-home"
    ><BrandMark :size="40" tile
  /></NuxtLink>
</template>

<style scoped>
.logo {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex: none;
  text-decoration: none;
  transition: transform 0.2s var(--ease);
}
.logo:hover {
  transform: rotate(-8deg) scale(1.08);
}
@media (max-width: 600px) {
  .logo {
    width: 34px;
    height: 34px;
  }
  .logo svg {
    width: 100%;
    height: 100%;
  }
}
</style>
