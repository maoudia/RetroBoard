/**
 * The estimation report (change poker-in-retroboard, task 4.3): the same self-contained file as the retro report (no script, no external resource, no
 * style attribute, so the encrypted variant's CSP holds). It shows the estimates, the rounds to consensus, the verdicts, the stories parked or to split
 * and the participation as a count; a person's card appears only when the session was built with them.
 */
import type { PokerSession, SessionStory } from '@retroboard/application'
import type { PokerLabels } from './poker-session'
import { sealReportHtml } from './report-encrypted'
import { escapeHtml, REPORT_CSS, type ReportLabels } from './report-html'

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()

export function toPokerReportHtml(s: PokerSession, t: PokerLabels & ReportLabels): string {
  const e = escapeHtml
  const name = (x: SessionStory) =>
    `${x.key ? `${x.key} ` : ''}${oneLine(x.title) || t('poker.summary.item', { n: s.stories.indexOf(x) + 1 })}`
  const verdict = (x: SessionStory) => (x.verdict ? t(`poker.verdict.${x.verdict}`) : '-')
  const out: string[] = []
  out.push(
    `<!doctype html><html lang="${e(t('report.lang'))}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`,
  )
  out.push(
    `<title>${e(oneLine(s.title))} - ${e(t('poker.report.title'))}</title><style>${REPORT_CSS}</style></head><body>`,
  )
  out.push(`<h1>${e(oneLine(s.title))}</h1><p class="muted">${e(t('poker.report.title'))} - ${e(s.date)}</p>`)
  out.push(
    `<div class="grid"><div class="kpi"><b>${s.participants}</b>${e(t('poker.report.participants'))}</div><div class="kpi"><b>${s.estimated} / ${s.stories.length}</b>${e(t('poker.report.estimated'))}</div><div class="kpi"><b>${s.rounds}</b>${e(t('poker.report.rounds'))}</div><div class="kpi"><b>${s.total}</b>${e(t('poker.report.total'))}</div></div>`,
  )
  out.push(`<h2>${e(t('poker.report.estimates'))}</h2>`)
  if (!s.stories.length) out.push(`<p class="muted">${e(t('poker.summary.empty'))}</p>`)
  else {
    out.push(
      `<table><thead><tr><th>${e(t('poker.export.story'))}</th><th>${e(t('poker.export.estimate'))}</th><th>${e(t('poker.export.rounds'))}</th><th>${e(t('poker.export.verdict'))}</th></tr></thead><tbody>`,
    )
    for (const x of s.stories)
      out.push(
        `<tr><td>${e(name(x))}</td><td>${e(x.estimate ?? '-')}</td><td>${x.rounds}</td><td>${e(verdict(x))}</td></tr>`,
      )
    out.push('</tbody></table>')
  }
  // The trend: rounds to consensus per story, as native progress bars (they need no style attribute).
  const played = s.stories.filter((x) => x.rounds > 0)
  if (played.length) {
    const most = Math.max(...played.map((x) => x.rounds))
    out.push(`<h2>${e(t('poker.report.trend'))}</h2><table><tbody>`)
    for (const x of played)
      out.push(
        `<tr><td>${e(name(x))}</td><td><progress max="${most}" value="${x.roundsToConsensus ?? x.rounds}"></progress></td><td class="v">${e(x.roundsToConsensus === null ? t('poker.export.none') : String(x.roundsToConsensus))}</td></tr>`,
      )
    out.push('</tbody></table>')
  }
  const open = s.stories.filter((x) => x.status === 'parked' || x.status === 'split')
  out.push(`<h2>${e(t('poker.report.parked'))}</h2>`)
  if (!open.length) out.push(`<p class="muted">${e(t('poker.report.noneParked'))}</p>`)
  else
    out.push(
      `<ul>${open.map((x) => `<li>${e(name(x))} <span class="v">${e(t(`poker.export.status.${x.status}`))}</span></li>`).join('')}</ul>`,
    )
  if (s.withVoters) {
    out.push(`<h2>${e(t('poker.report.cards'))}</h2>`)
    for (const x of s.stories) {
      const rounds = x.history.filter((r) => r.cards)
      if (rounds.length)
        out.push(
          `<h3>${e(name(x))}</h3><ul>${rounds.map((r) => `<li>${e(t('poker.export.round', { n: r.n }))}: ${e(r.cards!.map((c) => `${oneLine(c.voter)} ${oneLine(c.card)}`).join(', '))}</li>`).join('')}</ul>`,
        )
    }
  }
  out.push(`<p class="muted">${e(t('report.footer'))}</p></body></html>`)
  return out.join('\n')
}

/** The estimation report sealed under a passphrase, in the file of the retro report's encrypted variant. */
export const toEncryptedPokerReportHtml = (
  s: PokerSession,
  t: PokerLabels & ReportLabels,
  passphrase: string,
  iterations?: number,
): Promise<string> => sealReportHtml(toPokerReportHtml(s, t), t, passphrase, iterations)
