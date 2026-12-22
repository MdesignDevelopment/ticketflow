'use client'

import { Badge, EmptyState, Table, type TableColumn } from '@mdesign-solutions/ui'
import SolutionActions from './SolutionActions'

export interface SolutionRow {
  id: string
  title: string
  description: string | null
  category: string | null
  author: string
  ticketCount: number
  /** Already formatted on the server. */
  created: string
}

const muted = { color: 'var(--ink-muted)' }

const columns: TableColumn<SolutionRow>[] = [
  {
    key: 'title',
    header: 'Title',
    width: 220,
    render: sol => <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{sol.title}</span>,
  },
  {
    key: 'category',
    header: 'Category',
    render: sol => (sol.category ? <Badge variant="teal">{sol.category}</Badge> : <span style={muted}>—</span>),
  },
  {
    key: 'description',
    header: 'Description',
    width: 280,
    render: sol =>
      sol.description ? (
        <span title={sol.description} style={muted}>
          {sol.description.length > 80 ? sol.description.substring(0, 80) + '…' : sol.description}
        </span>
      ) : (
        <span style={muted}>—</span>
      ),
  },
  { key: 'author', header: 'Author', render: sol => <span className="whitespace-nowrap" style={muted}>{sol.author}</span> },
  { key: 'ticketCount', header: 'Used in', align: 'end', mono: true },
  { key: 'created', header: 'Created', render: sol => <span className="whitespace-nowrap" style={muted}>{sol.created}</span> },
  {
    key: 'actions',
    header: <span className="sr-only">Actions</span>,
    align: 'end',
    render: sol => <SolutionActions solution={sol} />,
  },
]

/** The knowledge-base solutions, one row each, with Edit / Delete in a row menu. */
export default function SolutionsTable({ rows }: { rows: SolutionRow[] }) {
  return (
    <Table
      columns={columns}
      rows={rows}
      empty={<EmptyState title="No solutions yet" icon="lightbulb">Add one to get started.</EmptyState>}
    />
  )
}
