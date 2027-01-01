<script setup lang="ts">
import '@fontsource-variable/mona-sans/index.css'

/**
 * A page of the brand, not of a board (change maoudia-brand-family): Studio in the visitor's variant and the sky of the brand, whatever
 * theme the season or a board has set. Put it in a page; its class is what the shared material (packages/ui/src/material.css) looks for.
 */
onMounted(useLandingTheme)
</script>

<template>
  <span class="brand-sky" hidden />
</template>
