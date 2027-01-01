<script setup lang="ts">
import type { FormatLang } from '@retroboard/protocol'
import { FAQ, LANDING, type LandingKey } from '~/poker/landing'
import { translate } from '~/i18n'
import site from '../../../site.json'

/**
 * The public Scrum Poker page (change scrum-poker, task 7.1), in the style of the format pages: one action, why it is private, how it works, a FAQ and
 * structured data. Prerendered in both languages at their own addresses; the start page itself (`/poker`) stays a private app route. Nothing is fetched.
 */
const props = defineProps<{ lang: FormatLang }>()
const tr = (key: LandingKey) => LANDING[props.lang][key]
const shared = (key: string) => translate(props.lang, key)
const paths: Record<FormatLang, string> = { fr: '/scrum-poker', en: '/en/scrum-poker' }
const other: Record<FormatLang, FormatLang> = { fr: 'en', en: 'fr' }
const origin = site.origin
const title = tr('title')
const description = tr('desc')

/** schema.org: the page is the application and its questions, so a search engine may show them. Plain data, no script runs. */
const structured = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      name: tr('app'),
      url: origin + paths[props.lang],
      description,
      inLanguage: props.lang,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    },
    {
      '@type': 'FAQPage',
      mainEntity: FAQ.map((n) => ({
        '@type': 'Question',
        name: tr(`q.${n}`),
        acceptedAnswer: { '@type': 'Answer', text: tr(`a.${n}`) },
      })),
    },
  ],
})

useHead({
  title,
  htmlAttrs: { lang: props.lang },
  meta: [
    { name: 'description', content: description },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: origin + paths[props.lang] },
    { property: 'og:locale', content: props.lang === 'en' ? 'en_US' : 'fr_FR' },
    { name: 'twitter:card', content: 'summary' },
  ],
  link: [
    { rel: 'canonical', href: origin + paths[props.lang] },
    { rel: 'alternate', hreflang: props.lang, href: origin + paths[props.lang] },
    { rel: 'alternate', hreflang: other[props.lang], href: origin + paths[other[props.lang]] },
    { rel: 'alternate', hreflang: 'x-default', href: origin + paths.fr },
  ],
  script: [{ type: 'application/ld+json', innerHTML: structured }],
})
</script>

<template>
  <main id="main" class="about brand-doc pane" data-testid="poker-landing">
    <BrandSky />
    <nav class="top" :aria-label="tr('nav')">
      <NuxtLink to="/" class="back"><Icon name="lucide:arrow-left" /> {{ shared('formats.page.home') }}</NuxtLink>
      <a
        :href="paths[other[lang]]"
        :hreflang="other[lang]"
        :lang="other[lang]"
        :aria-label="shared('formats.page.langOtherLabel')"
        data-testid="poker-landing-lang"
        >{{ shared('formats.page.langOther') }}</a
      >
    </nav>

    <h1>
      {{ tr('h1') }} <span class="beta">{{ tr('beta') }}</span>
    </h1>
    <p class="lead">{{ tr('lead') }}</p>
    <NuxtLink to="/poker" class="btn btn-primary start" data-testid="poker-landing-start"
      ><Icon name="lucide:spade" /> {{ tr('start') }}</NuxtLink
    >

    <h2>{{ tr('why') }}</h2>
    <ul class="why">
      <li>{{ tr('why.1') }}</li>
      <li>{{ tr('why.2') }}</li>
      <li>{{ tr('why.3') }}</li>
    </ul>

    <h2>{{ tr('how') }}</h2>
    <ol class="how">
      <li>{{ tr('how.1') }}</li>
      <li>{{ tr('how.2') }}</li>
      <li>{{ tr('how.3') }}</li>
      <li>{{ tr('how.4') }}</li>
    </ol>

    <h2>{{ tr('faq') }}</h2>
    <div class="faq">
      <details v-for="n in FAQ" :key="n" data-testid="poker-landing-faq">
        <summary>{{ tr(`q.${n}`) }}</summary>
        <p>{{ tr(`a.${n}`) }}</p>
      </details>
    </div>

    <p class="muted foot">{{ tr('privacy') }}</p>
  </main>
</template>

<style scoped>
.about {
  max-width: 46rem;
  margin: 0 auto;
  padding: var(--sp-5) var(--sp-4) var(--sp-6);
  line-height: 1.55;
}
.top {
  display: flex;
  justify-content: space-between;
  gap: var(--sp-3);
}
.top a,
.back {
  display: inline-flex;
  gap: var(--sp-2);
  align-items: center;
  color: inherit;
  min-height: 2.75rem;
}
h1 {
  margin: var(--sp-4) 0 var(--sp-2);
}
.beta {
  font-size: var(--fs-sm);
  font-weight: var(--fw-semi);
  padding: 0 var(--sp-2);
  border: 1px solid var(--border);
  border-radius: var(--r-pill);
  vertical-align: middle;
}
h2 {
  font-size: var(--fs-lg);
  margin: var(--sp-5) 0 var(--sp-2);
}
.lead {
  font-size: var(--fs-md);
}
.start {
  text-decoration: none;
}
.why,
.how {
  margin: 0;
  padding-inline-start: var(--sp-5);
  display: grid;
  gap: var(--sp-2);
}
.faq {
  display: grid;
  gap: var(--sp-2);
}
details {
  border: 1px solid var(--border);
  border-radius: var(--r-card);
  padding: var(--sp-2) var(--sp-3);
}
summary {
  cursor: pointer;
  font-weight: var(--fw-semi);
  min-height: 2.75rem;
  display: flex;
  align-items: center;
}
details p {
  margin: 0 0 var(--sp-2);
}
.foot {
  margin-top: var(--sp-6);
  font-size: var(--fs-sm);
}
</style>
