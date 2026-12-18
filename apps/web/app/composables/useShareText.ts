import type { MaybeRefOrGetter } from 'vue'

/** The title and description a public page shares (Open Graph and Twitter), from its own i18n keys (change brand-identity). */
export function useShareText(title: MaybeRefOrGetter<string>, description?: MaybeRefOrGetter<string>) {
  useHead({
    meta: [
      { property: 'og:title', content: title },
      ...(description ? [{ property: 'og:description', content: description }] : []),
    ],
  })
}
