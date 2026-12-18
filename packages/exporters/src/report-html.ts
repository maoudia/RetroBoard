import type { ColumnItem, Report, ReportEstimation } from '@retroboard/application'

/** " [Pinned] [Frozen]" after an idea, empty when it carries no mark (changes note-pin, note-freeze). */
export function itemMarks(it: ColumnItem, t: (key: string) => string): string {
  const x = it.kind === 'note' ? it.note : it.group
  return `${x.pinned ? ` [${t('note.pinned')}]` : ''}${x.frozen ? ` [${t('note.frozen')}]` : ''}`
}

/** Label provider: `report.*`, `agenda.phase.*` and `actions.status.*` i18n keys. */
export type ReportLabels = (key: string, params?: Record<string, string | number>) => string

/** Escapes text for HTML content and attribute values. */
export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

const minutes = (ms: number) => `${Math.round(ms / 60_000)} min`

/** Styles of the standalone file: readable on screen, clean when printed to PDF. */
export const REPORT_CSS = `
:root{color-scheme:light;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d1d1f;line-height:1.5}
body{max-width:52rem;margin:0 auto;padding:2rem 1.25rem}
h1{margin:0 0 .2rem}h2{margin:2rem 0 .6rem;font-size:1.2rem;border-bottom:1px solid #d2d2d7;padding-bottom:.3rem}
.muted{color:#6e6e73}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:.6rem}
.kpi{border:1px solid #d2d2d7;border-radius:10px;padding:.6rem .8rem}.kpi b{display:block;font-size:1.5rem}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:.35rem .5rem;border-bottom:1px solid #e5e5ea;vertical-align:top}
ul{padding-left:1.2rem}.v{white-space:nowrap;color:#6e6e73}
@page{size:A4;margin:16mm 14mm}
@media print{:root{font-size:11pt}body{max-width:none;padding:0}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}
h2,h3{break-after:avoid}table,ul{break-inside:auto}tr,li,.kpi{break-inside:avoid}thead{display:table-header-group}.grid{grid-template-columns:repeat(5,1fr)}}
`

const oneLineTitle = (s: string) => s.replace(/\s+/g, ' ').trim()

/** The count line of the estimation section, in every writer. */
export const estimationCounts = (e: ReportEstimation, t: ReportLabels): string =>
  t('report.estimation.counts', {
    estimated: e.summary.estimated,
    parked: e.summary.parked,
    split: e.summary.split,
    total: e.summary.total,
  })

/** The Estimation section as HTML: counts, rounds per ticket, then a table with a line per ticket (no card by person). */
export const estimationHtml = (
  e: ReportEstimation | undefined,
  t: ReportLabels,
  x: (s: string) => string,
): string[] => {
  if (!e) return []
  const rows = e.tickets
    .map(
      (k) =>
        `<tr><td>${x(oneLineTitle(`${k.key ?? ''} ${k.title}`))}</td><td>${x(k.estimate ?? t(`estimate.state.${k.state}`))}</td><td>${k.rounds}</td></tr>`,
    )
    .join('')
  const trend = e.trend.length ? `<p>${x(t('report.estimation.trend'))}: ${e.trend.join(', ')}</p>` : ''
  return [
    `<h2>${x(t('report.estimation'))}</h2><p>${x(estimationCounts(e, t))}</p>${trend}<table><thead><tr><th>${x(t('estimate.export.col.title'))}</th><th>${x(t('estimate.export.col.estimate'))}</th><th>${x(t('report.estimation.rounds'))}</th></tr></thead><tbody>${rows}</tbody></table>`,
  ]
}

/** The retro report as one self-contained HTML file (no script, no external resource). */
export function toReportHtml(r: Report, t: ReportLabels, o: { actionsOnly?: boolean } = {}): string {
  const e = escapeHtml
  const votes = (n: number) => (r.votesHidden ? '' : ` <span class="v">${e(t('report.votesN', { n }))}</span>`)
  const out: string[] = []
  out.push(
    `<!doctype html><html lang="${e(t('report.lang'))}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`,
  )
  out.push(`<title>${e(r.title)} - ${e(t('report.title'))}</title><style>${REPORT_CSS}</style></head><body>`)
  out.push(`<h1>${e(r.title)}</h1><p class="muted">${e(t('report.title'))} - ${e(r.date)}</p>`)

  if (!o.actionsOnly) {
    const m = r.metrics
    out.push(`<h2>${e(t('report.metrics'))}</h2><div class="grid">`)
    const kpi = (label: string, value: string) => out.push(`<div class="kpi"><b>${e(value)}</b>${e(label)}</div>`)
    kpi(t('report.participants'), String(m.participants))
    kpi(t('report.ideas'), String(m.ideas))
    kpi(t('report.votes'), m.votes === null ? '-' : String(m.votes))
    kpi(t('report.clusters'), String(m.clusters))
    kpi(t('report.actions'), String(m.actions))
    out.push('</div>')
    if (r.ideasPerAuthor.length) {
      out.push(
        `<p class="muted">${e(t('report.ideasPerAuthor'))}: ${r.ideasPerAuthor.map((a) => `${e(a.author ?? t('report.anonymous'))} (${a.ideas})`).join(', ')}</p>`,
      )
    }

    out.push(`<h2>${e(t('report.podium'))}</h2>`)
    if (r.votesHidden) out.push(`<p class="muted">${e(t('report.votesHidden'))}</p>`)
    else if (!r.podium.length) out.push(`<p class="muted">${e(t('report.noPodium'))}</p>`)
    else out.push(`<ol>${r.podium.map((p) => `<li>${e(p.title)}${votes(p.votes)}</li>`).join('')}</ol>`)

    out.push(`<h2>${e(t('report.ideasByColumn'))}</h2>`)
    for (const c of r.columns) {
      out.push(
        `<h3>${e(c.title)} <span class="v">(${c.ideas})</span>${c.hidden ? ` <span class="v">[${e(t('report.hiddenColumn'))}]</span>` : ''}</h3>`,
      )
      if (!c.items.length) {
        out.push(`<p class="muted">${e(t('report.noIdea'))}</p>`)
        continue
      }
      out.push('<ul>')
      for (const it of c.items) {
        if (it.kind === 'note') out.push(`<li>${e(it.note.text)}${e(itemMarks(it, t))}${votes(it.votes)}</li>`)
        else
          out.push(
            `<li><b>${e(it.title)}</b>${e(itemMarks(it, t))}${votes(it.votes)}<ul>${it.notes.map((n) => `<li>${e(n.text)}</li>`).join('')}</ul></li>`,
          )
      }
      out.push('</ul>')
    }
  }

  out.push(...estimationHtml(r.estimation, t, e))
  out.push(`<h2>${e(t('report.actions'))}</h2>`)
  if (!r.actions.length) out.push(`<p class="muted">${e(t('report.noAction'))}</p>`)
  else {
    out.push(
      `<table><thead><tr><th>${e(t('report.action'))}</th><th>${e(t('report.owner'))}</th><th>${e(t('report.status'))}</th><th>${e(t('report.due'))}</th></tr></thead><tbody>`,
    )
    for (const a of r.actions) {
      const from = a.carriedFrom ? ` <span class="v">(${e(t('report.from', { title: a.carriedFrom }))})</span>` : ''
      out.push(
        `<tr><td>${e(a.text)}${from}</td><td>${e(a.owner || '-')}</td><td>${e(t(`actions.status.${a.status}`))}</td><td>${e(a.due ?? '-')}</td></tr>`,
      )
    }
    out.push('</tbody></table>')
  }
  if (r.carried.total) {
    const parts = Object.entries(r.carried.byStatus).map(([s, n]) => `${e(t(`actions.status.${s}`))}: ${n}`)
    out.push(`<p class="muted">${e(t('report.carried', { n: r.carried.total }))} ${parts.join(', ')}</p>`)
  }

  if (!o.actionsOnly) {
    if (r.agenda) {
      out.push(
        `<h2>${e(t('report.agenda'))}</h2><table><thead><tr><th>${e(t('report.phase'))}</th><th>${e(t('report.planned'))}</th><th>${e(t('report.actual'))}</th></tr></thead><tbody>`,
      )
      for (const p of r.agenda)
        out.push(
          `<tr><td>${e(t(`agenda.phase.${p.kind}`))}</td><td>${minutes(p.plannedMs)}</td><td>${p.actualMs === null ? '-' : minutes(p.actualMs)}</td></tr>`,
        )
      out.push('</tbody></table>')
    }
    if (r.insights.length) {
      out.push(`<h2>${e(t('insight.title'))}</h2><ul>`)
      for (const i of r.insights)
        out.push(
          `<li>${e(t(`insight.${i.id}`, { ...i.n, column: r.columns.find((c) => c.id === i.columnId)?.title ?? '' }))}</li>`,
        )
      out.push('</ul>')
    }
    const trendSentences = r.trends?.lines ?? []
    if (trendSentences.length) {
      out.push(`<h2>${e(t('trends.title'))}</h2><ul>`)
      for (const l of trendSentences) out.push(`<li>${e(t(l.key, l.params))}</li>`)
      out.push('</ul>')
    }
    if (r.talk) {
      out.push(`<h2>${e(t('report.talk'))}</h2><ul>`)
      for (const s of r.talk)
        out.push(
          `<li>${e(s.label ?? t('report.anonymous'))}: ${Math.round(s.share * 100)} % <span class="v">(${minutes(s.ms)})</span></li>`,
        )
      out.push('</ul>')
    }
    if (r.roti) {
      out.push(
        `<h2>${e(t('report.roti'))}</h2><p>${e(t('report.roti.average', { avg: r.roti.average.toFixed(1), n: r.roti.total }))}</p><ul>`,
      )
      r.roti.counts.forEach((n, i) => out.push(`<li>${i + 1} / 5: ${n}</li>`))
      out.push('</ul>')
    }
  }
  out.push(`<p class="muted">${e(t('report.footer'))}</p></body></html>`)
  return out.join('\n')
}
