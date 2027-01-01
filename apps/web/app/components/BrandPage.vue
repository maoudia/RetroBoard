<script setup lang="ts">
import type { FormatLang } from '@retroboard/protocol'
import { BRAND, type BrandKey } from '@retroboard/i18n'
import Button from '@retroboard/ui/Button.vue'
import { translate } from '~/i18n'
import { publicPageHead } from '~/utils/public-head'

/**
 * The brand kit (change maoudia-brand-family), the sibling of maoudia.com/brand: the marks to take, the colours to copy, the letters, the
 * material and the voice. The files are rendered from docs/brand/ by `pnpm brand:render`; docs/brand.md is the charter.
 */
const props = defineProps<{ lang: FormatLang }>()
const tr = (key: string) => (key in BRAND.en ? BRAND[props.lang][key as BrandKey] : translate(props.lang, key))
const paths: Record<FormatLang, string> = { fr: '/brand', en: '/en/brand' }
const other: Record<FormatLang, FormatLang> = { fr: 'en', en: 'fr' }
const title = tr('brand.page.title')
const description = tr('brand.page.desc')

/** `ground` is the sheet behind the preview: a one colour mark in Ink would vanish on a dark page. */
const marks = [
  { key: 'mark', file: 'mark.svg', png: 'mark-light.png' },
  { key: 'lockup', file: 'lockup.svg', png: 'lockup-light.png' },
  { key: 'markMono', file: 'mark-mono.svg', png: 'mark-mono.png' },
  { key: 'lockupMono', file: 'lockup-mono.svg', png: 'lockup-mono.png' },
  { key: 'icon', file: 'favicon.svg', png: 'icon-512.png', see: 'icon-512.png' },
] as const
const colours = [
  { key: 'orange', hex: '#FF6900' },
  { key: 'blue', hex: '#2B7FFF' },
  { key: 'ink', hex: '#020618' },
  { key: 'sky', hex: '#E9F0F9' },
] as const
const voice = [1, 2, 3] as const

// The page is prerendered, and the ports of the shared action exist in a browser only.
let actions: ReturnType<typeof useExportAction> | undefined
onMounted(() => {
  actions = useExportAction()
})
const copied = ref('')
async function copy(hex: string) {
  const ok = await actions!.copy({ text: hex, done: `${tr('brand.page.copied')} ${hex}` })
  copied.value = ok ? hex : ''
}

publicPageHead(props.lang, paths, title, description, `/og/${props.lang}.png`)
</script>

<template>
  <main id="main" class="kit brand-doc pane" data-testid="brand-page">
    <BrandSky />
    <nav class="kit-top" :aria-label="tr('brand.page.nav')">
      <NuxtLink to="/"><Icon name="lucide:arrow-left" /> {{ tr('formats.page.home') }}</NuxtLink>
      <a
        :href="paths[other[lang]]"
        :hreflang="other[lang]"
        :lang="other[lang]"
        :aria-label="tr('formats.page.langOtherLabel')"
        data-testid="brand-lang"
        >{{ tr('formats.page.langOther') }}</a
      >
    </nav>

    <h1>{{ tr('brand.page.h1') }}</h1>
    <p>{{ tr('brand.page.lead') }}</p>

    <h2>{{ tr('brand.page.marks') }}</h2>
    <p>{{ tr('brand.page.marks.p') }}</p>
    <ul class="kit-grid">
      <li v-for="m in marks" :key="m.key" class="kit-card" :data-testid="`brand-mark-${m.key}`">
        <svg class="kit-sheet" viewBox="0 0 240 120" aria-hidden="true">
          <rect width="240" height="120" rx="12" fill="#ffffff" />
          <image :href="`/brand/${'see' in m ? m.see : m.file}`" x="30" y="25" width="180" height="70" />
        </svg>
        <h3>{{ tr(`brand.page.${m.key}`) }}</h3>
        <p class="kit-actions">
          <a class="btn" :href="`/brand/${m.file}`" download>
            <Icon name="lucide:download" /> {{ tr('brand.page.download') }} SVG
          </a>
          <a class="btn" :href="`/brand/${m.png}`" download>
            <Icon name="lucide:download" /> {{ tr('brand.page.download') }} PNG
          </a>
        </p>
      </li>
    </ul>

    <h2>{{ tr('brand.page.colours') }}</h2>
    <p>{{ tr('brand.page.colours.p') }}</p>
    <ul class="kit-grid">
      <li v-for="c in colours" :key="c.hex" class="kit-card">
        <svg class="kit-sheet" viewBox="0 0 240 80" aria-hidden="true">
          <rect width="240" height="80" rx="12" :fill="c.hex" />
        </svg>
        <h3>{{ tr(`brand.page.${c.key}`) }}</h3>
        <p>{{ tr(`brand.page.${c.key}.use`) }}</p>
        <Button :data-testid="`brand-copy-${c.key}`" @click="copy(c.hex)">
          <Icon :name="copied === c.hex ? 'lucide:check' : 'lucide:copy'" />
          {{ c.hex }}
          <span class="sr-only">{{ tr('brand.page.copy') }}</span>
        </Button>
      </li>
    </ul>

    <h2>{{ tr('brand.page.letters') }}</h2>
    <p class="display display-lg">{{ tr('brand.page.letters.sample') }}</p>
    <p>{{ tr('brand.page.letters.mona') }}</p>
    <p class="kit-mono">{{ tr('brand.page.letters.mono') }}</p>

    <h2>{{ tr('brand.page.material') }}</h2>
    <p>{{ tr('brand.page.material.p') }}</p>
    <div class="pane-night kit-night">{{ tr('brand.page.material.night') }}</div>

    <h2>{{ tr('brand.page.voice') }}</h2>
    <ul class="kit-grid">
      <li v-for="n in voice" :key="n" class="kit-card">
        <h3>{{ tr(`brand.page.voice.${n}`) }}</h3>
        <p><Icon name="lucide:check" /> {{ tr('brand.page.voice.yes') }}: {{ tr(`brand.page.voice.${n}.yes`) }}</p>
        <p class="kit-no">
          <Icon name="lucide:x" /> {{ tr('brand.page.voice.no') }}: <s>{{ tr(`brand.page.voice.${n}.no`) }}</s>
        </p>
      </li>
    </ul>

    <h2>{{ tr('brand.page.press') }}</h2>
    <p class="kit-actions">
      <a class="btn" href="/brand/social-banner.png" download>
        <Icon name="lucide:download" /> {{ tr('brand.page.press.banner') }}
      </a>
      <a class="btn" :href="`https://www.maoudia.com/${lang}/brand/`" rel="noopener" target="_blank">
        <Icon name="lucide:external-link" /> {{ tr('brand.page.press.family') }}
      </a>
    </p>
  </main>
</template>
