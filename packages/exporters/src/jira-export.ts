/**
 * Jira out (change jira-estimation-import, ADR-0043): the links of a room's stories and the estimates as a table and a CSV keyed by
 * issue key. Writing into Jira stays a human action of one paste; nothing here calls Jira.
 */
import { csvCell } from './csv'
import { KEY_RE } from './jira-import'

/** One decided story: the key it came from, its title and the estimate the room settled on. */
export interface EstimatedStory { readonly key: string; readonly title: string; readonly estimate: string }

/** The site a person gives for the room: an `https` origin with no login in it. A path, query or fragment is dropped. */
export function parseJiraSite(input: string): string | null {
  let url: URL
  try { url = new URL(input) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password || !url.hostname.includes('.')) return null
  return url.origin
}

/** The link of an issue on the room's Jira site, or null: only a valid key and a valid site give one. */
export function issueLink(site: string | null, key: string): string | null {
  const origin = parseJiraSite(site ?? '')
  return origin !== null && KEY_RE.test(key) ? `${origin}/browse/${key}` : null
}

/** A link read from an import is kept only when it is `https` and on the host of the room's site; otherwise the key's own link stands. */
export function keepLink(site: string | null, link: string | null): string | null {
  const origin = parseJiraSite(site ?? '')
  if (origin === null) return null
  try { const url = new URL(link ?? ''); return url.origin === origin && !url.username && !url.password ? url.href : null } catch { return null }
}

const keyed = (stories: readonly EstimatedStory[]): EstimatedStory[] => stories.filter((s) => KEY_RE.test(s.key))

/** The estimates as a CSV for Jira's CSV import and bulk edit: one row per issue key, the estimate under the field name the room mapped. */
export function toJiraCsv(stories: readonly EstimatedStory[], field: string): string {
  const rows = [['Issue key', 'Summary', field], ...keyed(stories).map((s) => [s.key, s.title, s.estimate])]
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
}

const escapeHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const oneCell = (s: string): string => s.replace(/[\t\r\n]+/g, ' ').trim()

/** The same rows for the clipboard: an HTML table for Jira's table editor and tab-separated text for everything else. */
export function toJiraTable(stories: readonly EstimatedStory[], field: string): { html: string; text: string } {
  const rows = [['Issue key', 'Summary', field], ...keyed(stories).map((s) => [s.key, s.title, s.estimate])]
  const html = `<table>${rows.map((r, i) => `<tr>${r.map((c) => `<t${i ? 'd' : 'h'}>${escapeHtml(c)}</t${i ? 'd' : 'h'}>`).join('')}</tr>`).join('')}</table>`
  return { html, text: rows.map((r) => r.map(oneCell).join('\t')).join('\n') + '\n' }
}
