import type { FormatLang } from '@retroboard/protocol'
import site from '../../site.json'

/** The head of a prerendered public page that exists in French and English: description, share preview, canonical and language links. */
export function publicPageHead(
  lang: FormatLang,
  paths: Record<FormatLang, string>,
  title: string,
  description: string,
  image?: string,
) {
  const url = (l: FormatLang) => site.origin + paths[l]
  const other: FormatLang = lang === 'fr' ? 'en' : 'fr'
  useHead({
    title,
    htmlAttrs: { lang },
    meta: [
      { name: 'description', content: description },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url(lang) },
      ...(image ? [{ property: 'og:image', content: site.origin + image }] : []),
      { property: 'og:locale', content: lang === 'en' ? 'en_US' : 'fr_FR' },
      { name: 'twitter:card', content: image ? 'summary_large_image' : 'summary' },
    ],
    link: [
      { rel: 'canonical', href: url(lang) },
      { rel: 'alternate', hreflang: lang, href: url(lang) },
      { rel: 'alternate', hreflang: other, href: url(other) },
      { rel: 'alternate', hreflang: 'x-default', href: url('fr') },
    ],
  })
}
