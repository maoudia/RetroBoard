/** Typed dictionaries and pure translation helpers. The reactive current locale lives in the web app. */
import { en } from './en'
import { fr } from './fr'
import { pseudolocalize } from './pseudo'

export type Locale = 'fr' | 'en'
export { en } from './en'
export { fr } from './fr'
export { SECURITY, type SecurityKey } from './security'
export { BRAND, type BrandKey } from './brand'
export { PSEUDO_LANG, pseudolocalize, wantsPseudo } from './pseudo'

/** Display order everywhere: English first, then French, then future languages. */
export const LOCALES: readonly { id: Locale; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'fr', label: 'Français' },
]
export type LocalePref = Locale | 'auto'

export type MessageKey = keyof typeof fr
/** Plural keys are written `base.one` / `base.other` and called with `t('base', { n })`. */
export type MessageBase = MessageKey extends infer K ? (K extends `${infer B}.${'one' | 'other'}` ? B : K) : never

const DICTS: Record<Locale, Record<MessageKey, string>> = { fr, en }
/** Messages of a lazy page, added when its chunk loads (the poker pages): the shared dictionaries stay inside every page's entry budget. */
const EXTRA: Record<Locale, Record<string, string>> = { fr: {}, en: {} }

/** Adds the messages of a lazy page to a language; `translate` and `translatePseudo` then find them as any other key. */
export function registerMessages(locale: Locale, messages: Readonly<Record<string, string>>): void {
  Object.assign(EXTRA[locale], messages)
}

export function detectLocale(pref: LocalePref, langs: readonly string[] = []): Locale {
  if (pref !== 'auto') return pref
  for (const l of langs) {
    const base = l.toLowerCase().split('-')[0]
    if (base === 'fr' || base === 'en') return base
  }
  return 'en'
}

export type Params = Record<string, string | number>

/** The raw template of a key in a language (French when the language lacks it), or undefined when no dictionary has it. */
function lookup(locale: Locale, key: string, params?: Params): string | undefined {
  const base = DICTS[locale] as Record<string, string>
  const extra = EXTRA[locale]
  const find = (k: string) => extra[k] ?? base[k]
  let k = key
  if (params && typeof params.n === 'number') {
    const cat = new Intl.PluralRules(locale).select(params.n) === 'one' ? 'one' : 'other'
    if (find(`${key}.${cat}`) !== undefined) k = `${key}.${cat}`
  }
  return find(k) ?? EXTRA.fr[k] ?? (fr as Record<string, string>)[k]
}

const fill = (raw: string, params?: Params) =>
  params ? raw.replace(/\{(\w+)\}/g, (_, name: string) => String(params[name] ?? `{${name}}`)) : raw

export function translate(locale: Locale, key: string, params?: Params): string {
  return fill(lookup(locale, key, params) ?? key, params)
}

/** The pseudo-locale: French made longer. A key that no dictionary has comes back bare, without markers, so it stays visible. */
export function translatePseudo(key: string, params?: Params): string {
  const raw = lookup('fr', key, params)
  return raw === undefined ? key : fill(pseudolocalize(raw), params)
}
