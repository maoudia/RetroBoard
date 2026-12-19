<script setup lang="ts">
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

useHead({ title: computed(() => t('landing.title')), meta: [{ name: 'theme-color', content: '#fbfbfd' }] })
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
const tab = ref<'pro' | 'fun'>('pro')
const themes = computed(() => THEMES.filter((t) => t.group === tab.value))
const scrolled = ref(false)
const tilt = reactive({ x: 0, y: 0 })
/** Bound only while the pointer tilts the stage: the page is prerendered under a strict CSP, so the markup carries no style attribute. */
const tiltStyle = computed(() =>
  tilt.x || tilt.y
    ? { style: { transform: `perspective(1400px) rotateX(${-tilt.y * 2.5}deg) rotateY(${tilt.x * 3.5}deg)` } }
    : {},
)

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

function onMove(e: PointerEvent) {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
  tilt.x = ((e.clientX - r.left) / r.width - 0.5) * 2
  tilt.y = ((e.clientY - r.top) / r.height - 0.5) * 2
}
const onLeave = () => {
  tilt.x = 0
  tilt.y = 0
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
          ><span class="mark"><BrandMark :size="20" /></span>{{ t('brand.name') }}</NuxtLink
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
          <NuxtLink to="/new" class="cta sm" :aria-label="t('landing.nav.createLabel')" data-testid="nav-create">{{
            t('landing.nav.create')
          }}</NuxtLink>
        </div>
      </div>
    </header>

    <LazyTeamJoin v-if="joiningTeam" />
    <main id="main">
      <section class="hero">
        <span class="eyebrow" data-reveal><Icon name="lucide:sparkles" /> {{ t('landing.eyebrow') }}</span>
        <h1 data-reveal data-d="1" data-testid="hero-title">
          {{ t('landing.hero.a') }}<br />{{ t('landing.hero.b') }}
        </h1>
        <p class="sub" data-reveal data-d="2">{{ t('landing.sub') }}</p>
        <div class="actions" data-reveal data-d="3">
          <span class="pick-seg kind" role="group" :aria-label="t('landing.kind.label')" data-testid="landing-kind">
            <button
              type="button"
              :class="{ on: kind === 'retro' }"
              :aria-pressed="kind === 'retro'"
              data-testid="kind-retro"
              @click="pickKind('retro')"
            >
              {{ t('landing.kind.retro') }}
            </button>
            <button
              type="button"
              :class="{ on: kind === 'poker' }"
              :aria-pressed="kind === 'poker'"
              data-testid="kind-poker"
              @click="pickKind('poker')"
            >
              {{ t('landing.kind.poker') }} <BetaTag v-if="kind === 'poker'" />
            </button>
          </span>
          <NuxtLink
            :to="kind === 'poker' ? { path: '/new', query: { kind: 'poker' } } : '/new'"
            class="cta"
            data-testid="hero-create"
            >{{ t(kind === 'poker' ? 'landing.createPoker' : 'landing.create') }} <Icon name="lucide:arrow-right"
          /></NuxtLink>
          <button v-if="kind === 'retro'" class="ghost" type="button" data-testid="solo" @click="solo">
            {{ t('landing.trySolo') }}
          </button>
        </div>
        <a v-if="pq" class="pq-badge" :href="securityHref" data-reveal data-d="3" data-testid="hero-pq-badge"
          ><Icon name="lucide:atom" /> {{ t('landing.pq.badge') }}</a
        >
        <a class="guide-pill" :href="guideHref" data-reveal data-d="3" data-testid="landing-guide"
          ><Icon name="lucide:book-open" /> {{ t('landing.guide') }} <Icon name="lucide:arrow-right"
        /></a>
        <form class="join" data-reveal data-d="4" data-testid="join-form" @submit.prevent="join">
          <label class="sr" for="join-input">{{ t('landing.join.label') }}</label>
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
          <button type="submit" class="ghost" data-testid="join-go">
            <Icon name="lucide:log-in" /> {{ t('landing.join.go') }}
          </button>
          <JoinScanner @found="openScanned" />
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

        <div class="stage" data-reveal data-d="4" @pointermove="onMove" @pointerleave="onLeave">
          <div class="tilt" v-bind="tiltStyle"><LandingHeroMock /></div>
        </div>
      </section>

      <section class="stats" data-reveal>
        <div>
          <strong>0</strong><span>{{ t('landing.stat.accounts') }}</span>
        </div>
        <div>
          <strong>30</strong><span>{{ t('landing.stat.people') }}</span>
        </div>
        <div>
          <strong>{{ THEMES.length }}</strong><span>{{ t('landing.stat.themes') }}</span>
        </div>
        <div>
          <strong>E2E</strong><span>{{ t('landing.stat.e2e') }}</span>
        </div>
      </section>

      <section id="features" class="sec">
        <h2 data-reveal>
          {{ t('landing.features.h') }} <span class="dim">{{ t('landing.features.dim') }}</span>
        </h2>
        <div class="bento">
          <article class="card wide" data-reveal>
            <div class="vis v-live" aria-hidden="true"><b>A</b><b>B</b><b>C</b><b>D</b><i class="ping" /></div>
            <h3>{{ t('landing.f.live.h') }}</h3>
            <p>{{ t('landing.f.live.p') }}</p>
          </article>
          <article class="card" data-reveal data-d="1">
            <div class="vis v-private" aria-hidden="true"><i class="draft" /><i class="shared" /></div>
            <h3>{{ t('landing.f.private.h') }}</h3>
            <p>{{ t('landing.f.private.p') }}</p>
          </article>
          <article class="card" data-reveal data-d="2">
            <div class="vis v-group" aria-hidden="true"><i /><i /><i /></div>
            <h3>{{ t('landing.f.group.h') }}</h3>
            <p>{{ t('landing.f.group.p') }}</p>
          </article>
          <article class="card" data-reveal>
            <div class="vis v-timer" aria-hidden="true">
              <svg viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="32" class="bg" />
                <circle cx="40" cy="40" r="32" class="fg" /></svg
              ><span>05:00</span>
            </div>
            <h3>{{ t('landing.f.timer.h') }}</h3>
            <p>{{ t('landing.f.timer.p') }}</p>
          </article>
          <article class="card" data-reveal data-d="1">
            <div class="vis v-suggest" aria-hidden="true">
              <span>Mad / Sad / Glad</span><span>4 Ls</span><span>Voilier</span>
            </div>
            <h3>{{ t('landing.f.suggest.h') }}</h3>
            <p>{{ t('landing.f.suggest.p') }}</p>
          </article>
          <article class="card" data-reveal>
            <div class="vis v-icon" aria-hidden="true"><Icon name="rb:agenda-ring" /></div>
            <h3>{{ t('landing.f.agenda.h') }}</h3>
            <p>{{ t('landing.f.agenda.p') }}</p>
          </article>
          <article class="card" data-reveal data-d="1">
            <div class="vis v-icon" aria-hidden="true"><Icon name="rb:vote-ticket" /></div>
            <h3>{{ t('landing.f.podium.h') }}</h3>
            <p>{{ t('landing.f.podium.p') }}</p>
          </article>
          <article v-if="cursorsEnabled()" class="card" data-reveal data-d="2">
            <div class="vis v-icon" aria-hidden="true"><Icon name="lucide:mouse-pointer-2" /></div>
            <h3>{{ t('landing.f.cursors.h') }}</h3>
            <p>{{ t('landing.f.cursors.p') }}</p>
          </article>
          <article class="card" data-reveal>
            <div class="vis v-icon" aria-hidden="true"><Icon name="rb:export" /></div>
            <h3>{{ t('landing.f.export.h') }}</h3>
            <p>{{ t('landing.f.export.p') }}</p>
          </article>
        </div>
      </section>

      <section v-if="pq" id="quantum" class="sec" data-testid="landing-pq">
        <h2 data-reveal>{{ t('landing.pq.h') }}</h2>
        <p class="lead" data-reveal data-d="1">{{ t('landing.pq.lead') }}</p>
        <ul class="open-grid">
          <li class="card" data-reveal>
            <Icon name="lucide:key-round" />
            <h3>{{ t('landing.pq.kem.h') }}</h3>
            <p>{{ t('landing.pq.kem.p') }}</p>
          </li>
          <li class="card" data-reveal data-d="1">
            <Icon name="lucide:lock-keyhole" />
            <h3>{{ t('landing.pq.key.h') }}</h3>
            <p>{{ t('landing.pq.key.p') }}</p>
          </li>
          <li class="card" data-reveal data-d="2">
            <Icon name="lucide:eye-off" />
            <h3>{{ t('landing.pq.relay.h') }}</h3>
            <p>{{ t('landing.pq.relay.p') }}</p>
          </li>
          <li class="card" data-reveal data-d="3">
            <Icon name="lucide:scale" />
            <h3>{{ t('landing.pq.limits.h') }}</h3>
            <p>{{ t('landing.pq.limits.p') }}</p>
          </li>
        </ul>
        <p class="pq-more" data-reveal>
          <a :href="securityHref" data-testid="pq-more"
            >{{ t('landing.pq.more') }} <Icon name="lucide:arrow-right"
          /></a>
        </p>
      </section>

      <section id="agents" class="sec" data-testid="landing-agents">
        <h2 data-reveal>{{ t('landing.agents.h') }}</h2>
        <ul class="open-grid">
          <li class="card" data-reveal>
            <Icon name="rb:agent" />
            <h3>{{ t('landing.agents.webmcp.h') }}</h3>
            <p>{{ t('landing.agents.webmcp.p') }}</p>
          </li>
          <li class="card" data-reveal data-d="1">
            <Icon name="lucide:plug" />
            <h3>{{ t('landing.agents.mcp.h') }}</h3>
            <p>{{ t('landing.agents.mcp.p') }}</p>
          </li>
          <li class="card" data-reveal data-d="2">
            <Icon name="lucide:file-json" />
            <h3>{{ t('landing.agents.export.h') }}</h3>
            <p>{{ t('landing.agents.export.p') }}</p>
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
          <li data-reveal>
            <span class="n">1</span>
            <h3>{{ t('landing.how.1.h') }}</h3>
            <p>{{ t('landing.how.1.p') }}</p>
          </li>
          <li data-reveal data-d="1">
            <span class="n">2</span>
            <h3>{{ t('landing.how.2.h') }}</h3>
            <p>{{ t('landing.how.2.p') }}</p>
          </li>
          <li data-reveal data-d="2">
            <span class="n">3</span>
            <h3>{{ t('landing.how.3.h') }}</h3>
            <p>{{ t('landing.how.3.p') }}</p>
          </li>
        </ol>
      </section>

      <section id="privacy" class="sec dark">
        <h2 data-reveal>{{ t('landing.privacy.h') }}</h2>
        <ul class="privacy">
          <li data-reveal>
            <Icon name="lucide:user-round" /><strong>{{ t('landing.p.noaccount.h') }}</strong
            ><span>{{ t('landing.p.noaccount.p') }}</span>
          </li>
          <li data-reveal data-d="1">
            <Icon name="lucide:timer" /><strong>{{ t('landing.p.ephemeral.h') }}</strong
            ><span>{{ t('landing.p.ephemeral.p') }}</span>
          </li>
          <li data-reveal data-d="2">
            <Icon name="lucide:lock" /><strong>{{ t('landing.p.notrack.h') }}</strong
            ><span>{{ t('landing.p.notrack.p') }}</span>
          </li>
          <li data-reveal data-d="3">
            <Icon name="lucide:eye-off" /><strong>{{ t('landing.p.local.h') }}</strong
            ><span>{{ t('landing.p.local.p') }}</span>
          </li>
        </ul>
      </section>

      <section id="open" class="sec" data-testid="landing-open">
        <h2 data-reveal>{{ t('landing.open.h') }}</h2>
        <p class="lead" data-reveal data-d="1">{{ t('landing.open.lead') }}</p>
        <ul class="open-grid">
          <li class="card" data-reveal>
            <Icon name="lucide:scale" />
            <h3>{{ t('landing.open.license.h') }}</h3>
            <p>{{ t('landing.open.license.p') }}</p>
          </li>
          <li class="card" data-reveal data-d="1">
            <Icon name="lucide:server" />
            <h3>{{ t('landing.open.self.h') }}</h3>
            <p>{{ t('landing.open.self.p') }}</p>
          </li>
          <li class="card" data-reveal data-d="2">
            <Icon name="lucide:handshake" />
            <h3>{{ t('landing.open.commercial.h') }}</h3>
            <p>{{ t('landing.open.commercial.p') }}</p>
          </li>
          <li class="card" data-reveal data-d="3">
            <Icon name="lucide:shield-check" />
            <h3>{{ t('landing.open.notrack.h') }}</h3>
            <p>{{ t('landing.open.notrack.p') }}</p>
          </li>
        </ul>
        <p class="open-links" data-reveal>
          <a :href="REPO" rel="noopener" target="_blank" data-testid="open-repo"
            ><Icon name="lucide:code-xml" /> {{ t('landing.open.repo') }}</a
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
        <NuxtLink to="/new" class="cta big">{{ t('landing.create') }} <Icon name="lucide:arrow-right" /></NuxtLink>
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
html:has(.lp) {
  color-scheme: light !important;
  scroll-behavior: smooth;
}
body:has(.lp) {
  background: #fbfbfd !important;
  color: #1d1d1f;
}
</style>

<style scoped>
.lp {
  --ink: #1d1d1f;
  --ink2: #6e6e73;
  --line: #d2d2d7;
  --fill: #f5f5f7;
  --blue: #0071e3;
  --blue-d: #0062c4;
  position: relative;
  color: var(--ink);
  font-family: -apple-system, 'SF Pro Display', 'Inter Variable', system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
  overflow-x: clip;
}
.community {
  display: grid;
  gap: 1rem;
  justify-items: center;
  text-align: center;
  padding: 4rem 1.25rem 1rem;
}
.community :deep(.btn) {
  background: var(--fill);
  color: var(--ink);
  border-color: var(--line);
}
.community :deep(a:not(.btn)) {
  color: var(--blue);
}
.lp h1,
.lp h2,
.lp h3 {
  font-family: inherit;
  font-weight: 700;
}
/* Entrance. Nothing above the fold fades in: the prerendered hero is painted, and counts as the largest contentful paint, the moment the stylesheet arrives (a text first painted at opacity 0 is never an LCP candidate), so it only rises into place. Once mounted, the blocks below the fold wait (.wait) and fade in when scrolled into view (.in). The stagger comes from data-d (no style attribute: strict CSP). */
[data-reveal] {
  animation: rise 0.7s cubic-bezier(0.16, 1, 0.3, 1) var(--d, 0ms) both;
}
[data-reveal].wait {
  animation: none;
  opacity: 0;
  transform: translateY(26px) scale(0.985);
  filter: blur(6px);
}
[data-reveal].wait.in {
  opacity: 1;
  transform: none;
  filter: none;
  transition:
    opacity 0.9s cubic-bezier(0.16, 1, 0.3, 1) var(--d, 0ms),
    transform 0.9s cubic-bezier(0.16, 1, 0.3, 1) var(--d, 0ms),
    filter 0.9s cubic-bezier(0.16, 1, 0.3, 1) var(--d, 0ms);
}
@keyframes rise {
  from {
    transform: translateY(18px);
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

/* Always backed: links keep AA contrast whatever section scrolls under the sticky nav. */
.nav {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgb(251 251 253 / 0.94);
  transition:
    background 0.3s,
    box-shadow 0.3s;
}
.nav.scrolled {
  background: rgb(251 251 253 / 0.94);
  backdrop-filter: saturate(180%) blur(20px);
  -webkit-backdrop-filter: saturate(180%) blur(20px);
  box-shadow: 0 1px 0 rgb(0 0 0 / 0.08);
}
.nav-in {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  max-width: 1120px;
  height: 56px;
  margin: 0 auto;
  padding: 0 1.25rem;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  color: var(--ink);
  font-weight: 700;
  font-size: var(--fs-md);
  letter-spacing: -0.02em;
  text-decoration: none;
}
.mark {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--r-sm);
  background: var(--blue);
  color: #fff;
}
.links {
  display: flex;
  gap: 1.6rem;
}
.links a {
  color: #48484c;
  font-size: var(--fs-sm);
  text-decoration: none;
  transition: color 0.2s;
}
.links a:hover {
  color: var(--ink);
}
.right {
  display: flex;
  align-items: center;
  gap: 0.8rem;
}
.cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 0.85rem 1.6rem;
  border-radius: 999px;
  background: var(--blue);
  color: #fff;
  font-size: var(--fs-md);
  font-weight: 600;
  text-decoration: none;
  transition:
    background 0.2s,
    transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.3s;
  box-shadow: 0 10px 24px -10px rgb(0 113 227 / 0.6);
}
.guide-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 1rem;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--fill);
  color: var(--ink);
  font-size: var(--fs-sm);
  font-weight: 600;
  text-decoration: none;
  transition:
    background 0.15s,
    transform 0.15s;
}
.pq-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.4rem 1rem;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: var(--fill);
  color: var(--ink);
  font-size: var(--fs-sm);
  font-weight: 600;
  text-decoration: none;
  transition:
    background 0.15s,
    transform 0.15s;
}
.pq-badge:hover {
  background: #fff;
  transform: translateY(-1px);
}
.pq-more {
  margin-top: 2rem;
}
.pq-more a {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--ink);
  font-weight: 600;
}
.guide-pill:hover {
  background: #fff;
  transform: translateY(-1px);
}
.cta:hover {
  background: var(--blue-d);
  transform: translateY(-2px) scale(1.02);
}
.cta:active {
  transform: scale(0.98);
}
.cta.sm {
  padding: 0.45rem 1rem;
  font-size: var(--fs-sm);
  box-shadow: none;
  white-space: nowrap;
  flex: none;
}
.cta.big {
  padding: 1rem 2rem;
  font-size: var(--fs-lg);
}
.join {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: center;
  gap: 0.5rem;
  width: min(520px, 100%);
  justify-self: center;
}
.join input {
  flex: 1 1 260px;
  min-width: 0;
  padding: 0.7rem 1rem;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: #fff;
  color: var(--ink);
  font: inherit;
  font-size: var(--fs-sm);
}
.join input[aria-invalid='true'] {
  border-color: #b3261e;
}
.join .ghost,
.join :deep(.ghost) {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.7rem 1.1rem;
}
.join-error {
  flex-basis: 100%;
  margin: 0;
  color: #b3261e;
  font-size: var(--fs-sm);
  text-align: center;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.ghost,
.join :deep(.ghost) {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  text-decoration: none;
  padding: 0.85rem 1.4rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--blue);
  font: inherit;
  font-size: var(--fs-md);
  font-weight: 600;
  cursor: pointer;
  transition: background 0.2s;
}
.ghost:hover,
.join :deep(.ghost:hover) {
  background: rgb(0 113 227 / 0.08);
}

.hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  gap: 1.4rem;
  max-width: 1120px;
  margin: 0 auto;
  padding: 4.5rem 1.25rem 3rem;
  text-align: center;
}
.eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.35rem 0.9rem;
  border-radius: 999px;
  background: var(--fill);
  color: var(--ink2);
  font-size: var(--fs-sm);
  font-weight: 600;
}
.hero h1 {
  font-size: clamp(2.9rem, 8vw, 6rem);
  line-height: 1.02;
  letter-spacing: -0.045em;
  background: linear-gradient(180deg, #1d1d1f 30%, #6e6e73);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.sub {
  max-width: 620px;
  color: var(--ink2);
  font-size: clamp(1.1rem, 2.2vw, 1.4rem);
  line-height: 1.4;
  letter-spacing: -0.01em;
}
.kind {
  align-self: center;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.8rem;
  justify-content: center;
}
/* Recent boards: the landing page has its own light palette, handed to the shared component through the theme tokens. */
.mine {
  --text: var(--ink);
  --muted: var(--ink2);
  --border: var(--line);
  --accent-soft: rgb(0 113 227 / 0.08);
  justify-self: center;
  width: min(520px, 100%);
  padding: 0.9rem 1rem;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: #fff;
  text-align: left;
  box-shadow: 0 8px 24px -16px rgb(0 0 0 / 0.25);
}
.mine h2 {
  margin: 0 0 0.4rem;
  font-size: var(--fs-md);
  letter-spacing: -0.01em;
}
.mine .n {
  font-size: var(--fs-xs);
  font-weight: 500;
}
.stage {
  width: min(960px, 100%);
  margin-top: 2rem;
}
.tilt {
  transition: transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
  will-change: transform;
}

.stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
  max-width: 1000px;
  margin: 2rem auto 5rem;
  padding: 0 1.25rem;
  text-align: center;
}
.stats strong {
  display: block;
  font-size: clamp(2rem, 5vw, 3.2rem);
  letter-spacing: -0.04em;
  line-height: 1.1;
}
.stats span {
  color: var(--ink2);
  font-size: var(--fs-md);
}

.sec {
  max-width: 1120px;
  margin: 0 auto;
  padding: 5rem 1.25rem;
  text-align: center;
}
.sec h2,
.final h2 {
  font-size: clamp(2.1rem, 5.5vw, 3.6rem);
  letter-spacing: -0.04em;
  line-height: 1.08;
}
.dim {
  color: #86868b;
}
.sec.alt {
  max-width: none;
  background: var(--fill);
}
.sec.alt > * {
  max-width: 1120px;
  margin-inline: auto;
}
.lead {
  max-width: 640px;
  margin: 1rem auto 0;
  color: var(--ink2);
  font-size: var(--fs-xl);
  line-height: 1.45;
}

.bento {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1rem;
  margin-top: 3rem;
  text-align: left;
}
.card {
  display: grid;
  gap: 0.5rem;
  align-content: start;
  padding: 1.8rem;
  border-radius: 28px;
  background: var(--fill);
  transition:
    transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1),
    box-shadow 0.5s;
  overflow: hidden;
}
.card:hover {
  transform: translateY(-4px);
  box-shadow: 0 24px 40px -24px rgb(0 0 0 / 0.25);
}
.card.wide {
  grid-column: span 2;
}
.card h3 {
  font-size: var(--fs-xl);
  letter-spacing: -0.02em;
}
.card p {
  color: var(--ink2);
  line-height: 1.45;
}
.vis {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  height: 130px;
  margin-bottom: 0.6rem;
  border-radius: 18px;
  background: #fff;
  position: relative;
  overflow: hidden;
}

.v-live b {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-left: -10px;
  border: 3px solid #fff;
  border-radius: 50%;
  background: hsl(var(--h) 75% 78%);
  font-size: var(--fs-md);
  animation: bob 3s ease-in-out infinite;
}
.v-live b:nth-child(1) {
  --h: 210;
}
.v-live b:nth-child(2) {
  --h: 140;
  animation-delay: 0.4s;
}
.v-live b:nth-child(3) {
  --h: 320;
  animation-delay: 0.8s;
}
.v-live b:nth-child(4) {
  --h: 40;
  animation-delay: 1.2s;
}
.ping {
  position: absolute;
  right: 22%;
  top: 28%;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: #34c759;
  animation: ping 1.8s ease-out infinite;
}
@keyframes bob {
  50% {
    transform: translateY(-8px);
  }
}
@keyframes ping {
  0% {
    box-shadow: 0 0 0 0 rgb(52 199 89 / 0.6);
  }
  100% {
    box-shadow: 0 0 0 20px rgb(52 199 89 / 0);
  }
}
.v-private .draft {
  position: absolute;
  left: 14%;
  width: 70px;
  height: 56px;
  border: 2px dashed #86868b;
  border-radius: var(--r-sm);
  animation: fly 4s cubic-bezier(0.6, 0, 0.2, 1) infinite;
}
.v-private .shared {
  position: absolute;
  right: 14%;
  width: 70px;
  height: 56px;
  border-radius: var(--r-sm);
  background: #fde68a;
  box-shadow: 0 8px 14px -8px rgb(0 0 0 / 0.4);
  animation: land 4s ease infinite;
}
@keyframes fly {
  0%,
  20% {
    transform: translateX(0) rotate(0);
    opacity: 1;
  }
  55% {
    transform: translateX(80px) translateY(-26px) rotate(8deg);
    opacity: 0.9;
  }
  70%,
  100% {
    transform: translateX(150px);
    opacity: 0;
  }
}
@keyframes land {
  0%,
  55% {
    opacity: 0;
    transform: scale(0.6) rotate(-10deg);
  }
  70% {
    opacity: 1;
    transform: scale(1.08) rotate(2deg);
  }
  80%,
  100% {
    opacity: 1;
    transform: none;
  }
}
.v-group i {
  position: absolute;
  width: 62px;
  height: 62px;
  border-radius: var(--r-sm);
  box-shadow: 0 8px 14px -8px rgb(0 0 0 / 0.4);
}
.v-group i:nth-child(1) {
  background: #fbcfe8;
  animation: g1 4.5s ease-in-out infinite;
}
.v-group i:nth-child(2) {
  background: #bfdbfe;
  animation: g2 4.5s ease-in-out infinite;
}
.v-group i:nth-child(3) {
  background: #bbf7d0;
  animation: g3 4.5s ease-in-out infinite;
}
@keyframes g1 {
  0%,
  25% {
    transform: translateX(-70px) rotate(-6deg);
  }
  55%,
  85% {
    transform: translate(-6px, 6px) rotate(-4deg);
  }
  100% {
    transform: translateX(-70px) rotate(-6deg);
  }
}
@keyframes g2 {
  0%,
  25% {
    transform: translateY(-4px);
  }
  55%,
  85% {
    transform: translate(0, 0) rotate(2deg);
  }
  100% {
    transform: translateY(-4px);
  }
}
@keyframes g3 {
  0%,
  25% {
    transform: translateX(70px) rotate(6deg);
  }
  55%,
  85% {
    transform: translate(6px, -6px) rotate(5deg);
  }
  100% {
    transform: translateX(70px) rotate(6deg);
  }
}
.v-timer svg {
  width: 96px;
  height: 96px;
  rotate: -90deg;
}
.v-timer circle {
  fill: none;
  stroke-width: 6;
}
.v-timer .bg {
  stroke: #ececf0;
}
.v-timer .fg {
  stroke: var(--blue);
  stroke-linecap: round;
  stroke-dasharray: 201;
  animation: ring 6s linear infinite;
}
.v-timer span {
  position: absolute;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
@keyframes ring {
  from {
    stroke-dashoffset: 0;
  }
  to {
    stroke-dashoffset: 201;
  }
}
.v-suggest {
  flex-direction: column;
  gap: 6px;
}
.v-suggest span {
  padding: 0.35rem 0.9rem;
  border-radius: 999px;
  background: var(--fill);
  font-size: var(--fs-sm);
  font-weight: 600;
  animation: pickme 6s ease infinite;
}
.v-suggest span:nth-child(2) {
  animation-delay: 2s;
}
.v-suggest span:nth-child(3) {
  animation-delay: 4s;
}
@keyframes pickme {
  0%,
  30%,
  100% {
    background: var(--fill);
    color: var(--ink);
    transform: none;
  }
  8%,
  24% {
    background: var(--blue);
    color: #fff;
    transform: scale(1.06);
  }
}

.v-icon {
  font-size: var(--fs-3xl);
  color: var(--blue);
}
.open-grid {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
  margin: 3rem 0 0;
  padding: 0;
  text-align: left;
}
.open-grid .card :deep(svg) {
  font-size: var(--fs-2xl);
  color: var(--blue);
}
.open-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.6rem 1.6rem;
  margin-top: 2rem;
  font-size: var(--fs-md);
}
.open-links a {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--blue);
  font-weight: 600;
  text-decoration: none;
}
.open-links a:hover {
  text-decoration: underline;
}

.tabs {
  display: inline-flex;
  gap: 4px;
  margin-top: 1.6rem;
  padding: 4px;
  border-radius: 999px;
  background: #e8e8ed;
}
.tabs button {
  padding: 0.5rem 1.4rem;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: #48484c;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.25s,
    color 0.25s,
    box-shadow 0.25s;
}
.tabs button[aria-selected='true'] {
  background: #fff;
  color: var(--ink);
  box-shadow: 0 2px 8px rgb(0 0 0 / 0.12);
}
.theme-grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1.6rem;
  margin-top: 2.4rem;
  text-align: left;
}
.tc-enter-active {
  transition:
    opacity 0.6s cubic-bezier(0.16, 1, 0.3, 1),
    transform 0.6s cubic-bezier(0.16, 1, 0.3, 1);
}
.tc-enter-from {
  opacity: 0;
  transform: translateY(20px) scale(0.96);
}
.tc-leave-active {
  position: absolute;
  opacity: 0;
  transition: opacity 0.2s;
}
.tc-move {
  transition: transform 0.5s cubic-bezier(0.2, 0.8, 0.2, 1);
}

.steps {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 2rem;
  margin: 3rem 0 0;
  padding: 0;
  text-align: left;
}
.steps .n {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-bottom: 1rem;
  border-radius: 50%;
  background: var(--ink);
  color: #fff;
  font-weight: 700;
}
.steps h3 {
  font-size: var(--fs-2xl);
  letter-spacing: -0.025em;
  margin-bottom: 0.4rem;
}
.steps p {
  color: var(--ink2);
  line-height: 1.5;
  font-size: var(--fs-md);
}

.sec.dark {
  max-width: none;
  background: #1d1d1f;
  color: #f5f5f7;
}
.sec.dark > * {
  max-width: 1120px;
  margin-inline: auto;
}
.sec.dark h2 {
  color: #f5f5f7;
}
.privacy {
  list-style: none;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 1rem;
  margin-top: 3rem;
  padding: 0;
  text-align: left;
}
.privacy li {
  display: grid;
  gap: 0.5rem;
  align-content: start;
  padding: 1.5rem;
  border-radius: 24px;
  background: #2a2a2d;
}
.privacy li :deep(svg) {
  font-size: var(--fs-2xl);
  color: #64d2ff;
}
.privacy strong {
  font-size: var(--fs-lg);
}
.privacy span {
  color: #a1a1a6;
  line-height: 1.45;
  font-size: var(--fs-md);
}

.final {
  display: grid;
  justify-items: center;
  gap: 1.8rem;
  padding: 7rem 1.25rem;
  text-align: center;
}
.foot {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1.25rem;
  justify-content: space-between;
  max-width: 1120px;
  margin: 0 auto;
  padding: 1.5rem 1.25rem 2.5rem;
  border-top: 1px solid var(--line);
  color: var(--ink2);
  font-size: var(--fs-sm);
}
.foot a {
  color: var(--ink2);
}

@media (max-width: 900px) {
  .links {
    display: none;
  }
  .bento,
  .open-grid {
    grid-template-columns: 1fr 1fr;
  }
  .card.wide {
    grid-column: span 2;
  }
  .stats {
    grid-template-columns: 1fr 1fr;
    row-gap: 2rem;
  }
  .steps {
    grid-template-columns: 1fr;
  }
  .privacy {
    grid-template-columns: 1fr 1fr;
  }
}
/* Small phones: the header keeps every control inside the screen (Create was cut at 360 px). */
/* Phones: "Start a retro" is a large centred button in the thumb zone, full width at the bottom of the screen, and joining is as easy to hit (change responsive-and-i18n-hardening). */
@media (max-width: 480px) {
  .actions {
    display: contents;
  }
  .actions .cta {
    position: fixed;
    z-index: 40;
    inset: auto var(--sp-3) calc(var(--sp-3) + env(safe-area-inset-bottom));
    min-height: 3.25rem;
    font-size: var(--fs-lg);
    box-shadow: 0 12px 28px -8px color-mix(in srgb, var(--blue) 65%, transparent);
  }
  .lp {
    padding-bottom: 6rem;
  }
  .join .ghost,
  .join :deep(.ghost) {
    flex: 1 0 100%;
    justify-content: center;
    min-height: 3rem;
  }
  .cta.big {
    align-self: stretch;
    min-height: 3.25rem;
  }
}
@media (max-width: 420px) {
  .nav-in {
    gap: 0.5rem;
    padding: 0 0.75rem;
  }
  .right {
    gap: 0.4rem;
  }
  .cta.sm {
    padding: 0.4rem 0.75rem;
  }
  .brand {
    gap: 0.4rem;
    font-size: var(--fs-sm);
  }
}
@media (max-width: 600px) {
  .foot > span {
    flex-basis: 100%;
  }
  .bento,
  .open-grid {
    grid-template-columns: 1fr;
  }
  .card.wide {
    grid-column: auto;
  }
  .privacy {
    grid-template-columns: 1fr;
  }
  .hero {
    padding-top: 3rem;
  }
}
@media (prefers-reduced-motion: reduce) {
  [data-reveal],
  [data-reveal].wait {
    animation: none;
    opacity: 1;
    transform: none;
    filter: none;
    transition: none;
  }
  .tilt {
    transition: none;
  }
}
</style>
