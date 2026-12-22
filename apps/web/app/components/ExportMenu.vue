<script setup lang="ts">
import { menuItem } from '~/utils/menu-items'
const { t } = useT()
const ui = useUiStore()
</script>

<template>
  <button class="icon-btn" type="button" data-testid="btn-export" @click="ui.open('export')">
    <Icon :name="menuItem('export').icon" class="ico" /><span>{{ t(menuItem('export').labelKey) }}</span>
  </button>
</template>
