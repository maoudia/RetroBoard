<script setup lang="ts">
import Segmented from '@retroboard/ui/Segmented.vue'
import { segOptions } from '~/utils/segments'
import Button from '@retroboard/ui/Button.vue'
import '@fontsource-variable/inter/index.css'
import { POST_QUANTUM_SHIPPED } from '@retroboard/crypto'
import { THEMES } from '@retroboard/themes'
import { inviteFromHash } from '~/utils/invite'
import { LANDING_KIND_KEY } from '~/utils/new-target'
import { normalizeJoinCode } from '~/utils/join-code'
const { t, locale } = useT()
/** The source repository: RetroBoard is built in public, every user may read it. */
const REPO = 'https://github.com/maoudia/retroboard'
/** The post-quantum claim is rendered only by a build that ships the suite (the claims register, docs/security/post-quantum.md). */
const pq = POST_QUANTUM_SHIPPED
const securityHref = computed(() => (locale.value === 'en' ? '/en/security' : '/security'))
const pokerAboutHref = computed(() => (locale.value === 'en' ? '/en/scrum-poker' : '/scrum-poker'))
const guideHref = computed(() => `/guide/${locale.value}/`)
const whatsNewHref = computed(() => (locale.value === 'en' ? '/en/whats-new' : '/whats-new'))

useHead({
  title: computed(() => t('landing.title')),
  // The Studio page colour (packages/themes), light and dark.
  meta: [
    { name: 'theme-color', content: '#f5f5f7', media: '(prefers-color-scheme: light)' },
    { name: 'theme-color', content: '#111113', media: '(prefers-color-scheme: dark)' },
  ],
})
useShareText(() => t('landing.title'))
const router = useRouter()
/** A team link (#team=...) opens its join dialog; the component is loaded only then. */
const joiningTeam = ref(false)
/** The prerendered page hydrates on `/` and Nuxt puts the fragment back only after hydration: follow the route's hash instead of reading it at mount. */
const route = useRoute()
watch(
  () => route.hash,
  (hash) => {
    if (hash.startsWith('#team=')) joiningTeam.value = true
  },
  { immediate: true },
)
const recents = useRecentsStore()
useSetupAgentTools()
/** The cards below the fold: a key of the dictionary and an icon each (the text is `landing.<group>.<key>.h` and `.p`). */
const features = computed(
  () =>
    [
      ['live', 'lucide:users'],
      ['private', 'lucide:lock'],
      ['group', 'lucide:layers'],
      ['timer', 'lucide:timer'],
      ['suggest', 'lucide:lightbulb'],
      ['agenda', 'rb:agenda-ring'],
      ['podium', 'rb:vote-ticket'],
      ...(cursorsEnabled() ? [['cursors', 'lucide:users']] : []),
      ['export', 'rb:export'],
    ] as const,
)
const pqCards = [
  ['kem', 'lucide:key-round'],
  ['key', 'lucide:lock-keyhole'],
  ['relay', 'lucide:eye-off'],
  ['limits', 'lucide:book-open'],
] as const
const agentCards = [
  ['webmcp', 'rb:agent'],
  ['mcp', 'lucide:plug'],
  ['export', 'lucide:file-json'],
] as const
const privacyItems = [
  ['noaccount', 'lucide:user-round'],
  ['ephemeral', 'lucide:timer'],
  ['notrack', 'lucide:lock'],
  ['local', 'lucide:eye-off'],
] as const
const openCards = [
  ['license', 'lucide:key-round'],
  ['self', 'lucide:server'],
  ['commercial', 'lucide:users'],
  ['notrack', 'lucide:eye-off'],
] as const
const tab = ref<'pro' | 'fun'>('pro')
const themes = computed(() => THEMES.filter((t) => t.group === tab.value))
const scrolled = ref(false)
/** The brand page: Studio in the visitor's light or dark, whatever board theme is set (change landing-redesign). */
onMounted(useLandingTheme)

/** Join by pasting the board link (change join-by-link): only the part after the # is used, and it never leaves the browser. */
const joinText = ref('')
const joinError = ref(false)
const byCode = useJoinByCode()
const identity = useIdentityStore()
async function join() {
  const raw = joinText.value.trim()
  // A short code (RB-7KQ2M9) knocks on the board: someone who has it lets you in (change short-links-and-join).
  if (!raw.includes('#') && normalizeJoinCode(raw)) {
    joinError.value = false
    identity.load()
    const link = await byCode.join(raw, identity.name)
    if (link) {
      const at = link.indexOf('#')
      void router.push({ path: link.startsWith('/poker/room') ? '/poker/room' : '/boards', hash: link.slice(at) })
    }
    return
  }
  const at = raw.indexOf('#')
  const hash = at >= 0 ? raw.slice(at) : ''
  if (!hash || !inviteFromHash(hash)) {
    joinError.value = true
    return
  }
  joinError.value = false
  // A pasted Scrum Poker room link goes straight to the poker room page; any other link is a board's.
  void router.push({ path: /\/poker\/room#/.test(raw) ? '/poker/room' : '/boards', hash })
}

/** A QR code read by the camera: same path as a pasted link. */
function openScanned(hash: string) {
  joinError.value = false
  void router.push({ path: '/boards', hash })
}

// "Try solo" opens the regular creation flow with solo preselected (change solo-parity-and-dedup).
function solo() {
  void router.push({ path: '/new', query: { solo: '1' } })
}

/** Retro (the prerendered default) or Estimation; the stored choice is read once mounted, so the prerendered markup never changes. */
const KIND_KEY = LANDING_KIND_KEY
const kind = ref<'retro' | 'poker'>('retro')
function pickKind(next: 'retro' | 'poker') {
  kind.value = next
  try {
    localStorage.setItem(KIND_KEY, next)
  } catch {
    /* the choice lasts for this visit only */
  }
}

onMounted(() => {
  try {
    if (localStorage.getItem(KIND_KEY) === 'poker') kind.value = 'poker'
  } catch {
    /* private mode: Retro */
  }
  const onScroll = () => {
    scrolled.value = window.scrollY > 12
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  onScroll()
  onBeforeUnmount(() => window.removeEventListener('scroll', onScroll))
  // What is on screen plays its entrance from the stylesheet (the prerendered hero needs no script for it); the
  // blocks below the fold wait for the scroll.
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const fold = window.innerHeight
  const below = [...document.querySelectorAll<HTMLElement>('.lp [data-reveal]')].filter(
    (e) => e.getBoundingClientRect().top >= fold,
  )
  const io = new IntersectionObserver(
    (entries) => {
      for (const en of entries)
        if (en.isIntersecting) {
          en.target.classList.add('in')
          io.unobserve(en.target)
        }
    },
    { threshold: 0.15, rootMargin: '0px 0px -6% 0px' },
  )
  for (const e of below) {
    e.classList.add('wait')
    io.observe(e)
  }
  onBeforeUnmount(() => io.disconnect())
})
</script>

<template>
  <div class="lp">
    <header class="nav" :class="{ scrolled }">
      <div class="nav-in">
        <NuxtLink to="/" class="brand" aria-label="RetroBoard"
          ><span class="mark"><BrandMark :size="20" /></span><span class="name">{{ t('brand.name') }}</span></NuxtLink
        >
        <nav class="links" :aria-label="t('landing.nav.label')">
          <a href="#features">{{ t('landing.nav.features') }}</a><a href="#themes">{{ t('landing.nav.themes') }}</a
          ><a href="#how">{{ t('landing.nav.how') }}</a
          ><a href="#privacy">{{ t('landing.nav.privacy') }}</a
          ><a href="#open">{{ t('landing.nav.open') }}</a>
        </nav>
        <div class="right">
          <LocaleSwitch />
          <ProfileButton />
          <NuxtLink
            to="/new"
            class="btn btn-primary btn-sm cta"
            :aria-label="t('landing.nav.createLabel')"
            data-testid="nav-create"
            ><Icon name="lucide:plus" /> {{ t('landing.nav.create') }}</NuxtLink
          >
        </div>
      </div>
    </header>

    <LazyTeamJoin v-if="joiningTeam" />
    <main id="main">
      <section class="hero">
        <div class="copy">
          <span class="eyebrow" data-reveal><Icon name="lucide:sparkles" /> {{ t('landing.eyebrow') }}</span>
          <h1 data-reveal data-d="1" data-testid="hero-title">
            {{ t('landing.hero.a') }}<br />{{ t('landing.hero.b') }}
          </h1>
          <p class="sub" data-reveal data-d="2">{{ t('landing.sub') }}</p>
          <ul class="facts" data-reveal data-d="2" data-testid="hero-facts">
            <li><Icon name="lucide:user-round" /> {{ t('landing.p.noaccount.h') }}</li>
            <li><Icon name="lucide:lock-keyhole" /> {{ t('landing.fact.e2e') }}</li>
            <li><Icon name="lucide:server" /> {{ t('landing.fact.nostore') }}</li>
            <li v-if="pq">
              <a class="pq-badge" :href="securityHref" data-testid="hero-pq-badge"
                ><Icon name="lucide:atom" /> {{ t('landing.pq.badge') }}</a
              >
            </li>
          </ul>
          <div class="actions" data-reveal data-d="3">
            <Segmented
              class="kind"
              :label="t('landing.kind.label')"
              :model-value="kind"
              :options="
                segOptions(
                  ['retro', 'poker'] as const,
                  (k) => t(`landing.kind.${k}`),
                  (k) => `kind-${k}`,
                )
              "
              data-testid="landing-kind"
              @update:model-value="pickKind($event)"
            >
              <template #default="{ option }">
                {{ option.label }} <BetaTag v-if="option.value === 'poker' && kind === 'poker'" />
              </template>
            </Segmented>
            <NuxtLink
              :to="kind === 'poker' ? { path: '/new', query: { kind: 'poker' } } : '/new'"
              class="btn btn-primary cta big"
              data-testid="hero-create"
              ><Icon name="lucide:plus" />
              {{ t(kind === 'poker' ? 'landing.createPoker' : 'landing.create') }}</NuxtLink
            >
            <Button variant="ghost" v-if="kind === 'retro'" class="cta" data-testid="solo" @click="solo">
              <Icon name="lucide:user-round" /> {{ t('landing.trySolo') }}
            </Button>
          </div>
          <form class="join" data-reveal data-d="4" data-testid="join-form" @submit.prevent="join">
            <label class="lead-in" for="join-input">{{ t('landing.join.lead') }}</label>
            <div class="row">
              <input
                id="join-input"
                v-model="joinText"
                type="text"
                inputmode="url"
                autocomplete="off"
                spellcheck="false"
                :placeholder="t('landing.join.placeholder')"
                :aria-invalid="joinError"
                :aria-describedby="joinError ? 'join-error' : undefined"
                data-testid="join-input"
                @input="joinError = false"
              />
              <Button type="submit" data-testid="join-go">
                <Icon name="lucide:log-in" /> {{ t('landing.join.go') }}
              </Button>
              <JoinScanner button-class="btn" @found="openScanned" />
            </div>
            <p
              v-if="byCode.state.value !== 'idle'"
              class="join-code-state"
              role="status"
              data-testid="join-code-state"
              :data-state="byCode.state.value"
            >
              <template v-if="byCode.state.value === 'connecting' || byCode.state.value === 'waiting'"
                >{{ t('landing.join.waiting') }}
                <strong class="mono" data-testid="join-number">{{ byCode.number.value }}</strong>
                <button type="button" class="link" data-testid="join-cancel" @click="byCode.cancel()">
                  {{ t('landing.join.cancel') }}
                </button></template
              >
              <template v-else>{{ t(`landing.join.${byCode.state.value}` as never) }}</template>
            </p>
            <p v-if="joinError" id="join-error" class="join-error" role="alert" data-testid="join-error">
              {{ t('landing.join.invalid') }}
            </p>
          </form>
          <a class="guide-link" :href="guideHref" data-reveal data-d="4" data-testid="landing-guide"
            ><Icon name="lucide:book-open" /> {{ t('landing.guide') }} <Icon name="lucide:arrow-right"
          /></a>
        </div>
        <div class="stage" data-reveal data-d="2"><LandingHeroMock /></div>
        <section
          v-if="recents.items.length"
          class="mine card"
          data-reveal
          data-d="4"
          data-testid="landing-recents"
          :aria-label="t('landing.recents')"
        >
          <h2>
            {{ t('landing.recents') }} <span class="muted n">{{ t('profile.recents.where') }}</span>
          </h2>
          <TeamSwitcher />
          <RecentBoards :limit="4" testid="landing-recents-list" />
        </section>
      </section>

      <section id="features" class="sec">
        <h2 data-reveal>
          {{ t('landing.features.h') }} <span class="dim">{{ t('landing.features.dim') }}</span>
        </h2>
        <div class="grid">
          <article v-for="([k, icon], i) in features" :key="k" class="card" data-reveal :data-d="i % 3">
            <span class="ico"><Icon :name="icon" /></span>
            <h3>{{ t(`landing.f.${k}.h` as never) }}</h3>
            <p>{{ t(`landing.f.${k}.p` as never) }}</p>
          </article>
        </div>
      </section>

      <section v-if="pq" id="quantum" class="sec" data-testid="landing-pq">
        <h2 data-reveal>{{ t('landing.pq.h') }}</h2>
        <p class="lead" data-reveal data-d="1">{{ t('landing.pq.lead') }}</p>
        <ul class="grid">
          <li v-for="([k, icon], i) in pqCards" :key="k" class="card" data-reveal :data-d="i">
            <span class="ico"><Icon :name="icon" /></span>
            <h3>{{ t(`landing.pq.${k}.h` as never) }}</h3>
            <p>{{ t(`landing.pq.${k}.p` as never) }}</p>
          </li>
        </ul>
        <p class="more" data-reveal>
          <a :href="securityHref" data-testid="pq-more"
            >{{ t('landing.pq.more') }} <Icon name="lucide:arrow-right"
          /></a>
        </p>
      </section>

      <section id="agents" class="sec" data-testid="landing-agents">
        <h2 data-reveal>{{ t('landing.agents.h') }}</h2>
        <ul class="grid">
          <li v-for="([k, icon], i) in agentCards" :key="k" class="card" data-reveal :data-d="i">
            <span class="ico"><Icon :name="icon" /></span>
            <h3>{{ t(`landing.agents.${k}.h` as never) }}</h3>
            <p>{{ t(`landing.agents.${k}.p` as never) }}</p>
          </li>
        </ul>
      </section>

      <section id="themes" class="sec alt">
        <h2 data-reveal>{{ t('landing.themes.h') }}</h2>
        <p class="lead" data-reveal data-d="1">{{ t('landing.themes.lead') }}</p>
        <div class="tabs" data-reveal data-d="2" role="tablist">
          <button type="button" role="tab" :aria-selected="tab === 'pro'" data-testid="lp-tab-pro" @click="tab = 'pro'">
            {{ t('landing.themes.pro') }}
          </button>
          <button type="button" role="tab" :aria-selected="tab === 'fun'" data-testid="lp-tab-fun" @click="tab = 'fun'">
            {{ t('landing.themes.fun') }}
          </button>
        </div>
        <TransitionGroup name="tc" tag="div" class="theme-grid">
          <LandingThemeCard v-for="th in themes" :key="th.id" :theme="th" />
        </TransitionGroup>
      </section>

      <section id="how" class="sec">
        <h2 data-reveal>{{ t('landing.how.h') }}</h2>
        <LazyLandingWalkthrough hydrate-on-visible />
        <ol class="steps">
          <li v-for="n in 3" :key="n" data-reveal :data-d="n - 1">
            <span class="n">{{ n }}</span>
            <h3>{{ t(`landing.how.${n}.h` as never) }}</h3>
            <p>{{ t(`landing.how.${n}.p` as never) }}</p>
          </li>
        </ol>
      </section>

      <section id="privacy" class="sec band">
        <h2 data-reveal>{{ t('landing.privacy.h') }}</h2>
        <ul class="privacy">
          <li v-for="([k, icon], i) in privacyItems" :key="k" data-reveal :data-d="i">
            <span class="ico"><Icon :name="icon" /></span><strong>{{ t(`landing.p.${k}.h` as never) }}</strong
            ><span class="desc">{{ t(`landing.p.${k}.p` as never) }}</span>
          </li>
        </ul>
      </section>

      <section id="open" class="sec" data-testid="landing-open">
        <h2 data-reveal>{{ t('landing.open.h') }}</h2>
        <p class="lead" data-reveal data-d="1">{{ t('landing.open.lead') }}</p>
        <ul class="grid">
          <li v-for="([k, icon], i) in openCards" :key="k" class="card" data-reveal :data-d="i">
            <span class="ico"><Icon :name="icon" /></span>
            <h3>{{ t(`landing.open.${k}.h` as never) }}</h3>
            <p>{{ t(`landing.open.${k}.p` as never) }}</p>
          </li>
        </ul>
        <p class="open-links" data-reveal>
          <a :href="REPO" rel="noopener" target="_blank" data-testid="open-repo"
            ><Icon name="lucide:book-open" /> {{ t('landing.open.repo') }}</a
          >
          <a :href="`${REPO}/blob/main/LICENSE`" rel="noopener" target="_blank" data-testid="open-license">{{
            t('landing.open.licenseLink')
          }}</a>
          <a
            :href="`${REPO}/blob/main/docs/self-hosting.md`"
            rel="noopener"
            target="_blank"
            data-testid="open-self-host"
            >{{ t('landing.open.selfLink') }}</a
          >
          <a href="https://www.maoudia.com" rel="noopener" target="_blank" data-testid="open-commercial">{{
            t('landing.open.commercialLink')
          }}</a>
        </p>
      </section>

      <section class="community" data-reveal data-testid="landing-community">
        <h2>{{ t('feedback.title') }}</h2>
        <FeedbackLinks />
      </section>

      <section class="final" data-reveal>
        <h2>{{ t('landing.final') }}</h2>
        <NuxtLink to="/new" class="btn btn-primary cta big"
          ><Icon name="lucide:plus" /> {{ t('landing.create') }}</NuxtLink
        >
      </section>
    </main>

    <footer class="foot">
      <span>{{ t('landing.footer') }}</span>
      <a :href="guideHref" data-testid="link-guide">{{ t('guide.open') }}</a>
      <a :href="whatsNewHref" data-testid="link-whats-new">{{ t('landing.whatsNew') }}</a>
      <a :href="securityHref" data-testid="link-security">{{ t('security.nav') }}</a>
      <a :href="pokerAboutHref" data-testid="link-poker-about">{{ t('landing.kind.poker') }}</a>
      <NuxtLink to="/check" data-testid="link-check">{{ t('landing.check') }}</NuxtLink>
      <a href="https://github.com/maoudia/retroboard" rel="noopener" target="_blank">GitHub</a>
      <a
        href="https://github.com/maoudia/retroboard/issues/new/choose"
        rel="noopener"
        target="_blank"
        data-testid="link-feedback"
        >{{ t('feedback.bug') }}</a
      >
      <LegalLinks />
    </footer>
  </div>
</template>

<style>
/* The page takes its colours from the theme tokens. Before the theme is written on <html> (the prerendered HTML, before any
   script), Studio stands in for it in the device's variant, so the first paint is neither the dark fallback nor a flash.
   rgb() on purpose: these are the Studio values of packages/themes, not new colours. */
html:has(.lp) {
  scroll-behavior: smooth;
  color-scheme: light dark;
}
html:has(.lp):not([data-theme]) {
  --bg: rgb(245 245 247);
  --bg2: rgb(236 236 240);
  --surface: rgb(255 255 255);
  --surface2: rgb(245 245 247);
  --border: rgb(217 217 222);
  --text: rgb(29 29 31);
  --muted: rgb(99 99 102);
  --accent: rgb(0 102 204);
  --accent-ink: rgb(255 255 255);
  --f-body: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter Variable', system-ui, sans-serif;
}
@media (prefers-color-scheme: dark) {
  html:has(.lp):not([data-theme]) {
    --bg: rgb(17 17 19);
    --bg2: rgb(26 26 30);
    --surface: rgb(28 28 31);
    --surface2: rgb(38 38 42);
    --border: rgb(58 58 64);
    --text: rgb(242 242 244);
    --muted: rgb(161 161 168);
    --accent: rgb(77 163 255);
    --accent-ink: rgb(6 17 31);
  }
}
body:has(.lp) {
  background: var(--bg);
  color: var(--text);
}
</style>

<style scoped>
.lp {
  --wrap: 72rem;
  --gutter: clamp(1.25rem, 4vw, 2.5rem);
  position: relative;
  color: var(--text);
  font-family: var(--f-body);
  -webkit-font-smoothing: antialiased;
  overflow-x: clip;
}
.lp h1,
.lp h2,
.lp h3 {
  font-family: inherit;
}
.mono {
  font-family: var(--f-mono);
}

/* Entrance. Nothing above the fold fades in: the prerendered hero is painted (and counts as the largest contentful paint) the moment
   the stylesheet arrives, so it only rises into place. Once mounted, the blocks below the fold wait (.wait) and appear when
   scrolled into view (.in). The stagger comes from data-d (no style attribute: strict CSP). Reduced motion: none of it. */
@media (prefers-reduced-motion: no-preference) {
  [data-reveal] {
    animation: rise 0.6s var(--ease, ease-out) var(--d, 0ms) both;
  }
  [data-reveal].wait {
    animation: none;
    opacity: 0;
    transform: translateY(16px);
  }
  [data-reveal].wait.in {
    opacity: 1;
    transform: none;
    transition:
      opacity 0.7s var(--ease, ease-out) var(--d, 0ms),
      transform 0.7s var(--ease, ease-out) var(--d, 0ms);
  }
  @keyframes rise {
    from {
      transform: translateY(12px);
    }
  }
}
[data-d='1'] {
  --d: 80ms;
}
[data-d='2'] {
  --d: 160ms;
}
[data-d='3'] {
  --d: 240ms;
}
[data-d='4'] {
  --d: 320ms;
}

/* Navigation. Always backed: links keep their contrast whatever section scrolls under it. */
.nav {
  position: sticky;
  top: 0;
  z-index: var(--z-bar, 30);
  background: color-mix(in oklab, var(--bg) 92%, transparent);
  transition: box-shadow var(--dur-base);
}
.nav.scrolled {
  backdrop-filter: saturate(180%) blur(16px);
  -webkit-backdrop-filter: saturate(180%) blur(16px);
  box-shadow: 0 1px 0 var(--border);
}
.nav-in {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  max-width: var(--wrap);
  min-height: 56px;
  margin: 0 auto;
  padding: 0 var(--sp-4);
}
.brand {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--tap-min, 24px);
  color: var(--text);
  font-size: var(--fs-md);
  font-weight: var(--fw-bold);
  letter-spacing: -0.02em;
  text-decoration: none;
}
.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.mark {
  flex: none;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--r-sm);
  background: var(--accent);
  color: var(--accent-ink);
}
.links {
  display: none;
  gap: var(--sp-5);
}
.links a {
  display: inline-flex;
  align-items: center;
  min-block-size: var(--tap-min, 24px);
  color: var(--muted);
  font-size: var(--fs-sm);
  text-decoration: none;
}
.links a:hover {
  color: var(--text);
}
.right {
  display: flex;
  align-items: center;
  gap: var(--sp-2);
  --loc-ink: var(--muted);
  --loc-ink-on: var(--text);
  --loc-on: var(--surface);
}
.cta {
  text-decoration: none;
  box-shadow: none;
}
.cta.big {
  min-block-size: 52px;
  padding-inline: var(--sp-5);
  font-size: var(--fs-md);
}

/* Hero: the copy and its one action, then the product. */
.hero {
  display: grid;
  gap: var(--sp-6);
  max-width: var(--wrap);
  margin: 0 auto;
  padding: clamp(1.25rem, 4vw, 3.5rem) var(--gutter) clamp(2.5rem, 6vw, 5rem);
}
.copy {
  display: grid;
  align-content: center;
  justify-items: start;
  gap: var(--sp-4);
  min-width: 0;
}
.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  color: var(--muted);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
}
.hero h1 {
  margin: 0;
  font-size: clamp(2.25rem, 1.2rem + 3.4vw, 3.75rem);
  font-weight: 780;
  line-height: 1.04;
  letter-spacing: -0.035em;
  text-wrap: balance;
}
.sub {
  max-width: 34rem;
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-lg);
  line-height: 1.5;
}
.facts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-4);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
}
.facts li,
.pq-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--tap-min, 24px);
}
.facts :deep(svg),
.facts :deep(.iconify) {
  color: var(--accent);
}
.pq-badge {
  color: var(--text);
  text-decoration: none;
}
.pq-badge:hover {
  color: var(--accent);
}
.actions {
  display: grid;
  gap: var(--sp-3);
  width: 100%;
  margin-top: var(--sp-2);
}
.kind :deep(button) {
  min-block-size: var(--tap, 44px);
}
.pick-seg.kind {
  width: 100%;
}
.join {
  display: grid;
  gap: var(--sp-2);
  width: 100%;
  max-width: 34rem;
  margin-top: var(--sp-2);
}
.lead-in {
  color: var(--muted);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
}
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--sp-2);
}
.join input {
  flex: 1 1 14rem;
  min-width: 0;
  min-block-size: var(--tap, 44px);
  padding: 0 var(--sp-4);
  border: 1px solid var(--border);
  border-radius: var(--r-pill);
  background: var(--surface);
  color: var(--text);
  font: inherit;
  font-size: var(--fs-sm);
}
.join input::placeholder {
  color: var(--muted);
}
.join input[aria-invalid='true'] {
  border-color: var(--danger);
}
.join .row :deep(.btn) {
  min-block-size: var(--tap, 44px);
}
.join-error {
  margin: 0;
  color: var(--danger);
  font-size: var(--fs-sm);
}
.join-code-state {
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-sm);
}
.link {
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent);
  font: inherit;
  text-decoration: underline;
  cursor: pointer;
}
.guide-link {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--tap-min, 24px);
  color: var(--muted);
  font-size: var(--fs-sm);
  text-decoration: none;
}
.guide-link:hover {
  color: var(--accent);
}
.stage {
  min-width: 0;
  padding: var(--sp-3);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--bg2);
}
.mine {
  display: grid;
  gap: var(--sp-3);
  padding: var(--sp-4);
}
.mine h2 {
  margin: 0;
  font-size: var(--fs-lg);
}
.mine .n {
  font-size: var(--fs-sm);
  font-weight: 400;
}

/* Sections. */
.sec {
  max-width: var(--wrap);
  margin: 0 auto;
  padding: clamp(3rem, 8vw, 6rem) var(--gutter);
  scroll-margin-top: 3.5rem;
}
.sec h2,
.final h2,
.community h2 {
  margin: 0;
  font-size: clamp(1.75rem, 1rem + 2.4vw, 2.75rem);
  font-weight: 750;
  line-height: 1.1;
  letter-spacing: -0.03em;
  text-wrap: balance;
}
.dim {
  color: var(--muted);
}
.lead {
  max-width: 40rem;
  margin: var(--sp-3) 0 0;
  color: var(--muted);
  font-size: var(--fs-lg);
  line-height: 1.5;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
  gap: var(--sp-4);
  margin: var(--sp-6) 0 0;
  padding: 0;
  list-style: none;
}
.card {
  display: grid;
  align-content: start;
  gap: var(--sp-2);
  padding: var(--sp-5);
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  background: var(--surface);
}
.card h3 {
  margin: var(--sp-2) 0 0;
  font-size: var(--fs-md);
  font-weight: 650;
}
.card p {
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-sm);
  line-height: 1.5;
}
.ico {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: var(--r-sm);
  font-size: var(--fs-xl);
  background: var(--accent-soft);
  color: var(--accent);
}
.more,
.open-links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-5);
  margin: var(--sp-5) 0 0;
}
.more a,
.open-links a {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--tap-min, 24px);
  color: var(--accent);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
}

/* Themes. */
.tabs {
  display: inline-flex;
  gap: var(--sp-1);
  margin-top: var(--sp-5);
  padding: var(--sp-1);
  border: 1px solid var(--border);
  border-radius: var(--r-pill);
  background: var(--surface2);
}
.tabs button {
  min-block-size: var(--tap, 44px);
  padding: 0 var(--sp-5);
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
  cursor: pointer;
}
.tabs button[aria-selected='true'] {
  background: var(--surface);
  color: var(--text);
  box-shadow: var(--shadow-1);
}
.theme-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: var(--sp-5);
  margin-top: var(--sp-6);
}
@media (prefers-reduced-motion: no-preference) {
  .tc-enter-active {
    transition:
      opacity var(--dur-slow),
      transform var(--dur-slow);
  }
  .tc-enter-from {
    opacity: 0;
    transform: translateY(12px);
  }
  .tc-leave-active {
    position: absolute;
    opacity: 0;
    transition: opacity var(--dur-fast);
  }
  .tc-move {
    transition: transform var(--dur-slow);
  }
}

/* How it works. */
.steps {
  display: grid;
  gap: var(--sp-5);
  margin: var(--sp-6) 0 0;
  padding: 0;
  list-style: none;
}
.steps .n {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  margin-bottom: var(--sp-3);
  border-radius: 50%;
  background: var(--text);
  color: var(--bg);
  font-weight: var(--fw-bold);
}
.steps h3 {
  margin: 0 0 var(--sp-1);
  font-size: var(--fs-lg);
  font-weight: 650;
}
.steps p {
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-sm);
  line-height: 1.5;
}

/* Privacy: a surface band, themed like everything else. */
.band {
  max-width: none;
  padding-inline: max(var(--gutter), calc((100% - var(--wrap)) / 2 + var(--gutter)));
  border-block: 1px solid var(--border);
  background: var(--surface);
}
.privacy {
  display: grid;
  gap: var(--sp-5);
  margin-block: var(--sp-6) 0;
  padding: 0;
  list-style: none;
}
.privacy li {
  display: grid;
  align-content: start;
  gap: var(--sp-2);
}
.privacy strong {
  font-size: var(--fs-md);
  font-weight: 650;
}
.privacy .desc {
  color: var(--muted);
  font-size: var(--fs-sm);
  line-height: 1.5;
}

.community {
  display: grid;
  gap: var(--sp-4);
  justify-items: center;
  padding: clamp(3rem, 8vw, 5rem) var(--gutter) var(--sp-4);
  text-align: center;
}
.final {
  display: grid;
  justify-items: center;
  gap: var(--sp-5);
  padding: clamp(3rem, 9vw, 7rem) var(--gutter);
  text-align: center;
}
.foot {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-1) var(--sp-5);
  justify-content: space-between;
  max-width: var(--wrap);
  margin: 0 auto;
  padding: var(--sp-5) var(--gutter) var(--sp-6);
  border-top: 1px solid var(--border);
  color: var(--muted);
  font-size: var(--fs-sm);
}
.foot a {
  display: inline-flex;
  align-items: center;
  min-block-size: var(--tap-min, 24px);
  color: var(--muted);
}
.foot a:hover {
  color: var(--text);
}
.nav a:focus-visible,
.foot a:focus-visible,
.sec a:focus-visible,
.hero a:focus-visible,
.tabs button:focus-visible,
.join input:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

@media (min-width: 600px) {
  .nav-in {
    padding-inline: var(--gutter);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
  }
  .actions .cta {
    white-space: nowrap;
  }
  .pick-seg.kind {
    width: auto;
  }
  .steps,
  .privacy {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .privacy {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (min-width: 1024px) {
  .links {
    display: flex;
  }
  .hero {
    grid-template-columns: minmax(0, 9fr) minmax(0, 11fr);
    align-items: center;
    gap: var(--sp-6) clamp(2rem, 4vw, 4rem);
  }
  .mine {
    grid-column: 1 / -1;
  }
  .privacy {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
@media (max-width: 600px) {
  .actions .cta {
    justify-content: center;
    min-block-size: 52px;
  }
  .foot {
    flex-direction: column;
  }
}
</style>
