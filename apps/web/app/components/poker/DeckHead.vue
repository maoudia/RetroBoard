<script setup lang="ts">
import IconButton from '@retroboard/ui/IconButton.vue'
// The head of the deck builder (change poker-deck-studio, S7): the optional name of the deck and the menu with "Import a list".
import { pt } from '~/poker/strings'

defineProps<{ modelValue: string }>()
const emit = defineEmits<{ 'update:modelValue': [name: string]; import: [] }>()
</script>

<template>
  <div class="head">
    <input
      :value="modelValue"
      class="field"
      maxlength="24"
      :aria-label="pt('poker.builder.name')"
      :placeholder="pt('poker.builder.namePlaceholder')"
      data-testid="poker-builder-name"
      @input="emit('update:modelValue', ($event.target as HTMLInputElement).value)"
    />
    <Dropdown menu>
      <template #trigger="{ toggle, open: isOpen }">
        <IconButton
          size="sm"
          :label="pt('poker.builder.menu')"
          :aria-expanded="isOpen"
          data-testid="poker-builder-menu"
          @click="toggle"
        >
          <Icon name="lucide:ellipsis" />
        </IconButton>
      </template>
      <button type="button" role="menuitem" class="item" data-testid="poker-builder-import" @click="emit('import')">
        <Icon name="lucide:clipboard-paste" /> {{ pt('poker.builder.import') }}
      </button>
    </Dropdown>
  </div>
</template>

<style scoped>
.head {
  display: flex;
  gap: var(--sp-2);
  align-items: center;
}
.head .field {
  flex: 1;
  min-width: 0;
}
.item {
  display: flex;
  gap: var(--sp-2);
  align-items: center;
  inline-size: 100%;
  min-block-size: var(--tap);
  padding: 0 var(--sp-3);
  border: 0;
  background: none;
  color: inherit;
  text-align: start;
}
</style>
