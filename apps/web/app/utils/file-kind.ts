/**
 * The one set of file types RetroBoard saves (change export-consolidation, task 2.1): the same icon, media type and name
 * for a format wherever it is offered. Pure.
 */
export const FILE_KINDS = {
  md: { ext: 'md', mime: 'text/markdown', icon: 'lucide:file-text' },
  csv: { ext: 'csv', mime: 'text/csv', icon: 'lucide:file-spreadsheet' },
  tsv: { ext: 'tsv', mime: 'text/tab-separated-values', icon: 'lucide:sheet' },
  json: { ext: 'json', mime: 'application/json', icon: 'lucide:file-json' },
  jsonl: { ext: 'jsonl', mime: 'application/x-ndjson', icon: 'lucide:file-code' },
  html: { ext: 'html', mime: 'text/html', icon: 'lucide:file-chart-column' },
  sqlite: { ext: 'sqlite', mime: 'application/vnd.sqlite3', icon: 'lucide:database' },
  retro: { ext: 'retro', mime: 'application/octet-stream', icon: 'lucide:file-lock' },
  retroteam: { ext: 'retroteam', mime: 'application/json', icon: 'lucide:users' },
  sealed: { ext: 'sealed', mime: 'application/json', icon: 'lucide:file-key' },
  txt: { ext: 'txt', mime: 'text/plain', icon: 'lucide:file-text' },
} as const

export type FileKind = keyof typeof FILE_KINDS

/** The kind of a file name; a name of no known extension is plain text. */
export function kindOf(name: string): FileKind {
  const ext = name.slice(name.lastIndexOf('.') + 1).toLowerCase()
  return Object.hasOwn(FILE_KINDS, ext) ? (ext as FileKind) : 'txt'
}

export const slugOf = (title: string, fallback = 'retro'): string =>
  title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || fallback

/** The day of this device, YYYY-MM-DD. */
export const dayOf = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** `<board>[-<qualifier>]-<date>.<ext>`: the same name for the same board and format, wherever it is saved from. */
export function fileName(base: string, kind: FileKind, date: Date, qualifier = ''): string {
  return `${slugOf(base)}${qualifier ? `-${qualifier}` : ''}-${dayOf(date)}.${FILE_KINDS[kind].ext}`
}
