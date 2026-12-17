/**
 * Jira in (change jira-estimation-import, ADR-0043): pure parsers for what a person copies out of Jira, no token and no request.
 * Three inputs become the same list of stories: a "current fields" CSV export, a copied issue list (rich clipboard table or
 * tab-separated text) and a list of keys or links. Nothing here evaluates, fetches or renders anything: a cell is text, bounded
 * in size, stripped of control characters, and every row that fails is named instead of dropped.
 */

/** Rows read from one input, cells of a row and characters of the input: the caps of the preview. */
export const IMPORT_MAX_ROWS = 10_000
export const IMPORT_MAX_CELL = 2_000
export const IMPORT_MAX_INPUT = 5_000_000
/** Code points kept of a title and of an estimate. */
export const TITLE_MAX = 200
export const ESTIMATE_MAX = 6

export interface ImportedStory {
  /** Issue key, `PROJ-123`, upper case; null for a story typed without one. */
  readonly key: string | null
  readonly title: string
  readonly type: string
  readonly status: string
  /** The estimate the issue already holds, as a card, or null. */
  readonly estimate: string | null
  /** A link read from the input; only https. Whether it is kept is decided against the room's Jira site (`issueLink`). */
  readonly link: string | null
}

export type RowErrorReason = 'no-key-or-title' | 'too-large' | 'malformed'
export interface RowError {
  readonly row: number
  readonly reason: RowErrorReason
}
export type ImportNotice = 'too-many-rows' | 'input-too-large' | 'unreadable' | 'empty'

export interface ImportResult {
  readonly source: 'csv' | 'table' | 'text' | 'keys'
  readonly stories: readonly ImportedStory[]
  readonly errors: readonly RowError[]
  readonly notices: readonly ImportNotice[]
  /** The columns of the input, in order, and the ones that look like the team's estimate field: the mapping step offers them. */
  readonly columns: readonly string[]
  readonly estimateCandidates: readonly string[]
  /** The column the estimates were read from, or null. */
  readonly estimateColumn: string | null
}

export interface ImportOptions {
  /** The column the person mapped as the estimate; remembered per room by the caller. */
  readonly estimateColumn?: string | null
  /** The rich clipboard flavour of a paste, when there is one; the plain text is the fallback. */
  readonly html?: string
}

export const KEY_RE = /^[A-Z][A-Z0-9_]{1,19}-\d{1,9}$/
const KEY_IN_TEXT = /\b([A-Za-z][A-Za-z0-9_]{1,19}-\d{1,9})\b/g
const TYPES = new Set([
  'story',
  'bug',
  'task',
  'epic',
  'sub-task',
  'subtask',
  'improvement',
  'new feature',
  'technical task',
  'récit',
  'tâche',
  'anomalie',
  'bogue',
  'sous-tâche',
])
const SIZES = new Set(['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'])
const NUMBER_RE = /^\d{1,4}([.,]\d{1,2})?$/

const CONTROL_RE = new RegExp(
  // eslint-disable-next-line no-control-regex -- control characters are exactly what the value must not hold
  '[\\u0000-\\u0008\\u000b-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u2028-\\u202e\\u2066-\\u2069\\ufeff\\ufffd]',
  'g',
)

/** A cell as plain text: no control or bidi character, one line, trimmed. An apostrophe our own CSV writer put before a formula character goes. */
export function cleanCell(raw: string): string {
  const text = raw.replace(CONTROL_RE, '').replace(/\s+/g, ' ').trim()
  return /^'[=+\-@]/.test(text) ? text.slice(1) : text
}

const clip = (text: string, max: number): string => [...text].slice(0, max).join('')

/** What a person reads as a card: `5`, `5.0` and `5,0` are `5`, `0.5` is `½`, a size is upper case; anything else is no estimate. */
export function normalizeEstimate(raw: string): string | null {
  const text = cleanCell(raw)
  if (SIZES.has(text.toUpperCase())) return text.toUpperCase()
  if (text === '½') return text
  if (!NUMBER_RE.test(text)) return null
  const n = Number(text.replace(',', '.'))
  if (n === 0.5) return '½'
  const card = String(n)
  return card.length <= ESTIMATE_MAX ? card : null
}

/** Decodes bytes read from a file: invalid sequences become the replacement character, which a cell then loses. */
export const decodeUtf8 = (bytes: Uint8Array): string => new TextDecoder().decode(bytes)

// ---------------------------------------------------------------- CSV

/** The delimiter of a header line: the one of comma, semicolon and tab that splits it into most cells outside quotes. */
export function detectDelimiter(firstLine: string): ',' | ';' | '\t' {
  const counts = { ',': 0, ';': 0, '\t': 0 }
  let quoted = false
  for (const ch of firstLine) {
    if (ch === '"') quoted = !quoted
    else if (!quoted && ch in counts) counts[ch as keyof typeof counts]++
  }
  if (counts['\t'] > 0 && counts['\t'] >= counts[','] && counts['\t'] >= counts[';']) return '\t'
  return counts[';'] > counts[','] ? ';' : ','
}

/** RFC 4180 records: quoted cells hold delimiters, quotes (`""`) and line breaks. A blank line is no record; at most `maxRows` records are kept. */
export function parseDelimited(
  text: string,
  delimiter: string,
  maxRows: number,
): { rows: string[][]; truncated: boolean; unterminated: boolean } {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const endRow = (): void => {
    row.push(cell)
    cell = ''
    if (row.length > 1 || row[0] !== '') rows.push(row)
    row = []
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quoted) {
      if (ch !== '"') cell += ch
      else if (text[i + 1] === '"') {
        cell += '"'
        i++
      } else quoted = false
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') endRow()
    else cell += ch
  }
  endRow()
  return { rows: rows.slice(0, maxRows), truncated: rows.length > maxRows, unterminated: quoted }
}

// ---------------------------------------------------------------- columns

/** `title` is always set before a row is read: the header holds a title column and a copied list gets the longest cell. */
interface Fields {
  key: string | null
  title: string | undefined
  type: string
  status: string
  estimate: string | null
  link: string | undefined
}
type Field = Exclude<keyof Fields, 'estimate' | 'link'> | 'link'
const HEADERS: Record<Field, RegExp> = {
  key: /^(issue ?key|key|clé( de (l.)?ticket)?)$/i,
  title: /^(summary|title|résumé|titre|name)$/i,
  type: /^(issue ?type|type( de ticket)?|type d.(issue|élément))$/i,
  status: /^(status|statut|état)$/i,
  link: /^(url|link|lien|issue ?url)$/i,
}
const ESTIMATE_HEADER = /story ?points?|story point estimate|points? d.(effort|histoire)|estimation|estimate|\bsp\b/i
const NOT_AN_ESTIMATE = /original|remaining|restant|time|temps|logged|aggregate|Σ|sprint|rank|due/i

const headerField = (name: string): Field | undefined =>
  (Object.keys(HEADERS) as Field[]).find((f) => HEADERS[f].test(cleanCell(name)))
const isEstimateHeader = (name: string): boolean => ESTIMATE_HEADER.test(name) && !NOT_AN_ESTIMATE.test(name)

/** True for a first row that names columns: it holds a key column and a title column. */
const isHeader = (row: readonly string[]): boolean => {
  const f = new Set(row.map(headerField))
  return f.has('key') && f.has('title')
}

/** The link as an `https` URL without a login in it, or null: any other scheme, a malformed text and no text at all give null. */
function safeHttps(raw: string | undefined): string | null {
  try {
    const url = new URL(raw!)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch {
    return null
  }
}

const keyOf = (raw: string): string | null => {
  const k = cleanCell(raw).toUpperCase()
  return KEY_RE.test(k) ? k : null
}

const emptyFields = (): Fields => ({
  key: null,
  title: undefined,
  type: '',
  status: '',
  estimate: null,
  link: undefined,
})

/** The row's fields as a story, or the reason it fails. Titles are bounded; a cell beyond the cell cap fails the whole row. */
function toStory(f: Fields, rawLength: number): ImportedStory | RowErrorReason {
  if (rawLength > IMPORT_MAX_CELL) return 'too-large'
  const key = f.key === null ? null : keyOf(f.key)
  const title = clip(cleanCell(f.title!), TITLE_MAX)
  if (!key && !title) return 'no-key-or-title'
  return {
    key,
    title,
    type: clip(cleanCell(f.type), 30),
    status: clip(cleanCell(f.status), 30),
    estimate: f.estimate === null ? null : normalizeEstimate(f.estimate),
    link: safeHttps(f.link),
  }
}

const plain = (
  source: ImportResult['source'],
  stories: readonly ImportedStory[],
  notices: readonly ImportNotice[],
): ImportResult => ({ source, stories, errors: [], notices, columns: [], estimateCandidates: [], estimateColumn: null })

function fromTable(
  source: 'csv' | 'table' | 'text',
  rows: readonly (readonly string[])[],
  options: ImportOptions,
  notices: ImportNotice[],
  links?: readonly (readonly (string | undefined)[])[],
): ImportResult {
  const header = isHeader(rows[0]!) ? rows[0]!.map(cleanCell) : null
  const skip = header ? 1 : 0
  if (rows.length - skip > IMPORT_MAX_ROWS) notices.push('too-many-rows')
  const candidates = header ? header.filter(isEstimateHeader) : []
  const wanted = options.estimateColumn
  const estimateColumn = wanted && header?.includes(wanted) ? wanted : (candidates[0] ?? null)
  const map = new Map<number, keyof Fields>()
  const keyAt = header?.findIndex((name) => headerField(name) === 'key')
  header?.forEach((name, i) => {
    const f = headerField(name)
    if (f && ![...map.values()].includes(f)) map.set(i, f)
    else if (name === estimateColumn && ![...map.values()].includes('estimate')) map.set(i, 'estimate')
  })
  const stories: ImportedStory[] = []
  const errors: RowError[] = []
  rows.slice(skip, skip + IMPORT_MAX_ROWS).forEach((cells, n) => {
    const fields = emptyFields()
    const largest = Math.max(...cells.map((c) => c.length))
    if (header) {
      for (const [i, f] of map) fields[f] = cells[i] ?? ''
      fields.link ||= links?.[n + skip]![keyAt!]
    } else guess(cells, fields, links?.[n])
    const story = toStory(fields, largest)
    if (typeof story === 'string') errors.push({ row: n + skip + 1, reason: story })
    else stories.push(story)
  })
  return { source, stories, errors, notices, columns: header ?? [], estimateCandidates: candidates, estimateColumn }
}

/** A copied list has no header: the key is the cell shaped like one, a type is a known type, an estimate a number or a size, the title the longest of the rest. */
function guess(cells: readonly string[], fields: Fields, links: readonly (string | undefined)[] | undefined): void {
  const rest: string[] = []
  cells.forEach((cell, i) => {
    const text = cleanCell(cell)
    if (!fields.key && keyOf(text)) {
      fields.key = text
      fields.link ||= links?.[i]
    } else if (!fields.type && TYPES.has(text.toLowerCase())) fields.type = text
    else if (!fields.estimate && normalizeEstimate(text) !== null) fields.estimate = text
    else if (text) rest.push(text)
  })
  const title = rest.reduce<string | undefined>(
    (best, r) => (best === undefined || r.length > best.length ? r : best),
    undefined,
  )
  fields.title = title ?? ''
  fields.status = rest.find((r) => r !== title) ?? ''
}

// ---------------------------------------------------------------- HTML (a clipboard table)

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decodeEntities = (s: string): string =>
  s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (m, e: string) => {
    if (e[0] === '#') {
      const cp = e[1]!.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : ''
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })

/** The rows of the first `<table>` of a fragment, with the first `https` link of each cell: a linear scan, no DOM, nothing rendered or fetched. */
export function parseHtmlTable(html: string): { rows: string[][]; links: (string | undefined)[][] } {
  const rows: string[][] = []
  const links: (string | undefined)[][] = []
  let cells: string[] = []
  let cellLinks: (string | undefined)[] = []
  let text = ''
  let href: string | undefined
  let inCell = false
  let skip = ''
  const closeCell = (): void => {
    if (!inCell) return
    cells.push(decodeEntities(text))
    cellLinks.push(href || undefined)
    inCell = false
    text = ''
    href = undefined
  }
  const closeRow = (): void => {
    closeCell()
    if (cells.length) {
      rows.push(cells)
      links.push(cellLinks)
    }
    cells = []
    cellLinks = []
  }
  let i = 0
  while (rows.length <= IMPORT_MAX_ROWS) {
    const lt = html.indexOf('<', i)
    if (inCell && !skip) text += html.slice(i, lt === -1 ? html.length : lt)
    if (lt === -1) break
    const gt = html.indexOf('>', lt)
    if (gt === -1) break
    const tag = html.slice(lt + 1, gt)
    i = gt + 1
    const name = /^\/?[a-z0-9]+/i.exec(tag)?.[0].toLowerCase()
    if (skip) {
      if (name === `/${skip}`) skip = ''
      continue
    }
    switch (name) {
      case 'script':
      case 'style':
        skip = name
        break
      case 'tr':
      case '/tr':
        closeRow()
        break
      case '/table':
        closeRow()
        if (rows.length) return { rows, links }
        break
      case 'td':
      case 'th':
        closeCell()
        inCell = true
        break
      case '/td':
      case '/th':
        closeCell()
        break
      case 'br':
      case '/p':
      case '/div':
        if (inCell) text += ' '
        break
      case 'a':
        if (inCell && href === undefined) {
          const attr = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i
            .exec(tag)
            ?.slice(1)
            .find((v) => v !== undefined)
          href = (attr === undefined ? null : safeHttps(decodeEntities(attr))) ?? ''
        }
        break
    }
  }
  closeRow()
  return { rows, links }
}

// ---------------------------------------------------------------- keys and links

/** Keys of a free text (a list, a board link, a filter link): each key once, in order, with the link when the line holds one that names the key. */
export function parseKeys(text: string): ImportedStory[] {
  const seen = new Set<string>()
  const stories: ImportedStory[] = []
  for (const line of text.split('\n')) {
    const link = safeHttps(line.match(/https:\/\/\S+/)?.[0])
    for (const m of line.matchAll(KEY_IN_TEXT)) {
      const key = m[1]!.toUpperCase()
      if (!seen.has(key) && KEY_RE.test(key)) {
        seen.add(key)
        stories.push({
          key,
          title: '',
          type: '',
          status: '',
          estimate: null,
          link: link?.toUpperCase().includes(key) ? link : null,
        })
      }
    }
  }
  return stories.slice(0, IMPORT_MAX_ROWS)
}

// ---------------------------------------------------------------- entry point

/** A table with nothing in it is an empty input, not an empty import. */
const orEmpty = (result: ImportResult): ImportResult =>
  result.stories.length || result.errors.length ? result : { ...result, notices: [...result.notices, 'empty'] }

/** One entry for a paste, a dropped file or a typed list: what the input looks like decides the parser. */
export function parseJiraInput(input: string, options: ImportOptions = {}): ImportResult {
  const notices: ImportNotice[] = []
  if (input.length > IMPORT_MAX_INPUT || (options.html?.length ?? 0) > IMPORT_MAX_INPUT)
    return plain('text', [], ['input-too-large'])
  if (options.html) {
    const { rows, links } = parseHtmlTable(options.html)
    if (rows.length) return orEmpty(fromTable('table', rows, options, notices, links))
  }
  const text = input.startsWith('﻿') ? input.slice(1) : input
  const delimiter = detectDelimiter(text.split('\n', 1)[0]!)
  const parsed = parseDelimited(text, delimiter, IMPORT_MAX_ROWS + 2)
  if (parsed.unterminated) notices.push('unreadable')
  if (parsed.rows.length && (isHeader(parsed.rows[0]!) || delimiter === '\t'))
    return orEmpty(fromTable(delimiter === '\t' ? 'text' : 'csv', parsed.rows, options, notices))
  const stories = parseKeys(text)
  return plain('keys', stories, stories.length ? notices : [...notices, 'empty'])
}
