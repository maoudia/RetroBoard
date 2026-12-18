/** The estimates of a board as a Markdown table (change board-estimation-phase, task 1.4). Pure: rows in, text out. */
export interface EstimateTableRow {
  readonly key: string | null
  readonly title: string
  readonly estimate: string | null
  readonly state: string
}

export interface EstimateTableLabels {
  readonly ticket: string
  readonly title: string
  readonly estimate: string
  /** What a ticket with no estimate shows: its state in words ("parked", "to split", "open"). */
  readonly state: (state: string) => string
}

/** A backslash (escaped first, so it cannot cancel the escape of a pipe), a pipe or a line break would break a table cell. */
const cell = (s: string): string =>
  s
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/[\r\n]+/g, ' ')
    .trim()

/** `onlyEstimated`: the tickets that hold an estimate; otherwise every ticket, the others with their state in place of a card. */
export function toEstimatesMarkdown(
  rows: readonly EstimateTableRow[],
  labels: EstimateTableLabels,
  onlyEstimated = false,
): string {
  const shown = onlyEstimated ? rows.filter((r) => r.estimate !== null) : rows
  const head = `| ${labels.ticket} | ${labels.title} | ${labels.estimate} |\n| --- | --- | --- |`
  const body = shown.map(
    (r) => `| ${cell(r.key ?? '')} | ${cell(r.title)} | ${cell(r.estimate ?? labels.state(r.state))} |`,
  )
  return [head, ...body].join('\n') + '\n'
}
