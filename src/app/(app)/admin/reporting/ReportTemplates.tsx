'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Card, useToast } from '@mdesign-solutions/ui'
import type { ReportPreset } from '@/lib/report-frames'
import type { FigureBlockId, ReportBlock } from '@/lib/report-blocks'

interface Template {
  id: string
  cadence: string
  title: string
  description: string
  meta: string
  preset: ReportPreset
  figures: FigureBlockId[]
  /** A heading + an empty text block appended at the end, for the write-up the card promises. */
  withSummary?: boolean
}

const TEMPLATES: Template[] = [
  {
    id: 'l1-performance',
    cadence: 'Monthly',
    title: 'L1 performance',
    description: 'Promise, backlog, demand and avoidable tickets, with a summary you write.',
    meta: 'From Trends · 2 pages · 9 blocks',
    preset: 'lastMonth',
    figures: ['overview', 'demand', 'backlog', 'completionSplit'],
    withSummary: true,
  },
  {
    id: 'l2-escalation-review',
    cadence: 'Monthly',
    title: 'L2 escalation review',
    description: 'Flow through L2, the oldest open tickets and escalations by subcontractor.',
    meta: 'From Escalations · 2 pages · 8 blocks',
    preset: 'lastMonth',
    figures: ['overview', 'backlog', 'completionSplit'],
  },
  {
    id: 'partner-review',
    cadence: 'Quarterly',
    title: 'Partner review',
    description: 'One page per partner or subcontractor, ready to send to them.',
    meta: 'From Partners · 1 page per partner',
    preset: 'lastQuarter',
    figures: ['overview', 'demand', 'completionSplit'],
    withSummary: true,
  },
  {
    id: 'team-scorecard',
    cadence: 'Monthly',
    title: 'Team scorecard',
    description: 'Workload, speed and escalation per engineer. Internal only.',
    meta: 'From Engineers · 1 page · 5 blocks',
    preset: 'lastMonth',
    figures: ['overview'],
  },
]

function templateBlocks(t: Template): ReportBlock[] {
  const blocks: ReportBlock[] = t.figures.map(figureId => ({ id: crypto.randomUUID(), type: 'figure', figureId }))
  if (t.withSummary) {
    blocks.push({ id: crypto.randomUUID(), type: 'heading', text: 'Summary' })
    blocks.push({ id: crypto.randomUUID(), type: 'text', html: '' })
  }
  return blocks
}

/** "Start from a template": each tile quick-creates a report for the template's usual time frame. */
export default function ReportTemplates() {
  const router = useRouter()
  const { toast } = useToast()
  const [busyId, setBusyId] = useState<string | null>(null)

  async function createFromTemplate(t: Template) {
    if (busyId) return
    setBusyId(t.id)
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preset: t.preset }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast({ tone: 'danger', title: 'Report not created', message: data.error ?? 'Something went wrong. Try again.' })
        setBusyId(null)
        return
      }
      await fetch(`/api/reports/${data.report.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ blocks: templateBlocks(t) }),
      }).catch(() => {})
      router.push(`/admin/reporting/${data.report.id}`)
    } catch {
      toast({ tone: 'danger', title: 'Report not created', message: 'Network error. Try again.' })
      setBusyId(null)
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="heading-sm" style={{ color: 'var(--ink)', margin: 0 }}>Start from a template</h2>
        <p className="body-sm" style={{ color: 'var(--ink-muted)', margin: 0 }}>
          Each template uses the same blocks and queries as a dashboard page. Change anything after.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TEMPLATES.map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => createFromTemplate(t)}
            disabled={busyId !== null}
            aria-busy={busyId === t.id}
            style={{
              background: 'none', border: 'none', padding: 0, margin: 0,
              textAlign: 'left', width: '100%', font: 'inherit',
              cursor: busyId ? 'default' : 'pointer', opacity: busyId && busyId !== t.id ? 0.6 : 1,
            }}
          >
            <Card eyebrow={t.cadence.toUpperCase()} title={t.title} footer={t.meta} className="md-card--link">
              <p style={{ margin: 0 }}>{t.description}</p>
            </Card>
          </button>
        ))}
      </div>
    </section>
  )
}
