import type { AttentionNotification } from '@retroboard/application'

type Tr = (key: never, params?: Record<string, string | number>) => string

/**
 * The text of a system notification, built on the device from i18n keys (change attention-and-notifications).
 * Default level: generic words only. Who and the idea or chat text appear only when the policy let them through (levels names and full).
 */
export function notifyText(n: AttentionNotification, t: Tr): { title: string; body: string } {
  const params = { column: n.column ?? '', count: n.count, who: n.who ?? '' }
  const title = t(n.titleKey as never, params)
  const parts: string[] = []
  if (n.count > 1) parts.push(t(n.titleKey.replace(/\.title$/, '.many') as never, params))
  else if (n.who) parts.push(t('attention.notify.by' as never, params))
  if (n.text) parts.push(n.text)
  return { title, body: parts.join(' - ') }
}
