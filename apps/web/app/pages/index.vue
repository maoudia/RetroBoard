<script setup lang="ts">
import Segmented from '@retroboard/ui/Segmented.vue'
import { segOptions } from '~/utils/segments'
import Button from '@retroboard/ui/Button.vue'
import '@fontsource-variable/mona-sans/index.css'
import monaSans from '@fontsource-variable/mona-sans/files/mona-sans-latin-wght-normal.woff2?url'
import { POST_QUANTUM_SHIPPED } from '@retroboard/crypto'
import { THEMES } from '@retroboard/themes'
import { inviteFromHash } from '~/utils/invite'
import { LANDING_KIND_KEY } from '~/utils/new-target'
import { FOLLOW_LINKS } from '~/utils/feedback'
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
const OUTSIDE = { rel: 'noopener', target: '_blank' }
/** The round icons of the footer, as on maoudia.com; each one keeps its name for a pointer that rests on it and for assistive technology. */
const footIcons = computed(() => [
  { id: 'github', icon: 'solid:github', label: 'GitHub', href: REPO, out: true },
  {
    id: 'linkedin',
    icon: 'solid:linkedin',
    label: 'LinkedIn',
    href: FOLLOW_LINKS.find((l) => l.id === 'linkedin')!.href,
    out: true,
  },
  { id: 'guide', icon: 'lucide:book-open', label: t('guide.open'), href: guideHref.value },
  { id: 'whats-new', icon: 'lucide:sparkles', label: t('landing.whatsNew'), href: whatsNewHref.value },
  {
    id: 'brand',
    icon: 'lucide:palette',
    label: t('brand.page.footer'),
    href: locale.value === 'en' ? '/en/brand' : '/brand',
  },
  { id: 'security', icon: 'lucide:shield-check', label: t('security.nav'), href: securityHref.value },
  { id: 'feedback', icon: 'lucide:bug', label: t('feedback.bug'), href: `${REPO}/issues/new/choose`, out: true },
])
/** The part of the page on screen, marked in the bar. */
const NAV = ['features', 'themes', 'how', 'privacy', 'open'] as const
const here = ref('')

useHead({
  title: computed(() => t('landing.title')),
  // The Studio page colour (packages/themes), light and dark.
  meta: [
    { name: 'theme-color', content: '#e9f0f9', media: '(prefers-color-scheme: light)' },
    { name: 'theme-color', content: '#0d1222', media: '(prefers-color-scheme: dark)' },
  ],
  // The headline is the first thing painted: its font is asked for with the page, not after the stylesheet.
  link: [{ rel: 'preload', as: 'font', type: 'font/woff2', href: monaSans, crossorigin: 'anonymous' }],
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
/** The feature cards that are large and drawn. */
const drawn = ['live', 'private', 'podium', 'export']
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
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) here.value = e.target.id
      },
      { rootMargin: '-30% 0px -65% 0px' },
    )
    for (const id of NAV) seen.observe(document.getElementById(id)!)
    onBeforeUnmount(() => seen.disconnect())
  }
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
  <div class="lp brand-sky">
    <header class="nav" :class="{ scrolled }">
      <div class="nav-in pane pane-float">
        <NuxtLink to="/" class="brand" aria-label="RetroBoard"
          ><BrandMark :size="36" tile /><span class="name">{{ t('brand.name') }}</span></NuxtLink
        >
        <nav class="links" :aria-label="t('landing.nav.label')">
          <a v-for="id in NAV" :key="id" :href="`#${id}`" :aria-current="here === id ? 'true' : undefined">{{
            t(`landing.nav.${id}`)
          }}</a>
        </nav>
        <div class="right">
          <LocaleSwitch />
          <VariantToggle class="lamp" />
          <LazyHomeLook />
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
        <div class="headline">
          <span class="eyebrow" data-reveal><Icon name="lucide:sparkles" /> {{ t('landing.eyebrow') }}</span>
          <h1 class="display display-xl" data-reveal data-d="1" data-testid="hero-title">
            {{ t('landing.hero.a') }}<br />{{ t('landing.hero.b') }}
          </h1>
        </div>
        <div class="copy">
          <p class="sub" data-reveal data-d="2">{{ t('landing.sub') }}</p>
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
        </div>
        <div class="stage" data-reveal data-d="2"><LandingHeroMock /></div>
        <div class="door pane" data-reveal data-d="4">
          <form class="join" data-testid="join-form" @submit.prevent="join">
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
          <a class="guide-link" :href="guideHref" data-testid="landing-guide"
            ><Icon name="lucide:book-open" /> {{ t('landing.guide') }} <Icon name="lucide:arrow-right"
          /></a>
        </div>
        <section
          v-if="recents.items.length"
          class="mine pane"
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
        <h2 class="display display-lg" data-reveal>
          {{ t('landing.features.h') }} <span class="dim">{{ t('landing.features.dim') }}</span>
        </h2>
        <div class="grid bento">
          <article
            v-for="([k, icon], i) in features"
            :key="k"
            class="card pane"
            :class="{ wide: drawn.includes(k) }"
            data-reveal
            :data-d="i % 3"
          >
            <LandingFeatureArt v-if="drawn.includes(k)" class="art" :kind="k" />
            <span v-else class="ico"><Icon :name="icon" /></span>
            <h3>{{ t(`landing.f.${k}.h` as never) }}</h3>
            <p>{{ t(`landing.f.${k}.p` as never) }}</p>
          </article>
        </div>
      </section>

      <section v-if="pq" id="quantum" class="sec" data-testid="landing-pq">
        <div class="pane-night night">
          <h2 class="display display-lg" data-reveal>{{ t('landing.pq.h') }}</h2>
          <p class="lead" data-reveal data-d="1">{{ t('landing.pq.lead') }}</p>
          <ul class="grid">
            <li v-for="([k, icon], i) in pqCards" :key="k" class="point" data-reveal :data-d="i">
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
        </div>
      </section>

      <section id="agents" class="sec" data-testid="landing-agents">
        <h2 class="display display-lg" data-reveal>{{ t('landing.agents.h') }}</h2>
        <ul class="grid">
          <li v-for="([k, icon], i) in agentCards" :key="k" class="card pane" data-reveal :data-d="i">
            <span class="ico"><Icon :name="icon" /></span>
            <h3>{{ t(`landing.agents.${k}.h` as never) }}</h3>
            <p>{{ t(`landing.agents.${k}.p` as never) }}</p>
          </li>
        </ul>
      </section>

      <section id="themes" class="sec alt">
        <h2 class="display display-lg" data-reveal>{{ t('landing.themes.h') }}</h2>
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
        <h2 class="display display-lg" data-reveal>{{ t('landing.how.h') }}</h2>
        <LazyLandingWalkthrough hydrate-on-visible />
        <ol class="steps pane">
          <li v-for="n in 3" :key="n" data-reveal :data-d="n - 1">
            <span class="n">{{ n }}</span>
            <h3>{{ t(`landing.how.${n}.h` as never) }}</h3>
            <p>{{ t(`landing.how.${n}.p` as never) }}</p>
          </li>
        </ol>
      </section>

      <section id="privacy" class="sec">
        <h2 class="display display-lg" data-reveal>{{ t('landing.privacy.h') }}</h2>
        <ul class="privacy pane">
          <li v-for="([k, icon], i) in privacyItems" :key="k" data-reveal :data-d="i">
            <span class="ico"><Icon :name="icon" /></span><strong>{{ t(`landing.p.${k}.h` as never) }}</strong
            ><span class="desc">{{ t(`landing.p.${k}.p` as never) }}</span>
          </li>
        </ul>
      </section>

      <section id="open" class="sec" data-testid="landing-open">
        <h2 class="display display-lg" data-reveal>{{ t('landing.open.h') }}</h2>
        <p class="lead" data-reveal data-d="1">{{ t('landing.open.lead') }}</p>
        <ul class="grid">
          <li v-for="([k, icon], i) in openCards" :key="k" class="card pane" data-reveal :data-d="i">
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

      <section class="sec">
        <div class="final pane-night" data-reveal>
          <h2 class="display display-lg">{{ t('landing.final') }}</h2>
          <NuxtLink to="/new" class="btn btn-primary cta big"
            ><Icon name="lucide:plus" /> {{ t('landing.create') }}</NuxtLink
          >
        </div>
        <div class="community pane" data-reveal data-testid="landing-community">
          <h2 class="display">{{ t('feedback.title') }}</h2>
          <FeedbackLinks />
        </div>
      </section>
    </main>

    <footer class="foot pane">
      <div class="foot-me">
        <p class="foot-name"><BrandMark :size="36" tile /> RetroBoard</p>
        <p>{{ t('landing.footer') }}</p>
        <a class="maker" href="https://www.maoudia.com" rel="noopener" target="_blank" data-testid="link-maker"
          ><svg viewBox="0 0 44 28" width="31" height="20" fill="none" stroke-width="5.5" aria-hidden="true">
            <circle cx="29.5" cy="14" r="10.5" stroke="var(--person)" />
            <circle cx="14.5" cy="14" r="10.5" stroke="var(--agent)" />
            <path d="M22 6.65a10.5 10.5 0 0 0-2.95 6.2" stroke="var(--person)" />
          </svg>
          {{ t('landing.maker') }}</a
        >
      </div>
      <div class="foot-go">
        <ul class="foot-icons" data-testid="foot-icons">
          <li v-for="l in footIcons" :key="l.id">
            <a :href="l.href" :title="l.label" :data-testid="`link-${l.id}`" v-bind="l.out && OUTSIDE"
              ><Icon :name="l.icon" /><span class="sr-only">{{ l.label }}</span></a
            >
          </li>
        </ul>
        <nav class="foot-links" :aria-label="t('landing.foot.more')">
          <a :href="pokerAboutHref" data-testid="link-poker-about">{{ t('landing.kind.poker') }}</a>
          <NuxtLink to="/check" data-testid="link-check">{{ t('landing.check') }}</NuxtLink>
          <LegalLinks />
        </nav>
      </div>
    </footer>
  </div>
</template>

<style>
html:has(.lp) {
  scroll-behavior: smooth;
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

/* Navigation: a floating capsule, as wide as the content. */
.nav {
  position: sticky;
  top: 0;
  z-index: var(--z-bar, 30);
  padding: var(--sp-3) var(--gutter) 0;
}
.nav-in {
  --r-pane: var(--r-pill);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3);
  max-width: var(--wrap);
  min-height: 56px;
  margin: 0 auto;
  padding: 0 var(--sp-2) 0 var(--sp-3);
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-width: 0;
  color: var(--text);
  font-size: var(--fs-md);
  font-weight: 680;
  letter-spacing: -0.02em;
  text-decoration: none;
}
.brand svg {
  flex: none;
}
.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.links {
  display: none;
  gap: var(--sp-1);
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
}
.cta.big {
  min-block-size: 52px;
  padding-inline: var(--sp-5);
  font-size: var(--fs-md);
}

/* Hero: the voice across the whole width, then the words and the product side by side, then the door for who was invited. */
.hero {
  display: grid;
  gap: var(--sp-5);
  max-width: calc(var(--wrap) + 2 * var(--gutter));
  margin: 0 auto;
  padding: clamp(1.5rem, 4vw, 3.25rem) var(--gutter) clamp(2rem, 5vw, 4rem);
}
.headline,
.copy {
  display: grid;
  align-content: start;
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
.eyebrow :deep(svg),
.facts :deep(svg) {
  flex: none;
  color: var(--person);
}
.sub,
.lead {
  max-width: 36rem;
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-lg);
  line-height: 1.55;
}
.lead {
  margin-top: var(--sp-4);
}
.facts {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-2) var(--sp-5);
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: var(--fs-sm);
  font-weight: 550;
}
.facts li,
.pq-badge {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--tap-min, 24px);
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
}
.kind :deep(button) {
  min-block-size: var(--tap, 44px);
}
.pick-seg.kind {
  width: 100%;
}
.stage {
  min-width: 0;
}
.door {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-3) var(--sp-5);
  padding: var(--sp-4) var(--sp-5);
}
.join {
  display: grid;
  flex: 1 1 24rem;
  gap: var(--sp-2);
  max-width: 46rem;
  min-width: 0;
}
.lead-in {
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
  border: 1px solid var(--control, var(--muted));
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
.join-error,
.join-code-state {
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-sm);
}
.join-error {
  color: var(--danger);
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
.guide-link,
.more a,
.open-links a {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-2);
  min-block-size: var(--tap-min, 24px);
  color: var(--text);
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
  text-decoration-color: color-mix(in oklab, currentColor 35%, transparent);
  text-underline-offset: 4px;
}
.guide-link:hover,
.more a:hover,
.open-links a:hover {
  text-decoration-color: currentColor;
}
.mine {
  display: grid;
  gap: var(--sp-3);
  padding: var(--sp-5);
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
  max-width: calc(var(--wrap) + 2 * var(--gutter));
  margin: 0 auto;
  padding: clamp(2.5rem, 6vw, 4.75rem) var(--gutter);
  scroll-margin-top: 4rem;
}
.dim {
  color: var(--muted);
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  gap: var(--sp-4);
  margin: clamp(1.75rem, 3vw, 2.5rem) 0 0;
  padding: 0;
  list-style: none;
}
.card,
.point {
  display: grid;
  align-content: start;
  gap: var(--sp-2);
  min-width: 0;
}
.card {
  padding: var(--sp-5);
}
.card h3,
.point h3 {
  margin: var(--sp-2) 0 0;
  font-size: var(--fs-lg);
  font-weight: 680;
  letter-spacing: -0.015em;
}
.card p,
.point p,
.steps p,
.privacy .desc {
  margin: 0;
  color: var(--muted);
  font-size: var(--fs-sm);
  line-height: 1.55;
}
.art {
  display: block;
  width: 100%;
  height: auto;
  padding: var(--sp-4);
  border-radius: var(--r-card);
  background: var(--hollow);
}
.ico {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: var(--r-control);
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
.night,
.final {
  padding: clamp(1.75rem, 5vw, 4rem);
}

/* Themes. */
.tabs {
  display: inline-flex;
  gap: var(--sp-1);
  margin-top: var(--sp-5);
  padding: var(--sp-1);
  border-radius: var(--r-pill);
  background: var(--hollow);
  box-shadow: inset 0 2px 5px color-mix(in oklab, var(--shade) 24%, transparent);
}
.tabs button {
  min-block-size: var(--tap, 44px);
  padding: 0 var(--sp-5);
  border: 0;
  border-radius: var(--r-pill);
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
  cursor: pointer;
}
.tabs button[aria-selected='true'] {
  background: var(--surface);
  box-shadow: 0 2px 7px -2px color-mix(in oklab, var(--shade) 60%, transparent);
}
.theme-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 11.5rem), 1fr));
  gap: var(--sp-5);
  margin-top: var(--sp-5);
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

/* How it works, and privacy: one plate, its parts side by side. */
.steps,
.privacy {
  display: grid;
  gap: var(--sp-5) var(--sp-6);
  margin: clamp(1.75rem, 3vw, 2.5rem) 0 0;
  padding: clamp(1.5rem, 3vw, 2.25rem);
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
.steps h3,
.privacy strong {
  margin: 0 0 var(--sp-1);
  font-size: var(--fs-lg);
  font-weight: 680;
  letter-spacing: -0.015em;
}
.privacy li {
  display: grid;
  align-content: start;
  gap: var(--sp-2);
}

/* The last word, the ways to talk, and who makes it. */
.final {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-5);
}
.community {
  display: grid;
  gap: var(--sp-3);
  justify-items: center;
  margin-top: var(--sp-4);
  padding: clamp(1.5rem, 4vw, 2.5rem);
  text-align: center;
}
.community h2 {
  font-size: var(--fs-2xl);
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
  .steps {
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
    gap: var(--sp-6) clamp(2rem, 4vw, 4rem);
  }
  .headline,
  .door,
  .mine {
    grid-column: 1 / -1;
  }
  .copy {
    align-content: center;
    gap: var(--sp-5);
  }
  .bento {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
  .bento .wide {
    grid-column: span 2;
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
  /* The mark is enough beside the three controls; the link keeps its name. */
  .name {
    display: none;
  }
}
</style>
