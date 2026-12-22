import type { FigureBlockId } from '@/lib/report-blocks'
import type { ReportSnapshot } from '@/lib/report-snapshot'

/** A figure block with no data this period: greyed out in the editor's outline and left out of the PDF. */
export function isFigureEmpty(id: FigureBlockId, f: ReportSnapshot): boolean {
  switch (id) {
    case 'completionSplit': {
      const s = f.split
      return s.solved.count + s.atL2.count + s.onHold.count + s.notStarted.count + s.inProgress.count === 0
    }
    default:
      return f.weeks.length === 0
  }
}
