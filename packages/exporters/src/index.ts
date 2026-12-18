import { csvCell } from './csv'
import { buildColumnItems, type ReportEstimation, type TicketState } from '@retroboard/application'
import { toEstimatesMarkdown } from './estimation-export'
import { estimationMarkdown } from './estimation-section'
import { countsHidden, type Snapshot } from '@retroboard/domain'

/** Label provider, so exporters stay pure and language-agnostic. Keys are the `export.*` i18n keys. */
export type ExportLabels = (
  key:
    | 'export.noNote'
    | 'export.votes'
    | 'export.score'
    | 'export.csv.ups'
    | 'export.csv.downs'
    | 'export.actions'
    | 'export.noAction'
    | 'export.csv.column'
    | 'export.csv.group'
    | 'export.csv.note'
    | 'export.csv.votes'
    | 'export.csv.author'
    | 'export.csv.estimate'
    | 'export.estimation'
    | 'estimate.export.col.ticket'
    | 'estimate.export.col.title'
    | 'estimate.export.col.estimate'
    | 'estimate.state.estimated'
    | 'estimate.state.open'
    | 'estimate.state.parked'
    | 'estimate.state.split',
  params?: { n: number; up?: number; down?: number },
) => string

export interface ExportMeta {
  date: Date
  labels: ExportLabels
  /** The estimation of the board, when it has one: a table of its tickets after the actions. */
  estimation?: ReportEstimation | null
}

/** One line: each line trimmed, empty ones dropped, joined by a space (no regex, so a long run of spaces stays linear). */
export const oneLine = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .join(' ')

export function toMarkdown(s: Snapshot, meta: ExportMeta): string {
  const t = meta.labels
  const secret = countsHidden(s.settings)
  const lines: string[] = [`# ${s.settings.title}`, '', `_${meta.date.toISOString().slice(0, 10)}_`, '']
  for (const col of s.columns) {
    lines.push(`## ${col.title}`, '')
    const items = buildColumnItems(s, col.id, secret ? 'time' : 'votes')
    if (!items.length) lines.push(t('export.noNote'), '')
    // Up and down style: the score with its ups and downs; dots: the count.
    const votes = (n: number, x: { ups?: number | null; downs?: number | null }) =>
      secret
        ? ''
        : ` (${x.ups == null ? t('export.votes', { n }) : t('export.score', { n, up: x.ups, down: x.downs ?? 0 })})`
    for (const it of items) {
      if (it.kind === 'note') {
        lines.push(
          `- ${oneLine(it.note.text)}${votes(it.votes, it.note)}${it.note.author ? ` - ${it.note.author}` : ''}`,
        )
      } else {
        lines.push(`- **${oneLine(it.title)}**${votes(it.votes, it.group)}`)
        for (const n of it.notes) lines.push(`  - ${oneLine(n.text)}${n.author ? ` - ${n.author}` : ''}`)
      }
    }
    if (items.length) lines.push('')
  }
  lines.push(`## ${t('export.actions')}`, '')
  if (!s.actions.length) lines.push(t('export.noAction'))
  for (const a of s.actions) lines.push(`- [${a.done ? 'x' : ' '}] ${oneLine(a.text)}${a.owner ? ` (${a.owner})` : ''}`)
  lines.push(
    ...estimationMarkdown(meta.estimation, t('export.estimation'), (tickets) =>
      toEstimatesMarkdown(tickets, {
        ticket: t('estimate.export.col.ticket'),
        title: t('estimate.export.col.title'),
        estimate: t('estimate.export.col.estimate'),
        state: (state) => t(`estimate.state.${state as TicketState}`),
      }),
    ),
  )
  return lines.join('\n') + '\n'
}

const estimateById = (e: ReportEstimation | null | undefined) =>
  new Map(e?.tickets.map((t) => [t.id, t.estimate ?? '']))

/** `estimation`: one more column, the estimate of the ticket a note is (empty for the other notes). */
export function toCsv(s: Snapshot, labels: ExportLabels, estimation?: ReportEstimation | null): string {
  const estimates = estimateById(estimation)
  /** The extra column exists only with an estimation. */
  const more = (cell: () => string) => (estimation ? [cell()] : [])
  const col = new Map(s.columns.map((c) => [c.id, c.title]))
  const group = new Map(s.groups.map((g) => [g.id, g]))
  const updown = s.settings.voteStyle === 'updown'
  const rows = [
    [
      labels('export.csv.column'),
      labels('export.csv.group'),
      labels('export.csv.note'),
      labels('export.csv.votes'),
      ...(updown ? [labels('export.csv.ups'), labels('export.csv.downs')] : []),
      labels('export.csv.author'),
      ...more(() => labels('export.csv.estimate')),
    ],
  ]
  for (const n of s.notes) {
    const g = n.groupId ? group.get(n.groupId) : undefined
    rows.push([
      col.get(n.columnId) ?? '',
      g ? (g.title ?? '') : '',
      n.text,
      n.votes === null ? '' : String(n.votes),
      ...(updown ? [n.ups == null ? '' : String(n.ups), n.downs == null ? '' : String(n.downs)] : []),
      n.author ?? '',
      ...more(() => estimates.get(n.id) ?? ''),
    ])
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
}

/** Board content without per-viewer fields (mine, voted). */
export function toJson(s: Snapshot, estimation?: ReportEstimation | null): string {
  const { settings, columns, notes, groups, actions } = s
  return JSON.stringify(
    {
      settings,
      columns,
      notes: notes.map(({ mine: _m, voted: _v, myChoice: _c, ...n }) => n),
      groups: groups.map(({ myChoice: _c, ...g }) => g),
      actions,
      ...(estimation ? { estimation } : {}),
    },
    null,
    2,
  )
}

/** Jira's default workflow names, so the file imports as-is (Jira > Import issues from CSV). */
const JIRA_STATUS = {
  todo: 'To Do',
  doing: 'In Progress',
  done: 'Done',
  blocked: 'Blocked',
  dropped: "Won't Do",
} as const

/** Actions only, with the column names Jira's CSV importer maps by default. */
export function toActionsCsv(s: Pick<Snapshot, 'actions' | 'settings'>): string {
  const rows = [['Summary', 'Assignee', 'Status', 'Due Date', 'Description', 'Labels']]
  for (const a of s.actions) {
    const description = `Retro: ${s.settings.title}${a.carriedFrom ? ` (carried over from ${a.carriedFrom})` : ''}`
    rows.push([
      a.text,
      a.owner,
      JIRA_STATUS[a.status],
      a.due ?? '',
      description,
      `retro:${s.settings.title.replace(/\s+/g, '-')}`,
    ])
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n') + '\n'
}
export * from './report-html'
export * from './report-encrypted'
export * from './destinations'
export * from './jira-import'
export * from './jira-export'
export * from './poker-export'
export * from './sqlite'
export * from './repository'
export { csvCell } from './csv'
export * from './estimation-export'
