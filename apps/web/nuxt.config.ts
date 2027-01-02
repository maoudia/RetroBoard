import { readdirSync, readFileSync } from 'node:fs'
import { COLUMN_ICONS, TEMPLATES } from '@retroboard/domain'
import { formatPath, parseIndexing } from '@retroboard/protocol'
import { parseChangelog } from './app/utils/changelog'
import { PERSONA_ICONS } from './app/utils/avatar'
import { LOOK_KEY } from './app/utils/look'

const appVersion = (
  JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string }
).version

/** The latest releases of CHANGELOG.md, read once at build time for the What's new page (nothing is fetched at runtime); no file, no notes. */
const releaseNotes = (() => {
  try {
    return parseChangelog(readFileSync(new URL('../../CHANGELOG.md', import.meta.url), 'utf8'))
  } catch {
    return []
  }
})()

/** Every page is a prerendered file (ADR-0034): the Worker never has to serve a shell for an app route. */
const pageRoutes = () => [
  ...readdirSync(new URL('./app/pages', import.meta.url), { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('.vue') && !f.includes('[') && !/(^|\/)formats\//.test(f)) // the format pages are listed below, with their trailing slash
    .map((f) => `/${f.replace(/\.vue$/, '').replace(/(^|\/)index$/, '')}`),
  // One page per retro format and language, from the catalogue (change public-launch): a new format needs no page.
  ...(['fr', 'en'] as const).flatMap((lang) => [
    formatPath(null, lang),
    ...TEMPLATES.map((x) => formatPath(x.id, lang)),
  ]),
]

/** `none` keeps every page out of the index (before the launch, self-hosting); `public` indexes the public pages only, private routes add noindex themselves (plugins/robots.ts). */
const site = JSON.parse(readFileSync(new URL('./site.json', import.meta.url), 'utf8')) as { indexing?: unknown }
const robots = parseIndexing(site.indexing) === 'public' ? 'index, follow' : 'noindex, nofollow'

// Icons that are picked at runtime (columns, templates) cannot be found by the static scan.
const dynamicIcons = [
  ...COLUMN_ICONS,
  ...PERSONA_ICONS,
  'users',
  'list-checks',
  'download',
  'share-2',
  'settings',
  'timer',
  'rotate-ccw',
  'play',
  'pause',
  'lock',
  'lock-open',
  'eye',
  'eye-off',
  'ellipsis-vertical',
  'arrow-up-down',
  'x',
  'check',
  'trash',
  'pencil',
  'palette',
  'wand-sparkles',
  'sparkles',
  'layers',
  'ungroup',
  'copy',
  'link',
  'file-text',
  'file-spreadsheet',
  'file-json',
  'send',
  'user-round',
  'chevron-down',
  'moon',
  'arrow-left',
  'arrow-right',
  'arrow-up',
  'arrow-down',
  'plus',
  'wifi-off',
  'loader',
  'columns-3',
  'list-plus',
  'circle-check',
  'triangle-alert',
  'compass',
  'monitor-x',
  'pencil-off',
  'chevrons-down',
  'chevrons-up',
  'octagon-x',
  'scan-line',
  'chevron-left',
  'chevron-right',
  'lock-open',
  'chevron-up',
  'minimize-2',
  'unplug',
  'refresh-cw',
  'folder',
  'square',
  'maximize-2',
  'move-horizontal',
  'bug',
  'lightbulb',
  'message-circle',
  'link-2-off',
  'log-in',
  'download',
  'copy',
  'external-link',
].map((n) => `lucide:${n}`)

export default defineNuxtConfig({
  compatibilityDate: '2025-09-01',
  // Static site: `nuxt generate` emits plain files in .output/public, served by the Worker. The landing is
  // prerendered with its content (ADR-0038) so the first paint comes from the HTML, before any script; every
  // other route stays a client-rendered shell (a board needs the browser: crypto, storage, sockets).
  ssr: true,
  routeRules: {
    '/**': { ssr: false },
    '/': { ssr: true },
    '/formats/**': { ssr: true },
    '/en/formats/**': { ssr: true },
    '/whats-new': { ssr: true },
    '/en/whats-new': { ssr: true },
    '/security': { ssr: true },
    '/en/security': { ssr: true },
    '/brand': { ssr: true },
    '/en/brand': { ssr: true },
    '/scrum-poker': { ssr: true },
    '/en/scrum-poker': { ssr: true },
  },
  devtools: { enabled: false },
  modules: ['@pinia/nuxt', '@nuxt/icon', '@nuxt/eslint'],
  css: [
    '@retroboard/ui/tokens.css',
    '@retroboard/ui/controls.css',
    '~/assets/css/base.css',
    '@retroboard/ui/material.css',
    '@retroboard/ui/table.css',
    '@retroboard/ui/windows.css',
    '@retroboard/ui/charts.css',
    '~/assets/css/motion.css',
    '~/assets/css/celebration.css',
    '~/assets/css/textures.css',
  ],
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'RetroBoard',
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
        { rel: 'icon', type: 'image/x-icon', sizes: '32x32', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
        { rel: 'manifest', href: '/manifest.webmanifest' },
      ],
      meta: [
        { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
        { name: 'robots', content: robots },
        { name: 'referrer', content: 'no-referrer' },
        { name: 'description', content: 'Retrospectives en temps reel, anonymes, avec des themes.' },
      ],
      // A page is readable before its code is there: a button pressed meanwhile is held, then pressed once for the visitor when
      // `plugins/theme.client.ts` says the page answers (change every-window). Inline to be there first; the CSP has its hash.
      script: [
        {
          innerHTML: `(()=>{let b;const h=e=>{const t=e.target.closest('button');if(t){e.preventDefault();e.stopPropagation();b=t}};addEventListener('click',h,true);addEventListener('app-ready',()=>{removeEventListener('click',h,true);if(b&&b.isConnected)b.click()},{once:true})})()`,
        },
        // A prerendered page of the brand is matte from its stylesheet; a visitor who chose another material gets it before the first paint
        // (change home-look). At the end of the body, so the mark of a brand page is there; a board has none and is left alone.
        {
          tagPosition: 'bodyClose',
          innerHTML: `try{const m=JSON.parse(localStorage.getItem('${LOOK_KEY}')).material;if((m==='glass'||m==='soft')&&document.querySelector('.brand-sky'))document.documentElement.dataset.material=m}catch{}`,
        },
      ],
    },
  },
  hooks: {
    // The component catalogue exists in development and in the catalogue build (pnpm e2e:catalogue) only: the production site never ships it.
    'pages:extend'(pages) {
      if (process.env.NODE_ENV === 'development' || process.env.NUXT_PUBLIC_UI_CATALOGUE === 'true') return
      for (let i = pages.length - 1; i >= 0; i--) if (pages[i]!.path === '/dev/components') pages.splice(i, 1)
    },
    // No <link rel="prefetch">: Firefox checks prefetch against default-src 'none' (there is no
    // prefetch-src), so every hint was a CSP violation. Modulepreload of the entry stays.
    'build:manifest'(manifest) {
      for (const entry of Object.values(manifest)) entry.prefetch = false
    },
  },
  icon: {
    mode: 'svg',
    provider: 'none', // never call the Iconify API at runtime: bundle what we use
    fallbackToApi: false,
    serverBundle: 'local',
    // The product pictograms `rb:*` (brand-identity) are bundled like the Lucide icons.
    // `solid:*` are the filled ones: play and pause on a coloured disc, and the logos Lucide no longer has (Simple Icons, CC0).
    customCollections: [
      { prefix: 'rb', dir: './app/assets/icons/rb' },
      { prefix: 'solid', dir: './app/assets/icons/solid' },
    ],
    clientBundle: { icons: dynamicIcons, scan: { globInclude: ['**/*.{vue,ts}'] } },
  },
  runtimeConfig: {
    // Empty: same origin. Set NUXT_PUBLIC_WS_URL=ws://localhost:8787 for `nuxt dev` with `wrangler dev`.
    public: {
      wsUrl: '',
      // Shown in the prefilled bug report (release-please keeps the root package.json up to date).
      appVersion,
      // STUN only (no TURN, no paid service): lets two browsers find a direct path. Comma separated,
      // override with NUXT_PUBLIC_ICE_SERVERS (a self-hosted coturn, for example).
      iceServers: 'stun:stun.cloudflare.com:3478',
      // The public client id of the Microsoft Entra app registration, when it is set at build time (NUXT_PUBLIC_ONEDRIVE_CLIENT_ID).
      // Empty: OneDrive is offered only if the deployment serves one in /providers.json (the Worker setting ONEDRIVE_CLIENT_ID).
      onedriveClientId: '',
      // Shared pointers (live cursors, the laser and their settings) are paused (change cursors-off-for-now). NUXT_PUBLIC_CURSORS_ENABLED=true
      // turns them back on at build time; the flag-on e2e run (pnpm e2e:cursors) does that.
      cursorsEnabled: false,
    },
  },
  // Static hoisting turns constant :style bindings into literal style attributes (innerHTML), which the CSP blocks.
  vue: { compilerOptions: { hoistStatic: false } },
  // Pure static output. Without this, Nitro detects Cloudflare Workers Builds and emits its own
  // worker config (.wrangler/deploy/config.json) that overrides ours and breaks `wrangler deploy`.
  // App routes are files (`new.html`, not `new/index.html`): the asset layer serves `/new` directly instead of a 307
  // to `/new/` on every direct load and every invite link (the guide keeps its folders and trailing slashes).
  nitro: { preset: 'static', prerender: { crawlLinks: false, routes: pageRoutes(), autoSubfolderIndex: false } },
  features: { inlineStyles: false },
  // No _payload.json next to the prerendered landing: its payload is hydrated from the page itself and a client-side
  // navigation renders the route in the browser; the extracted file would only add a request (and under the
  // client-shell route rule it came out as HTML).
  // NuxtLink prefetches the component chunks of the pages a link points to as soon as the link is visible: on the public pages that is the whole
  // board setup and poker bundles (and their CSS) fetched before the visitor asked for them. Prefetch on interaction (hover, focus) only.
  experimental: {
    payloadExtraction: false,
    defaults: { nuxtLink: { prefetch: true, prefetchOn: { visibility: false, interaction: true } } },
  },
  typescript: { strict: true },
  // No component uses the Options API (no data, methods or mixins; the icon component of @iconify/vue is a setup function), so Vue drops that
  // code from the runtime: -1.7 kB gzip in the entry and in the total (2026-12-22).
  vite: {
    vue: { features: { optionsAPI: false } },
    build: { sourcemap: false },
    define: { __RELEASE_NOTES__: JSON.stringify(releaseNotes) },
  },
})
