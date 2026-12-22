/**
 * What Report.figures stores for a final report, and what a report page renders: the ticket figures.
 * Pure and client-safe. Reports frozen while incidents and activities existed also stored an `extras` object;
 * it is dropped on read.
 */
import type { ReportFigures } from '@/lib/report-figures.server'

export type ReportSnapshot = ReportFigures

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** A snapshot from stored or API JSON, or null when it has no ticket figures at all. */
export function readSnapshot(v: unknown): ReportSnapshot | null {
  if (!isObj(v) || !isObj(v.current) || !Array.isArray(v.weeks) || !isObj(v.split)) return null
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- dropped on purpose
  const { extras, ...figures } = v
  return figures as unknown as ReportSnapshot
}
