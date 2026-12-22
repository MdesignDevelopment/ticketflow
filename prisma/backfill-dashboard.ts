/* Rule-based backfill of Ticket.receivedAt / assignedAt / solvedAt.
 * Dry run: npx tsx prisma/backfill-dashboard.ts   Write: add --apply
 */
import fs from 'fs'
import path from 'path'

// Load .env (only .env, never the prod backup) before anything reads DATABASE_URL.
if (!process.env.DATABASE_URL) {
  const file = path.resolve(process.cwd(), '.env')
  if (fs.existsSync(file)) {
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*DATABASE_URL\s*=\s*(.*)$/)
      if (m) process.env.DATABASE_URL = m[1].trim().replace(/^["']|["']$/g, '')
    }
  }
}

const DEV_HOST = 'ep-shy-band-abmklps5'
const url = process.env.DATABASE_URL ?? ''
let host = ''
try { host = new URL(url).host } catch { /* invalid */ }
if (!host.includes(DEV_HOST)) {
  console.error(`Refusing to run: DATABASE_URL host "${host || '(none)'}" does not contain "${DEV_HOST}" (Neon DEV branch).`)
  process.exit(1)
}

import { PrismaClient } from '@prisma/client'
import { ruleReceivedAt, ruleAssignedAt, ruleSolvedAt, type Rule, type HistoryRow } from '../src/lib/backfill-rules'

const prisma = new PrismaClient()
const apply = process.argv.includes('--apply')

type Col = 'receivedAt' | 'assignedAt' | 'solvedAt'
interface Stat { count: number; write: number; samples: string[] }

async function main() {
  console.log(`Host: ${host}\nMode: ${apply ? 'APPLY (writing)' : 'DRY RUN'}\n`)

  const tickets = await prisma.ticket.findMany({
    select: { id: true, ticketNumber: true, createdAt: true, startDate: true, status: true, engineerId: true, receivedAt: true, assignedAt: true, solvedAt: true },
  })
  const history = await prisma.ticketHistory.findMany({
    where: { field: { in: ['engineerId', 'status'] } },
    select: { ticketId: true, field: true, newValue: true, createdAt: true },
  })
  const engRows = new Map<string, HistoryRow[]>()
  const statRows = new Map<string, HistoryRow[]>()
  for (const h of history) {
    const m = h.field === 'engineerId' ? engRows : statRows
    const a = m.get(h.ticketId) ?? []
    a.push({ newValue: h.newValue, createdAt: h.createdAt })
    m.set(h.ticketId, a)
  }
  console.log(`Tickets: ${tickets.length}, history rows (engineerId+status): ${history.length}\n`)

  const stats: Record<Col, Map<Rule, Stat>> = { receivedAt: new Map(), assignedAt: new Map(), solvedAt: new Map() }
  const updates: { id: string; data: Partial<Record<Col, Date>> }[] = []
  const iso = (d: Date | null) => (d ? d.toISOString() : 'null')

  for (const t of tickets) {
    const results: Record<Col, { value: Date | null; rule: Rule }> = {
      receivedAt: ruleReceivedAt(t),
      assignedAt: ruleAssignedAt(t, engRows.get(t.id) ?? []),
      solvedAt: ruleSolvedAt(t, statRows.get(t.id) ?? []),
    }
    const data: Partial<Record<Col, Date>> = {}
    for (const col of ['receivedAt', 'assignedAt', 'solvedAt'] as Col[]) {
      const { value, rule } = results[col]
      const s = stats[col].get(rule) ?? { count: 0, write: 0, samples: [] }
      s.count++
      if (t[col] === null && value) {
        s.write++
        data[col] = value
      }
      if (s.samples.length < 5) s.samples.push(`${t.ticketNumber}: ${iso(t[col])} -> ${iso(value)}`)
      stats[col].set(rule, s)
    }
    if (Object.keys(data).length) updates.push({ id: t.id, data })
  }

  const totals: Record<Col, number> = { receivedAt: 0, assignedAt: 0, solvedAt: 0 }
  for (const col of ['receivedAt', 'assignedAt', 'solvedAt'] as Col[]) {
    console.log(`== ${col} ==`)
    for (const [rule, s] of [...stats[col]].sort((a, b) => b[1].count - a[1].count)) {
      totals[col] += s.write
      console.log(`  ${rule}: ${s.count} tickets, ${s.write} to write`)
      for (const x of s.samples) console.log(`      ${x}`)
    }
    console.log(`  -> would write ${totals[col]}\n`)
  }
  console.log(`Tickets to update: ${updates.length}`)

  if (apply) {
    for (let i = 0; i < updates.length; i += 200) {
      const chunk = updates.slice(i, i + 200)
      await prisma.$transaction(chunk.map(u => prisma.ticket.update({ where: { id: u.id }, data: u.data })))
      console.log(`  written ${Math.min(i + 200, updates.length)}/${updates.length}`)
    }
    console.log(`Written: receivedAt ${totals.receivedAt}, assignedAt ${totals.assignedAt}, solvedAt ${totals.solvedAt}`)
  } else {
    console.log('Dry run: nothing written. Re-run with --apply to write.')
  }
}

main()
  .then(async () => { await prisma.$disconnect(); process.exit(0) })
  .catch(async e => { console.error(e); await prisma.$disconnect(); process.exit(1) })
