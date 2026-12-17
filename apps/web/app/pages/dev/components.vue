<script setup lang="ts">
/**
 * Catalogue of the primitives of packages/ui (change design-system-components). Development and the catalogue build only: the route
 * is removed from the production site (nuxt.config.ts). `?theme=<id>&variant=light|dark` shows it in any theme, which the axe run loops over.
 */
import Badge from '@retroboard/ui/Badge.vue'
import Button from '@retroboard/ui/Button.vue'
import IconButton from '@retroboard/ui/IconButton.vue'
import Menu from '@retroboard/ui/Menu.vue'
import Popover from '@retroboard/ui/Popover.vue'
import Segmented from '@retroboard/ui/Segmented.vue'
import Select from '@retroboard/ui/Select.vue'
import Toggle from '@retroboard/ui/Toggle.vue'
import { getTheme, THEMES, type ThemeVariant } from '@retroboard/themes'

const route = useRoute()
const on = ref(true)
const off = ref(false)
const choice = ref('a')
const options = [
  { value: 'a', label: 'Alpha' },
  { value: 'b', label: 'Beta' },
  { value: 'c', label: 'Gamma' },
]
const pressed = ref(false)
const lang = ref('fr')
const langs = [
  { value: 'fr', label: 'Francais' },
  { value: 'en', label: 'English' },
]
const picked = ref('none')
const actions = [
  { id: 'edit', label: 'Edit' },
  { id: 'archive', label: 'Archive', disabled: true },
  { id: 'delete', label: 'Delete', danger: true },
]

onMounted(() => {
  const theme = getTheme(String(route.query.theme ?? ''))
  const variant: ThemeVariant =
    route.query.variant === 'dark' ? 'dark' : route.query.variant === 'light' ? 'light' : theme.scheme
  applyTheme(theme, variant)
})
</script>

<template>
  <main class="cat" data-testid="ui-catalogue" :data-themes="THEMES.map((t) => t.id).join(',')">
    <h1>Components</h1>
    <section aria-labelledby="c-btn">
      <h2 id="c-btn">Buttons</h2>
      <div class="row">
        <Button variant="primary">Primary</Button>
        <Button>Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Danger</Button>
        <Button disabled>Disabled</Button>
        <IconButton label="Like" :pressed="pressed" @click="pressed = !pressed"
          ><Icon name="lucide:thumbs-up"
        /></IconButton>
      </div>
    </section>
    <section aria-labelledby="c-tgl">
      <h2 id="c-tgl">Toggles</h2>
      <div class="col">
        <Toggle v-model="on" label="Secret voting" hint="Hide the totals until the reveal" />
        <Toggle v-model="off" label="Auto-publish" />
        <Toggle :model-value="false" label="Unavailable" disabled />
      </div>
    </section>
    <section aria-labelledby="c-seg">
      <h2 id="c-seg">Segmented</h2>
      <Segmented v-model="choice" label="Choice" :options="options" />
    </section>
    <section aria-labelledby="c-sel">
      <h2 id="c-sel">Select, menu, popover</h2>
      <div class="row">
        <Select v-model="lang" label="Language" :options="langs" />
        <Menu label="Note actions" :items="actions" @select="picked = $event"><Button>Actions</Button></Menu>
        <Popover label="About"
          ><template #trigger><Button variant="ghost">About</Button></template
          >A short explanation in a floating panel.</Popover
        >
        <Badge data-testid="picked">{{ picked }}</Badge>
      </div>
    </section>
    <section aria-labelledby="c-badge">
      <h2 id="c-badge">Badges</h2>
      <div class="row">
        <Badge>Neutral</Badge><Badge tone="accent">Accent</Badge><Badge tone="success">Success</Badge
        ><Badge tone="danger">Danger</Badge>
      </div>
    </section>
  </main>
</template>

<style scoped>
.cat {
  max-width: 40rem;
  margin: 0 auto;
  padding: var(--sp-5) var(--sp-4);
  display: grid;
  gap: var(--sp-5);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-3);
  align-items: center;
}
.col {
  display: grid;
  gap: var(--sp-3);
}
h2 {
  font-size: var(--fs-lg);
  margin: 0 0 var(--sp-3);
}
</style>
