import { isPrivatePath } from '@retroboard/protocol'
import site from '../../site.json'

/**
 * Open Graph and Twitter metadata (change brand-identity): the product name on every page, plus the share image on the public
 * ones. Boards, join and check pages carry the name only and no image, so a pasted board link reveals nothing. A page that
 * knows its own title and description sets `og:title` and `og:description` itself (`useShareText`); the head merges by property.
 */
export default defineNuxtPlugin(() => {
  const route = useRoute()
  const { t, locale } = useT()
  const priv = computed(() => isPrivatePath(route.path))
  const image = computed(() => `${site.origin}/og/${locale.value}.png`)
  useHead({
    meta: [
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: computed(() => t('brand.name')) },
      { property: 'og:title', content: computed(() => t('brand.name')) },
      { property: 'og:locale', content: computed(() => (locale.value === 'en' ? 'en_US' : 'fr_FR')) },
      { name: 'twitter:card', content: computed(() => (priv.value ? 'summary' : 'summary_large_image')) },
      { property: 'og:description', content: computed(() => (priv.value ? undefined : t('share.description'))) },
      { property: 'og:image', content: computed(() => (priv.value ? undefined : image.value)) },
      { name: 'twitter:image', content: computed(() => (priv.value ? undefined : image.value)) },
    ],
  })
})
