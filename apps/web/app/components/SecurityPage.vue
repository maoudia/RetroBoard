<script setup lang="ts">
import type { FormatLang } from '@retroboard/protocol'
import { SECURITY, type SecurityKey } from '@retroboard/i18n'
import { translate } from '~/i18n'
import site from '../../site.json'

/**
 * The security page (change post-quantum-encryption): what is protected against a future quantum computer, with which algorithm, and what is
 * still classical. Prerendered in both languages like the release notes; nothing is fetched and nothing is collected. Every sentence here is
 * listed in the claims register (docs/security/post-quantum.md) next to the code and the test that make it true.
 */
const props = defineProps<{ lang: FormatLang }>()
/** The page's own strings live in their own module (`security.ts`); the shared ones (back link, language switch) come from the main dictionaries. */
const tr = (key: string) => (key in SECURITY.fr ? SECURITY[props.lang][key as SecurityKey] : translate(props.lang, key))
const paths: Record<FormatLang, string> = { fr: '/security', en: '/en/security' }
const other: Record<FormatLang, FormatLang> = { fr: 'en', en: 'fr' }
const origin = site.origin
const title = tr('security.title')
const description = tr('security.desc')
const rows = ['content', 'handoff', 'sealed', 'authority', 'sign', 'vault', 'transport'] as const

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
})
</script>

<template>
  <main id="main" class="security" data-testid="security-page">
    <nav class="top" :aria-label="tr('security.nav')">
      <NuxtLink to="/" class="back"><Icon name="lucide:arrow-left" /> {{ tr('formats.page.home') }}</NuxtLink>
      <a
        :href="paths[other[lang]]"
        :hreflang="other[lang]"
        :lang="other[lang]"
        :aria-label="tr('formats.page.langOtherLabel')"
        data-testid="security-lang"
        >{{ tr('formats.page.langOther') }}</a
      >
    </nav>

    <h1>{{ tr('security.h1') }}</h1>
    <p class="lead">{{ tr('security.lead') }}</p>

    <h2>{{ tr('security.threat.h') }}</h2>
    <p>{{ tr('security.threat.p') }}</p>

    <h2>{{ tr('security.table.h') }}</h2>
    <div class="scroll">
      <table data-testid="security-table">
        <thead>
          <tr>
            <th scope="col">{{ tr('security.table.what') }}</th>
            <th scope="col">{{ tr('security.table.how') }}</th>
            <th scope="col">{{ tr('security.table.status') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="r in rows" :key="r" :data-testid="`security-row-${r}`">
            <th scope="row">{{ tr(`security.row.${r}.what`) }}</th>
            <td>{{ tr(`security.row.${r}.how`) }}</td>
            <td>{{ tr(`security.row.${r}.status`) }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <h2>{{ tr('security.old.h') }}</h2>
    <p>{{ tr('security.old.p') }}</p>

    <h2>{{ tr('security.lib.h') }}</h2>
    <p>{{ tr('security.lib.p') }}</p>

    <h2>{{ tr('security.report.h') }}</h2>
    <p>
      {{ tr('security.report.p') }}
      <a href="/.well-known/security.txt" data-testid="security-txt">{{ tr('security.report.link') }}</a>
    </p>

    <p class="muted foot">{{ tr('security.privacy') }}</p>
  </main>
</template>

<style scoped>
.security {
  max-width: 52rem;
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
h2 {
  font-size: var(--fs-lg);
  margin: var(--sp-5) 0 var(--sp-2);
}
.lead {
  font-size: var(--fs-md);
}
.scroll {
  overflow-x: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-sm);
}
th,
td {
  text-align: left;
  vertical-align: top;
  padding: var(--sp-2) var(--sp-3);
  border-bottom: 1px solid var(--line, currentColor);
}
thead th {
  font-weight: var(--fw-semi);
}
tbody th {
  font-weight: var(--fw-semi);
}
.foot {
  margin-top: var(--sp-6);
  font-size: var(--fs-sm);
}
a {
  color: inherit;
}
</style>
