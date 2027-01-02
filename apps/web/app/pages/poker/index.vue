<script setup lang="ts">
import Button from '@retroboard/ui/Button.vue'
// Scrum Poker, the public page and the one-press shortcut (change poker-in-retroboard, S3): "Create the room" opens a room with the default deck and this device's
// theme, no form. The deck, the theme, the passcode and the rest are chosen on the creation page (`/new?kind=poker`) or later in the room's Options.
import PokerStep from '~/components/poker/PokerStep.vue'
import { openNewRoom } from '~/poker/new-room'
import { pt } from '~/poker/strings'

// Kept out of every index whatever the switch says, as before the launch: the public content of the page is task 7.1 of the change.
useHead({ title: computed(() => pt('poker.pageTitle')), meta: [{ name: 'robots', content: 'noindex, nofollow' }] })
// The avatar of the bar is the profile of this browser, as on every page.
onMounted(() => useIdentityStore().load())
const theme = useThemeStore()

function start() {
  openNewRoom(theme.themeId)
}
</script>

<template>
  <main id="main" class="poker-public" data-testid="poker-public">
    <BrandSky />
    <PokerStep @submit="start">
      <h1>{{ pt('poker.start.title') }} <BetaTag /></h1>
      <p class="lead">{{ pt('poker.start.lead') }}</p>
      <p class="private">{{ pt('poker.start.private') }}</p>
      <NuxtLink class="btn btn-start" :to="{ path: '/new', query: { kind: 'poker' } }" data-testid="poker-options"
        ><Icon name="lucide:sliders-horizontal" /> {{ pt('poker.start.options') }}</NuxtLink
      >
      <template #foot>
        <Button variant="primary" type="submit" class="primary" data-testid="poker-start-action">
          <Icon name="lucide:play" /> {{ pt('poker.start.action') }}
        </Button>
      </template>
    </PokerStep>
  </main>
</template>

<style scoped>
h1 {
  margin: 0;
  font-size: var(--fs-3xl);
  line-height: 1.1;
}
.lead {
  margin: 0;
  font-size: var(--fs-lg);
}
.private {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--muted);
}
</style>
