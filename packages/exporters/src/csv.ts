/** Quotes a CSV cell and neutralises spreadsheet formula injection. */
export function csvCell(v: string | number): string {
  let cell = String(v)
  if (/^[=+\-@\t\r]/.test(cell)) cell = `'${cell}`
  return `"${cell.replace(/"/g, '""')}"`
}
