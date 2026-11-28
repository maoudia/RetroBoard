/**
 * Search in the settings (change simple-mode-ux-pass, 3.2): which rows match a query, accents and case folded.
 * Pure: the component reads the rows from the dialog and applies the verdict, this file only decides.
 */
import { foldText } from '@retroboard/application'

/** One row of a settings surface: the text a person reads (label and hint) and the group heading it sits under. */
export interface SearchRow {
  text: string
  group: number
}

export interface SearchVerdict {
  /** Per row: shown or not. */
  rows: boolean[]
  /** Group indexes with at least one visible row, in order. */
  groups: number[]
  /** Rows shown (the live count). */
  count: number
}

/** True when every word of the query appears in the text (folded), so "vote secret" finds "Secret voting". */
export function matchesQuery(query: string, text: string): boolean {
  const words = foldText(query).split(/\s+/).filter(Boolean)
  if (!words.length) return true
  const hay = foldText(text)
  return words.every((w) => hay.includes(w))
}

/** The verdict for a query over rows (a blank query shows everything). A group whose heading matches keeps all its rows. */
export function searchRows(query: string, rows: readonly SearchRow[], headings: readonly string[] = []): SearchVerdict {
  const blank = foldText(query).trim() === ''
  const headingHit = (g: number) => !blank && matchesQuery(query, headings[g] ?? '')
  const shown = rows.map((r) => blank || matchesQuery(query, r.text) || headingHit(r.group))
  const groups = [...new Set(rows.filter((_, i) => shown[i]).map((r) => r.group))]
  return { rows: shown, groups, count: shown.filter(Boolean).length }
}
