// Period helpers shared by the internal dashboard tabs.

const pad = (n: number) => String(n).padStart(2, '0')
const fmtDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** The yyyy-mm-dd range of a quick period key (the keys of REPORT_PERIODS in ReportHead). */
export function getQuickRange(key: string) {
  const now = new Date()
  const to = fmtDate(now)
  if (key === 'month')  return { from: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`, to }
  if (key === 'year')   return { from: `${now.getFullYear()}-01-01`, to }
  if (key === 'last3m') { const d = new Date(now); d.setMonth(d.getMonth() - 3); return { from: fmtDate(d), to } }
  if (key === 'last6m') { const d = new Date(now); d.setMonth(d.getMonth() - 6); return { from: fmtDate(d), to } }
  if (key === 'all')    return { from: '2004-01-01', to }
  return { from: `${now.getFullYear()}-01-01`, to }
}
