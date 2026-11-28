import { buildReport } from '@retroboard/application'
import { buildSnapshot } from '@retroboard/domain'
import { alice, bob, harness } from '@retroboard/testkit'
import { describe, expect, it } from 'vitest'
import { type ExportLabels, toActionsCsv, toAgentsBundle, toCsv, toDocHtml, toJson, toMarkdown, toPlainText, toRagJsonl, toRagMarkdown, toReportHtml, toSheetsTsv, toSlack } from '../src'

/** The chat is lateral: no report and no export carries it, removed lines or not (change chat-message-controls, task 3.1). */
const labels: ExportLabels = (key) => key
const t = (key: string) => key

function chatty() {
  const h = harness()
  h.run({ t: 'board.init', templateId: 'start-stop-continue', themeId: 'studio', title: 'Sprint 42' })
  h.run({ t: 'note.add', columnId: h.col(0), text: 'Slow CI' })
  h.run({ t: 'action.add', text: 'Cache deps', owner: 'Ana' })
  h.run({ t: 'chat.post', text: 'KEPT-CHAT-LINE' }, alice)
  h.run({ t: 'chat.post', text: 'EDITED-BEFORE-TEXT' }, bob)
  h.run({ t: 'chat.post', text: 'REMOVED-CHAT-LINE' }, alice)
  const [, edited, removed] = h.state.chat!
  h.run({ t: 'chat.edit', id: edited!.id, text: 'EDITED-AFTER-TEXT' }, bob)
  h.run({ t: 'chat.delete', id: removed!.id }, alice)
  const snapshot = buildSnapshot(h.state, { cid: alice.cid }, [], h.now)
  expect(snapshot.chat).toHaveLength(3)
  return snapshot
}

describe('no chat text in the report or in any export', () => {
  const date = new Date('2026-11-08T10:00:00Z')
  it('holds for every exporter', () => {
    const snapshot = chatty()
    const report = buildReport(snapshot, date)
    const outputs: Record<string, string> = {
      markdown: toMarkdown(snapshot, { date, labels }),
      csv: toCsv(snapshot, labels),
      json: toJson(snapshot),
      actionsCsv: toActionsCsv(snapshot),
      ragJsonl: toRagJsonl(snapshot, date),
      ragMarkdown: toRagMarkdown(snapshot, date),
      reportHtml: toReportHtml(report, t),
      docHtml: toDocHtml(report, t),
      plainText: toPlainText(report, t),
      slack: toSlack(report, t),
      sheets: toSheetsTsv(report, t),
      agents: toAgentsBundle(report),
      report: JSON.stringify(report),
    }
    for (const [name, out] of Object.entries(outputs)) {
      expect(out.length, name).toBeGreaterThan(0)
      for (const word of ['KEPT-CHAT-LINE', 'EDITED-BEFORE-TEXT', 'EDITED-AFTER-TEXT', 'REMOVED-CHAT-LINE']) expect(out, `${name} holds ${word}`).not.toContain(word)
    }
  })
})
